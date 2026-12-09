/**
 * Generation pipeline: input → signals → Brand DNA → creative → StoreSpec → preview link.
 * Modes: express (deterministic, no AI) / advanced (+AI copy refinement within budget, all pages).
 * Shopify Production is a separate, human-approved step (see shopify/deploy.ts).
 */
import { putAsset, readAsset } from "./assets/store";
import { createHash, randomBytes } from "node:crypto";
import { SourceInput, type RawSignals } from "./input/types";
import { detectSourceKind } from "./input/types";
import { emptySignals } from "./input/types";
import { extractWebsite } from "./input/website";
import { analyzeImage, decodeDataUrl, type ImageStats } from "./brand/image-analysis";
import { buildBrandDNA } from "./brand/dna";
import { composeStore } from "./compose/build";
import { analyzeBrandImages, refineCopy } from "./ai/router";
import { BrandDNA, StoreSpec, validateSpec } from "./schema/store";
import { TENANT, audit, id, nowIso, repo } from "./db";
import { BlockedUrlError } from "./security/ssrf";
import { getIndustry } from "./industry/registry";

export type Mode = "express" | "advanced";

/** Website extraction cache (24 h by default, EXTRACT_CACHE_HOURS): avoids re-fetching a site on regeneration. */
async function cachedExtract(url: string): Promise<RawSignals> {
  const hours = Number(process.env.EXTRACT_CACHE_HOURS ?? 24);
  const key = `cache:extract:${createHash("sha256").update(url).digest("hex").slice(0, 32)}`;
  const r = repo();
  if (hours > 0) {
    const hit = await r.get("settings", { tenant_id: TENANT(), key });
    const v = hit?.value as { at?: number; signals?: RawSignals } | undefined;
    if (v?.at && v.signals && Date.now() - v.at < hours * 3600_000) return { ...v.signals, warnings: [...v.signals.warnings, `Dati del sito letti il ${new Date(v.at).toLocaleString("it-IT")} (cache).`] };
  }
  const signals = await extractWebsite(url);
  if (hours > 0) await r.upsert("settings", { tenant_id: TENANT(), key, value: { at: Date.now(), signals } }, ["tenant_id", "key"]);
  return signals;
}

export function newToken() {
  return randomBytes(24).toString("base64url"); // 192 bit, unguessable
}

export interface GenerateResult {
  projectId: string;
  token: string;
  dnaVersion: number;
  specVersion: number;
  timings: Record<string, number>;
  warnings: string[];
}

export async function createProject(raw: unknown, opts: { mode?: Mode; leadRef?: string } = {}) {
  const input = SourceInput.parse(raw);
  input.kind = input.kind ?? detectSourceKind(input.url);
  const r = repo();
  if (opts.leadRef) {
    const existing = await r.get("projects", { tenant_id: TENANT(), lead_ref: opts.leadRef });
    if (existing) return existing.id as string;
  }
  const pid = id();
  // store uploaded images as assets; keep only references in the project input
  const images = [];
  for (const im of input.images ?? []) {
    const m = im.dataUrl.match(/^data:(image\/[a-z+]+);base64,/);
    if (!m) throw new Error("Immagine non valida");
    // compressed (WebP, max 2000 px), deduplicated by content and stored outside the database rows
    let stored;
    try {
      stored = await putAsset({ bytes: Buffer.from(im.dataUrl.slice(m[0].length), "base64"), kind: im.kind, projectId: pid, name: im.name, license: im.rightsDeclared ? "operator-uploaded" : "brand-owned-pending" });
    } catch {
      throw new Error(`Immagine non leggibile: ${im.name}`);
    }
    images.push({ ...im, id: stored.id });
  }
  await r.insert("projects", {
    id: pid, tenant_id: TENANT(), name: input.manual?.name || input.name || input.url || "Nuovo progetto", status: "created",
    source_kind: input.kind, source_url: input.url ?? null, lead_ref: opts.leadRef ?? null, mode: opts.mode ?? "express",
    data: { input: { ...input, images: images.map((i) => ({ ...i, dataUrl: `asset:${i.id}` })) } }, created_at: nowIso(), updated_at: nowIso(),
  });
  await audit("project.create", pid, { kind: input.kind, url: input.url ?? null });
  return pid;
}

async function hydrateImages(input: SourceInput) {
  const out = [];
  for (const im of input.images ?? []) {
    if (im.dataUrl.startsWith("asset:")) {
      const a = await readAsset(im.dataUrl.slice(6), TENANT());
      if (a) out.push({ ...im, dataUrl: `data:${a.mime};base64,${a.bytes.toString("base64")}` });
    } else out.push(im);
  }
  return out;
}

