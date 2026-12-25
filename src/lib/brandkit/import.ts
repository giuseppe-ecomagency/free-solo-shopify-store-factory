/**
 * Design Engine → Store Factory: import of a `freesolo.brand_kit.v1` envelope
 * (written by `fsde export store-factory <slug>`, see the Design Engine's scripts/exchange.mjs).
 *
 * The kit carries a brand identity that was decided upstream: palette (in token order), font families,
 * tone of voice, a reference to the logo and the project's provenance. It never carries products,
 * prices or reviews. This module validates the envelope and turns it into a SourceInput that keeps
 * the brand's decisions intact:
 *  - palette roles (ground / ink / action / accent) instead of a flat list of colors;
 *  - heading/body font roles, resolved later against the Shopify font library with explicit substitutions;
 *  - tone-of-voice guidelines kept as guidelines: internal direction is never published as brand copy;
 *  - provenance: external_ref, slug, demo flag and a content fingerprint for idempotent re-imports.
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
  fonts: { role: "heading" | "body"; requested: string; resolved: string; match: FontResolution["match"] }[];
  toneOfVoice: boolean;
  personality: string[];
  logoFile?: string;
  website?: string;
}

export type BrandKitResult =
  | { ok: true; input: SourceInput; kit: BrandKitRef; summary: BrandKitSummary; warnings: string[] }
  | { ok: false; errors: string[]; warnings: string[] };

function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v ?? null);
}

export function brandKitFingerprint(data: unknown): string {
  return createHash("sha256").update(canonical(data)).digest("hex");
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

  // the contract carries identity only: anything commercial is dropped, loudly
  const rawManual = ((e.data as Record<string, unknown>).sourceInput as Record<string, unknown>).manual as Record<string, unknown>;
  for (const k of ["products", "reviews"]) {
    if (rawManual[k] != null) warnings.push(`Il kit contiene "${k}", che il contratto non prevede: ignorato. Prodotti, prezzi e recensioni arrivano solo dal catalogo del cliente.`);
  }
  if (d.fonte !== "design-engine") warnings.push(`Origine del kit "${cleanText(d.fonte, 60)}" diversa da design-engine: verificare da dove arriva il file.`);
  const text = JSON.stringify({ ...d, sourceInput: { ...si, url: undefined, manual: { ...m, socials: undefined } } });
  if (EMAIL_RE.test(text) || PHONE_RE.test(text.replace(/#[0-9a-fA-F]{6}/g, ""))) warnings.push("Il kit contiene un indirizzo email o un numero di telefono: il contratto non prevede dati personali; verificarli prima di usarli.");

  const colors = [...new Set(m.colors.map((c) => c.toLowerCase()))];
  const roles = inferPaletteRoles(colors);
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
  for (const f of fonts) {
    if (f.match === "substitute") warnings.push(`Font ${f.role === "heading" ? "dei titoli" : "del testo"} "${f.requested}" non presente nella libreria font di Shopify: sostituito con ${f.resolved}, il più vicino disponibile. Per il font originale: caricarlo nel tema come font personalizzato (verificare la licenza).`);
    if (f.match === "guess") warnings.push(`Font ${f.role === "heading" ? "dei titoli" : "del testo"} "${f.requested}" non riconosciuto: usato ${f.resolved} come sostituto provvisorio, da verificare con il brand.`);
  }
  if (!fontNames.length) warnings.push("Il kit non indica font: tipografia dallo stile creativo.");

  const notes = cleanBlock(m.notes, 3000);
  const tone = cleanBlock(d.brand?.tone_of_voice ?? noteBlock(notes, /^Tone of voice:\s*/i), 3000);
  const personalityBlock = noteBlock(notes, /^Personalit[àa]:\s*/i);
  const personality = personalityKeywords(personalityBlock);
  const guidelines = notes;
  if ([tone, guidelines].some((t) => t && detectInjection(t))) warnings.push("Possibile prompt injection nelle linee guida del kit: il testo resta un dato e non viene passato come istruzione.");
  if (!tone) warnings.push("Tone of voice non presente nel kit: tono dedotto dal settore.");

  const logoFile = d.brand?.logo_file ? cleanText(d.brand.logo_file, 300) : undefined;
  warnings.push(logoFile ? `Il kit indica il logo (${logoFile}) ma non lo contiene: caricarlo insieme al kit, altrimenti l'anteprima usa il nome del brand in forma tipografica.` : "Il kit non indica un logo: l'anteprima usa il nome del brand in forma tipografica.");
  const demo = d.dimostrativo === true;
  if (demo) warnings.push("Brand dimostrativo con dati fittizi: non è un'attività reale.");

  const fingerprint = brandKitFingerprint(e.data);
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
    summary: { name, slug: d.slug, externalRef: d.external_ref, demo, fingerprint, colors, roles, fonts, toneOfVoice: !!tone, personality, logoFile, website },
  };
}
