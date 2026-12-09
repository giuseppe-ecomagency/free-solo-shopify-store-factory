/**
 * Fashion Engine — specialised rules for apparel, footwear, leather goods and accessories:
 * subsector detection, positioning-aware communication, size systems, lookbook / shop-the-look,
 * capsule & seasonal collections, filters and cross/upsell logic.
 */

export interface FashionSubsector {
  id: string;
  label: string;
  keywords: string[];
  positioning: "value" | "mid" | "premium" | "luxury";
  archetype: string;
  voice: string[];
  sizeSystem: "alpha" | "eu-numeric" | "shoe-eu" | "kids-age" | "lingerie" | "one-size";
}

export const FASHION_SUBSECTORS: FashionSubsector[] = [
  { id: "luxury", label: "Luxury", keywords: ["luxury", "lusso", "maison", "atelier", "haute couture", "alta moda", "sartoria", "made in italy", "cashmere", "seta"], positioning: "luxury", archetype: "editorial-luxe", voice: ["raffinato", "essenziale", "evocativo"], sizeSystem: "eu-numeric" },
  { id: "streetwear", label: "Streetwear", keywords: ["streetwear", "street", "drop", "hype", "urban", "skate", "oversize", "hoodie", "felpe"], positioning: "mid", archetype: "street-bold", voice: ["diretto", "energico", "community"], sizeSystem: "alpha" },
  { id: "vintage", label: "Vintage", keywords: ["vintage", "retro", "anni 80", "anni 90", "archivio", "rare"], positioning: "mid", archetype: "warm-artisan", voice: ["narrativo", "autentico", "curioso"], sizeSystem: "alpha" },
  { id: "second-hand", label: "Second hand", keywords: ["second hand", "usato", "seconda mano", "pre-loved", "preloved", "resale", "circular"], positioning: "value", archetype: "warm-artisan", voice: ["sostenibile", "trasparente", "amichevole"], sizeSystem: "alpha" },
  { id: "multibrand", label: "Boutique multibrand", keywords: ["multibrand", "multimarca", "boutique", "concept store", "selezione di brand", "brands"], positioning: "premium", archetype: "modern-minimal", voice: ["curato", "consulenziale", "elegante"], sizeSystem: "alpha" },
  { id: "fast-fashion", label: "Fast fashion", keywords: ["fast fashion", "tendenze", "trend", "low cost", "nuovi arrivi ogni settimana"], positioning: "value", archetype: "street-bold", voice: ["veloce", "trend", "accessibile"], sizeSystem: "alpha" },
  { id: "sportswear", label: "Sportswear", keywords: ["sportswear", "activewear", "athleisure", "leggings", "tecnico", "performance"], positioning: "mid", archetype: "street-bold", voice: ["dinamico", "motivante", "tecnico"], sizeSystem: "alpha" },
  { id: "lingerie", label: "Intimo", keywords: ["intimo", "lingerie", "underwear", "reggiseno", "pigiami", "homewear"], positioning: "mid", archetype: "soft-feminine", voice: ["delicato", "inclusivo", "rassicurante"], sizeSystem: "lingerie" },
  { id: "ceremony", label: "Cerimonia", keywords: ["cerimonia", "sposa", "sposo", "bridal", "abiti da sera", "matrimonio", "wedding", "comunione"], positioning: "premium", archetype: "editorial-luxe", voice: ["emozionale", "elegante", "consulenziale"], sizeSystem: "eu-numeric" },
  { id: "kids", label: "Bambino", keywords: ["bambino", "bambini", "bimbi", "kids", "baby", "neonato", "junior"], positioning: "mid", archetype: "playful-color", voice: ["tenero", "pratico", "rassicurante"], sizeSystem: "kids-age" },
  { id: "menswear", label: "Uomo", keywords: ["uomo", "menswear", "men's", "camicie", "sartoriale"], positioning: "premium", archetype: "modern-minimal", voice: ["sobrio", "competente", "classico"], sizeSystem: "eu-numeric" },
  { id: "womenswear", label: "Donna", keywords: ["donna", "womenswear", "women", "abiti", "gonne", "femminile"], positioning: "mid", archetype: "soft-feminine", voice: ["caldo", "ispirazionale", "elegante"], sizeSystem: "alpha" },
  { id: "footwear", label: "Calzature", keywords: ["scarpe", "calzature", "sneakers", "stivali", "sandali", "footwear"], positioning: "mid", archetype: "modern-minimal", voice: ["preciso", "stiloso"], sizeSystem: "shoe-eu" },
  { id: "leather", label: "Pelletteria", keywords: ["pelletteria", "borse", "pelle", "leather", "cinture", "portafogli"], positioning: "premium", archetype: "editorial-luxe", voice: ["artigianale", "raffinato"], sizeSystem: "one-size" },
  { id: "accessories", label: "Accessori", keywords: ["accessori", "cappelli", "sciarpe", "foulard", "occhiali", "bijoux"], positioning: "mid", archetype: "modern-minimal", voice: ["stiloso", "versatile"], sizeSystem: "one-size" },
];