/** Image references in the spec point to the asset endpoint (keeps specs small). */
function assetUrlRewrite(input: SourceInput, dna: BrandDNA) {
  const byData = new Map((input.images ?? []).map((i) => [i.dataUrl, i.id]));
  const fix = (u: string) => (byData.has(u) ? `/api/assets/${byData.get(u)}` : u);
  if (dna.logo) dna.logo.url = fix(dna.logo.url);
  dna.images.forEach((i) => (i.url = fix(i.url)));
}

export async function generate(projectId: string, mode: Mode = "express", overrides: { archetype?: string } = {}): Promise<GenerateResult> {
  const r = repo();
  const t0 = Date.now();
  const timings: Record<string, number> = {};
  const project = await r.get("projects", { id: projectId, tenant_id: TENANT() });
  if (!project) throw new Error("Progetto non trovato");
  await r.update("projects", { id: projectId }, { status: "generating", updated_at: nowIso() });
  try {
    const stored = (project.data as { input: SourceInput }).input;
    const input: SourceInput = { ...stored, images: await hydrateImages(stored) };

    // 1. signals
    let signals: RawSignals | undefined;
    if (input.kind === "website" && input.url) {
      try {
        signals = await cachedExtract(input.url);
      } catch (e) {
        signals = emptySignals();
        signals.sourceUrl = input.url;
        signals.warnings.push(e instanceof BlockedUrlError ? `URL bloccato: ${e.message}` : `Sito non raggiungibile: ${(e as Error).message.slice(0, 120)}. Usare dati manuali o screenshot.`);
      }
    }
    timings.extract = Date.now() - t0;

    // 2. multimodal image analysis (deterministic)
    const imageStats: { id: string; name: string; kind: string; stats: ImageStats }[] = [];
    for (const im of input.images ?? []) {
      try {
        imageStats.push({ id: im.id, name: im.name, kind: im.kind, stats: await analyzeImage(decodeDataUrl(im.dataUrl)) });
      } catch {
        /* unreadable image ignored, reported in warnings below */
      }
    }
    timings.images = Date.now() - t0;

    // 3. Brand DNA (versioned)
    const prevVersion = Number(project.dna_version ?? 0);
    const dna = buildBrandDNA({ input, signals, imageStats, previousVersion: prevVersion });
    assetUrlRewrite(input, dna);

    // 3b. advanced: AI visual analysis of the brand imagery (inferred, never facts; fallback = deterministic)
    if (mode === "advanced" && input.images?.length) {
      const imgs = input.images.slice(0, 6).flatMap((im) => {
        const m = im.dataUrl.match(/^data:(image\/[a-z+]+);base64,(.+)$/);
        return m ? [{ mime: m[1], bytes: Buffer.from(m[2], "base64"), kind: im.kind }] : [];
      });
      const v = await analyzeBrandImages({ brand: dna.name.value, locale: dna.language.value, images: imgs, projectId });
      if (v.ok) {
        const prov = { kind: "inferred" as const, source: `ai:${v.provider}/${v.model}`, confidence: 0.5, evidence: v.value.photography.slice(0, 300), at: nowIso() };
        dna.visualStyle = { value: [...new Set([...(dna.visualStyle?.value ?? []), ...v.value.visualStyle])].slice(0, 8), prov };
        for (const sig of v.value.brandSignals.slice(0, 3)) dna.distinctive.push({ value: sig, prov });
        dna.warnings.push(`Analisi visiva AI (${v.provider}): stile e segni distintivi sono deduzioni da verificare.`);
      } else if (v.attempts.length) dna.warnings.push(`Analisi visiva AI non eseguita: ${v.attempts.map((a) => `${a.provider} ${a.outcome}`).join("; ").slice(0, 240)}`);
    }
    timings.dna = Date.now() - t0;

    // 4. compose
    const specVersion = Number(project.spec_version ?? 0) + 1;
    const spec = composeStore(dna, input, signals, { projectId, version: specVersion, archetype: overrides.archetype, maxProducts: mode === "advanced" ? 48 : 24 });

    // 5. advanced: AI copy refinement (budget-guarded, validated, fallback deterministic)
    if (mode === "advanced") {
      const hero = spec.pages[0].sections.find((s) => s.type === "hero");
      const story = spec.pages[0].sections.find((s) => s.type === "editorial-story" || s.type === "image-with-text");
      if (hero) {
        const sourceText = [dna.description?.value, signals?.bodySample?.slice(0, 2500), dna.distinctive.map((d) => d.value).join(" ")].filter(Boolean).join(" ");
        const res = await refineCopy({ brand: dna.name.value, industry: getIndustry(dna.industry.value).label, locale: spec.locale, tone: dna.toneOfVoice?.value ?? [], sourceText, base: { headline: String(hero.settings.heading), sub: String(hero.settings.subheading), story: String(story?.settings.text ?? "") || "—".repeat(10) }, projectId });
        if (res.provider !== "deterministic" && !res.issues.length) {
          hero.settings.heading = res.copy.headline;
          hero.settings.subheading = res.copy.sub;
          if (story) story.settings.text = res.copy.story;
          spec.creative.rationale.push(`Copy rifinito con ${res.provider}/${res.model} (costo ${res.cost.toFixed(4)} €), validato contro la fonte.`);
        } else spec.creative.rationale.push(`Copy deterministico (${res.issues.join("; ").slice(0, 200)})`);
      }
    }
    validateSpec(spec);
    timings.compose = Date.now() - t0;

    await r.insert("brand_dna", { id: id(), tenant_id: TENANT(), project_id: projectId, version: dna.version, data: dna, created_at: nowIso() });
    await r.insert("store_specs", { id: id(), tenant_id: TENANT(), project_id: projectId, version: specVersion, note: `generazione ${mode}`, data: spec, created_at: nowIso() });
    let preview = await r.get("previews", { project_id: projectId, revoked: 0 });
    if (!preview) {
      preview = { token: newToken(), tenant_id: TENANT(), project_id: projectId, spec_version: null, revoked: 0, views: 0, created_at: nowIso(), expires_at: new Date(Date.now() + 90 * 864e5).toISOString() };
      await r.insert("previews", preview);
    }
    await r.update("projects", { id: projectId }, {
      status: "ready", name: dna.name.value, industry: dna.industry.value, mode, dna_version: dna.version, spec_version: specVersion, updated_at: nowIso(),
      data: { ...(project.data as object), timings, warnings: dna.warnings, lastGeneratedAt: nowIso() },
    });
    timings.total = Date.now() - t0;
    await audit("project.generate", projectId, { mode, specVersion, ms: timings.total });
    return { projectId, token: preview.token as string, dnaVersion: dna.version, specVersion, timings, warnings: dna.warnings };
  } catch (e) {
    await r.update("projects", { id: projectId }, { status: "error", updated_at: nowIso(), data: { ...(project.data as object), error: (e as Error).message.slice(0, 500) } });
    throw e;
  }
}

