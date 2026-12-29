/**
 * Commercial QA: six separate dimensions, each with its own checks, score 0-100, status and issues.
 *
 *  1. functional  — links, navigation, cart demo, console errors, broken images, checkout disabled, noindex, performance
 *  2. visual      — contrast, overflow 390/1440, density, image resolution vs display size, radii/spacing, type scale, above the fold
 *  3. brand       — coherence with the Brand DNA + distinctness from the other previews
 *  4. copy        — shared copy linter (clichés, unsupported claims, repetition, placeholders) on every visible text slot
 *  5. commercial  — is it sellable: authorized images vs placeholders, documented products, verified prices, CTA, trust, disclaimers
 *  6. shopify     — theme compiles, required templates/sections, valid settings schema, Liquid twin for every preview section, size
 *
 * Pure functions (no I/O): runQa() feeds them with the static/brand/browser findings; the readiness gate
 * (readiness()) combines them with the human visual review. Automated aesthetic scores are INDICATORS,
 * never a guarantee of quality: the gate always requires a human visual review of the exact spec version.
 */
import type { BrandDNA, ImageAsset, StoreSpec } from "../schema/store";
import { copyScore, lintCopy, unsupportedClaims, type CopyIssue, type CopyItem } from "../copy/lint";
import { compileTheme, type ThemeFiles } from "../shopify/compile";
import { sectionDef } from "../shopify/sections";
import { SIMILARITY_LIMIT, coherence } from "./distinct";
import type { Issue } from "./engine";

/* ------------------------------------------------------------------ types */

export const DIMENSIONS = ["functional", "visual", "brand", "copy", "commercial", "shopify"] as const;
export type DimensionId = (typeof DIMENSIONS)[number];
export type DimensionStatus = "pass" | "warn" | "fail";

export const DIMENSION_LABEL: Record<DimensionId, string> = {
  functional: "Functional QA",
  visual: "Visual QA",
  brand: "Brand Coherence QA",
  copy: "Copywriting QA",
  commercial: "Commercial QA",
  shopify: "Shopify Compatibility QA",
};
export const DIMENSION_HINT: Record<DimensionId, string> = {
  functional: "Link, navigazione, carrello demo, errori console, immagini rotte, checkout disattivato, noindex, prestazioni",
  visual: "Contrasto, overflow a 390/1440 px, densità, risoluzione immagini, raggi e spaziature, scala tipografica, prima schermata",
  brand: "Coerenza con il Brand DNA e distanza dalle altre anteprime",
  copy: "Frasi generiche, affermazioni non verificate, ripetizioni, testi provvisori su ogni testo visibile",
  commercial: "Immagini autorizzate, prodotti documentati, prezzi verificati, CTA, elementi di fiducia, avvisi demo",
  shopify: "Compilazione tema, template e sezioni richiesti, schema impostazioni, equivalente Liquid, dimensione",
};
/** Dimensions whose score is an automated aesthetic indicator (not a quality guarantee). */
export const AESTHETIC: DimensionId[] = ["visual", "brand", "copy"];

/** Default thresholds: aesthetics are strict (a working site with mediocre visuals/brand/copy is not ready). */
export const DEFAULT_THRESHOLDS: Record<DimensionId, number> = { functional: 85, visual: 85, brand: 85, copy: 80, commercial: 85, shopify: 90 };
/** Operators may raise thresholds freely, but aesthetic ones cannot be lowered below this floor. */
export const AESTHETIC_FLOOR = 70;

export function normalizeThresholds(raw: unknown): Record<DimensionId, number> {
  const out = { ...DEFAULT_THRESHOLDS };
  if (raw && typeof raw === "object") {
    for (const d of DIMENSIONS) {
      const v = Number((raw as Record<string, unknown>)[d]);
      if (Number.isFinite(v)) out[d] = Math.round(Math.min(100, Math.max(AESTHETIC.includes(d) ? AESTHETIC_FLOOR : 0, v)));
    }
  }
  return out;
}

export interface DimensionResult {
  id: DimensionId;
  label: string;
  score: number;
  threshold: number;
  status: DimensionStatus;
  issues: Issue[];
  checks: Record<string, { ok: boolean; detail?: string }>;
  metrics: Record<string, number>;
  /** browser checks of this dimension were not executed (score based on static checks only) */
  partial?: boolean;
  /** automated aesthetic indicator, not a guarantee */
  indicator?: boolean;
  blockers: number;
}

type Weights = { blocker: number; major: number; minor: number };
const W: Record<DimensionId, Weights> = {
  functional: { blocker: 25, major: 10, minor: 2 },
  visual: { blocker: 30, major: 12, minor: 4 },
  brand: { blocker: 35, major: 15, minor: 4 },
  copy: { blocker: 30, major: 8, minor: 2 }, // same as copyScore() in lib/copy/lint
  commercial: { blocker: 25, major: 10, minor: 2 },
  shopify: { blocker: 25, major: 10, minor: 2 },
};
const penalty = (issues: Issue[], w: Weights) => issues.reduce((a, i) => a + w[i.severity], 0);

function finish(id: DimensionId, issues: Issue[], checks: DimensionResult["checks"], metrics: Record<string, number>, threshold: number, opts: { score?: number; partial?: boolean } = {}): DimensionResult {
  const score = Math.max(0, Math.min(100, Math.round(opts.score ?? 100 - penalty(issues, W[id]))));
  const blockers = issues.filter((i) => i.severity === "blocker").length;
  const majors = issues.filter((i) => i.severity === "major").length;
  const status: DimensionStatus = blockers || score < threshold ? "fail" : majors || opts.partial || score < Math.min(100, threshold + 5) ? "warn" : "pass";
  return { id, label: DIMENSION_LABEL[id], score, threshold, status, issues, checks, metrics, blockers, ...(opts.partial ? { partial: true } : {}), ...(AESTHETIC.includes(id) ? { indicator: true } : {}) };
}
const okIf = (issues: Issue[], pred: (i: Issue) => boolean, detail?: string) => ({ ok: !issues.some(pred), ...(detail ? { detail } : {}) });