export function detectFashionSubsector(text: string): FashionSubsector | undefined {
  const t = text.toLowerCase();
  let best: FashionSubsector | undefined;
  let bestScore = 0;
  for (const s of FASHION_SUBSECTORS) {
    const score = s.keywords.reduce((a, k) => a + (t.includes(k) ? (k.includes(" ") ? 2 : 1) : 0), 0);
    if (score > bestScore) {
      best = s;
      bestScore = score;
    }
  }
  return best;
}

export const SIZE_SYSTEMS: Record<FashionSubsector["sizeSystem"], { label: string; sizes: string[]; table: { headers: string[]; rows: string[][] } }> = {
  alpha: { label: "Taglie internazionali", sizes: ["XS", "S", "M", "L", "XL"], table: { headers: ["Taglia", "IT", "Petto (cm)", "Vita (cm)", "Fianchi (cm)"], rows: [["XS", "38", "80-84", "62-66", "86-90"], ["S", "40", "84-88", "66-70", "90-94"], ["M", "42", "88-92", "70-74", "94-98"], ["L", "44", "92-96", "74-78", "98-102"], ["XL", "46", "96-100", "78-82", "102-106"]] } },
  "eu-numeric": { label: "Taglie italiane", sizes: ["40", "42", "44", "46", "48"], table: { headers: ["IT", "FR", "UK", "US"], rows: [["40", "36", "8", "4"], ["42", "38", "10", "6"], ["44", "40", "12", "8"], ["46", "42", "14", "10"], ["48", "44", "16", "12"]] } },
  "shoe-eu": { label: "Numerazione EU", sizes: ["37", "38", "39", "40", "41", "42", "43"], table: { headers: ["EU", "UK", "US", "Piede (cm)"], rows: [["37", "4", "6.5", "23.5"], ["38", "5", "7.5", "24"], ["39", "6", "8.5", "25"], ["40", "6.5", "9", "25.5"], ["41", "7.5", "10", "26.5"], ["42", "8", "10.5", "27"], ["43", "9", "11.5", "27.5"]] } },
  "kids-age": { label: "Taglie bambino", sizes: ["2A", "4A", "6A", "8A", "10A"], table: { headers: ["Età", "Altezza (cm)"], rows: [["2A", "92"], ["4A", "104"], ["6A", "116"], ["8A", "128"], ["10A", "140"]] } },
  lingerie: { label: "Taglie intimo", sizes: ["1", "2", "3", "4", "5"], table: { headers: ["Taglia", "Sottoseno (cm)"], rows: [["1", "63-67"], ["2", "68-72"], ["3", "73-77"], ["4", "78-82"], ["5", "83-87"]] } },
  "one-size": { label: "Taglia unica", sizes: ["Unica"], table: { headers: ["Taglia"], rows: [["Unica"]] } },
};

export const SEASON_LABELS = {
  it: (d = new Date()) => (d.getMonth() >= 1 && d.getMonth() <= 6 ? `Primavera-Estate ${d.getFullYear()}` : `Autunno-Inverno ${d.getMonth() <= 0 ? d.getFullYear() - 1 : d.getFullYear()}`),
};

/** Communication guidelines by positioning: used by the creative director for copy. */
export const POSITIONING_COPY = {
  luxury: { cta: "discover", urgency: false, discounts: false, density: "airy", note: "Niente sconti né urgenza: storytelling, materiali, artigianalità." },
  premium: { cta: "discover", urgency: false, discounts: false, density: "airy", note: "Qualità e servizio: consulenza, cura, selezione." },
  mid: { cta: "shop", urgency: true, discounts: true, density: "balanced", note: "Novità, outfit e cross-selling; promo con misura." },
  value: { cta: "shop", urgency: true, discounts: true, density: "dense", note: "Prezzo, assortimento, novità frequenti; urgenza moderata." },
} as const;

/** Builds outfit groups (shop-the-look) from complementary categories, never inventing products. */
export function buildLooks<T extends { id: string; productType?: string; tags: string[] }>(products: T[], max = 3): string[][] {
  const groups = new Map<string, T[]>();
  for (const p of products) {
    const k = (p.productType || p.tags[0] || "altro").toLowerCase();
    groups.set(k, [...(groups.get(k) || []), p]);
  }
  const lists = [...groups.values()];
  const looks: string[][] = [];
  for (let i = 0; i < max; i++) {
    const look = lists.map((l) => l[i % l.length]).filter(Boolean).slice(0, 3).map((p) => p.id);
    if (look.length >= 2 && !looks.some((x) => x.join() === look.join())) looks.push(look);
  }
  if (!looks.length && products.length >= 2) looks.push(products.slice(0, 3).map((p) => p.id));
  return looks;
}

