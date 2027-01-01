"use server";
import { FxDepth, FxLight } from "@/lib/components/fx";
import { headers } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
import { TENANT, audit, repo } from "@/lib/db";
import { requireOperator } from "@/lib/dash";
import { bumpSessionEpoch } from "@/lib/auth";
import { migrateLegacyAssets } from "@/lib/assets/store";
import { createProject, generate, latestSpec, revokePreview, rotatePreview, saveSpecVersion, type Mode } from "@/lib/pipeline";
import { createBatch, enqueue, processQueue, regenerate, retryFailed, setBatchPriority, setBatchStatus, setSetting } from "@/lib/queue/engine";
import { runQa } from "@/lib/qa/engine";
import { recordVisualReview, setThresholds } from "@/lib/qa/review";
import { DIMENSIONS, type DimensionId } from "@/lib/qa/dimensions";
import { browserAvailable } from "@/lib/runtime";
import { approveAssets, buildSalesAssets } from "@/lib/sales/engine";
import { importLeads, profilesFromCsv, profilesFromRadarDb, toSourceInput, type RadarProfile } from "@/lib/radar/adapter";
import { FONT_LIBRARY } from "@/lib/creative/archetypes";
import { EDITABLE_FIELDS, editSection } from "@/lib/editor/sections";
import { contrast } from "@/lib/brand/color";
import type { SourceInput } from "@/lib/input/types";
import { BRAND_KIT_MAX_BYTES } from "@/lib/brandkit/import";
import { importBrandKit, LOGO_MAX_BYTES } from "@/lib/brandkit/ingest";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (v: string) => (v === "" ? undefined : Number(v.replace(",", ".")));
const list = (v: string) => v.split(/[,;]/).map((x) => x.trim()).filter(Boolean);
const ALLOWED_IMG = /^image\/(png|jpe?g|webp)$/;

async function appBase() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return process.env.APP_BASE_URL || `${proto}://${host}`;
}

/* ------------------------------------------------------------ generator */

/** Form errors go back to the form as a readable message (production hides thrown messages behind a code). */
export async function createAndGenerate(form: FormData) {
  try {
    await createAndGenerateInner(form);
  } catch (e) {
    unstable_rethrow(e);
    const msg = e instanceof Error ? e.message : String(e);
    redirect(`/dashboard/new?errore=${encodeURIComponent(msg.slice(0, 300))}`);
  }
}

const SOCIAL_HOST = /(^|\.)(instagram|facebook|fb|tiktok|linkedin|youtube|pinterest|x|twitter|threads)\.(com|net)$/i;
/** "nomebrand.it" or "www.nomebrand.it/pagina" -> https URL; null when it is not a web address. */
function normalizeUrl(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
    if (!/^https?:$/.test(u.protocol) || !/\.[a-z]{2,}$/i.test(u.hostname)) return null;
    return u.toString();
  } catch {
    return null;
  }
}

