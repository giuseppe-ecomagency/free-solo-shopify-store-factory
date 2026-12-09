/**
 * AI Creative Director (deterministic core + optional AI copy refinement via the provider router).
 * Decides archetype, tokens, hierarchy, section sequence, navigation, copy and CRO strategy from the
 * Brand DNA and the industry profile. Output is a set of decisions with rationale.
 */
import type { BrandDNA, DesignTokens, Locale } from "../schema/store";
import { contrast, ensureContrast, isNeutral, lightness, mix, saturation } from "../brand/color";
import { getIndustry, type IndustryProfile } from "../industry/registry";
import { FASHION_SUBSECTORS, POSITIONING_COPY } from "../fashion/engine";
import { ARCHETYPES, FONT_LIBRARY, getArchetype, matchFont, type Archetype } from "./archetypes";
import { HERO_COPY, t } from "../i18n/strings";

function hash(s: string) {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

export interface CreativeDecision {
  archetype: Archetype;
  tokens: DesignTokens;
  rationale: string[];
  cro: string[];
  copy: { headline: string; sub: string; ctaKey: "cta.shop" | "cta.discover" | "cta.explore" | "cta.book"; announcement: string; story: { eyebrow: string; heading: string; text: string } };
}

export function chooseArchetype(dna: BrandDNA, industry: IndustryProfile, override?: string): { a: Archetype; why: string } {
  if (override) return { a: getArchetype(override), why: "scelto dall'operatore" };
  const fs = FASHION_SUBSECTORS.find((s) => s.id === dna.subsector?.value);
  if (fs) return { a: getArchetype(fs.archetype), why: `sottosettore moda: ${fs.label}` };
  if (dna.positioning?.value === "luxury") return { a: getArchetype("editorial-luxe"), why: "posizionamento luxury" };
  // palette-driven tie-break among industry preferences
  const prefs = industry.archetypes.map(getArchetype);
  const sat = dna.palette.length ? dna.palette.slice(0, 4).reduce((a, p) => a + saturation(p.value), 0) / Math.min(4, dna.palette.length) : 0.3;
  if (sat > 0.55 && prefs.some((p) => p.id === "playful-color" || p.id === "street-bold")) {
    const a = prefs.find((p) => p.id === "playful-color" || p.id === "street-bold")!;
    return { a, why: "palette del brand molto satura" };
  }
  return { a: prefs[0] ?? ARCHETYPES[2], why: `archetipo preferito per ${industry.label}` };
}

export function buildTokens(dna: BrandDNA, a: Archetype, industry: IndustryProfile): { tokens: DesignTokens; notes: string[] } {
  const notes: string[] = [];
  const n = { ...a.neutrals };
  // a strongly light/dark brand neutral can replace archetype background
  const brandNeutralBg = dna.palette.find((p) => isNeutral(p.value) && lightness(p.value) > 0.9);
  if (brandNeutralBg && brandNeutralBg.prov.kind === "verified") {
    n.background = brandNeutralBg.value;
    n.surface = mix(brandNeutralBg.value, n.text, 0.05);
    notes.push(`Sfondo dal colore neutro del brand ${brandNeutralBg.value}`);
  }
  const chromatic = dna.palette.filter((p) => !isNeutral(p.value));
  let primary = chromatic[0]?.value;
  if (!primary) {
    primary = n.text;
    notes.push("Nessun colore distintivo rilevato: primario monocromatico, coerente con lo stile neutro.");
  } else notes.push(`Colore primario dal brand ${primary} (${chromatic[0].prov.kind}, fonte ${chromatic[0].prov.source.slice(0, 60)})`);
  const primaryAdj = ensureContrast(primary, n.background, 3.0);
  if (primaryAdj !== primary) notes.push(`Primario regolato a ${primaryAdj} per contrasto ≥3:1 sullo sfondo`);
  const onPrimary = contrast("#ffffff", primaryAdj) >= 4.5 ? "#ffffff" : contrast("#111111", primaryAdj) >= 4.5 ? "#111111" : contrast("#ffffff", primaryAdj) > contrast("#111111", primaryAdj) ? "#ffffff" : "#111111";
  const accent = ensureContrast(chromatic[1]?.value ?? mix(primaryAdj, n.text, 0.35), n.background, 3.0);
  const text = ensureContrast(n.text, n.background, 7);
  const muted = ensureContrast(n.mutedText, n.background, 4.5);

  const brandFont = dna.fonts.map((f) => matchFont(f.value)).find(Boolean);
  const heading = brandFont ?? FONT_LIBRARY[a.heading];
  if (brandFont) notes.push(`Font titoli dal brand: ${brandFont.family}`);
  const body = FONT_LIBRARY[a.body];

  return {
    tokens: {
      colors: { background: n.background, surface: n.surface, text, mutedText: muted, primary: primaryAdj, onPrimary, accent, border: n.border, sale: ensureContrast("#b3261e", n.background, 4.5) },
      typography: {
        heading: { family: heading.family, shopify: heading.shopify, weight: a.headingWeight, transform: a.transform, tracking: a.tracking },
        body: { family: body.family, shopify: body.shopify, weight: 400 },
        scale: a.scale,
        baseSize: a.baseSize,
      },
      radius: a.radius,
      buttonStyle: a.buttonStyle,
      spacing: a.spacing,
      imageRatio: dna.imagery?.value.productOrientation ?? industry.imageRatio,
      archetype: a.id,
    },
    notes,
  };
}

export function buildCopy(dna: BrandDNA, industry: IndustryProfile, locale: Locale) {
  const brand = dna.name.value;
  const pos = dna.positioning?.value ?? "mid";
  const key = pos === "luxury" ? "luxury" : industry.id;
  const pack = HERO_COPY[locale]?.[key] ?? HERO_COPY[locale]?.default ?? HERO_COPY.it.default;
  const h = hash(brand);
  const fill = (s: string) => s.replace(/\{brand\}/g, brand);
  const headline = dna.tagline?.value && dna.tagline.value.length <= 70 ? dna.tagline.value : fill(pack.h[h % pack.h.length]);
  const sub = fill(pack.s[h % pack.s.length]);
  const ctaKey = (POSITIONING_COPY[pos].cta === "discover" ? "cta.discover" : industry.id === "furniture" ? "cta.explore" : "cta.shop") as CreativeDecision["copy"]["ctaKey"];
  const usp = industry.usps.slice(0, 2).map((u) => t(locale, u)).join(" · ");
  const storyText = dna.description?.value
    ? dna.description.value.slice(0, 420)
    : locale === "it"
      ? `Qui racconteremo la storia di ${brand}: origine, persone e scelte che rendono unici i prodotti. Testo da completare con il brand.`
      : `This is where ${brand}'s story will be told: origins, people and choices. Copy to be completed with the brand.`;
  return {
    headline,
    sub,
    ctaKey,
    announcement: usp,
    story: { eyebrow: locale === "it" ? "La nostra storia" : "Our story", heading: locale === "it" ? `Il mondo di ${brand}` : `The world of ${brand}`, text: storyText },
  };
}

export function croStrategy(dna: BrandDNA, industry: IndustryProfile): string[] {
  const pos = dna.positioning?.value ?? "mid";
  const out: string[] = [POSITIONING_COPY[pos].note];
  if (industry.features.sizeGuide) out.push("Guida taglie vicino al selettore varianti per ridurre resi e dubbi.");
  if (industry.features.shopTheLook) out.push("Shop the look e 'Completa il look' per aumentare il valore medio dell'ordine.");
  if (industry.features.ingredients) out.push("Ingredienti/INCI in evidenza nella scheda prodotto per fiducia e conformità.");
  if (industry.features.dimensions) out.push("Dimensioni e tempi di produzione nella scheda per ridurre le richieste pre-vendita.");
  if (industry.features.subscriptions) out.push("Predisposizione ad abbonamenti/riacquisto per prodotti di consumo.");
  if (industry.features.b2bQuote) out.push("CTA 'Richiedi preventivo' per ordini su misura o B2B.");
  out.push("Barra USP sotto l'hero: spedizione, resi, pagamenti sicuri visibili subito.");
  out.push("Header sticky con ricerca e carrello sempre raggiungibili su mobile.");
  if (dna.reviews.length) out.push("Recensioni reali con link alla fonte come prova sociale.");
  else out.push("Sezione recensioni disattivata finché non ci sono recensioni verificabili (mai inventate).");
  return out;
}

export function decide(dna: BrandDNA, locale: Locale, override?: string): CreativeDecision {
  const industry = getIndustry(dna.industry.value);
  const { a, why } = chooseArchetype(dna, industry, override);
  const { tokens, notes } = buildTokens(dna, a, industry);
  return {
    archetype: a,
    tokens,
    rationale: [`Archetipo ${a.label}: ${why}. ${a.rationale}`, ...notes, `Font: ${tokens.typography.heading.family} / ${tokens.typography.body.family}`, dna.imagery?.value.productOrientation ? `Formato immagini ${tokens.imageRatio} (dalle ${dna.imagery.value.sample} foto prodotto del brand)` : `Formato immagini ${tokens.imageRatio} (tipico del settore ${industry.label})`],
    cro: croStrategy(dna, industry),
    copy: buildCopy(dna, industry, locale),
  };
}