export async function latestSpec(projectId: string, version?: number): Promise<StoreSpec | undefined> {
  const r = repo();
  const where = version ? { project_id: projectId, version } : { project_id: projectId };
  const rows = await r.list("store_specs", { where: { ...where, tenant_id: TENANT() }, order: "version desc", limit: 1 });
  return rows[0] ? (rows[0].data as StoreSpec) : undefined;
}

export async function latestDna(projectId: string): Promise<BrandDNA | undefined> {
  const rows = await repo().list("brand_dna", { where: { project_id: projectId, tenant_id: TENANT() }, order: "version desc", limit: 1 });
  return rows[0] ? (rows[0].data as BrandDNA) : undefined;
}

/** Save an edited spec as a new version (preview editor: no full regeneration). */
export async function saveSpecVersion(projectId: string, spec: StoreSpec, note: string) {
  const r = repo();
  const project = await r.get("projects", { id: projectId, tenant_id: TENANT() });
  if (!project) throw new Error("Progetto non trovato");
  const version = Number(project.spec_version) + 1;
  const next = validateSpec({ ...spec, version, generatedAt: nowIso() });
  await r.insert("store_specs", { id: id(), tenant_id: TENANT(), project_id: projectId, version, note, data: next, created_at: nowIso() });
  await r.update("projects", { id: projectId }, { spec_version: version, updated_at: nowIso() });
  await audit("spec.edit", projectId, { version, note });
  return next;
}

export async function resolvePreview(token: string) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return undefined;
  const p = await repo().get("previews", { token });
  if (!p || Number(p.revoked) === 1) return undefined;
  if (p.expires_at && String(p.expires_at) < nowIso()) return undefined;
  const spec = await latestSpec(p.project_id as string, (p.spec_version as number) || undefined);
  if (!spec) return undefined;
  return { preview: p, spec };
}

export async function revokePreview(token: string) {
  const n = await repo().update("previews", { token, tenant_id: TENANT() }, { revoked: 1 });
  await audit("preview.revoke", token.slice(0, 6) + "…", "");
  return n;
}

export async function rotatePreview(projectId: string) {
  const r = repo();
  await r.update("previews", { project_id: projectId, tenant_id: TENANT() }, { revoked: 1 });
  const token = newToken();
  await r.insert("previews", { token, tenant_id: TENANT(), project_id: projectId, spec_version: null, revoked: 0, views: 0, created_at: nowIso(), expires_at: new Date(Date.now() + 90 * 864e5).toISOString() });
  await audit("preview.rotate", projectId, "");
  return token;
}