/* -------------------------------------------------------- shared findings */

export interface Findings {
  /** issues from engine.staticChecks() */
  static: Issue[];
  /** coherence + distinctness issues from engine.brandChecks() */
  brand: Issue[];
  /** issues found in the real browser */
  browser: Issue[];
  browserStatus: "ok" | "skipped" | "error";
  metrics: Record<string, number>;
}

const STATIC_DIM: Record<string, DimensionId> = { contrast: "visual", links: "functional", images: "commercial", licenses: "commercial", accuracy: "commercial", copy: "copy", disclaimer: "commercial", "shopify-parity": "shopify" };
const BROWSER_DIM: Record<string, DimensionId> = {
  http: "functional", noindex: "functional", images: "functional", console: "functional", performance: "functional", a11y: "functional", checkout: "functional", nav: "functional", cart: "functional", browser: "functional",
  overflow: "visual", fold: "visual", typography: "visual", radius: "visual", "image-quality": "visual", density: "visual",
  disclaimer: "commercial",
};
const pick = (f: Findings | undefined, dim: DimensionId) => [
  ...(f?.static ?? []).filter((i) => STATIC_DIM[i.check] === dim),
  ...(f?.browser ?? []).filter((i) => (BROWSER_DIM[i.check] ?? "functional") === dim && i.check !== "browser"),
];

/* ------------------------------------------------------------ image census */

export type CensusLicense = ImageAsset["license"] | "unknown";
export interface ImageCensus {
  total: number;
  byLicense: Record<CensusLicense, number>;
  authorized: number;
  placeholders: number;
  pending: number;
  unknown: number;
  /** a few examples of non-authorized images (where they are shown) */
  samples: { where: string; license: CensusLicense }[];
}
export const AUTHORIZED_LICENSES: ImageAsset["license"][] = ["operator-uploaded", "licensed"];

function homePage(spec: StoreSpec) {
  return spec.pages.find((p) => p.template === "index") ?? spec.pages[0];
}
function registry(spec: StoreSpec, dna?: BrandDNA | null) {
  const m = new Map<string, ImageAsset>();
  const add = (i?: ImageAsset) => i?.url && !m.has(i.url) && m.set(i.url, i);
  add(spec.brand.logo);
  spec.products.forEach((p) => p.images.forEach(add));
  spec.collections.forEach((c) => add(c.image));
  dna?.images.forEach(add);
  add(dna?.logo);
  return m;
}

/**
 * Every image visible on the preview pages (sections, blocks, catalog, logo), grouped by licence.
 * `assetLicenses` resolves /api/assets/<id> URLs from the assets table when the spec doesn't say.
 */
export function imageCensus(spec: StoreSpec, dna?: BrandDNA | null, assetLicenses: Record<string, string> = {}): ImageCensus {
  const reg = registry(spec, dna);
  const seen = new Map<string, { where: string; license: CensusLicense }>();
  const resolve = (url: string, hint?: unknown): CensusLicense => {
    const known = reg.get(url)?.license ?? (typeof hint === "string" ? hint : undefined) ?? assetLicenses[url];
    if (known && ["placeholder", "operator-uploaded", "brand-owned-pending", "licensed"].includes(known)) return known as CensusLicense;
    if (url.startsWith("data:image/svg")) return "placeholder"; // factory-generated art
    return "unknown";
  };
  const visit = (url: unknown, where: string, hint?: unknown) => {
    if (typeof url !== "string" || !url.trim() || seen.has(url)) return;
    seen.set(url, { where, license: resolve(url, hint) });
  };
  if (spec.brand.logo) visit(spec.brand.logo.url, "logo", spec.brand.logo.license);
  for (const p of spec.pages)
    for (const s of p.sections) {
      if (s.disabled) continue;
      visit(s.settings.image, `${p.handle ?? p.template} › ${s.type}`, s.settings.image_license);
      for (const b of s.blocks) visit(b.settings.image, `${p.handle ?? p.template} › ${s.type} › ${b.type}`, b.settings.image_license);
    }
  for (const p of spec.products) for (const i of p.images) visit(i.url, `prodotto “${p.title}”`, i.license);
  for (const c of spec.collections) if (c.image) visit(c.image.url, `collezione “${c.title}”`, c.image.license);
  const byLicense: Record<CensusLicense, number> = { placeholder: 0, "operator-uploaded": 0, "brand-owned-pending": 0, licensed: 0, unknown: 0 };
  for (const v of seen.values()) byLicense[v.license]++;
  const samples = [...seen.values()].filter((v) => !AUTHORIZED_LICENSES.includes(v.license as ImageAsset["license"])).slice(0, 6);
  return {
    total: seen.size,
    byLicense,
    authorized: byLicense["operator-uploaded"] + byLicense.licensed,
    placeholders: byLicense.placeholder,
    pending: byLicense["brand-owned-pending"],
    unknown: byLicense.unknown,
    samples,
  };
}

/* ------------------------------------------------------------ 1. functional */

