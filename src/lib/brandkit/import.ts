/**
 * Design Engine → Store Factory: import of a `freesolo.brand_kit.v1` envelope
 * (written by `fsde export store-factory <slug>`, see the Design Engine's scripts/exchange.mjs).
 *
 * The kit carries a brand identity that was decided upstream: palette (in token order), font families,
 * tone of voice, a reference to the logo and the project's provenance. It never carries products,
 * prices or reviews. Optional fields of newer kits (additive, same schema id): `color_roles` (roles named
 * by the Design Engine tokens), `fonts` (role, weights, licence), `logo` (inline, with sha256; only when its
 * rights are recorded upstream) and `fingerprint` (sha256 of the canonical `data` without itself).
 * This module validates the envelope and turns it into a SourceInput that keeps the brand's decisions intact:
 *  - palette roles (ground / ink / action / accent): the kit's `color_roles` win, inference fills the gaps;
 *  - heading/body font roles, resolved later against the Shopify font library with explicit substitutions
 *    (the substitution notice quotes the licence of the original family when the kit states it);
 *  - tone-of-voice guidelines kept as guidelines: internal direction is never published as brand copy;
 *  - provenance: external_ref, slug, demo flag and a content fingerprint for idempotent re-imports; a kit
 *    whose declared fingerprint does not match its content is refused.
 * Pure: no database, no network.
 */
import { createHash } from "node:crypto";
import { z } from "zod";
import { Locale } from "../schema/store";
import { inferPaletteRoles, type PaletteRoles } from "../brand/roles";
import { resolveBrandFont, type FontResolution } from "../creative/archetypes";
import { cleanText, detectInjection, safeHttpUrl } from "../security/sanitize";
import type { SourceInput } from "../input/types";

export const BRAND_KIT_SCHEMA = "freesolo.brand_kit.v1";
export const BRAND_KIT_MAX_BYTES = 200_000;

const HEX = /^#[0-9a-fA-F]{6}$/;
const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.]+/;
const PHONE_RE = /(?:\+?\d[\s.-]?){8,}/;

const KitManual = z.object({
  name: z.string().min(1).max(120),
  industryHint: z.string().max(60).optional(),
  colors: z.array(z.string().regex(HEX)).min(1).max(8),
  fonts: z.array(z.string().min(1).max(60)).max(4).optional(),
  city: z.string().max(80).optional(),
  country: z.string().length(2).optional(),
  socials: z.array(z.string().url()).max(10).optional(),
  notes: z.string().max(3000).optional(),
});
const KitSourceInput = z.object({
  kind: z.literal("manual"),
  name: z.string().min(1).max(120),
  url: z.string().url().optional(),
  manual: KitManual,
  locale: Locale.optional(),
  assetPolicy: z.string().optional(),
  radarRef: z.string().max(200).optional(),
});
const ColorRoleName = z.enum(["ground", "surface", "ink", "muted", "action", "accent"]);
const KitColorRoles = z.object(Object.fromEntries(ColorRoleName.options.map((r) => [r, z.string().regex(HEX).optional()])) as Record<z.infer<typeof ColorRoleName>, z.ZodOptional<z.ZodString>>);
const KitFont = z.object({
  family: z.string().min(1).max(60),
  role: z.enum(["display", "body", "mono"]).optional(),
  roles: z.array(z.enum(["display", "body", "mono"])).max(3).optional(),
  weights: z.array(z.number().int().min(1).max(1000)).max(20).optional(),
  variable: z.boolean().optional(),
  license: z.string().max(300).nullable().optional(),
  commercial_use: z.boolean().nullable().optional(),
  source: z.string().max(200).nullable().optional(),
  source_url: z.string().max(500).nullable().optional(),
  self_hosted: z.boolean().optional(),
});
const KitLogo = z
  .object({
    source_path: z.string().min(1).max(300),
    mime: z.enum(["image/svg+xml", "image/png", "image/jpeg", "image/webp"]),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    svg: z.string().max(BRAND_KIT_MAX_BYTES).optional(),
    data_uri: z.string().max(BRAND_KIT_MAX_BYTES).optional(),
    license: z.string().max(300).optional(),
  })
  .refine((l) => (l.mime === "image/svg+xml" ? !!l.svg && !l.data_uri : !!l.data_uri && !l.svg), { message: "logo: SVG in svg, raster in data_uri" });
