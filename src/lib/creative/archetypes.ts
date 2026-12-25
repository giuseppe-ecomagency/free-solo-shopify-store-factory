/**
 * Design archetypes: curated, professional starting points combined dynamically with brand signals.
 * Fonts are limited to families available both on Google Fonts (preview) and in the Shopify font
 * library (theme `font_picker`), so preview and exported theme match.
 */
export type FontCategory = "serif" | "sans" | "slab" | "condensed" | "mono";

export interface FontDef {
  family: string; // Google Fonts family (or system family name when `system` is set)
  shopify: string; // Shopify font_picker handle (regular variant; other weights via font_modify in the theme)
  /** weights that exist on Google Fonts for this family: never request another one (the whole CSS request fails) */
  weights: number[];
  category: FontCategory;
  /** system font stack: nothing is downloaded, in the preview or in the theme */
  system?: boolean;
  stack?: string;
}

const W = (from: number, to: number) => [100, 200, 300, 400, 500, 600, 700, 800, 900].filter((w) => w >= from && w <= to);
const F = (family: string, shopify: string, weights: number[], category: FontCategory): FontDef => ({ family, shopify, weights, category });

/** Handles checked against Shopify's "Available fonts" table (shopify.dev → themes → architecture → settings → fonts). */
const FONTS: FontDef[] = [
    F("Cormorant", "cormorant_n4", W(300, 700), "serif"),
    F("Playfair Display", "playfair_display_n4", W(400, 900), "serif"),
    F("Lora", "lora_n4", W(400, 700), "serif"),
    F("Libre Baskerville", "libre_baskerville_n4", [400, 700], "serif"),
    F("Montserrat", "montserrat_n4", W(100, 900), "sans"),
    F("Jost", "jost_n4", W(100, 900), "sans"),
    F("Work Sans", "work_sans_n4", W(100, 900), "sans"),
    F("Karla", "karla_n4", W(200, 800), "sans"),
    F("Assistant", "assistant_n4", W(200, 800), "sans"),
    F("Oswald", "oswald_n4", W(200, 700), "condensed"),
    F("Poppins", "poppins_n4", W(100, 900), "sans"),
    F("Nunito Sans", "nunito_sans_n4", W(200, 900), "sans"),
    F("Josefin Sans", "josefin_sans_n4", W(100, 700), "sans"),
    F("Raleway", "raleway_n4", W(100, 900), "sans"),
    F("Open Sans", "open_sans_n4", W(300, 800), "sans"),
    F("Roboto", "roboto_n4", [100, 300, 400, 500, 700, 900], "sans"),
    F("Lato", "lato_n4", [100, 300, 400, 700, 900], "sans"),
    F("Merriweather", "merriweather_n4", [300, 400, 700, 900], "serif"),
    F("Crimson Text", "crimson_text_n4", [400, 600, 700], "serif"),
    F("Archivo", "archivo_n4", W(100, 900), "sans"),
    // added for brand kits: the families art directors actually specify
    F("Inter", "inter_n4", W(100, 900), "sans"),
    F("Figtree", "figtree_n4", W(300, 900), "sans"),
    F("Instrument Sans", "instrument_sans_n4", W(400, 700), "sans"),
    F("Instrument Serif", "instrument_serif_n4", [400], "serif"),
    F("Newsreader", "newsreader_n4", W(200, 800), "serif"),
    F("Crimson Pro", "crimson_pro_n4", W(200, 900), "serif"),
    F("Bodoni Moda", "bodoni_moda_n4", W(400, 900), "serif"),
    F("Alegreya", "alegreya_n4", W(400, 900), "serif"),
    F("Aleo", "aleo_n4", W(100, 900), "slab"),
    F("Zilla Slab", "zilla_slab_n4", W(300, 700), "slab"),
    F("Chivo", "chivo_n4", W(100, 900), "sans"),
    F("Barlow", "barlow_n4", W(100, 900), "sans"),
    F("Noto Sans", "noto_sans_n4", W(100, 900), "sans"),
    // system stacks (Shopify handles sans_serif_n4 / serif / mono): zero font downloads
    { family: "System Sans", shopify: "sans_serif_n4", weights: [400, 700], category: "sans", system: true, stack: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif' },
    { family: "System Serif", shopify: "serif", weights: [400, 700], category: "serif", system: true, stack: '"Iowan Old Style", "Apple Garamond", Baskerville, "Times New Roman", "Droid Serif", Times, serif' },
    { family: "System Mono", shopify: "mono", weights: [400, 700], category: "mono", system: true, stack: 'Menlo, Consolas, Monaco, "Liberation Mono", "Lucida Console", monospace' },
];
export const FONT_LIBRARY: Record<string, FontDef> = Object.fromEntries(FONTS.map((f) => [f.family, f]));

const FALLBACK: Record<FontCategory, string> = {
  serif: 'Georgia, "Times New Roman", serif',
  slab: 'Rockwell, Georgia, serif',
  sans: 'system-ui, -apple-system, "Segoe UI", Arial, sans-serif',
  condensed: '"Arial Narrow", "Helvetica Neue", Arial, sans-serif',
  mono: 'Menlo, Consolas, monospace',
};

/** CSS font-family value for a library family: the family plus a fallback of the same category (less layout shift). */
export function fontStack(family: string): string {
  const f = FONT_LIBRARY[family];
  if (!f) return `"${family}", system-ui, sans-serif`;
  return f.system ? f.stack! : `"${f.family}", ${FALLBACK[f.category]}`;
}

/** Nearest weight the family really has (ties go to the lighter one, like CSS font matching below 400/500). */
export function nearestWeight(family: string, weight: number): number {
  const ws = FONT_LIBRARY[family]?.weights;
  if (!ws?.length) return weight;
  return [...ws].sort((a, b) => Math.abs(a - weight) - Math.abs(b - weight) || a - b)[0];
}

export interface Archetype {
  id: string;
  label: string;
  heading: string;
  body: string;
  headingWeight: number;
  transform: "none" | "uppercase";
  tracking: number;
  radius: number;
  buttonStyle: "solid" | "outline" | "underline";
  spacing: number;
  scale: number;
  baseSize: number;
  neutrals: { background: string; surface: string; text: string; mutedText: string; border: string };
  dark?: boolean;
  heroLayout: "full-bleed" | "split" | "editorial" | "framed";
  rationale: string;
}

export const ARCHETYPES: Archetype[] = [
  { id: "editorial-luxe", label: "Editorial Luxe", heading: "Cormorant", body: "Jost", headingWeight: 400, transform: "none", tracking: 0.01, radius: 0, buttonStyle: "outline", spacing: 1.35, scale: 1.42, baseSize: 16, neutrals: { background: "#f7f4ef", surface: "#efe9e0", text: "#1c1a17", mutedText: "#6b645a", border: "#d9d1c5" }, heroLayout: "editorial", rationale: "Serif ad alto contrasto, molto spazio bianco e bottoni sottili: comunica cura e valore senza urgenza commerciale." },
  { id: "street-bold", label: "Street Bold", heading: "Oswald", body: "Work Sans", headingWeight: 700, transform: "uppercase", tracking: 0.02, radius: 0, buttonStyle: "solid", spacing: 0.95, scale: 1.5, baseSize: 15, neutrals: { background: "#ffffff", surface: "#f2f2f2", text: "#0d0d0d", mutedText: "#5c5c5c", border: "#e0e0e0" }, heroLayout: "full-bleed", rationale: "Titoli condensati maiuscoli e colori pieni: energia da drop, griglie dense per scoprire molti prodotti." },
  { id: "modern-minimal", label: "Modern Minimal", heading: "Jost", body: "Assistant", headingWeight: 500, transform: "none", tracking: -0.01, radius: 4, buttonStyle: "solid", spacing: 1.15, scale: 1.3, baseSize: 16, neutrals: { background: "#ffffff", surface: "#f5f5f3", text: "#171717", mutedText: "#626262", border: "#e6e6e3" }, heroLayout: "split", rationale: "Geometrico e pulito: il prodotto è protagonista, navigazione chiara, ottimo su mobile." },
  { id: "soft-feminine", label: "Soft Feminine", heading: "Playfair Display", body: "Nunito Sans", headingWeight: 400, transform: "none", tracking: 0, radius: 12, buttonStyle: "solid", spacing: 1.2, scale: 1.35, baseSize: 16, neutrals: { background: "#fffaf7", surface: "#f8ede8", text: "#2b2024", mutedText: "#76656a", border: "#efdcd5" }, heroLayout: "framed", rationale: "Serif elegante con angoli morbidi e toni caldi: accogliente, adatto a beauty, intimo e gioielli." },
  { id: "warm-artisan", label: "Warm Artisan", heading: "Lora", body: "Karla", headingWeight: 500, transform: "none", tracking: 0, radius: 6, buttonStyle: "solid", spacing: 1.2, scale: 1.33, baseSize: 17, neutrals: { background: "#fbf8f3", surface: "#f1ebe0", text: "#2a241d", mutedText: "#6f6456", border: "#e3d9c9" }, heroLayout: "split", rationale: "Tipografia calda e materica: racconta origine, mani e territorio. Ideale per food, artigianato e vintage." },
  { id: "fresh-organic", label: "Fresh Organic", heading: "Josefin Sans", body: "Nunito Sans", headingWeight: 700, transform: "none", tracking: 0, radius: 16, buttonStyle: "solid", spacing: 1.15, scale: 1.3, baseSize: 16, neutrals: { background: "#fcfdf9", surface: "#eef3e6", text: "#1f2a1c", mutedText: "#5d6b57", border: "#dde6d2" }, heroLayout: "framed", rationale: "Forme arrotondate e verdi naturali: freschezza, sostenibilità, semplicità d'acquisto." },
  { id: "tech-clean", label: "Tech Clean", heading: "Montserrat", body: "Roboto", headingWeight: 700, transform: "none", tracking: -0.01, radius: 8, buttonStyle: "solid", spacing: 1.05, scale: 1.28, baseSize: 15, neutrals: { background: "#ffffff", surface: "#f4f6f8", text: "#111827", mutedText: "#5b6472", border: "#e3e7ec" }, heroLayout: "split", rationale: "Chiaro e informativo: specifiche leggibili, confronto facile, fiducia tecnica." },
  { id: "playful-color", label: "Playful Color", heading: "Poppins", body: "Nunito Sans", headingWeight: 700, transform: "none", tracking: 0, radius: 20, buttonStyle: "solid", spacing: 1.1, scale: 1.35, baseSize: 16, neutrals: { background: "#fffdf8", surface: "#fff3dc", text: "#1f1b2d", mutedText: "#625c70", border: "#f0e4cc" }, heroLayout: "framed", rationale: "Colori allegri e forme morbide: immediato e giocoso, per bambini, pet e regali." },
];

export function getArchetype(id: string): Archetype {
  return ARCHETYPES.find((a) => a.id === id) ?? ARCHETYPES[2];
}

const norm = (name: string) => name.toLowerCase().replace(/["']/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

export function matchFont(name: string | undefined): FontDef | undefined {
  if (!name) return undefined;
  const n = norm(name);
  if (!n) return undefined;
  // longest family first, so "Instrument Serif" never resolves to a shorter family that shares its prefix
  return Object.values(FONT_LIBRARY).filter((f) => !f.system).sort((a, b) => b.family.length - a.family.length).find((f) => n === f.family.toLowerCase() || n.startsWith(f.family.toLowerCase() + " "));
}

/**
 * Families that are not in the Shopify font library, mapped to the closest family that is. A substitution
 * is always reported (never silent): the brand font can still be uploaded to the theme as a custom font.
 */
const SUBSTITUTES: [RegExp, string][] = [
  [/^(georgia|times|times new roman|garamond|baskerville|palatino|iowan old style|serif)$/, "System Serif"],
  [/^(helvetica|helvetica neue|arial|system ui|segoe ui|san francisco|sf pro( text| display)?|sans serif|ui sans serif|verdana|tahoma)$/, "System Sans"],
  [/mono|courier|consolas|menlo|code\b/, "System Mono"],
  [/^(dm sans|manrope|plus jakarta sans|outfit|urbanist|geist|satoshi|general sans|red hat display|sora|lexend|albert sans|onest)$/, "Figtree"],
  [/^(space grotesk|ibm plex sans|plex sans|public sans|hanken grotesk|schibsted grotesk|bricolage grotesque|be vietnam pro)$/, "Instrument Sans"],
  [/^(anybody|archivo black|archivo expanded|unbounded|syne|familjen grotesk)$/, "Archivo"],
  [/^(bebas neue|anton|barlow condensed|archivo narrow|roboto condensed|fjalla one|league gothic|big shoulders display|saira condensed)$/, "Oswald"],
  [/^(piazzolla|fraunces|source serif( 4| pro)?|literata|lusitana|spectral|gelasio|merriweather serif)$/, "Newsreader"],
  [/^(eb garamond|cormorant garamond|cormorant infant|cardo|sorts mill goudy)$/, "Cormorant"],
  [/^(dm serif display|dm serif text|bodoni|didot|playfair|abril fatface|gloock|young serif)$/, "Bodoni Moda"],
  [/^(roboto slab|bitter|arvo|rokkitt|josefin slab|ibm plex serif|plex serif)$/, "Zilla Slab"],
];

export interface FontResolution {
  font: FontDef;
  requested: string;
  /** exact = the brand family itself; system = a system family, served by the matching system stack; substitute = closest library family; guess = category inferred from the name */
  match: "exact" | "system" | "substitute" | "guess";
}

/** Brand font name → library font, with an explicit record of how it was resolved. Never returns a font silently. */
export function resolveBrandFont(name: string | undefined): FontResolution | undefined {
  if (!name) return undefined;
  const n = norm(name);
  if (!n) return undefined;
  const exact = matchFont(name);
  if (exact) return { font: exact, requested: name, match: "exact" };
  for (const [re, fam] of SUBSTITUTES) if (re.test(n)) return { font: FONT_LIBRARY[fam], requested: name, match: FONT_LIBRARY[fam].system ? "system" : "substitute" };
  const fam = /slab/.test(n) ? "Zilla Slab" : /condensed|narrow|compressed/.test(n) ? "Oswald" : /serif|roman|antiqua|old ?style/.test(n) && !/sans/.test(n) ? "Newsreader" : "Instrument Sans";
  return { font: FONT_LIBRARY[fam], requested: name, match: "guess" };
}