export function functionalQa(spec: StoreSpec, f?: Findings, threshold = DEFAULT_THRESHOLDS.functional): DimensionResult {
  const issues: Issue[] = pick(f, "functional");
  const checks: DimensionResult["checks"] = {};
  const main = spec.navigation.main;
  if (!main.length) issues.push({ check: "nav", severity: "major", message: "Menu principale vuoto: la navigazione non porta ai prodotti" });
  else if (main.length > 8) issues.push({ check: "nav", severity: "minor", message: `Menu principale con ${main.length} voci (max consigliato 8)` });
  if (!spec.navigation.footer.length) issues.push({ check: "nav", severity: "minor", message: "Menu del footer vuoto" });
  const tpl = new Set(spec.pages.map((p) => p.template));
  for (const t of ["index", "collection", "product", "cart", "search"] as const) if (!tpl.has(t)) issues.push({ check: "nav", severity: "blocker", message: `Pagina ${t} mancante nell’anteprima` });
  const cart = spec.pages.find((p) => p.template === "cart");
  if (cart && !cart.sections.some((s) => s.type === "main-cart" && !s.disabled)) issues.push({ check: "cart", severity: "blocker", message: "Carrello demo assente" });
  if (!spec.products.length) issues.push({ check: "cart", severity: "blocker", message: "Nessun prodotto: carrello demo non verificabile" });
  const homeSecs = homePage(spec).sections.filter((s) => !s.disabled).length;
  if (homeSecs > 14) issues.push({ check: "performance", severity: "minor", message: `Home con ${homeSecs} sezioni: pagina pesante` });
  const inlineBytes = spec.pages.flatMap((p) => p.sections.flatMap((s) => [s.settings.image, ...s.blocks.map((b) => b.settings.image)])).filter((u): u is string => typeof u === "string" && u.startsWith("data:")).reduce((a, u) => a + u.length, 0);
  if (inlineBytes > 1_500_000) issues.push({ check: "performance", severity: "minor", message: `Immagini incorporate pesanti (${Math.round(inlineBytes / 1024)} KB)` });

  const partial = f ? f.browserStatus !== "ok" : true;
  checks.links = okIf(issues, (i) => i.check === "links" && i.severity === "blocker");
  checks.navigazione = okIf(issues, (i) => i.check === "nav" && i.severity !== "minor", `${main.length} voci di menu`);
  checks["carrello demo"] = okIf(issues, (i) => i.check === "cart" || (i.check === "checkout" && i.severity !== "minor"));
  checks["checkout disattivato"] = { ok: !issues.some((i) => i.check === "checkout" && i.severity === "blocker"), detail: partial ? "verificato solo nel browser" : undefined };
  checks.noindex = { ok: !partial && !issues.some((i) => i.check === "noindex"), detail: partial ? "verificato solo nel browser" : undefined };
  checks["errori console"] = { ok: !partial && !issues.some((i) => i.check === "console"), detail: partial ? "verificato solo nel browser" : undefined };
  checks["immagini rotte"] = { ok: !partial && !issues.some((i) => i.check === "images"), detail: partial ? "verificato solo nel browser" : undefined };
  checks.prestazioni = okIf(issues, (i) => i.check === "performance" && i.severity !== "minor");
  checks.accessibilità = okIf(issues, (i) => i.check === "a11y" && i.severity !== "minor");
  checks.http = okIf(issues, (i) => i.check === "http");
  if (partial) checks.browser = { ok: false, detail: "Controlli nel browser non eseguiti: punteggio parziale (solo controlli statici)" };
  return finish("functional", issues, checks, { homeSections: homeSecs }, threshold, { partial });
}

/* ----------------------------------------------------------------- 2. visual */

/** Minimum intrinsic width an image needs for the size it is shown at (desktop, DPR 1). */
const MIN_WIDTH: Record<string, number> = { hero: 1200, lifestyle: 900, editorial: 900, collection: 500, product: 600, logo: 120, other: 600 };

