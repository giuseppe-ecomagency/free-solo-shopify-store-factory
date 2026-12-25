/**
 * Universal Industry Engine — extensible registry.
 * Add a sector by appending an IndustryProfile; nothing else in the pipeline is hard-coded per sector.
 */
import type { CommerceFeatures, SectionType } from "../schema/store";

export interface Subsector {
  id: string;
  label: string;
  keywords: string[];
}

export interface IndustryProfile {
  id: string;
  label: string;
  keywords: string[]; // multilingual, lowercase, matched on word boundaries
  subsectors: Subsector[];
  archetypes: string[]; // preferred design archetypes (see creative/archetypes.ts), best first
  homeSections: SectionType[];
  features: Partial<CommerceFeatures>;
  filters: string[];
  imageRatio: "portrait" | "square" | "landscape";
  metafields: { namespace: string; key: string; type: string; name: string }[];
  demoCategories: string[]; // category names for illustrative demo catalog when no products are documented
  usps: string[]; // i18n keys
  physical: boolean;
}

const base = (o: Partial<IndustryProfile> & Pick<IndustryProfile, "id" | "label" | "keywords">): IndustryProfile => ({
  subsectors: [],
  archetypes: ["modern-minimal", "warm-artisan"],
  // homeSections = POOL of allowed home sections (order is decided per brand by creative/layout.ts)
  homeSections: ["announcement-bar", "hero", "featured-collection", "category-tiles", "collection-list", "immersive-collection", "image-with-text", "editorial-story", "pull-quote", "editorial-chapters", "usp-bar", "testimonials", "newsletter"],
  features: {},
  filters: ["price", "availability"],
  imageRatio: "square",
  metafields: [],
  demoCategories: ["Novità", "Best seller", "Collezione"],
  usps: ["usp.shipping", "usp.returns", "usp.secure", "usp.support"],
  physical: true,
  ...o,
});

