/**
 * Brand coherence and distinctness.
 *
 * coherence(spec, dna): does the preview use the brand's own identity (name, logo, colours, fonts,
 * language, sector, products) instead of a generic template?
 * similarity(a, b): how close two previews are (colours, typography, archetype, home structure,
 * hero copy). Used to flag previews that look like copies of each other in mass production.
 */
import { distance, isNeutral } from "../brand/color";
import type { BrandDNA, StoreSpec } from "../schema/store";
import type { Issue } from "./engine";

export interface Fingerprint {
  colors: string[]; // primary, accent, background, surface
  heading: string;
  body: string;
  archetype: string;
  radius: number;
  buttonStyle: string;
  imageRatio: string;
  sections: string[]; // home section types in order (enabled only)
  words: Set<string>; // hero + story copy words, brand name removed
}

const words = (t: string, drop: string[]) =>
  new Set(
    t
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3 && !drop.includes(w)),
  );

export function fingerprint(spec: StoreSpec): Fingerprint {
  const home = spec.pages.find((p) => p.template === "index") ?? spec.pages[0];
  const secs = home.sections.filter((s) => !s.disabled);
  const brandWords = [...words(spec.brand.name, [])];
  const text = secs
    .filter((s) => ["hero", "editorial-story", "image-with-text"].includes(s.type))
    .map((s) => `${s.settings.heading ?? ""} ${s.settings.subheading ?? ""} ${s.settings.text ?? ""}`)
    .join(" ");
  const c = spec.tokens.colors;
  return {
    colors: [c.primary, c.accent, c.background, c.surface],
    heading: spec.tokens.typography.heading.family,
    body: spec.tokens.typography.body.family,
    archetype: spec.tokens.archetype,
    radius: spec.tokens.radius,
    buttonStyle: spec.tokens.buttonStyle,
    imageRatio: spec.tokens.imageRatio,
    sections: secs.map((s) => s.type),
    words: words(text, brandWords),
  };
}

const jaccard = <T>(a: Set<T>, b: Set<T>) => {
  if (!a.size && !b.size) return 1;
  let i = 0;
  for (const x of a) if (b.has(x)) i++;
  return i / (a.size + b.size - i);
};
function lcsRatio(a: string[], b: string[]) {
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  return (2 * dp[a.length][b.length]) / Math.max(1, a.length + b.length);
}

/** 0 = completely different, 1 = identical. Weights favour what a person notices first. */
export function similarity(a: Fingerprint, b: Fingerprint): { score: number; parts: Record<string, number> } {
  const colorSim = a.colors.map((c, i) => 1 - Math.min(1, distance(c, b.colors[i]) / 120)).reduce((x, y) => x + y, 0) / a.colors.length;
  const parts = {
    colori: colorSim,
    tipografia: (Number(a.heading === b.heading) + Number(a.body === b.body)) / 2,
    stile: (Number(a.archetype === b.archetype) + Number(a.radius === b.radius) + Number(a.buttonStyle === b.buttonStyle) + Number(a.imageRatio === b.imageRatio)) / 4,
    struttura: lcsRatio(a.sections, b.sections),
    testi: jaccard(a.words, b.words),
  };
  const score = parts.colori * 0.3 + parts.tipografia * 0.15 + parts.stile * 0.15 + parts.struttura * 0.15 + parts.testi * 0.25;
  return { score: Math.round(score * 1000) / 1000, parts };
}

export const SIMILARITY_LIMIT = 0.82;

export function nearest(spec: StoreSpec, others: StoreSpec[]) {
  const fp = fingerprint(spec);
  let best: { projectId: string; brand: string; score: number; parts: Record<string, number> } | undefined;
  for (const o of others) {
    if (o.projectId === spec.projectId) continue;
    const s = similarity(fp, fingerprint(o));
    if (!best || s.score > best.score) best = { projectId: o.projectId, brand: o.brand.name, ...s };
  }
  return best;
}

/** Brand coherence: 0..100 plus issues. */
export function coherence(spec: StoreSpec, dna: BrandDNA): { score: number; issues: Issue[]; checks: Record<string, boolean> } {
  const issues: Issue[] = [];
  const checks: Record<string, boolean> = {};
  const home = spec.pages.find((p) => p.template === "index") ?? spec.pages[0];
  const hero = home.sections.find((s) => s.type === "hero" && !s.disabled);

  checks.nome = spec.brand.name === dna.name.value;
  if (!checks.nome) issues.push({ check: "coerenza", severity: "major", message: "Il nome del brand nell’anteprima è diverso da quello del DNA" });

  checks.logo = !dna.logo || !!spec.brand.logo;
  if (!checks.logo) issues.push({ check: "coerenza", severity: "major", message: "Il brand ha un logo ma l’anteprima non lo usa" });

  const brandColors = dna.palette.map((p) => p.value).filter((h) => !isNeutral(h));
  if (brandColors.length) {
    const c = spec.tokens.colors;
    const near = Math.min(...brandColors.flatMap((b) => [distance(b, c.primary), distance(b, c.accent)]));
    checks.colori = near <= 60;
    if (!checks.colori) issues.push({ check: "coerenza", severity: "major", message: `Primario/accento lontani dai colori del brand (distanza minima ${Math.round(near)})` });
  } else checks.colori = true;

  const dnaFonts = dna.fonts.map((f) => f.value.toLowerCase());
  if (dnaFonts.length) {
    const used = [spec.tokens.typography.heading.family, spec.tokens.typography.body.family].map((f) => f.toLowerCase());
    checks.font = used.some((u) => dnaFonts.some((d) => d.includes(u) || u.includes(d)));
    if (!checks.font) issues.push({ check: "coerenza", severity: "minor", message: `Font del brand (${dna.fonts.map((f) => f.value).join(", ")}) non disponibili su Shopify: usata un’alternativa` });
  } else checks.font = true;

  checks.lingua = spec.locale === dna.language.value;
  if (!checks.lingua) issues.push({ check: "coerenza", severity: "major", message: `Lingua ${spec.locale} diversa da quella del brand (${dna.language.value})` });

  checks.settore = spec.industry.id === dna.industry.value;
  if (!checks.settore) issues.push({ check: "coerenza", severity: "major", message: "Settore dell’anteprima diverso dal DNA" });

  checks.prodotti = spec.products.some((p) => !p.isDemo);
  if (!checks.prodotti) issues.push({ check: "coerenza", severity: "minor", message: "Nessun prodotto reale del brand: l’anteprima mostra solo prodotti illustrativi" });

  const heroText = `${hero?.settings.heading ?? ""} ${hero?.settings.subheading ?? ""}`.toLowerCase();
  checks.hero = !!hero && heroText.trim().length > 0;
  if (!checks.hero) issues.push({ check: "coerenza", severity: "major", message: "Hero mancante o senza testo" });

  const ok = Object.values(checks).filter(Boolean).length;
  return { score: Math.round((ok / Object.keys(checks).length) * 100), issues, checks };
}