export function visualQa(spec: StoreSpec, f?: Findings, threshold = DEFAULT_THRESHOLDS.visual, census?: ImageCensus): DimensionResult {
  const issues: Issue[] = pick(f, "visual");
  const checks: DimensionResult["checks"] = {};
  const t = spec.tokens;
  // typography scale
  if (t.typography.scale < 1.15 || t.typography.scale > 1.5) issues.push({ check: "typography", severity: "major", message: `Scala tipografica ${t.typography.scale} fuori dall’intervallo armonico 1.15–1.5` });
  if (t.typography.baseSize < 15) issues.push({ check: "typography", severity: "minor", message: `Testo base ${t.typography.baseSize}px: poco leggibile su mobile` });
  // radii / spacing coherence
  if (t.radius > 24) issues.push({ check: "radius", severity: "minor", message: `Raggio angoli ${t.radius}px molto alto: rischio di aspetto incoerente tra bottoni e immagini` });
  if (t.spacing < 0.8 || t.spacing > 1.4) issues.push({ check: "density", severity: "minor", message: `Densità spaziature ${t.spacing} estrema` });
  // density / composition of the home
  const home = homePage(spec);
  const secs = home.sections.filter((s) => !s.disabled && s.type !== "announcement-bar");
  if (secs.length < 4) issues.push({ check: "density", severity: "major", message: `Home con solo ${secs.length} sezioni: concept povero` });
  if (secs.length > 12) issues.push({ check: "density", severity: "minor", message: `Home con ${secs.length} sezioni: troppo densa` });
  const hero = secs[0]?.type === "hero" ? secs[0] : undefined;
  if (!hero) issues.push({ check: "fold", severity: "major", message: "La prima schermata non apre con l’hero" });
  else {
    if (!hero.settings.image) issues.push({ check: "fold", severity: "major", message: "Hero senza immagine" });
    if (!hero.settings.cta_label) issues.push({ check: "fold", severity: "major", message: "Hero senza invito all’azione" });
  }
  // image resolution vs display size (placeholders are judged by Commercial QA)
  const reg = registry(spec);
  const lowRes: string[] = [];
  let unknownDims = 0;
  const judge = (img: ImageAsset | undefined, role: string, where: string) => {
    if (!img || img.license === "placeholder") return;
    if (!img.width) {
      unknownDims++;
      return;
    }
    const need = MIN_WIDTH[role] ?? MIN_WIDTH.other;
    if (img.width < need * 0.7) {
      issues.push({ check: "image-quality", severity: "major", message: `Immagine a bassa risoluzione (${img.width}px, servono ≥${need}px)`, where });
      lowRes.push(where);
    } else if (img.width < need) issues.push({ check: "image-quality", severity: "minor", message: `Immagine al limite della risoluzione (${img.width}px su ${need}px)`, where });
  };
  if (hero && typeof hero.settings.image === "string") judge(reg.get(hero.settings.image), "hero", "hero");
  for (const s of secs) if (s !== hero && typeof s.settings.image === "string") judge(reg.get(s.settings.image), "editorial", s.type);
  for (const p of spec.products) judge(p.images[0], "product", `prodotto “${p.title}”`);
  if (unknownDims) issues.push({ check: "image-quality", severity: "minor", message: `${unknownDims} immagini senza dimensioni note: risoluzione non verificabile` });

  const partial = f ? f.browserStatus !== "ok" : true;
  checks.contrasto = okIf(issues, (i) => i.check === "contrast");
  checks["overflow 390/1440"] = { ok: !partial && !issues.some((i) => i.check === "overflow" && i.severity !== "minor"), detail: partial ? "verificato solo nel browser" : undefined };
  checks.densità = okIf(issues, (i) => i.check === "density" && i.severity !== "minor");
  checks["qualità immagini"] = okIf(issues, (i) => i.check === "image-quality" && i.severity !== "minor", lowRes.length ? `${lowRes.length} a bassa risoluzione` : undefined);
  checks["raggi e spaziature"] = okIf(issues, (i) => i.check === "radius" && i.severity !== "minor");
  checks["scala tipografica"] = okIf(issues, (i) => i.check === "typography" && i.severity !== "minor");
  checks["prima schermata"] = okIf(issues, (i) => i.check === "fold");
  if (partial) checks.browser = { ok: false, detail: "Screenshot e controlli visivi nel browser non eseguiti: punteggio parziale" };
  const metrics: Record<string, number> = { homeSections: secs.length, lowResImages: lowRes.length };
  if (census) metrics.placeholderImages = census.placeholders;
  return finish("visual", issues, checks, metrics, threshold, { partial });
}

/* ------------------------------------------------------------------ 3. brand */

/** Distinctness score from the max similarity to another preview (1 = identical). */
export function distinctScore(maxSimilarity?: number): number {
  if (maxSimilarity == null) return 100;
  const s = maxSimilarity > 1 ? maxSimilarity / 100 : maxSimilarity;
  if (s <= 0.6) return 100;
  if (s >= SIMILARITY_LIMIT) return Math.max(0, Math.round(80 - ((s - SIMILARITY_LIMIT) / (1 - SIMILARITY_LIMIT)) * 80));
  return Math.round(100 - ((s - 0.6) / (SIMILARITY_LIMIT - 0.6)) * 20);
}

export function brandQa(spec: StoreSpec, dna: BrandDNA | null | undefined, f?: Findings, threshold = DEFAULT_THRESHOLDS.brand): DimensionResult {
  const checks: DimensionResult["checks"] = {};
  let issues: Issue[];
  const metrics: Record<string, number> = {};
  if (f) issues = f.brand.map((i) => ({ ...i }));
  else if (dna) issues = coherence(spec, dna).issues;
  else issues = [];
  if (dna) {
    const c = coherence(spec, dna);
    metrics.coherence = c.score;
    for (const [k, v] of Object.entries(c.checks)) checks[k] = { ok: v };
  } else issues.push({ check: "coerenza", severity: "major", message: "Brand DNA non disponibile: coerenza non verificabile" });
  // a near-copy of another preview can never be sent
  for (const i of issues) if (i.check === "distinct") i.severity = "blocker";
  const maxSim = f?.metrics.maxSimilarity;
  if (maxSim != null) metrics.maxSimilarity = maxSim;
  const ds = distinctScore(maxSim);
  metrics.distinctness = ds;
  checks.distinzione = { ok: !issues.some((i) => i.check === "distinct"), detail: maxSim != null ? `somiglianza massima ${maxSim}%` : "nessun confronto" };
  return finish("brand", issues, checks, metrics, threshold, { score: Math.min(100 - penalty(issues, W.brand), ds) });
}

/* ------------------------------------------------------------------- 4. copy */

const SLOT_MAX: Record<string, number> = { heading: 60, subheading: 160, text: 600, eyebrow: 40, cta_label: 28, button_label: 28, title: 60, question: 120, answer: 400, note: 300, quote: 600 };
const SECTION_KEYS = ["eyebrow", "heading", "subheading", "text", "cta_label", "button_label", "note"];
const BLOCK_KEYS = ["title", "text", "question", "answer", "quote"];