export const INDUSTRIES: IndustryProfile[] = [
  base({
    id: "fashion",
    label: "Fashion / Abbigliamento",
    keywords: ["abbigliamento", "moda", "boutique", "fashion", "clothing", "apparel", "vêtements", "mode", "kleidung", "ropa", "moda donna", "moda uomo", "t-shirt", "felpe", "abiti", "dress", "streetwear", "outfit", "collezione", "jeans", "giacche", "capispalla", "maglieria", "knitwear", "vintage", "second hand", "usato", "intimo", "lingerie", "sposa", "cerimonia", "bridal", "sportswear", "activewear", "bambino", "kids wear"],
    archetypes: ["editorial-luxe", "street-bold", "modern-minimal", "soft-feminine"],
    homeSections: ["announcement-bar", "hero", "category-tiles", "immersive-collection", "featured-collection", "lookbook", "lookbook-hotspots", "shop-the-look", "editorial-story", "pull-quote", "editorial-chapters", "image-with-text", "usp-bar", "testimonials", "newsletter"],
    features: { variantsSizeColor: true, sizeGuide: true, lookbook: true, shopTheLook: true, crossSell: true, upsell: true, quickView: true, wishlist: true },
    filters: ["size", "color", "price", "category", "material", "availability"],
    imageRatio: "portrait",
    metafields: [
      { namespace: "custom", key: "material", type: "single_line_text_field", name: "Materiale" },
      { namespace: "custom", key: "fit", type: "single_line_text_field", name: "Vestibilità" },
      { namespace: "custom", key: "care", type: "multi_line_text_field", name: "Cura del capo" },
      { namespace: "custom", key: "model_info", type: "single_line_text_field", name: "Info modella/o" },
    ],
    demoCategories: ["Nuovi arrivi", "Capispalla", "Maglieria", "Pantaloni", "Accessori"],
    usps: ["usp.shipping", "usp.returns", "usp.sizeHelp", "usp.secure"],
  }),
  base({
    id: "footwear",
    label: "Calzature",
    keywords: ["scarpe", "calzature", "sneakers", "shoes", "footwear", "chaussures", "schuhe", "zapatos", "stivali", "boots", "sandali", "mocassini"],
    archetypes: ["street-bold", "modern-minimal", "editorial-luxe"],
    features: { variantsSizeColor: true, sizeGuide: true, crossSell: true, quickView: true, wishlist: true },
    filters: ["size", "color", "price", "category", "availability"],
    metafields: [{ namespace: "custom", key: "material", type: "single_line_text_field", name: "Materiale" }],
    demoCategories: ["Sneakers", "Stivali", "Eleganti", "Sandali"],
    usps: ["usp.shipping", "usp.returns", "usp.sizeHelp", "usp.secure"],
  }),
  base({
    id: "leather-accessories",
    label: "Pelletteria e accessori",
    keywords: ["pelletteria", "borse", "borsa", "bags", "handbags", "leather goods", "maroquinerie", "portafogli", "cinture", "accessori moda", "occhiali"],
    archetypes: ["editorial-luxe", "warm-artisan", "modern-minimal"],
    features: { variantsSizeColor: true, crossSell: true, personalization: true, wishlist: true },
    filters: ["color", "price", "category", "material"],
    metafields: [{ namespace: "custom", key: "material", type: "single_line_text_field", name: "Materiale" }, { namespace: "custom", key: "dimensions", type: "single_line_text_field", name: "Dimensioni" }],
    demoCategories: ["Borse", "Piccola pelletteria", "Cinture", "Accessori"],
  }),
  base({
    id: "luxury",
    label: "Luxury",
    keywords: ["luxury", "lusso", "haute couture", "alta moda", "maison", "atelier", "prêt-à-porter", "luxe"],
    archetypes: ["editorial-luxe", "modern-minimal"],
    homeSections: ["hero", "editorial-story", "pull-quote", "featured-collection", "lookbook", "lookbook-hotspots", "immersive-collection", "category-tiles", "editorial-chapters", "image-with-text", "newsletter"],
    features: { variantsSizeColor: true, sizeGuide: true, lookbook: true, wishlist: true, personalization: true },
    filters: ["size", "color", "category"],
    imageRatio: "portrait",
    demoCategories: ["Collezione", "Atelier", "Accessori"],
    usps: ["usp.concierge", "usp.shipping", "usp.giftWrap", "usp.secure"],
  }),
  base({
    id: "jewelry",
    label: "Gioielleria",
    keywords: ["gioielli", "gioielleria", "jewelry", "jewellery", "bijoux", "schmuck", "joyería", "anelli", "collane", "orecchini", "bracciali", "oro", "argento", "diamanti", "orologi", "watches", "oreficeria"],
    archetypes: ["editorial-luxe", "soft-feminine", "modern-minimal"],
    homeSections: ["announcement-bar", "hero", "category-tiles", "immersive-collection", "featured-collection", "editorial-story", "pull-quote", "editorial-chapters", "image-with-text", "lookbook-hotspots", "shop-the-look", "usp-bar", "testimonials", "newsletter"],
    features: { variantsSizeColor: true, sizeGuide: true, personalization: true, wishlist: true, crossSell: true },
    filters: ["material", "price", "category", "stone"],
    metafields: [
      { namespace: "custom", key: "metal", type: "single_line_text_field", name: "Metallo" },
      { namespace: "custom", key: "stone", type: "single_line_text_field", name: "Pietra" },
      { namespace: "custom", key: "certificate", type: "single_line_text_field", name: "Certificato" },
    ],
    demoCategories: ["Anelli", "Collane", "Orecchini", "Bracciali"],
    usps: ["usp.certified", "usp.giftWrap", "usp.shipping", "usp.secure"],
  }),
  base({
    id: "beauty",
    label: "Beauty / Cosmetica",
    keywords: ["cosmetica", "cosmetici", "beauty", "make-up", "makeup", "trucco", "profumi", "fragranze", "parfum", "kosmetik", "belleza", "nail", "unghie", "capelli", "haircare", "barber", "estetica"],
    subsectors: [{ id: "fragrance", label: "Profumeria", keywords: ["profumi", "fragranze", "parfum", "eau de"] }, { id: "makeup", label: "Make-up", keywords: ["make-up", "makeup", "rossetto", "trucco"] }],
    archetypes: ["soft-feminine", "modern-minimal", "editorial-luxe"],
    features: { variantsSizeColor: true, ingredients: true, subscriptions: true, crossSell: true, upsell: true },
    filters: ["category", "skin-type", "price", "availability"],
    metafields: [{ namespace: "custom", key: "ingredients", type: "multi_line_text_field", name: "INCI / Ingredienti" }, { namespace: "custom", key: "how_to_use", type: "multi_line_text_field", name: "Modo d'uso" }],
    demoCategories: ["Viso", "Corpo", "Make-up", "Kit regalo"],
    usps: ["usp.shipping", "usp.samples", "usp.crueltyCheck", "usp.secure"],
  }),
  base({
    id: "skincare",
    label: "Skincare",
    keywords: ["skincare", "skin care", "cura della pelle", "siero", "serum", "crema viso", "dermocosmesi", "soins", "hautpflege", "cuidado de la piel", "cosmetica naturale", "bio cosmetics"],
    archetypes: ["soft-feminine", "modern-minimal"],
    features: { ingredients: true, subscriptions: true, crossSell: true, upsell: true },
    filters: ["skin-type", "concern", "price"],
    metafields: [{ namespace: "custom", key: "ingredients", type: "multi_line_text_field", name: "INCI / Ingredienti" }, { namespace: "custom", key: "skin_type", type: "single_line_text_field", name: "Tipo di pelle" }],
    demoCategories: ["Detergenti", "Sieri", "Creme", "Routine"],
    usps: ["usp.shipping", "usp.samples", "usp.secure", "usp.support"],
  }),
  base({
    id: "food",
    label: "Food & Beverage",
    keywords: ["food", "alimentari", "gastronomia", "prodotti tipici", "pasta", "olio", "vino", "wine", "caffè", "coffee", "dolci", "pasticceria", "forno", "panificio", "cioccolato", "salumi", "formaggi", "conserve", "miele", "birra", "épicerie", "lebensmittel", "alimentos", "enoteca", "delicatessen", "specialità"],
    subsectors: [{ id: "wine", label: "Vino e bevande", keywords: ["vino", "wine", "cantina", "birra", "liquori", "enoteca"] }, { id: "bakery", label: "Pasticceria e forno", keywords: ["pasticceria", "forno", "dolci", "panificio", "bakery"] }],
    archetypes: ["warm-artisan", "fresh-organic", "modern-minimal"],
    homeSections: ["announcement-bar", "hero", "category-tiles", "immersive-collection", "featured-collection", "editorial-story", "pull-quote", "editorial-chapters", "image-with-text", "usp-bar", "testimonials", "faq", "newsletter"],
    features: { subscriptions: true, ingredients: true, crossSell: true, upsell: true },
    filters: ["category", "price", "diet", "availability"],
    imageRatio: "square",
    metafields: [
      { namespace: "custom", key: "ingredients", type: "multi_line_text_field", name: "Ingredienti" },
      { namespace: "custom", key: "allergens", type: "single_line_text_field", name: "Allergeni" },
      { namespace: "custom", key: "origin", type: "single_line_text_field", name: "Origine" },
      { namespace: "custom", key: "net_weight", type: "single_line_text_field", name: "Peso netto" },
    ],
    demoCategories: ["Specialità", "Box regalo", "Dispensa", "Dolci"],
    usps: ["usp.freshShipping", "usp.origin", "usp.giftBox", "usp.secure"],
  }),
  base({
    id: "furniture",
    label: "Arredamento e design",
    keywords: ["arredamento", "mobili", "furniture", "design d'interni", "interior", "home decor", "complementi d'arredo", "divani", "tavoli", "sedie", "illuminazione", "lighting", "meubles", "möbel", "muebles", "falegnameria", "casa"],
    archetypes: ["modern-minimal", "warm-artisan", "editorial-luxe"],
    homeSections: ["announcement-bar", "hero", "category-tiles", "immersive-collection", "collection-list", "featured-collection", "editorial-story", "pull-quote", "editorial-chapters", "image-with-text", "lookbook-hotspots", "shop-the-look", "usp-bar", "testimonials", "faq", "newsletter"],
    features: { dimensions: true, crossSell: true, b2bQuote: true, personalization: true },
    filters: ["category", "material", "color", "price", "room"],
    imageRatio: "landscape",
    metafields: [
      { namespace: "custom", key: "dimensions", type: "single_line_text_field", name: "Dimensioni (LxPxH)" },
      { namespace: "custom", key: "material", type: "single_line_text_field", name: "Materiale" },
      { namespace: "custom", key: "lead_time", type: "single_line_text_field", name: "Tempi di produzione" },
    ],
    demoCategories: ["Soggiorno", "Zona notte", "Illuminazione", "Complementi"],
    usps: ["usp.whiteGlove", "usp.madeToOrder", "usp.consult", "usp.secure"],
  }),
  base({ id: "electronics", label: "Elettronica", keywords: ["elettronica", "electronics", "smartphone", "computer", "gadget", "audio", "hi-fi", "accessori tech", "électronique", "elektronik"], archetypes: ["tech-clean", "modern-minimal"], features: { crossSell: true, upsell: true, dimensions: true }, filters: ["brand", "price", "category", "availability"], demoCategories: ["Audio", "Accessori", "Smart home"], usps: ["usp.warranty", "usp.shipping", "usp.support", "usp.secure"] }),
  base({ id: "sports", label: "Sport e outdoor", keywords: ["sport", "fitness", "outdoor", "bici", "bicycle", "running", "palestra", "trekking", "sci", "surf", "yoga", "calcio"], archetypes: ["street-bold", "tech-clean"], features: { variantsSizeColor: true, sizeGuide: true, crossSell: true }, filters: ["size", "sport", "price", "brand"], demoCategories: ["Running", "Outdoor", "Fitness", "Accessori"] }),
  base({ id: "pet", label: "Pet", keywords: ["animali", "pet", "cani", "gatti", "dog", "cat", "toelettatura", "pet shop", "crocchette", "animaux", "tierbedarf"], archetypes: ["playful-color", "fresh-organic"], features: { subscriptions: true, variantsSizeColor: true, ingredients: true }, filters: ["animal", "category", "price"], demoCategories: ["Cani", "Gatti", "Alimentazione", "Giochi"] }),
  base({ id: "toys", label: "Giocattoli", keywords: ["giocattoli", "toys", "giochi", "jouets", "spielzeug", "juguetes", "peluche", "educativi"], archetypes: ["playful-color"], features: { crossSell: true }, filters: ["age", "category", "price"], demoCategories: ["0-3 anni", "Creatività", "Giochi da tavolo"] }),
  base({ id: "books", label: "Libri", keywords: ["libri", "libreria", "books", "bookstore", "librairie", "buchhandlung", "editore", "casa editrice", "fumetti"], archetypes: ["editorial-luxe", "warm-artisan"], features: { crossSell: true, digitalDelivery: true }, filters: ["genre", "author", "price"], imageRatio: "portrait", demoCategories: ["Narrativa", "Saggistica", "Ragazzi"] }),
  base({ id: "stationery", label: "Cartoleria", keywords: ["cartoleria", "stationery", "papeterie", "quaderni", "agende", "penne", "carta", "inviti"], archetypes: ["warm-artisan", "playful-color"], features: { personalization: true, crossSell: true }, filters: ["category", "price"], demoCategories: ["Quaderni", "Agende", "Scrittura"] }),
  base({ id: "gardening", label: "Giardinaggio", keywords: ["giardinaggio", "piante", "vivaio", "garden", "gardening", "plants", "fiori", "fiorista", "semi", "jardin", "garten"], archetypes: ["fresh-organic", "warm-artisan"], features: { crossSell: true }, filters: ["category", "light", "price"], demoCategories: ["Piante da interno", "Esterno", "Vasi"] }),
  base({ id: "automotive", label: "Accessori auto e moto", keywords: ["ricambi", "accessori auto", "automotive", "car parts", "moto", "motorcycle", "tuning", "pneumatici", "autoricambi"], archetypes: ["tech-clean", "street-bold"], features: { b2bQuote: true }, filters: ["vehicle", "brand", "category", "price"], demoCategories: ["Interni", "Esterni", "Cura auto"] }),
  base({ id: "artisan", label: "Artigianato", keywords: ["artigianato", "artigianale", "handmade", "fatto a mano", "ceramica", "ceramiche", "artisan", "laboratorio", "bottega", "fait main", "handgemacht", "hecho a mano", "candele", "saponi"], archetypes: ["warm-artisan", "modern-minimal"], features: { personalization: true, crossSell: true }, filters: ["category", "material", "price"], demoCategories: ["Pezzi unici", "Casa", "Regali"], usps: ["usp.handmade", "usp.shipping", "usp.giftWrap", "usp.secure"] }),
  base({ id: "digital", label: "Prodotti digitali", keywords: ["ebook", "corso online", "course", "template", "preset", "download", "digitale", "digital product", "printable", "software"], archetypes: ["tech-clean", "modern-minimal"], features: { digitalDelivery: true, upsell: true }, filters: ["category", "price"], demoCategories: ["Corsi", "Template", "Risorse"], physical: false, usps: ["usp.instant", "usp.secure", "usp.support", "usp.updates"] }),
  base({ id: "b2b", label: "B2B / Ingrosso", keywords: ["ingrosso", "wholesale", "b2b", "forniture", "distribuzione", "rivenditori", "horeca", "grossiste", "großhandel", "mayorista"], archetypes: ["tech-clean", "modern-minimal"], features: { b2bQuote: true }, filters: ["category", "brand", "availability"], demoCategories: ["Catalogo", "Forniture", "Novità"], usps: ["usp.b2bPricing", "usp.fastQuote", "usp.shipping", "usp.support"] }),
  base({ id: "general", label: "Altro / Generico", keywords: [], archetypes: ["modern-minimal", "warm-artisan"] }),
];

export function getIndustry(id: string): IndustryProfile {
  return INDUSTRIES.find((i) => i.id === id) ?? INDUSTRIES.find((i) => i.id === "general")!;
}

/**
 * A Design Engine brand kit carries identity, not a catalogue: the product lines of the sector ("Running",
 * "Fitness" for anything classified as sport) would be invented for that brand. Until the client's catalogue
 * arrives, the illustrative products are grouped under names that claim nothing about what the brand sells.
 */
export const NEUTRAL_DEMO_CATEGORIES = ["Novità", "Selezione", "Collezione"];
export function industryForBrand(dna: { industry: { value: string }; brandKit?: unknown }): IndustryProfile {
  const industry = getIndustry(dna.industry.value);
  return dna.brandKit ? { ...industry, demoCategories: NEUTRAL_DEMO_CATEGORIES } : industry;
}