const KitData = z.object({
  fonte: z.string().max(60),
  external_ref: z.string().min(1).max(200),
  slug: z.string().regex(/^[a-z0-9][a-z0-9-]{0,80}$/),
  dimostrativo: z.boolean().optional(),
  sourceInput: KitSourceInput,
  brand: z
    .object({
      tokens_file: z.string().max(300).nullable().optional(),
      colori_totali: z.number().int().nonnegative().optional(),
      logo_file: z.string().max(300).nullable().optional(),
      tone_of_voice: z.string().max(6000).nullable().optional(),
    })
    .optional(),
  licenze: z.string().max(600).optional(),
  // optional fields of newer kits (additive to v1)
  color_roles: KitColorRoles.optional(),
  fonts: z.array(KitFont).max(12).optional(),
  logo: KitLogo.optional(),
  warnings: z.array(z.string().max(400)).max(20).optional(),
  fingerprint: z.string().regex(/^[0-9a-f]{64}$/).optional(),
});

/** Provenance and guidelines of an imported kit, stored with the project input. */
export const BrandKitRef = z.object({
  schema: z.literal(BRAND_KIT_SCHEMA),
  envelopeId: z.string().max(80).optional(),
  createdAt: z.string().max(40).optional(),
  externalRef: z.string().max(200),
  slug: z.string().max(81),
  demo: z.boolean(),
  /** sha256 of the canonical `data` object: same kit content = same fingerprint, whatever the envelope id */
  fingerprint: z.string().regex(/^[0-9a-f]{64}$/),
  /** tone of voice as written by the Design Engine (direction for writers, never shown to shoppers) */
  toneOfVoice: z.string().max(3000).optional(),
  /** personality / audience notes of the kit: used to classify the brand, never quoted as brand copy */
  guidelines: z.string().max(3000).optional(),
  /** short personality keywords the kit states explicitly */
  personality: z.array(z.string().max(40)).max(6).optional(),
  logoFile: z.string().max(300).optional(),
  /** sha256 of the logo the kit contains (its rights are recorded in the Design Engine project) */
  logoSha256: z.string().regex(/^[0-9a-f]{64}$/).optional(),
  /** the kit declared its fingerprint and it matched the recomputation */
  fingerprintVerified: z.boolean().optional(),
  /** palette roles stated by the kit's color_roles (the others are inferred) */
  rolesFromKit: z.array(z.enum(["background", "surface", "text", "muted", "primary", "accent"])).max(6).optional(),
  tokensFile: z.string().max(300).optional(),
  colorsTotal: z.number().int().nonnegative().optional(),
  licenseNote: z.string().max(600).optional(),
  importedAt: z.string().max(40),
});
export type BrandKitRef = z.infer<typeof BrandKitRef>;

export interface BrandKitSummary {
  name: string;
  slug: string;
  externalRef: string;
  demo: boolean;
  fingerprint: string;
  colors: string[];
  roles: PaletteRoles;
  /** where each palette role comes from: the kit's color_roles or inference */
  roleSource: Partial<Record<keyof PaletteRoles, "kit" | "inferred">>;
  fonts: { role: "heading" | "body"; requested: string; resolved: string; match: FontResolution["match"]; license?: string }[];
  toneOfVoice: boolean;
  personality: string[];
  logoFile?: string;
  /** the kit contains the logo itself (imported only with the operator's rights declaration) */
  logoInKit: boolean;
  website?: string;
}

/** Logo carried by the kit, decoded and checked against its sha256. */
export interface BrandKitLogoData {
  name: string;
  mime: string;
  bytes: Buffer;
  sha256: string;
  sourcePath: string;
  license?: string;
}

export type BrandKitResult =
  | { ok: true; input: SourceInput; kit: BrandKitRef; summary: BrandKitSummary; warnings: string[]; logo?: BrandKitLogoData }
  | { ok: false; errors: string[]; warnings: string[] };

function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v ?? null);
}