/** Every visible text slot of the spec, with where it is shown. Text reused verbatim on another page is linted once. */
export function copySlots(spec: StoreSpec): (CopyItem & { proposed?: boolean })[] {
  const out: (CopyItem & { proposed?: boolean })[] = [];
  const pages = [...spec.pages].sort((a, b) => (a.template === "index" ? -1 : b.template === "index" ? 1 : 0));
  const earlierPages = new Set<string>();
  for (const p of pages) {
    const pageName = p.handle ?? p.template;
    const here = new Set<string>();
    const push = (text: unknown, where: string, max?: number, proposed?: boolean) => {
      if (typeof text !== "string" || !text.trim()) return;
      if (earlierPages.has(text.trim())) return;
      here.add(text.trim());
      out.push({ where, text, max, proposed });
    };
    for (const s of p.sections) {
      if (s.disabled) continue;
      const proposed = s.settings.proposed === true;
      const base = `${pageName} › ${s.type}`;
      if (s.type === "announcement-bar") push(s.settings.text, base, 90, proposed);
      else for (const k of SECTION_KEYS) push(s.settings[k], `${base} › ${k}`, s.type === "hero" && k === "heading" ? 70 : SLOT_MAX[k], proposed);
      for (const b of s.blocks) for (const k of BLOCK_KEYS) push(b.settings[k], `${base} › ${b.type} › ${k}`, s.type === "usp-bar" ? 40 : SLOT_MAX[k], proposed);
    }
    for (const x of here) earlierPages.add(x);
  }
  for (const c of spec.collections) if (c.description.trim()) out.push({ where: `collezione “${c.title}” › descrizione`, text: c.description, max: 400 });
  for (const pr of spec.products.filter((x) => !x.isDemo)) {
    out.push({ where: `prodotto › titolo`, text: pr.title, max: 120 });
    if (pr.description.trim()) out.push({ where: `prodotto “${pr.title.slice(0, 40)}” › descrizione`, text: pr.description, max: 1500 });
  }
  if (spec.brand.tagline) out.push({ where: "brand › tagline", text: spec.brand.tagline, max: 120 });
  return out;
}

/** Brand-provided texts: claims found here are allowed, verbatim copies are not clichés. */
export function brandSources(spec: StoreSpec, dna?: BrandDNA | null): string[] {
  const src: string[] = [];
  if (dna) {
    src.push(dna.name.value);
    if (dna.description) src.push(dna.description.value);
    if (dna.tagline) src.push(dna.tagline.value);
    for (const x of [...dna.copyFacts, ...dna.distinctive]) src.push(x.value);
    for (const r of dna.reviews) src.push(r.text);
  }
  for (const p of spec.products.filter((x) => !x.isDemo)) src.push(p.title, p.description);
  return src.filter(Boolean);
}

export function copyQa(spec: StoreSpec, dna: BrandDNA | null | undefined, f?: Findings, threshold = DEFAULT_THRESHOLDS.copy): DimensionResult {
  const slots = copySlots(spec);
  const sources = brandSources(spec, dna);
  const lint: CopyIssue[] = lintCopy(slots, sources);
  const proposedWhere = new Set(slots.filter((s) => s.proposed).map((s) => s.where));
  for (const i of lint) if (i.kind === "unsupported-claim" && i.where && proposedWhere.has(i.where)) {
    i.severity = "major";
    i.message += " — sezione marcata “esempio”, da verificare con il brand";
  }
  // drafts the factory itself marks as "to complete with the brand" (e.g. shipping/returns answers): one
  // clear to-do instead of one blocker per answer; "testi completi" stays false until they are filled
  const draftLint = lint.filter((i) => i.kind === "placeholder" && i.where && proposedWhere.has(i.where));
  if (draftLint.length) {
    for (const d of draftLint) lint.splice(lint.indexOf(d), 1);
    const page = draftLint[0].where!.split(" › ")[0];
    lint.push({ kind: "placeholder", severity: "major", message: `Pagina «${page}»: ${draftLint.length} testi da completare con il brand prima della pubblicazione`, where: page });
  }
  const legacy = pick(f, "copy");
  const issues: Issue[] = [...lint.map((i) => ({ check: `copy:${i.kind}`, severity: i.severity, message: i.message, where: i.where })), ...legacy.filter((l) => !/lorem ipsum/i.test(l.message))];
  const kinds = (k: string) => lint.filter((i) => i.kind === k).length;
  const checks: DimensionResult["checks"] = {
    "frasi generiche": { ok: !kinds("cliche"), detail: kinds("cliche") ? `${kinds("cliche")} espressioni` : undefined },
    "affermazioni verificate": { ok: !lint.some((i) => i.kind === "unsupported-claim" && i.severity === "blocker") },
    ripetizioni: { ok: !lint.some((i) => i.kind === "repetition" && i.severity !== "minor") },
    "testi completi": { ok: !kinds("placeholder") && !kinds("empty") && !legacy.some((l) => l.severity === "blocker") },
    lunghezze: { ok: !kinds("too-long"), detail: kinds("too-long") ? `${kinds("too-long")} testi troppo lunghi` : undefined },
  };
  const score = copyScore(lint) - penalty(legacy, W.copy);
  return finish("copy", issues, checks, { slots: slots.length, cliches: kinds("cliche"), claims: kinds("unsupported-claim") }, threshold, { score });
}

/* ------------------------------------------------------------- 5. commercial */