async function createAndGenerateInner(form: FormData) {
  await requireOperator();
  const rawUrl = str(form, "url");
  const socialLinks = list(str(form, "socials")).map(normalizeUrl).filter((u): u is string => !!u);
  let url = rawUrl ? normalizeUrl(rawUrl) : null;
  if (rawUrl && !url) throw new Error(`Il sito «${rawUrl.slice(0, 80)}» non sembra un indirizzo web valido (esempio: https://www.nomebrand.it)`);
  // a website pasted among the social links is used as the site to read
  if (!url) url = socialLinks.find((u) => !SOCIAL_HOST.test(new URL(u).hostname)) ?? null;
  if (url && SOCIAL_HOST.test(new URL(url).hostname)) {
    socialLinks.push(url);
    url = null;
  }
  const products = str(form, "products")
    .split(/\r?\n/)
    .map((l) => l.split("|").map((x) => x.trim()))
    .filter((p) => p[0])
    .slice(0, 200)
    .map(([title, price, category, sizes, colors]) => ({
      title,
      price: price ? num(price) : undefined,
      currency: "EUR",
      category: category || undefined,
      sizes: sizes ? list(sizes) : undefined,
      colors: colors ? list(colors) : undefined,
    }));
  const images: SourceInput["images"] & object = [];
  const kind = (str(form, "imageKind") || "screenshot") as "screenshot";
  for (const f of form.getAll("images")) {
    if (!(f instanceof File) || !f.size) continue;
    if (!ALLOWED_IMG.test(f.type)) throw new Error(`Formato immagine non ammesso: ${f.name}`);
    if (f.size > 4_000_000) throw new Error(`Immagine troppo grande (max 4 MB in totale per invio): ${f.name}`);
    images.push({ id: crypto.randomUUID(), name: f.name.slice(0, 200), kind, rightsDeclared: form.get("rights") === "on", dataUrl: `data:${f.type};base64,${Buffer.from(await f.arrayBuffer()).toString("base64")}` });
  }
  // Social DNA: authorized social materials (images + texts) require the operator's rights declaration
  const socialRights = form.get("socialRights") === "on";
  const socialKind = (["social", "screenshot", "guidelines", "catalog"].includes(str(form, "socialImageKind")) ? str(form, "socialImageKind") : "social") as "social";
  const socialFiles = form.getAll("socialImages").filter((f): f is File => f instanceof File && f.size > 0);
  const socialTexts = str(form, "socialTexts")
    .split(/\r?\n\s*-{3,}\s*\r?\n|\r?\n\s*\r?\n/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3)
    .slice(0, 80)
    .map((text, i) => ({ source: (i === 0 && str(form, "socialFirstIsBio") === "on" ? "bio" : "caption") as "bio" | "caption", text: text.slice(0, 5000), label: `testo social ${i + 1}` }));
  if ((socialFiles.length || socialTexts.length) && !socialRights) throw new Error("Materiali social: confermare la dichiarazione di autorizzazione all'uso (contenuti del brand o autorizzati dal titolare)");
  for (const f of socialFiles.slice(0, Math.max(0, 20 - images.length))) {
    if (!ALLOWED_IMG.test(f.type)) throw new Error(`Formato immagine non ammesso: ${f.name}`);
    if (f.size > 4_000_000) throw new Error(`Immagine troppo grande (max 4 MB in totale per invio): ${f.name}`);
    images.push({ id: crypto.randomUUID(), name: f.name.slice(0, 200), kind: socialKind, rightsDeclared: socialRights, dataUrl: `data:${f.type};base64,${Buffer.from(await f.arrayBuffer()).toString("base64")}` });
  }
  // username from its own field, otherwise from an instagram.com link pasted among the social profiles
  const igFromSocials = socialLinks.find((u) => /^https?:\/\/(www\.)?instagram\.com\/[A-Za-z0-9._]+/i.test(u)) ?? "";
  const igUser = (str(form, "instagramUsername") || igFromSocials).replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/[/?#].*$/, "");
  if (igUser && !/^[A-Za-z0-9._]{1,30}$/.test(igUser)) throw new Error("Username Instagram non valido");
  const referenceUrls = str(form, "referenceUrls").split(/[\s,]+/).filter((u) => /^https:\/\/[^\s]+$/.test(u)).slice(0, 5);
  const colors = list(str(form, "colors")).filter((c) => /^#[0-9a-fA-F]{6}$/.test(c));
  const input: SourceInput = {
    url: url || undefined,
    name: str(form, "name") || undefined,
    locale: (str(form, "locale") || "it") as SourceInput["locale"],
    extraLocales: form.getAll("extraLocales").map(String) as SourceInput["extraLocales"],
    assetPolicy: (str(form, "assetPolicy") || "placeholders-only") as SourceInput["assetPolicy"],
    images,
    socialTexts: socialTexts.length ? socialTexts : undefined,
    instagram: igUser ? { username: igUser, useGraphApi: form.get("instagramGraph") === "on" } : undefined,
    referenceUrls: referenceUrls.length ? referenceUrls : undefined,
    manual: {
      name: str(form, "name") || undefined,
      description: str(form, "description") || undefined,
      tagline: str(form, "tagline") || undefined,
      industryHint: str(form, "industry") || undefined,
      city: str(form, "city") || undefined,
      colors: colors.length ? colors : undefined,
      products: products.length ? products : undefined,
      socials: [...new Set(socialLinks.map((u) => u.replace(/^http:/, "https:")))],
    },
  };
  // only an Instagram profile given: its username is the working name until the site or the API gives the real one
  if (!input.url && !input.manual?.name && igUser) {
    input.name = igUser;
    input.manual!.name = igUser;
  }
  if (!input.url && !input.manual?.name) throw new Error("Inserisci almeno il sito web del brand, il nome del brand o il link della pagina Instagram");
  const mode = (str(form, "mode") || "express") as Mode;
  const pid = await createProject(input, { mode });
  await generate(pid, mode, { archetype: str(form, "archetype") || undefined });
  redirect(`/dashboard/projects/${pid}?link=${Date.now()}`);
}

/* ------------------------------------------------------------ Design Engine brand kit */

/** Imports a `freesolo.brand_kit.v1` file (or pasted JSON) and generates the preview from the brand's own identity. */
export async function importKit(form: FormData) {
  await requireOperator();
  const file = form.get("kitFile");
  let text = str(form, "kitJson");
  if (file instanceof File && file.size) {
    if (file.size > BRAND_KIT_MAX_BYTES) throw new Error("Brand kit troppo grande");
    text = await file.text();
  }
  if (!text) throw new Error("Caricare il file del brand kit (JSON) o incollarne il contenuto");
  const lf = form.get("kitLogo");
  let logo;
  if (lf instanceof File && lf.size) {
    if (lf.size > LOGO_MAX_BYTES) throw new Error("Logo troppo grande");
    logo = { name: lf.name, mime: lf.type || (/\.svg$/i.test(lf.name) ? "image/svg+xml" : ""), bytes: Buffer.from(await lf.arrayBuffer()), rightsDeclared: form.get("kitLogoRights") === "on" };
  }
  const mode = (str(form, "kitMode") || "express") as Mode;
  const res = await importBrandKit(text, { logo, logoRightsDeclared: form.get("kitLogoRights") === "on", readWebsite: form.get("kitReadSite") === "on", mode });
  redirect(`/dashboard/projects/${res.projectId}?kit=${res.status}`);
}

/* ------------------------------------------------------------ editor (no full regeneration) */

export async function saveEdits(form: FormData) {
  await requireOperator();
  // Per-section buttons submit the same form with name="sectionOp" (no formAction: keeps name/value intact).
  if (str(form, "sectionOp")) return sectionAction(form);
  const pid = str(form, "projectId");
  const spec = await latestSpec(pid);
  if (!spec) throw new Error("Progetto non trovato");
  const next = structuredClone(spec);
  for (const k of Object.keys(next.tokens.colors) as (keyof typeof next.tokens.colors)[]) {
    const v = str(form, `color_${k}`);
    if (/^#[0-9a-fA-F]{6}$/.test(v)) next.tokens.colors[k] = v.toLowerCase();
  }
  const warnings: string[] = [];
  if (contrast(next.tokens.colors.text, next.tokens.colors.background) < 4.5) warnings.push("contrasto testo/sfondo sotto 4.5:1");
  if (contrast(next.tokens.colors.onPrimary, next.tokens.colors.primary) < 4.5) warnings.push("contrasto bottone sotto 4.5:1");
  const hf = FONT_LIBRARY[str(form, "headingFont")];
  const bf = FONT_LIBRARY[str(form, "bodyFont")];
  if (hf) next.tokens.typography.heading = { ...next.tokens.typography.heading, family: hf.family, shopify: hf.shopify };
  if (bf) next.tokens.typography.body = { ...next.tokens.typography.body, family: bf.family, shopify: bf.shopify };
  const radius = num(str(form, "radius"));
  if (radius != null && radius >= 0 && radius <= 32) next.tokens.radius = radius;
  const bs = str(form, "buttonStyle");
  if (bs === "solid" || bs === "outline" || bs === "underline") next.tokens.buttonStyle = bs;
  const fl = FxLight.safeParse(str(form, "fxLight")), fd = FxDepth.safeParse(str(form, "fxDepth"));
  if (fl.success || fd.success) next.tokens.fx = { light: fl.success ? fl.data : (next.tokens.fx?.light ?? "none"), depth: fd.success ? fd.data : (next.tokens.fx?.depth ?? "none") };
  const home = next.pages.find((p) => p.template === "index");
  if (home) {
    for (const sec of home.sections) {
      sec.disabled = form.get(`enabled_${sec.id}`) !== "on";
      for (const key of ["heading", "subheading", "text", "button_label"]) {
        const field = `s_${sec.id}_${key}`;
        if (form.has(field)) sec.settings[key] = str(form, field).slice(0, 2000);
      }
    }
    home.sections.sort((a, b) => (num(str(form, `order_${a.id}`)) ?? 99) - (num(str(form, `order_${b.id}`)) ?? 99));
  }
  const ann = str(form, "announcement");
  for (const p of next.pages) for (const sec of p.sections) if (sec.type === "announcement-bar" && form.has("announcement")) sec.settings.text = ann.slice(0, 200);
  await saveSpecVersion(pid, next, `modifica manuale${warnings.length ? ` (attenzione: ${warnings.join(", ")})` : ""}`);
  revalidatePath(`/dashboard/projects/${pid}`);
  redirect(`/dashboard/projects/${pid}?saved=1${warnings.length ? `&warn=${encodeURIComponent(warnings.join(", "))}` : ""}`);
}

/** Quick edit of a single section (dispatched by saveEdits when a section button submitted the editor form). */
export async function sectionAction(form: FormData) {
  await requireOperator();
  const pid = str(form, "projectId");
  const [op, sectionId] = str(form, "sectionOp").split(":");
  const spec = await latestSpec(pid);
  if (!spec) throw new Error("Progetto non trovato");
  let res;
  try {
    if (op === "save") {
      const sec = spec.pages.flatMap((p) => p.sections).find((x) => x.id === sectionId);
      const fields: Record<string, string> = {};
      for (const k of EDITABLE_FIELDS[sec?.type ?? ""] ?? []) if (form.has(`s_${sectionId}_${k}`)) fields[k] = str(form, `s_${sectionId}_${k}`);
      res = editSection(spec, { op, sectionId, fields });
    } else if (op === "up" || op === "down" || op === "toggle") res = editSection(spec, { op, sectionId });
    else if (op === "restore") {
      const from = await latestSpec(pid, Math.max(1, spec.version - 1));
      if (!from) throw new Error("Nessuna versione precedente");
      res = editSection(spec, { op, sectionId, from });
    } else throw new Error("Operazione non valida");
  } catch (e) {
    redirect(`/dashboard/projects/${pid}?warn=${encodeURIComponent((e as Error).message)}#sec-${sectionId}`);
  }
  if (res.note) await saveSpecVersion(pid, res.spec, `modifica rapida: ${res.note}`);
  revalidatePath(`/dashboard/projects/${pid}`);
  const w = res.warnings.join(", ");
  redirect(`/dashboard/projects/${pid}?saved=${res.note ? 1 : 0}${w ? `&warn=${encodeURIComponent(w)}` : ""}#sec-${sectionId}`);
}

export async function regenerateProject(form: FormData) {
  await requireOperator();
  const pid = str(form, "projectId");
  await generate(pid, (str(form, "mode") || "express") as Mode, { archetype: str(form, "archetype") || undefined });
  redirect(`/dashboard/projects/${pid}?regenerated=1`);
}

export async function previewAction(form: FormData) {
  await requireOperator();
  const pid = str(form, "projectId");
  if (str(form, "op") === "revoke") await revokePreview(str(form, "token"));
  else await rotatePreview(pid);
  redirect(`/dashboard/projects/${pid}?link=${Date.now()}`);
}

export async function qaAction(form: FormData) {
  await requireOperator();
  const pid = str(form, "projectId");
  if (form.get("screenshots") === "on" && !browserAvailable()) {
    // no browser here (Vercel): the GitHub Actions worker runs the full QA
    await enqueue("qa", { projectId: pid }, { priority: 3, idempotencyKey: `qa:${pid}:manual:${Date.now()}` });
    redirect(`/dashboard/projects/${pid}?qaQueued=1#qa`);
  }
  await runQa(pid, { screenshots: form.get("screenshots") === "on", baseUrl: process.env.QA_BASE_URL || (await appBase()) });
  redirect(`/dashboard/projects/${pid}?qa=${Date.now()}#qa`);
}

/** Human visual review of the current spec version (Approva / Richiede modifiche). Never automatic. */
export async function visualReviewAction(form: FormData) {
  const user = await requireOperator();
  const pid = str(form, "projectId");
  const decision = str(form, "decision") === "approved" ? "approved" : "changes-requested";
  try {
    await recordVisualReview(pid, { decision, note: str(form, "note"), checks: form.getAll("checks").map(String), by: String(user) });
  } catch (e) {
    redirect(`/dashboard/projects/${pid}?warn=${encodeURIComponent((e as Error).message)}#review`);
  }
  revalidatePath(`/dashboard/projects/${pid}`);
  redirect(`/dashboard/projects/${pid}?review=${decision}#review`);
}

/** Per-dimension thresholds of the ready-to-send gate (aesthetic ones have a floor, see lib/qa/dimensions). */
export async function qaThresholdsAction(form: FormData) {
  await requireOperator();
  const raw: Partial<Record<DimensionId, number>> = {};
  for (const d of DIMENSIONS) {
    const v = num(str(form, `t_${d}`));
    if (v != null && Number.isFinite(v)) raw[d] = v;
  }
  await setThresholds(raw);
  redirect("/dashboard/qa?saved=1");
}

export async function salesAction(form: FormData) {
  await requireOperator();
  const pid = str(form, "projectId");
  await buildSalesAssets(pid);
  redirect(`/dashboard/projects/${pid}?sales=${Date.now()}#sales`);
}

export async function approveAction(form: FormData) {
  await requireOperator();
  const ids = form.getAll("ids").map(String);
  const note = str(form, "note");
  if (!note) throw new Error("Scrivere una nota di approvazione (cosa è stato verificato)");
  const res = await approveAssets(ids, note);
  const why = res.refused[0]?.reason ? `&reason=${encodeURIComponent(res.refused[0].reason.slice(0, 300))}` : "";
  redirect(`/dashboard/sales?approved=${res.approved.length}&refused=${res.refused.length}${why}`);
}

/* ------------------------------------------------------------ batch */

export async function batchAction(form: FormData) {
  await requireOperator();
  const mode = (str(form, "mode") || "express") as Mode;
  const policy = (str(form, "assetPolicy") || "placeholders-only") as SourceInput["assetPolicy"];
  const inputs = str(form, "lines")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 1000)
    .map((l) => {
      const [first, sector] = l.split(";").map((x) => x.trim());
      return /^https?:\/\//.test(first)
        ? { url: first, assetPolicy: policy, manual: sector ? { industryHint: sector } : undefined }
        : { kind: "manual", name: first, assetPolicy: policy, manual: { name: first, industryHint: sector || undefined } };
    });
  const res = await createBatch(str(form, "name") || `Batch ${new Date().toLocaleDateString("it-IT")}`, inputs, { mode, priority: num(str(form, "priority")) ?? 5 });
  redirect(`/dashboard/batch?created=${res.created}&dup=${res.duplicates}&invalid=${res.invalid.length}`);
}

export async function batchControl(form: FormData) {
  await requireOperator();
  const op = str(form, "op");
  const bid = str(form, "batchId");
  if (op === "pause" || op === "active" || op === "cancelled") await setBatchStatus(bid, op === "pause" ? "paused" : op);
  if (op === "retry") await retryFailed(bid || undefined);
  if (op === "priority") await setBatchPriority(bid, num(str(form, "priority")) ?? 5);
  if (op === "work") {
    const r = await processQueue({ maxJobs: Math.min(30, num(str(form, "max")) ?? 10) });
    redirect(`/dashboard/batch?worked=${encodeURIComponent(JSON.stringify(r))}`);
  }
  if (op === "globalPause") await setSetting("queue_paused", true);
  if (op === "globalResume") await setSetting("queue_paused", false);
  redirect("/dashboard/batch");
}

export async function regenerateSelected(form: FormData) {
  await requireOperator();
  const ids = form.getAll("ids").map(String).slice(0, 500);
  const n = ids.length ? await regenerate(ids, (str(form, "mode") || "express") as Mode, str(form, "archetype") || undefined) : 0;
  redirect(`/dashboard/projects?queued=${n}`);
}

/* ------------------------------------------------------------ leads */

export async function importLeadsAction(form: FormData) {
  await requireOperator();
  let profiles: RadarProfile[] = [];
  const f = form.get("csv");
  if (f instanceof File && f.size) {
    if (f.size > 5_000_000) throw new Error("CSV troppo grande (max 5 MB)");
    profiles = profilesFromCsv(await f.text());
  } else if (form.get("fromDb") === "on") {
    if (!process.env.RADAR_DB_PATH) throw new Error("RADAR_DB_PATH non configurato");
    profiles = profilesFromRadarDb(process.env.RADAR_DB_PATH);
  }
  const res = await importLeads(profiles);
  redirect(`/dashboard/leads?created=${res.created}&updated=${res.updated}`);
}

export async function leadsAction(form: FormData) {
  await requireOperator();
  const r = repo();
  const ids = form.getAll("ids").map(String).slice(0, 1000);
  const op = str(form, "op");
  if (op === "status") {
    const status = str(form, "status");
    for (const lid of ids) await r.update("leads", { id: lid, tenant_id: TENANT() }, { status });
    await audit("leads.status", ids.join(",").slice(0, 500), status);
    redirect("/dashboard/leads");
  }
  if (op === "generate") {
    const inputs = [];
    for (const lid of ids) {
      const l = await r.get("leads", { id: lid, tenant_id: TENANT() });
      if (!l || l.status === "non contattare") continue;
      inputs.push(toSourceInput((l.data as { profile: RadarProfile }).profile));
    }
    const res = await createBatch(`Lead ${new Date().toLocaleDateString("it-IT")}`, inputs, { mode: (str(form, "mode") || "express") as Mode });
    for (const lid of ids) await r.update("leads", { id: lid, tenant_id: TENANT(), status: "nuovo" }, { status: "anteprima in coda" });
    redirect(`/dashboard/batch?created=${res.created}&dup=${res.duplicates}&invalid=${res.invalid.length}`);
  }
  redirect("/dashboard/leads");
}

/* ------------------------------------------------------------ settings */

export async function migrateAssetsAction() {
  await requireOperator();
  const res = await migrateLegacyAssets(100);
  await audit("assets.migrate", null, res);
  redirect(`/dashboard/settings?migrated=${res.moved}`);
}

export async function logoutEverywhereAction() {
  await requireOperator();
  await bumpSessionEpoch();
  await audit("auth.logout-all", null, "");
  redirect("/login");
}

export async function settingsAction(form: FormData) {
  await requireOperator();
  const section = str(form, "section");
  if (section === "sender") {
    const email = str(form, "email");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Email mittente non valida");
    await setSetting("sender", { name: str(form, "name"), company: str(form, "company"), email, phone: str(form, "phone") || undefined, website: str(form, "website") || undefined, vat: str(form, "vat") || undefined });
  }
  if (section === "prices") {
    const items = str(form, "prices")
      .split(/\r?\n/)
      .map((l) => l.split("|").map((x) => x.trim()))
      .filter((p) => p[0] && p[1])
      .map(([label, price, includes], n) => ({ id: `voce-${n + 1}`, label, price: Number(price.replace(",", ".")), currency: "EUR", includes: includes ? includes.split(";").map((x) => x.trim()).filter(Boolean) : [] }))
      .filter((i) => Number.isFinite(i.price) && i.price >= 0);
    await setSetting("price_list", items);
  }
  if (section === "limits") {
    const budget = num(str(form, "budget")) ?? 0;
    await setSetting("ai_daily_budget_eur", Math.max(0, budget));
    await setSetting("qa_threshold", Math.min(100, Math.max(0, num(str(form, "qa")) ?? 80)));
    await setSetting("max_generations_per_day", Math.max(0, Math.floor(num(str(form, "cap")) ?? 200)));
    await setSetting("worker_concurrency", Math.min(8, Math.max(1, Math.floor(num(str(form, "concurrency")) ?? 2))));
  }
  if (section === "weights") {
    let w: unknown;
    try {
      w = JSON.parse(str(form, "weights") || "{}");
    } catch {
      throw new Error("Pesi non validi: usare JSON, es. {\"noEcommerce\": 30}");
    }
    const clean = Object.fromEntries(Object.entries(w as object).filter(([, v]) => typeof v === "number" && Number.isFinite(v)));
    await setSetting("lead_weights", clean);
  }
  redirect("/dashboard/settings?saved=1");
}

/* ------------------------------------------------------------ Shopify production (human approval) */

export async function productionApprovalAction(form: FormData) {
  const user = await requireOperator();
  const { recordProductionApproval } = await import("@/lib/shopify/deploy");
  const pid = str(form, "projectId");
  const spec = await latestSpec(pid);
  if (!spec) throw new Error("Progetto non generato");
  await recordProductionApproval(pid, { store: str(form, "store").toLowerCase(), specVersion: spec.version, note: str(form, "note"), checks: form.getAll("checks").map(String), by: user });
  redirect(`/dashboard/projects/${pid}?approved=${Date.now()}#production`);
}

export async function installLinkAction(form: FormData) {
  await requireOperator();
  const pid = str(form, "projectId");
  const { createInstallLink } = await import("@/lib/shopify/install-link");
  const spec = await latestSpec(pid);
  const project = await repo().get("projects", { id: pid, tenant_id: TENANT() });
  const approval = (project?.data as { productionApproval?: { specVersion: number; store: string } } | undefined)?.productionApproval;
  if (!spec || !approval || approval.specVersion !== spec.version) throw new Error("Serve l’approvazione per la produzione della versione attuale");
  await createInstallLink(pid, spec.version, approval.store);
  redirect(`/dashboard/projects/${pid}?link=${Date.now()}#production`);
}