/**
 * sha256 of the canonical kit content: `data` without its own `fingerprint` key (the envelope id and
 * created_at are outside `data`). Same algorithm as the Design Engine (`kitFingerprint` in scripts/exchange.mjs);
 * for kits without a declared fingerprint it is the hash of the whole `data`, as before.
 */
export function brandKitFingerprint(data: unknown): string {
  let content = data;
  if (data && typeof data === "object" && !Array.isArray(data) && "fingerprint" in data) {
    const rest: Record<string, unknown> = { ...(data as Record<string, unknown>) };
    delete rest.fingerprint;
    content = rest;
  }
  return createHash("sha256").update(canonical(content)).digest("hex");
}

/** Kit role names → Store Factory palette roles. */
const KIT_ROLE: Record<z.infer<typeof ColorRoleName>, keyof PaletteRoles> = { ground: "background", surface: "surface", ink: "text", muted: "muted", action: "primary", accent: "accent" };

/**
 * Palette roles: the kit's `color_roles` win, inference fills the roles the kit does not name.
 * An action color equal to the ink is the kit saying "monochrome buttons": no action role, and none inferred.
 */
export function mergePaletteRoles(colors: string[], kitRoles: Partial<Record<z.infer<typeof ColorRoleName>, string>> | undefined) {
  const inferred = inferPaletteRoles(colors);
  const source: BrandKitSummary["roleSource"] = {};
  const roles: PaletteRoles = {};
  const stated: PaletteRoles = {};
  for (const [k, v] of Object.entries(kitRoles ?? {}) as [keyof typeof KIT_ROLE, string | undefined][]) if (v && KIT_ROLE[k]) stated[KIT_ROLE[k]] = v.toLowerCase();
  const monochrome = !!stated.primary && stated.primary === stated.text;
  if (monochrome) delete stated.primary;
  for (const r of ["background", "surface", "text", "muted", "primary", "accent"] as (keyof PaletteRoles)[]) {
    if (stated[r]) {
      roles[r] = stated[r];
      source[r] = "kit";
    } else if (inferred[r] && !(r === "primary" && monochrome)) {
      roles[r] = inferred[r];
      source[r] = "inferred";
    }
  }
  // an inferred role must not duplicate a role the kit stated
  for (const r of Object.keys(roles) as (keyof PaletteRoles)[]) {
    if (source[r] === "inferred" && (Object.keys(roles) as (keyof PaletteRoles)[]).some((o) => o !== r && source[o] === "kit" && roles[o] === roles[r])) {
      delete roles[r];
      delete source[r];
    }
  }
  if (roles.accent && roles.accent === roles.primary) {
    delete roles.accent;
    delete source.accent;
  }
  return { roles, source, monochrome };
}

/** Decodes the kit's logo and checks it against its declared sha256. */
function decodeKitLogo(l: z.infer<typeof KitLogo>): { logo?: BrandKitLogoData; error?: string } {
  let bytes: Buffer;
  if (l.mime === "image/svg+xml") bytes = Buffer.from(l.svg!, "utf8");
  else {
    const m = l.data_uri!.match(/^data:(image\/[a-z+]+);base64,([A-Za-z0-9+/=]+)$/);
    if (!m || m[1] !== l.mime) return { error: "logo del kit non valido: data_uri non è un'immagine base64 del tipo dichiarato" };
    bytes = Buffer.from(m[2], "base64");
  }
  const sha = createHash("sha256").update(bytes).digest("hex");
  if (sha !== l.sha256) return { error: "logo del kit alterato: lo sha256 dichiarato non corrisponde al contenuto" };
  const name = cleanText(l.source_path.split("/").pop() || "logo", 200) || "logo";
  return { logo: { name, mime: l.mime, bytes, sha256: sha, sourcePath: cleanText(l.source_path, 300), ...(l.license ? { license: cleanText(l.license, 300) } : {}) } };
}

/** Multi-line text of the kit: tags and control characters removed, line structure kept. */
function cleanBlock(s: string | null | undefined, max: number): string | undefined {
  if (!s) return undefined;
  const out = s.split(/\r?\n/).map((l) => cleanText(l, 600)).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return out ? out.slice(0, max) : undefined;
}