export function commercialQa(spec: StoreSpec, dna: BrandDNA | null | undefined, census: ImageCensus, f?: Findings, threshold = DEFAULT_THRESHOLDS.commercial): DimensionResult {
  const issues: Issue[] = pick(f, "commercial").filter((i) => !(i.check === "images" && /segnaposto/.test(i.message)));
  const checks: DimensionResult["checks"] = {};
  // images: only authorized ones can go to a client
  if (census.placeholders) issues.push({ check: "img-placeholder", severity: "blocker", message: `${census.placeholders} immagini segnaposto nelle pagine visibili: sostituirle con foto autorizzate` });
  if (census.pending) issues.push({ check: "img-pending", severity: "blocker", message: `${census.pending} immagini del brand in attesa di autorizzazione` });
  if (census.unknown) issues.push({ check: "img-unknown", severity: "blocker", message: `${census.unknown} immagini senza licenza registrata` });
  // products
  const documented = spec.products.filter((p) => !p.isDemo);
  const illustrative = spec.products.length - documented.length;
  if (!documented.length) issues.push({ check: "products", severity: "major", message: "Nessun prodotto documentato del brand: catalogo solo illustrativo" });
  else if (illustrative > documented.length * 2) issues.push({ check: "products", severity: "minor", message: `${illustrative} prodotti illustrativi contro ${documented.length} documentati` });
  // prices only when verified
  let priced = 0;
  for (const p of documented) {
    const hasPrice = p.variants.some((v) => v.price !== null);
    if (hasPrice) priced++;
    if (hasPrice && p.prov.kind !== "verified") issues.push({ check: "prices", severity: "major", message: `Prezzo non verificato su “${p.title}”` });
  }
  if (documented.length && !priced) issues.push({ check: "prices", severity: "minor", message: "Nessun prezzo documentato: prodotti mostrati con “prezzo su richiesta”" });
  // CTA / value proposition
  const home = homePage(spec);
  const hero = home.sections.find((s) => s.type === "hero" && !s.disabled);
  if (!hero?.settings.cta_label || !hero?.settings.cta_link) issues.push({ check: "cta", severity: "major", message: "Manca l’invito all’azione nella prima schermata" });
  if (!hero || !String(hero.settings.subheading ?? "").trim()) issues.push({ check: "cta", severity: "major", message: "Manca la proposta di valore (sottotitolo dell’hero)" });
  if (!home.sections.some((s) => !s.disabled && ["featured-collection", "category-tiles", "collection-list", "shop-the-look", "lookbook"].includes(s.type))) issues.push({ check: "cta", severity: "major", message: "La home non mostra prodotti o collezioni" });
  // trust elements only if verified
  const sources = brandSources(spec, dna);
  for (const s of home.sections.filter((x) => !x.disabled && (x.type === "usp-bar" || x.type === "announcement-bar"))) {
    const texts = [s.settings.text, ...s.blocks.map((b) => b.settings.text)].filter((x): x is string => typeof x === "string");
    const claims = texts.flatMap((t) => unsupportedClaims(t, sources));
    if (claims.length && s.settings.proposed !== true) issues.push({ check: "trust", severity: "blocker", message: `Elemento di fiducia non verificato: ${claims[0]}`, where: s.type });
    else if (s.settings.proposed === true) issues.push({ check: "trust", severity: "minor", message: "Elementi di fiducia proposti (marcati “esempio”): confermarli con il brand", where: s.type });
  }
  // demo disclaimers
  if (census.pending && !spec.disclaimers.some((d) => /autorizzazion|authoriz/i.test(d))) issues.push({ check: "disclaimer", severity: "major", message: "Manca l’avviso sulle immagini in attesa di autorizzazione" });
  if (!documented.length && !spec.disclaimers.some((d) => /illustrativ|illustrative/i.test(d))) issues.push({ check: "disclaimer", severity: "major", message: "Manca l’avviso di catalogo illustrativo" });

  checks["immagini autorizzate"] = { ok: !census.placeholders && !census.pending && !census.unknown, detail: `${census.authorized}/${census.total} autorizzate · ${census.placeholders} segnaposto · ${census.pending} in attesa · ${census.unknown} senza licenza` };
  checks["prodotti documentati"] = { ok: documented.length > 0, detail: `${documented.length} documentati · ${illustrative} illustrativi` };
  checks["prezzi verificati"] = okIf(issues, (i) => i.check === "prices" && i.severity !== "minor" || (i.check === "accuracy" && /Prezzo/.test(i.message)), `${priced} con prezzo`);
  checks["CTA e proposta di valore"] = okIf(issues, (i) => i.check === "cta");
  checks["fiducia verificata"] = okIf(issues, (i) => (i.check === "trust" && i.severity === "blocker") || (i.check === "accuracy" && /Recensione/.test(i.message)));
  checks["avvisi demo"] = okIf(issues, (i) => i.check === "disclaimer");
  checks.accuratezza = okIf(issues, (i) => i.check === "accuracy");
  return finish("commercial", issues, checks, { documented: documented.length, illustrative, priced, images: census.total, authorizedImages: census.authorized, placeholderImages: census.placeholders, pendingImages: census.pending, unknownImages: census.unknown }, threshold);
}

/* ---------------------------------------------------------------- 6. shopify */

const REQUIRED_FILES = ["layout/theme.liquid", "config/settings_schema.json", "config/settings_data.json", "sections/header-group.json", "sections/footer-group.json", ...["index", "product", "collection", "cart", "search", "page", "list-collections", "404"].map((t) => `templates/${t}.json`)];

