/**
 * AI Creative Director (deterministic core + optional AI copy refinement via the provider router).
 * Decides archetype, tokens, hierarchy, section sequence, navigation, copy and CRO strategy from the
 * Brand DNA and the industry profile. Output is a set of decisions with rationale.
 */
import type { BrandDNA, DesignTokens, Locale } from "../schema/store";
import { contrast, ensureContrast, isNeutral, lightness, luminance, mix, saturation } from "../brand/color";
import { getIndustry, type IndustryProfile } from "../industry/registry";
import { FASHION_SUBSECTORS, POSITIONING_COPY } from "../fashion/engine";
import { ARCHETYPES, FONT_LIBRARY, getArchetype, nearestWeight, resolveBrandFont, type Archetype, type FontResolution } from "./archetypes";
import { composeCopy, type SartorialCopy } from "../copy/engine";
import type { ProductLike } from "../copy/facts";

export interface CreativeDecision {
  archetype: Archetype;
  tokens: DesignTokens;
  rationale: string[];
  cro: string[];
  /**
   * Copy from the Sartorial Copy Engine (src/lib/copy/engine.ts). Backward compatible: headline, sub,
   * ctaKey, announcement, story{eyebrow,heading,text} keep their meaning; the other fields are additions
   * (story.paragraphs, ctaLabel, sections, collections, products, microcopy, provenance per slot, facts…).
   */
  copy: SartorialCopy;
}