/** "Label: body" blocks of the kit notes (Tone of voice / Personalità / Pubblico), as the exporter writes them. */
function noteBlock(notes: string | undefined, label: RegExp): string | undefined {
  if (!notes) return undefined;
  return notes.split(/\n\n(?=[A-ZÀ-Ú][^\n:]{2,30}:)/).map((b) => b.trim()).find((b) => label.test(b))?.replace(label, "").trim();
}

/** Personality traits the kit marks in bold at the start of a bullet ("- **Pratica**: …", "- **Preciso, non freddo**"). */
export function personalityKeywords(block: string | undefined): string[] {
  if (!block) return [];
  const out: string[] = [];
  for (const m of block.matchAll(/^\s*[-*]\s*\*\*([^*\n]{2,60})\*\*/gm)) {
    for (const part of m[1].split(/[,/]| e /)) {
      const w = cleanText(part, 40).toLowerCase().replace(/[.:;]+$/, "");
      // one word only: longer bold labels in a kit are headings ("Fatti dal brief"), not traits
      if (w.length >= 3 && !/\s/.test(w) && !out.includes(w)) out.push(w);
    }
  }
  return out.slice(0, 6);
}

const issue = (e: z.ZodError, prefix: string) => e.issues.slice(0, 12).map((i) => `${prefix}${i.path.length ? "." + i.path.join(".") : ""}: ${i.message}`);

/**
 * Validates a brand kit (object or JSON text) and maps it to a SourceInput.
 * Never throws: every problem is an error (import refused) or a warning (import possible, operator informed).
 */