export function shopifyQa(spec: StoreSpec, f?: Findings, threshold = DEFAULT_THRESHOLDS.shopify, compiled?: ThemeFiles): DimensionResult {
  const issues: Issue[] = pick(f, "shopify");
  const checks: DimensionResult["checks"] = {};
  const metrics: Record<string, number> = {};
  let files: ThemeFiles | undefined = compiled;
  if (!files) {
    try {
      files = compileTheme(spec);
    } catch (e) {
      if (!issues.some((i) => i.severity === "blocker")) issues.push({ check: "compile", severity: "blocker", message: `Compilazione tema fallita: ${(e as Error).message}` });
    }
  }
  if (files) {
    for (const req of REQUIRED_FILES) if (!(req in files)) issues.push({ check: "templates", severity: "blocker", message: `File richiesto mancante: ${req}` });
    for (const l of spec.locales) if (!files[`locales/${l}.json`] && !files[`locales/${l}.default.json`]) issues.push({ check: "templates", severity: "major", message: `Traduzioni mancanti per ${l}` });
    // templates reference existing sections
    for (const [name, content] of Object.entries(files)) {
      if (!/^(templates\/.*|sections\/.*-group)\.json$/.test(name)) continue;
      try {
        const t = JSON.parse(content) as { sections: Record<string, { type: string }>; order: string[] };
        for (const [key, sec] of Object.entries(t.sections ?? {})) if (!files[`sections/${sec.type}.liquid`]) issues.push({ check: "sections", severity: "blocker", message: `${name}: sezione “${sec.type}” senza file Liquid`, where: key });
        for (const key of t.order ?? []) if (!t.sections?.[key]) issues.push({ check: "sections", severity: "major", message: `${name}: ordine con sezione inesistente “${key}”` });
      } catch {
        issues.push({ check: "templates", severity: "blocker", message: `${name}: JSON non valido` });
      }
    }
    // section schemas
    for (const [name, content] of Object.entries(files)) {
      if (!/^sections\/.*\.liquid$/.test(name)) continue;
      const m = content.match(/\{% schema %\}([\s\S]*?)\{% endschema %\}/);
      if (!m) {
        issues.push({ check: "schema", severity: "major", message: `${name}: blocco {% schema %} mancante` });
        continue;
      }
      try {
        const sc = JSON.parse(m[1]) as { name?: string; settings?: { id?: string; type?: string }[]; blocks?: { type: string; settings?: { id?: string }[] }[] };
        if (!sc.name) issues.push({ check: "schema", severity: "major", message: `${name}: schema senza nome` });
        const ids = (sc.settings ?? []).map((s) => s.id).filter(Boolean);
        if (new Set(ids).size !== ids.length) issues.push({ check: "schema", severity: "major", message: `${name}: id di impostazioni duplicati` });
        const bt = (sc.blocks ?? []).map((b) => b.type);
        if (new Set(bt).size !== bt.length) issues.push({ check: "schema", severity: "major", message: `${name}: tipi di blocco duplicati` });
      } catch {
        issues.push({ check: "schema", severity: "blocker", message: `${name}: schema JSON non valido` });
      }
    }
    // settings_schema.json
    try {
      const ss = JSON.parse(files["config/settings_schema.json"] ?? "null") as { name: string; theme_name?: string; settings?: { id?: string; type?: string }[] }[];
      if (!Array.isArray(ss) || ss[0]?.name !== "theme_info" || !ss[0].theme_name) issues.push({ check: "settings", severity: "blocker", message: "settings_schema.json: manca la voce theme_info" });
      else {
        const ids: string[] = [];
        for (const g of ss.slice(1)) {
          if (!g.name || !Array.isArray(g.settings)) issues.push({ check: "settings", severity: "major", message: `settings_schema.json: gruppo non valido (${g.name ?? "senza nome"})` });
          for (const st of g.settings ?? []) {
            if (!st.type) issues.push({ check: "settings", severity: "major", message: `settings_schema.json: impostazione senza tipo (${st.id ?? "?"})` });
            if (st.id) ids.push(st.id);
          }
        }
        if (new Set(ids).size !== ids.length) issues.push({ check: "settings", severity: "major", message: "settings_schema.json: id duplicati" });
        metrics.settings = ids.length;
      }
    } catch {
      issues.push({ check: "settings", severity: "blocker", message: "settings_schema.json non valido" });
    }
    // size
    const bytes = Object.values(files).reduce((a, c) => a + Buffer.byteLength(c), 0);
    metrics.themeKb = Math.round(bytes / 1024);
    metrics.files = Object.keys(files).length;
    if (bytes > 10 * 1024 * 1024) issues.push({ check: "size", severity: "major", message: `Tema di ${metrics.themeKb} KB: troppo pesante` });
    for (const [name, c] of Object.entries(files)) if (name.endsWith(".liquid") && Buffer.byteLength(c) > 256 * 1024) issues.push({ check: "size", severity: "major", message: `${name} supera 256 KB` });
  }
  // every preview section must have a Liquid twin
  const missing = new Set<string>();
  for (const p of spec.pages)
    for (const s of p.sections) {
      if (s.disabled) continue;
      const def = sectionDef(s.type);
      if (!def) {
        missing.add(s.type);
        continue;
      }
      for (const b of s.blocks) if (!def.blocks?.some((d) => d.type === b.type)) issues.push({ check: "parity", severity: "major", message: `Blocco “${b.type}” di ${s.type} senza equivalente Liquid` });
    }
  for (const m of missing) issues.push({ check: "parity", severity: "major", message: `Sezione “${m}” dell’anteprima senza equivalente Liquid` });
  checks.compilazione = okIf(issues, (i) => i.check === "compile" || (i.check === "shopify-parity" && i.severity === "blocker"), metrics.files ? `${metrics.files} file` : undefined);
  checks["template e sezioni"] = okIf(issues, (i) => i.check === "templates" || i.check === "sections");
  checks["schema impostazioni"] = okIf(issues, (i) => i.check === "settings" || i.check === "schema");
  checks["equivalente Liquid"] = okIf(issues, (i) => i.check === "parity" || i.check === "shopify-parity");
  checks["dimensione tema"] = okIf(issues, (i) => i.check === "size", metrics.themeKb ? `${metrics.themeKb} KB` : undefined);
  return finish("shopify", issues, checks, metrics, threshold);
}

/* ------------------------------------------------------------- all + gate */

export function evaluateDimensions(spec: StoreSpec, dna: BrandDNA | null | undefined, f: Findings, opts: { thresholds?: Record<DimensionId, number>; assetLicenses?: Record<string, string> } = {}) {
  const th = opts.thresholds ?? DEFAULT_THRESHOLDS;
  const census = imageCensus(spec, dna, opts.assetLicenses);
  const dimensions: Record<DimensionId, DimensionResult> = {
    functional: functionalQa(spec, f, th.functional),
    visual: visualQa(spec, f, th.visual, census),
    brand: brandQa(spec, dna, f, th.brand),
    copy: copyQa(spec, dna, f, th.copy),
    commercial: commercialQa(spec, dna, census, f, th.commercial),
    shopify: shopifyQa(spec, f, th.shopify),
  };
  return { dimensions, images: census };
}

