/**
 * Design archetypes: curated, professional starting points combined dynamically with brand signals.
 * Fonts are limited to families available both on Google Fonts (preview) and in the Shopify font
 * library (theme `font_picker`), so preview and exported theme match.
 */
export interface FontDef {
  family: string; // Google Fonts family
  shopify: string; // Shopify font_picker handle
  weights: number[];
}

export const FONT_LIBRARY: Record<string, FontDef> = {
  "Cormorant": { family: "Cormorant", shopify: "cormorant_n4", weights: [400, 600] },
  "Playfair Display": { family: "Playfair Display", shopify: "playfair_display_n4", weights: [400, 700] },
  "Lora": { family: "Lora", shopify: "lora_n4", weights: [400, 700] },
  "Libre Baskerville": { family: "Libre Baskerville", shopify: "libre_baskerville_n4", weights: [400, 700] },
  "Montserrat": { family: "Montserrat", shopify: "montserrat_n4", weights: [400, 700] },
  "Jost": { family: "Jost", shopify: "jost_n4", weights: [400, 500, 700] },
  "Work Sans": { family: "Work Sans", shopify: "work_sans_n4", weights: [400, 600] },
  "Karla": { family: "Karla", shopify: "karla_n4", weights: [400, 700] },
  "Assistant": { family: "Assistant", shopify: "assistant_n4", weights: [400, 700] },
  "Oswald": { family: "Oswald", shopify: "oswald_n4", weights: [400, 700] },
  "Poppins": { family: "Poppins", shopify: "poppins_n4", weights: [400, 600, 700] },
  "Nunito Sans": { family: "Nunito Sans", shopify: "nunito_sans_n4", weights: [400, 700] },
  "Josefin Sans": { family: "Josefin Sans", shopify: "josefin_sans_n4", weights: [400, 700] },
  "Raleway": { family: "Raleway", shopify: "raleway_n4", weights: [400, 700] },
  "Open Sans": { family: "Open Sans", shopify: "open_sans_n4", weights: [400, 700] },
  "Roboto": { family: "Roboto", shopify: "roboto_n4", weights: [400, 700] },
  "Lato": { family: "Lato", shopify: "lato_n4", weights: [400, 700] },
  "Merriweather": { family: "Merriweather", shopify: "merriweather_n4", weights: [400, 700] },
  "Crimson Text": { family: "Crimson Text", shopify: "crimson_text_n4", weights: [400, 600] },
  "Archivo": { family: "Archivo", shopify: "archivo_n4", weights: [400, 700] },
};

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

export function matchFont(name: string | undefined): FontDef | undefined {
  if (!name) return undefined;
  const n = name.toLowerCase().replace(/[^a-z ]/g, "").trim();
  return Object.values(FONT_LIBRARY).find((f) => f.family.toLowerCase() === n || n.startsWith(f.family.toLowerCase()));
}