export function parseBrandKit(raw: unknown, opts: { now?: string } = {}): BrandKitResult {
  const warnings: string[] = [];
  let env: unknown = raw;
  if (typeof raw === "string") {
    if (Buffer.byteLength(raw) > BRAND_KIT_MAX_BYTES) return { ok: false, errors: [`brand kit troppo grande (max ${BRAND_KIT_MAX_BYTES / 1000} kB)`], warnings };
    try {
      env = JSON.parse(raw);
    } catch (e) {
      return { ok: false, errors: [`JSON non valido: ${(e as Error).message.slice(0, 120)}`], warnings };
    }
  }
  if (!env || typeof env !== "object" || Array.isArray(env)) return { ok: false, errors: ["brand kit non valido: atteso un oggetto JSON (la busta scritta da `fsde export store-factory`)"], warnings };
  const e = env as Record<string, unknown>;
  const errors: string[] = [];
  if (e.schema !== BRAND_KIT_SCHEMA) errors.push(`schema "${String(e.schema ?? "assente").slice(0, 60)}" non supportato (atteso ${BRAND_KIT_SCHEMA})`);
  if (e.type != null && e.type !== "brand.kit") errors.push(`tipo "${String(e.type).slice(0, 60)}" non supportato (atteso brand.kit)`);
  if (!e.data || typeof e.data !== "object") return { ok: false, errors: [...errors, "data mancante"], warnings };
  const parsed = KitData.safeParse(e.data);
  if (!parsed.success) return { ok: false, errors: [...errors, ...issue(parsed.error, "data")], warnings };
  if (errors.length) return { ok: false, errors, warnings };
  const d = parsed.data;
  const si = d.sourceInput;
  const m = si.manual;
  const fingerprint = brandKitFingerprint(e.data);
  if (d.fingerprint && d.fingerprint !== fingerprint)
    return { ok: false, errors: [`impronta del kit non valida: il contenuto non corrisponde a data.fingerprint (${d.fingerprint.slice(0, 12)}… dichiarata, ${fingerprint.slice(0, 12)}… ricalcolata). Il file è stato modificato dopo l'esportazione o è danneggiato: riesportarlo con fsde export store-factory.`], warnings };
  let kitLogo: BrandKitLogoData | undefined;
  if (d.logo) {
    const r = decodeKitLogo(d.logo);
    if (r.error) return { ok: false, errors: [r.error], warnings };
    kitLogo = r.logo;
  }

  // the contract carries identity only: anything commercial is dropped, loudly
  const rawManual = ((e.data as Record<string, unknown>).sourceInput as Record<string, unknown>).manual as Record<string, unknown>;
  for (const k of ["products", "reviews"]) {
    if (rawManual[k] != null) warnings.push(`Il kit contiene "${k}", che il contratto non prevede: ignorato. Prodotti, prezzi e recensioni arrivano solo dal catalogo del cliente.`);
  }
  if (d.fonte !== "design-engine") warnings.push(`Origine del kit "${cleanText(d.fonte, 60)}" diversa da design-engine: verificare da dove arriva il file.`);
  // personal-data scan over the texts of the kit: hashes, the logo's own bytes and font file paths are not text
  const text = JSON.stringify({ ...d, fingerprint: undefined, logo: d.logo ? { ...d.logo, svg: undefined, data_uri: undefined, sha256: undefined } : undefined, fonts: d.fonts?.map((f) => ({ ...f, files: undefined })), sourceInput: { ...si, url: undefined, manual: { ...m, socials: undefined } } });
  if (EMAIL_RE.test(text) || PHONE_RE.test(text.replace(/#[0-9a-fA-F]{6}/g, ""))) warnings.push("Il kit contiene un indirizzo email o un numero di telefono: il contratto non prevede dati personali; verificarli prima di usarli.");

  const colors = [...new Set(m.colors.map((c) => c.toLowerCase()))];
  const { roles, source: roleSource } = mergePaletteRoles(colors, d.color_roles);
  const rolesFromKit = (Object.keys(roleSource) as (keyof PaletteRoles)[]).filter((r) => roleSource[r] === "kit");
  if (!roles.background) warnings.push("Nessun colore del kit può fare da fondo (molto chiaro o molto scuro): il fondo viene dallo stile creativo.");
  if (!roles.primary) warnings.push("Il kit non ha un colore d'azione distinto dall'inchiostro: pulsanti monocromatici, coerenti con una palette neutra.");

  const fontNames = (m.fonts ?? []).map((f) => cleanText(f, 60)).filter(Boolean);
  const resolved = fontNames.map((f) => resolveBrandFont(f)).filter((r): r is FontResolution => !!r);
  const heading = resolved[0];
  // body: the second family when it can set running text, otherwise the first (single-family systems)
  const textCapable = (r: FontResolution | undefined) => !!r && r.font.category !== "mono" && r.font.category !== "condensed" && r.font.weights.includes(400) && r.font.weights.some((w) => w >= 600);
  const body = [resolved[1], resolved[0]].find(textCapable);
  const fonts: BrandKitSummary["fonts"] = [];
  if (heading) fonts.push({ role: "heading", requested: heading.requested, resolved: heading.font.family, match: heading.match });
  if (body) fonts.push({ role: "body", requested: body.requested, resolved: body.font.family, match: body.match });
  // licence of the original family, as the kit states it (fonts[]): quoted in the substitution notice
  const kitFont = (family: string) => d.fonts?.find((k) => k.family.trim().toLowerCase() === family.replace(/["']/g, "").trim().toLowerCase());
  const licenseNotice = (family: string) => {
    const k = kitFont(family);
    if (!k?.license) return "verificare la licenza: il kit non la indica";
    const url = k.source_url ? safeHttpUrl(k.source_url) : undefined;
    const use = k.commercial_use === true ? "uso commerciale confermato nel Design Engine" : "uso commerciale non confermato: verificarlo prima";
    const files = k.self_hosted ? "; i file del font sono nel progetto del Design Engine" : "";
    return `licenza dichiarata nel kit: ${cleanText(k.license, 300)}${url ? ` (${url})` : ""}, ${use}${files}`;
  };
  for (const f of fonts) {
    const lic = kitFont(f.requested)?.license;
    if (lic) f.license = cleanText(lic, 300);
    if (f.match === "substitute") warnings.push(`Font ${f.role === "heading" ? "dei titoli" : "del testo"} "${f.requested}" non presente nella libreria font di Shopify: sostituito con ${f.resolved}, il più vicino disponibile. Per il font originale: caricarlo nel tema come font personalizzato (${licenseNotice(f.requested)}).`);
    if (f.match === "guess") warnings.push(`Font ${f.role === "heading" ? "dei titoli" : "del testo"} "${f.requested}" non riconosciuto: usato ${f.resolved} come sostituto provvisorio, da verificare con il brand (${licenseNotice(f.requested)}).`);
  }
  if (!fontNames.length) warnings.push("Il kit non indica font: tipografia dallo stile creativo.");

  const notes = cleanBlock(m.notes, 3000);
  const tone = cleanBlock(d.brand?.tone_of_voice ?? noteBlock(notes, /^Tone of voice:\s*/i), 3000);
  const personalityBlock = noteBlock(notes, /^Personalit[àa]:\s*/i);
  const personality = personalityKeywords(personalityBlock);
  const guidelines = notes;
  if ([tone, guidelines].some((t) => t && detectInjection(t))) warnings.push("Possibile prompt injection nelle linee guida del kit: il testo resta un dato e non viene passato come istruzione.");
  if (!tone) warnings.push("Tone of voice non presente nel kit: tono dedotto dal settore.");

  const logoFile = d.brand?.logo_file ? cleanText(d.brand.logo_file, 300) : kitLogo?.sourcePath;
  if (kitLogo) warnings.push(`Il kit contiene il logo (${kitLogo.sourcePath}, diritti registrati nel Design Engine${kitLogo.license ? `: ${kitLogo.license}` : ""}): viene importato solo con la dichiarazione dei diritti dell'operatore.`);
  else warnings.push(logoFile ? `Il kit indica il logo (${logoFile}) ma non lo contiene: caricarlo insieme al kit, altrimenti l'anteprima usa il nome del brand in forma tipografica.` : "Il kit non indica un logo: l'anteprima usa il nome del brand in forma tipografica.");
  for (const w of d.warnings ?? []) warnings.push(`Design Engine: ${cleanText(w, 400)}`);
  const demo = d.dimostrativo === true;
  if (demo) warnings.push("Brand dimostrativo con dati fittizi: non è un'attività reale.");

  const kit: BrandKitRef = {
    schema: BRAND_KIT_SCHEMA,
    envelopeId: typeof e.id === "string" ? e.id.slice(0, 80) : undefined,
    createdAt: typeof e.created_at === "string" ? e.created_at.slice(0, 40) : undefined,
    externalRef: d.external_ref,
    slug: d.slug,
    demo,
    fingerprint,
    toneOfVoice: tone,
    guidelines,
    personality: personality.length ? personality : undefined,
    logoFile,
    ...(kitLogo ? { logoSha256: kitLogo.sha256 } : {}),
    ...(d.fingerprint ? { fingerprintVerified: true } : {}),
    ...(rolesFromKit.length ? { rolesFromKit } : {}),
    tokensFile: d.brand?.tokens_file ? cleanText(d.brand.tokens_file, 300) : undefined,
    colorsTotal: d.brand?.colori_totali,
    licenseNote: d.licenze ? cleanText(d.licenze, 600) : undefined,
    importedAt: opts.now ?? new Date().toISOString(),
  };
  const website = safeHttpUrl(si.url);
  const name = cleanText(m.name || si.name, 120);
  const input: SourceInput = {
    kind: "manual",
    name,
    ...(website ? { url: website } : {}),
    manual: {
      name,
      ...(m.industryHint ? { industryHint: cleanText(m.industryHint, 60) } : {}),
      colors,
      ...(fontNames.length ? { fonts: fontNames } : {}),
      ...(m.city ? { city: cleanText(m.city, 80) } : {}),
      ...(m.country ? { country: m.country.toUpperCase() } : {}),
      ...(m.socials?.length ? { socials: m.socials.map((s) => safeHttpUrl(s)).filter((s): s is string => !!s) } : {}),
      colorRoles: roles,
      ...(heading ? { fontRoles: { heading: heading.requested, ...(body ? { body: body.requested } : {}) } } : {}),
    },
    locale: si.locale ?? "it",
    assetPolicy: "placeholders-only", // a kit never grants rights on images
    ...(si.radarRef ? { radarRef: si.radarRef } : {}),
    brandKit: kit,
  };
  return {
    ok: true,
    input,
    kit,
    warnings,
    ...(kitLogo ? { logo: kitLogo } : {}),
    summary: { name, slug: d.slug, externalRef: d.external_ref, demo, fingerprint, colors, roles, roleSource, fonts, toneOfVoice: !!tone, personality, logoFile, logoInKit: !!kitLogo, website },
  };
}