/* ------------------------------------------------------------------ from source data only */

const SIZE_OPTION = /^(size|taglia|taglie|misura|numero|größe|talla|taille)$/i;
type SizeSystemId = FashionSubsector["sizeSystem"];

/** Sizes the brand actually sells (variant options of documented products), in a stable order. */
export function observedSizes(products: { options?: { name: string; values: string[] }[] }[]): { sizes: string[]; system?: SizeSystemId } {
  const seen = new Set<string>();
  for (const p of products) for (const o of p.options ?? []) if (SIZE_OPTION.test(o.name.trim())) for (const v of o.values) seen.add(v.trim().toUpperCase());
  const sizes = [...seen].filter(Boolean).slice(0, 30);
  if (!sizes.length) return { sizes: [] };
  const ALPHA = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "3XL"];
  const num = sizes.map((s) => Number(s.replace(",", ".")));
  let system: SizeSystemId | undefined;
  if (sizes.every((s) => ALPHA.includes(s))) system = "alpha";
  else if (sizes.every((s) => /^\d{1,2}\s?(A|ANNI|Y|M|MESI)$/.test(s))) system = "kids-age";
  else if (num.every((n) => n >= 34 && n <= 48 && (n * 2) % 1 === 0) && num.some((n) => n % 2 === 1 || n % 1 !== 0)) system = "shoe-eu";
  else if (num.every((n) => n >= 36 && n <= 60 && n % 2 === 0)) system = "eu-numeric";
  else if (sizes.length === 1 && /UNICA|ONE ?SIZE|TU/.test(sizes[0])) system = "one-size";
  const order = (s: string) => (ALPHA.includes(s) ? ALPHA.indexOf(s) : Number.parseFloat(s.replace(",", ".")) || 99);
  return { sizes: sizes.sort((a, b) => order(a) - order(b)), system };
}

/**
 * Product attributes stated by the brand itself (materials, origin, certifications), for any sector.
 * Each hit keeps its evidence sentence and source URL; nothing is inferred beyond the literal text.
 */
const ATTRIBUTE_LEXICON: { label: string; re: RegExp }[] = [
  // textiles & leather (fashion, home)
  ...["cotone biologico", "cotone", "lino", "seta", "lana merino", "lana", "cashmere", "viscosa", "denim", "pelle", "camoscio", "nappa", "velluto", "jersey"].map((w) => ({ label: w, re: new RegExp(`\\b${w}\\b`, "i") })),
  // metals & stones (jewelry)
  { label: "oro 18kt", re: /\boro\s?(18\s?k(t|arati)?|750)\b/i }, { label: "argento 925", re: /\bargento\s?(925|sterling)\b/i }, { label: "acciaio inossidabile", re: /\bacciaio\s(inox|inossidabile)\b/i },
  // food & beauty
  { label: "DOP", re: /\bD\.?O\.?P\.?\b/ }, { label: "IGP", re: /\bI\.?G\.?P\.?\b/ }, { label: "biologico", re: /\b(biologico|bio certificato|organic)\b/i }, { label: "vegan", re: /\bvegan[oa]?\b/i }, { label: "cruelty free", re: /\bcruelty[- ]free\b/i },
  // origin
  { label: "Made in Italy", re: /\b(made in italy|prodott[oa] in italia|fatt[oa] a mano in italia)\b/i }, { label: "fatto a mano", re: /\b(fatt[oa] a mano|handmade|artigianal[ei])\b/i },
];

export interface StatedAttribute {
  label: string;
  count: number;
  evidence: string;
  sourceUrl?: string;
}

export function statedAttributes(products: { title: string; description?: string; tags?: string[]; sourceUrl?: string }[], max = 6): StatedAttribute[] {
  const out = new Map<string, StatedAttribute>();
  for (const p of products) {
    const text = `${p.title}. ${p.description ?? ""}. ${(p.tags ?? []).join(", ")}`;
    const taken = new Set<string>();
    for (const a of ATTRIBUTE_LEXICON) {
      const m = a.re.exec(text);
      if (!m || [...taken].some((t) => t.includes(a.label))) continue; // "cotone biologico" beats "cotone"
      taken.add(a.label);
      const sentence = text.slice(Math.max(0, text.lastIndexOf(".", m.index) + 1), text.indexOf(".", m.index + 1) > 0 ? text.indexOf(".", m.index + 1) : undefined).trim();
      const prev = out.get(a.label);
      out.set(a.label, prev ? { ...prev, count: prev.count + 1 } : { label: a.label, count: 1, evidence: sentence.slice(0, 200), sourceUrl: p.sourceUrl });
    }
  }
  return [...out.values()].sort((a, b) => b.count - a.count).slice(0, max);
}