export function chooseArchetype(dna: BrandDNA, industry: IndustryProfile, override?: string): { a: Archetype; why: string } {
  if (override) return { a: getArchetype(override), why: "scelto dall'operatore" };
  const fs = FASHION_SUBSECTORS.find((s) => s.id === dna.subsector?.value);
  if (fs) return { a: getArchetype(fs.archetype), why: `sottosettore moda: ${fs.label}` };
  if (dna.positioning?.value === "luxury") return { a: getArchetype("editorial-luxe"), why: "posizionamento luxury" };
  const prefs = industry.archetypes.map(getArchetype);
  // Social DNA: brand-evidenced style signals (inferred, not sector proposals) pick among the industry preferences
  const ss = dna.styleSignals;
  if (ss && ss.prov.kind === "inferred" && prefs.length > 1) {
    const v = ss.value, ph = v.photography ?? {};
    const AFF: Record<string, (string | boolean | undefined)[]> = {
      "editorial-luxe": [v.heroStyle === "editorial" || v.heroStyle === "type-led", v.density === "airy", v.motion === "still", v.gridStyle === "editorial"],
      "street-bold": [v.heroStyle === "cinematic" || v.heroStyle === "mosaic", v.density === "dense", v.motion === "expressive", (ph.contrast ?? 0) > 0.5],
      "modern-minimal": [v.heroStyle === "split", v.gridStyle === "uniform", v.storytelling === "product-first", v.density === "balanced"],
      "soft-feminine": [v.storytelling === "lookbook-first", v.density === "airy", (ph.warmth ?? 0) > 0.2, (ph.brightness ?? 0) > 0.6],
      "warm-artisan": [v.storytelling === "craft-first", v.storytelling === "story-first", (ph.warmth ?? 0) > 0.15, ph.subject === "detail"],
      "fresh-organic": [v.density === "airy", v.storytelling === "story-first", (ph.brightness ?? 0) > 0.62, (ph.warmth ?? 0) < 0.15],
      "tech-clean": [v.heroStyle === "split", v.gridStyle === "uniform", v.storytelling === "product-first", ph.subject === "product"],
      "playful-color": [v.heroStyle === "mosaic", v.motion === "expressive", (ph.saturation ?? 0) > 0.55],
    };
    const score = (id: string) => (AFF[id] ?? []).filter(Boolean).length;
    const best = [...prefs].sort((x, y) => score(y.id) - score(x.id))[0];
    if (score(best.id) >= 2 && score(best.id) > score(prefs[0].id)) return { a: best, why: `stile delle immagini/testi del brand (${[v.heroStyle, v.density, v.storytelling].filter(Boolean).join(", ")})` };
  }
  // palette-driven tie-break among industry preferences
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
  const roles = dna.paletteRoles?.value;
  const fromKit = dna.brandKit ? `brand kit ${dna.brandKit.slug}` : "ruoli indicati";
  let primary: string | undefined;
  let accentSrc: string | undefined;
  if (roles?.background) {
    // The brand assigned its own ground and ink: the archetype keeps shape, rhythm and scale, not the colors.
    const bg = roles.background;
    const dark = luminance(bg) < 0.18;
    const ink = roles.text ?? (dark ? "#f4f4f2" : contrast(n.text, bg) >= 7 ? n.text : "#161616");
    n.background = bg;
    n.text = ink;
    n.surface = roles.surface ?? mix(bg, ink, dark ? 0.09 : 0.05);
    n.mutedText = roles.muted ?? mix(ink, bg, 0.36);
    n.border = mix(bg, ink, dark ? 0.24 : 0.15);
    notes.push(`Fondo ${bg}${dark ? " (scuro)" : ""} e inchiostro ${ink} dal ${fromKit}: i neutri dello stile ${a.label} non vengono usati.`);
    primary = roles.primary;
    accentSrc = roles.accent;
    if (primary) notes.push(`Colore d'azione ${primary}${accentSrc ? `, accento ${accentSrc}` : ""} dal ${fromKit}.`);
    else notes.push("Il brand non ha un colore d'azione distinto dall'inchiostro: pulsanti monocromatici.");
    if (!primary) primary = ink;
  } else {
    // a strongly light/dark brand neutral can replace archetype background
    const brandNeutralBg = dna.palette.find((p) => isNeutral(p.value) && lightness(p.value) > 0.9);
    if (brandNeutralBg && brandNeutralBg.prov.kind === "verified") {
      n.background = brandNeutralBg.value;
      n.surface = mix(brandNeutralBg.value, n.text, 0.05);
      notes.push(`Sfondo dal colore neutro del brand ${brandNeutralBg.value}`);
    }
    const chromatic = dna.palette.filter((p) => !isNeutral(p.value));
    primary = roles?.primary ?? chromatic[0]?.value;
    accentSrc = roles?.accent ?? chromatic.find((p) => p.value !== primary)?.value;
    if (!primary) {
      primary = n.text;
      notes.push("Nessun colore distintivo rilevato: primario monocromatico, coerente con lo stile neutro.");
    } else if (roles?.primary) notes.push(`Colore primario ${primary} dal ${fromKit}`);
    else notes.push(`Colore primario dal brand ${primary} (${chromatic[0].prov.kind}, fonte ${chromatic[0].prov.source.slice(0, 60)})`);
  }
  const primaryAdj = ensureContrast(primary, n.background, 3.0);
  if (primaryAdj !== primary) notes.push(`Primario regolato a ${primaryAdj} per contrasto ≥3:1 sullo sfondo`);
  const onPrimary = contrast("#ffffff", primaryAdj) >= 4.5 ? "#ffffff" : contrast("#111111", primaryAdj) >= 4.5 ? "#111111" : contrast("#ffffff", primaryAdj) > contrast("#111111", primaryAdj) ? "#ffffff" : "#111111";
  const accent = ensureContrast(accentSrc ?? mix(primaryAdj, n.text, 0.35), n.background, 3.0);
  const text = ensureContrast(n.text, n.background, 7);
  const muted = ensureContrast(n.mutedText, n.background, 4.5);
  if (roles?.background && text !== n.text) notes.push(`Inchiostro regolato a ${text} per contrasto ≥7:1 sul fondo`);

  // typography: brand families first (explicit roles, then any family the brand uses that the library has)
  const fr = dna.fontRoles?.value;
  const headRes = resolveBrandFont(fr?.heading) ?? dna.fonts.map((f) => resolveBrandFont(f.value)).find((r) => r?.match === "exact");
  const heading = headRes?.font ?? FONT_LIBRARY[a.heading];
  const bodyRes = fr?.body ? resolveBrandFont(fr.body) : undefined;
  const body = bodyRes?.font ?? FONT_LIBRARY[a.body];
  const fontNote = (r: FontResolution, role: string) =>
    r.match === "exact" ? `Font ${role} dal brand: ${r.font.family}`
    : r.match === "system" ? `Font ${role} del brand "${r.requested}" è un font di sistema: usata la pila di sistema corrispondente (${r.font.family}), nessun file da scaricare.`
    : `Font ${role} del brand "${r.requested}" non disponibile nella libreria font di Shopify: usato ${r.font.family}${r.match === "guess" ? " (sostituto provvisorio, da verificare)" : ", il più vicino disponibile"}. Il font originale si può caricare nel tema come font personalizzato.`;
  if (headRes) notes.push(fontNote(headRes, "titoli"));
  if (bodyRes) notes.push(fontNote(bodyRes, "testo"));
  // never ask a family for a weight it does not have: the browser would fake it and the theme would not
  const weight = nearestWeight(heading.family, a.headingWeight);
  // a text family set in capitals needs air; a display tracking tuned for another family does not transfer
  const tracking = headRes && heading.family !== a.heading ? (a.transform === "uppercase" ? Math.max(a.tracking, 0.04) : heading.category === "serif" ? 0 : Math.min(a.tracking, 0)) : a.tracking;

  return {
    tokens: {
      colors: { background: n.background, surface: n.surface, text, mutedText: muted, primary: primaryAdj, onPrimary, accent, border: n.border, sale: ensureContrast("#b3261e", n.background, 4.5) },
      typography: {
        heading: { family: heading.family, shopify: heading.shopify, weight, transform: a.transform, tracking },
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

export function buildCopy(dna: BrandDNA, industry: IndustryProfile, locale: Locale, ctx: CopyContext = {}): SartorialCopy {
  return composeCopy({ dna, locale, industry, products: ctx.products, collections: ctx.collections });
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

/** Optional catalog context for copy: documented products (facts) and collection titles to describe. */
export interface CopyContext {
  products?: ProductLike[];
  collections?: { title: string; kind?: string }[];
}

export function decide(dna: BrandDNA, locale: Locale, override?: string, copyCtx: CopyContext = {}): CreativeDecision {
  const industry = getIndustry(dna.industry.value);
  const { a, why } = chooseArchetype(dna, industry, override);
  const { tokens, notes } = buildTokens(dna, a, industry);
  return {
    archetype: a,
    tokens,
    rationale: [`Archetipo ${a.label}: ${why}. ${a.rationale}`, ...notes, `Font: ${tokens.typography.heading.family} / ${tokens.typography.body.family}`, dna.imagery?.value.productOrientation ? `Formato immagini ${tokens.imageRatio} (dalle ${dna.imagery.value.sample} foto prodotto del brand)` : `Formato immagini ${tokens.imageRatio} (tipico del settore ${industry.label})`],
    cro: croStrategy(dna, industry),
    copy: buildCopy(dna, industry, locale, copyCtx),
  };
}
