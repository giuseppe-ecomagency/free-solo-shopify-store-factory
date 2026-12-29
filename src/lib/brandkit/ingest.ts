/**
 * Brand kit → project. Idempotent on the kit's `external_ref`: the same kit never creates a second
 * project, an unchanged kit changes nothing, a changed kit updates the stored input (the operator
 * regenerates to get a new Brand DNA and spec version). Nothing is published and nothing is sent.
 */
import sharp from "sharp";
import { putAsset } from "../assets/store";
import { TENANT, audit, nowIso, repo } from "../db";
import type { SourceInput, UploadedImage } from "../input/types";
import { createProject, generate, type Mode } from "../pipeline";
import { parseBrandKit, type BrandKitSummary } from "./import";

export class BrandKitError extends Error {
  constructor(public errors: string[], public warnings: string[] = []) {
    super(`Brand kit rifiutato: ${errors.join("; ")}`.slice(0, 900));
    this.name = "BrandKitError";
  }
}

export interface BrandKitLogo {
  name: string;
  mime: string;
  bytes: Buffer;
  /** the operator declares the right to use the logo in the demo (the kit says the logo belongs to the client) */
  rightsDeclared: boolean;
}

export interface BrandKitImportResult {
  projectId: string;
  status: "created" | "updated" | "unchanged";
  generated: boolean;
  summary: BrandKitSummary;
  warnings: string[];
}

const LOGO_MIME = /^image\/(png|jpe?g|webp|svg\+xml)$/;
export const LOGO_MAX_BYTES = 1_500_000;

/** Logo as a data URL the pipeline accepts. SVG is rasterised (no script, no external reference survives). */
export async function logoToUpload(logo: BrandKitLogo): Promise<UploadedImage> {
  if (!LOGO_MIME.test(logo.mime)) throw new BrandKitError([`formato del logo non ammesso (${logo.mime || "sconosciuto"}): usare SVG, PNG, JPG o WebP`]);
  if (logo.bytes.length > LOGO_MAX_BYTES) throw new BrandKitError([`logo troppo grande (max ${LOGO_MAX_BYTES / 1000} kB)`]);
  let bytes = logo.bytes;
  let mime = logo.mime;
  if (mime === "image/svg+xml") {
    try {
      bytes = await sharp(logo.bytes, { density: 300 }).resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: false }).png().toBuffer();
      mime = "image/png";
    } catch {
      throw new BrandKitError(["logo SVG non leggibile"]);
    }
  }
  return { id: crypto.randomUUID(), name: logo.name.slice(0, 200), kind: "logo", rightsDeclared: logo.rightsDeclared, dataUrl: `data:${mime};base64,${bytes.toString("base64")}` };
}

export const brandKitLeadRef = (externalRef: string) => `brandkit:${externalRef}`.slice(0, 200);

/**
 * opts.logo: a logo file uploaded by the operator (wins over the kit's own logo).
 * opts.logoRightsDeclared: the operator declares the right to use the logo the kit contains; without it the
 * kit's logo is not imported (the kit records rights upstream, the declaration stays a human act here).
 */
export async function importBrandKit(raw: unknown, opts: { mode?: Mode; logo?: BrandKitLogo; logoRightsDeclared?: boolean; readWebsite?: boolean; generate?: boolean } = {}): Promise<BrandKitImportResult> {
  const parsed = parseBrandKit(raw);
  if (!parsed.ok) throw new BrandKitError(parsed.errors, parsed.warnings);
  const { kit, summary } = parsed;
  const warnings = [...parsed.warnings];
  let logoSource = opts.logo;
  if (!logoSource && parsed.logo) {
    const i = warnings.findIndex((w) => w.startsWith("Il kit contiene il logo"));
    if (opts.logoRightsDeclared) {
      logoSource = { name: parsed.logo.name, mime: parsed.logo.mime, bytes: parsed.logo.bytes, rightsDeclared: true };
      if (i >= 0) warnings.splice(i, 1);
    } else if (i >= 0) warnings[i] = `Il kit contiene il logo (${parsed.logo.sourcePath}) ma non è stato importato: manca la dichiarazione dei diritti dell'operatore. L'anteprima usa il nome del brand in forma tipografica.`;
  }
  const input: SourceInput = { ...parsed.input };
  // Public pages of the brand's own site (catalogue, texts) on top of the kit: only for real businesses.
  if (opts.readWebsite && input.url && !kit.demo) input.kind = "website";
  else if (opts.readWebsite && input.url && kit.demo) warnings.push("Brand dimostrativo: il sito indicato nel kit non viene letto.");
  const logo = logoSource ? await logoToUpload(logoSource) : undefined;
  if (logo) {
    input.images = [logo];
    const i = warnings.findIndex((w) => w.startsWith("Il kit indica il logo") || w.startsWith("Il kit non indica un logo") || w.startsWith("Il kit contiene il logo"));
    if (i >= 0) warnings.splice(i, 1);
    if (!logo.rightsDeclared) warnings.push("Logo caricato senza dichiarazione dei diritti: resta marcato \"da autorizzare\" e blocca l'invio al cliente.");
  }
  const mode = opts.mode ?? "express";
  const r = repo();
  const leadRef = brandKitLeadRef(kit.externalRef);
  const existing = await r.get("projects", { tenant_id: TENANT(), lead_ref: leadRef });
  let projectId: string;
  let status: BrandKitImportResult["status"];
  if (existing) {
    projectId = existing.id as string;
    const stored = (existing.data as { input?: SourceInput }).input;
    // a kit logo already stored with the same kit content is not a change; an uploaded file always is
    const kitLogoStored = !opts.logo && !!logo && !!stored?.images?.some((i) => i.kind === "logo") && stored?.brandKit?.logoSha256 === kit.logoSha256;
    const same = stored?.brandKit?.fingerprint === kit.fingerprint && (!logo || kitLogoStored) && (stored?.kind ?? "manual") === input.kind;
    if (same) status = "unchanged";
    else {
      let images = stored?.images ?? [];
      if (logo) {
        const m = logo.dataUrl.match(/^data:(image\/[a-z+]+);base64,/)!;
        const a = await putAsset({ bytes: Buffer.from(logo.dataUrl.slice(m[0].length), "base64"), kind: "logo", projectId, name: logo.name, license: logo.rightsDeclared ? "operator-uploaded" : "brand-owned-pending" });
        images = [...images.filter((i) => i.kind !== "logo"), { ...logo, id: a.id, dataUrl: `asset:${a.id}` }];
      }
      await r.update("projects", { id: projectId }, { name: summary.name, source_kind: input.kind, source_url: input.url ?? null, updated_at: nowIso(), data: { ...(existing.data as object), input: { ...input, images } } });
      status = "updated";
    }
  } else {
    projectId = await createProject(input, { mode, leadRef });
    status = "created";
  }
  await audit("brandkit.import", projectId, { status, slug: kit.slug, externalRef: kit.externalRef, fingerprint: kit.fingerprint.slice(0, 16), demo: kit.demo });
  let generated = false;
  if (opts.generate !== false && status !== "unchanged") {
    await generate(projectId, mode);
    generated = true;
  }
  return { projectId, status, generated, summary, warnings };
}