export interface VisualReview {
  id: string;
  projectId: string;
  specVersion: number;
  decision: "approved" | "changes-requested";
  note: string;
  checks: string[];
  by: string;
  at: string;
  qaReportAt?: string;
}

/** What the human reviewer confirms before approving (all required for "Approva"). */
export const REVIEW_CHECKS = [
  "Home, collezione e prodotto visionati su desktop e mobile",
  "Gerarchia visiva, spaziature e allineamenti curati",
  "Immagini nitide, pertinenti e autorizzate",
  "Tipografia e colori coerenti con il brand",
  "Testi specifici, senza frasi generiche né affermazioni non verificate",
  "Prodotti, prezzi e avvisi dimostrativi corretti",
  "Il concept è all’altezza di un invio al cliente",
] as const;

export interface ReadinessItem {
  key: string;
  label: string;
  ok: boolean;
  detail?: string;
}
export interface Readiness {
  ready: boolean;
  /** automated checks all fine (only the human review may be missing) */
  automatedOk: boolean;
  /** hard automated failure (blocker / dimension below threshold / unauthorized images) */
  blocked: boolean;
  legacy: boolean;
  reasons: string[];
  checklist: ReadinessItem[];
}

/** Minimal shape of a QA report needed by the gate (old rows have no `dimensions`: legacy). */
export interface GateReport {
  specVersion: number;
  browser?: "ok" | "skipped" | "error";
  dimensions?: Partial<Record<DimensionId, DimensionResult>>;
  images?: ImageCensus;
  createdAt?: string;
}

/**
 * "Pronta per l'invio al cliente": TRUE only if the QA ran (with the browser) on the current spec version,
 * no dimension has blockers or is below its threshold, there are zero placeholder / pending / unlicensed
 * images, and a human visual review approved exactly this spec version.
 */
export function readiness(report: GateReport | null | undefined, currentSpecVersion: number | null | undefined, review: VisualReview | null | undefined, thresholds: Record<DimensionId, number> = DEFAULT_THRESHOLDS): Readiness {
  const checklist: ReadinessItem[] = [];
  const add = (key: string, label: string, ok: boolean, detail?: string) => checklist.push({ key, label, ok, ...(detail ? { detail } : {}) });
  const legacy = !!report && !report.dimensions;
  if (!report) add("qa", "Controllo qualità eseguito", false, "Nessun report QA: eseguire il QA");
  else if (legacy) add("qa", "Controllo qualità a sei dimensioni", false, "Report legacy (un solo punteggio): rieseguire il QA");
  else add("qa", "Controllo qualità sull’ultima versione", report.specVersion === currentSpecVersion, report.specVersion === currentSpecVersion ? `v${report.specVersion}` : `QA eseguito su v${report.specVersion}, ultima versione v${currentSpecVersion ?? "?"}: rieseguire`);
  let blocked = false;
  if (report && !legacy) {
    add("browser", "Screenshot e controlli nel browser eseguiti", report.browser === "ok", report.browser === "ok" ? undefined : "Eseguire il QA con il browser (desktop 1440 e mobile 390)");
    for (const d of DIMENSIONS) {
      const r = report.dimensions![d];
      const th = Math.max(thresholds[d], r?.threshold ?? 0);
      if (!r) {
        add(`dim:${d}`, DIMENSION_LABEL[d], false, "Dimensione non valutata");
        blocked = true;
        continue;
      }
      const ok = r.blockers === 0 && r.score >= th;
      if (!ok) blocked = true;
      add(`dim:${d}`, `${DIMENSION_LABEL[d]} ≥ ${th}`, ok, r.blockers ? `${r.blockers} problemi bloccanti (punteggio ${r.score})` : r.score < th ? `punteggio ${r.score} sotto la soglia ${th}` : `punteggio ${r.score}`);
    }
    const im = report.images;
    const imgOk = !!im && im.placeholders === 0 && im.pending === 0 && im.unknown === 0;
    if (!imgOk) blocked = true;
    add("images", "Zero immagini segnaposto o in attesa di autorizzazione", imgOk, im ? (imgOk ? `${im.authorized} immagini autorizzate` : [im.placeholders && `${im.placeholders} immagini segnaposto`, im.pending && `${im.pending} in attesa di autorizzazione`, im.unknown && `${im.unknown} senza licenza`].filter(Boolean).join(" · ")) : "Censimento immagini non disponibile");
  }
  const automatedOk = checklist.every((c) => c.ok);
  if (!review) add("review", "Revisione visiva umana approvata", false, "Manca la revisione visiva umana");
  else if (review.specVersion !== currentSpecVersion) add("review", "Revisione visiva umana approvata", false, `La revisione riguarda v${review.specVersion}: l’ultima versione è v${currentSpecVersion ?? "?"}, serve una nuova revisione`);
  else if (review.decision !== "approved") add("review", "Revisione visiva umana approvata", false, `La revisione umana richiede modifiche: ${review.note.slice(0, 140)}`);
  else add("review", "Revisione visiva umana approvata", true, `v${review.specVersion} · ${review.by}`);
  const reasons = checklist.filter((c) => !c.ok).map((c) => `${c.label}: ${c.detail ?? "non soddisfatto"}`);
  return { ready: reasons.length === 0, automatedOk, blocked, legacy, reasons, checklist };
}

/** Compact bucket for lists/filters. */
export function readinessBucket(r: Readiness): "ready" | "review" | "blocked" {
  return r.ready ? "ready" : r.blocked ? "blocked" : "review";
}
