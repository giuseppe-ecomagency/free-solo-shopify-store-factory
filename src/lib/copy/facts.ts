/**
 * Copy fact extractor (deterministic).
 *
 * Reads ONLY the brand's own texts (tagline, description, verified `distinctive` / `copyFacts`,
 * documented products) and finds literal mentions of materials, places, processes, products,
 * inspirations, audiences, workshops and years. Every hit keeps the sentence it was read from
 * (evidence) and the source, so copy built on it can be traced back to the brand's words.
 * Nothing is inferred beyond the literal text; facts from other brands' words are never mixed in.
 */
import type { BrandDNA, Fact, Locale, Provenance } from "../schema/store";

export type FactKind = "product" | "material" | "place" | "process" | "inspiration" | "audience" | "workshop" | "year";
export type Lang = "it" | "en";

export interface Hit {
  kind: FactKind;
  /** canonical id used to dedupe (e.g. "mat:lana") */
  id: string;
  /** literal text matched in the brand's own words */
  literal: string;
  /** position in the sentence */
  index: number;
  /** localized surface forms usable in copy (missing locale = not usable in that locale) */
  forms: Partial<Record<Lang, Record<string, string>>>;
  /** materials: connector ("in" for matter, "con" for ingredients) */
  connector?: "in" | "with";
}

export interface Cluster {
  sentence: string;
  source: string;
  origin: "tagline" | "description" | "distinctive" | "copyFact" | "product";
  lang: Lang;
  hits: Hit[];
}

export interface CopyFactSet {
  brand: string;
  clusters: Cluster[];
  /** all hits, deduped by id, ordered by first appearance (tagline/description first) */
  all: Hit[];
  /** verbatim brand sentences usable as quotes (short, specific) */
  signatures: { text: string; lang: Lang; source: string }[];
  tagline?: { text: string; lang: Lang; source: string };
  /** brand texts: claims found here are allowed in copy */
  sources: string[];
}

export interface ProductLike {
  title: string;
  description?: string;
  productType?: string;
  tags?: string[];
  isDemo?: boolean;
}

/* ----------------------------------------------------------------- lexicons */

const IT_STOP = /\b(il|lo|la|gli|le|di|del|della|dei|delle|e|con|per|nel|nella|dal|dalla|un|una|che|sono|ogni|nostro|nostra|nostri)\b/gi;
const EN_STOP = /\b(the|of|and|with|for|from|our|we|is|are|each|every|made|by|to)\b/gi;
export function langOf(s: string, fallback: Lang = "it"): Lang {
  const it = (s.match(IT_STOP) ?? []).length;
  const en = (s.match(EN_STOP) ?? []).length;
  return en > it ? "en" : it > en ? "it" : fallback;
}

const wb = (alts: string) => new RegExp(`(?<![\\p{L}\\d-])(?:${alts})(?![\\p{L}\\d-])`, "iu");

/** [it canonical, en canonical, it regex alternatives, en regex alternatives] */
const PRODUCTS: [string, string, string, string][] = [
  // fashion
  ["capispalla", "outerwear", "capispalla", "outerwear"], ["cappotti", "coats", "cappott[oi]", "coats?"], ["giacche", "jackets", "giacc(?:a|he)", "jackets?"], ["maglieria", "knitwear", "maglieria", "knitwear"],
  ["maglioni", "jumpers", "maglion[ei]", "jumpers?|sweaters?"], ["abiti", "dresses", "abit[oi]", "dress(?:es)?"], ["camicie", "shirts", "camici(?:a|e)", "shirts?"], ["pantaloni", "trousers", "pantalon[ei]", "trousers|pants"],
  ["gonne", "skirts", "gonn[ae]", "skirts?"], ["felpe", "sweatshirts", "felp[ae]", "sweatshirts?|hoodies?"], ["t-shirt", "t-shirts", "t-?shirts?", "t-?shirts?|tees"], ["jeans", "jeans", "jeans", "jeans"],
  ["borse", "bags", "bors[ae]", "bags?|handbags?"], ["cinture", "belts", "cintur[ae]", "belts?"], ["portafogli", "wallets", "portafogli?", "wallets?"], ["scarpe", "shoes", "scarp[ae]", "shoes?"],
  ["sneakers", "sneakers", "sneakers?", "sneakers?|trainers"], ["stivali", "boots", "stival[ei]", "boots?"], ["sandali", "sandals", "sandal[oi]", "sandals?"], ["mocassini", "loafers", "mocassin[oi]", "loafers?"],
  ["foulard", "scarves", "foulard|sciarp[ae]", "scarf|scarves"], ["cappelli", "hats", "cappell[oi]", "hats?"], ["costumi", "swimwear", "costumi da bagno|costumi", "swimwear"], ["intimo", "lingerie", "intimo|lingerie", "underwear"],
  // jewelry
  ["anelli", "rings", "anell[oi]", "rings?"], ["collane", "necklaces", "collan[ae]", "necklaces?"], ["orecchini", "earrings", "orecchin[oi]", "earrings?"], ["bracciali", "bracelets", "braccial[ei]", "bracelets?"],
  ["ciondoli", "pendants", "ciondol[oi]", "pendants?|charms?"], ["orologi", "watches", "orolog(?:io|i)", "watches"], ["fedi", "wedding bands", "fedi nuziali|fedi", "wedding bands?"],
  // beauty
  ["sieri", "serums", "sier[oi]", "serums?"], ["creme viso", "face creams", "crem[ae] viso", "face creams?"], ["creme", "creams", "crem[ae]", "creams?|moisturi[sz]ers?"], ["detergenti", "cleansers", "detergent[ei]", "cleansers?"],
  ["maschere", "masks", "masc?her[ae] viso|masc?her[ae]", "face masks?|masks?"], ["tonici", "toners", "tonic[oi]", "toners?"], ["profumi", "fragrances", "profum[oi]|fragranz[ae]", "fragrances?|perfumes?"], ["rossetti", "lipsticks", "rossett[oi]", "lipsticks?"],
  ["saponi", "soaps", "sapon[ei]", "soaps?"], ["oli corpo", "body oils", "oli[o]? (?:per il )?corpo", "body oils?"], ["shampoo", "shampoos", "shampoo", "shampoos?"],
  // food
  ["olio extravergine", "extra virgin olive oil", "olio extra ?vergine(?: di oliva)?|olio evo", "extra[- ]virgin olive oil|olive oil"], ["conserve", "preserves", "conserv[ae]", "preserves"], ["pasta", "pasta", "pasta", "pasta"],
  ["vini", "wines", "vin[oi]", "wines?"], ["miele", "honey", "miele", "honey"], ["caffè", "coffee", "caff[eè]", "coffee"], ["cioccolato", "chocolate", "cioccolat[oi]", "chocolates?"],
  ["biscotti", "biscuits", "biscott[oi]", "biscuits?|cookies?"], ["formaggi", "cheeses", "formagg(?:io|i)", "cheeses?"], ["salumi", "cured meats", "salumi", "cured meats?|charcuterie"], ["confetture", "jams", "confettur[ae]|marmellat[ae]", "jams?|marmalades?"],
  ["tè e tisane", "teas", "t[eè] e tisane|tisane", "teas?|infusions?"], ["liquori", "liqueurs", "liquor[ei]", "liqueurs?"], ["birre", "beers", "birr[ae]", "beers?"], ["box regalo", "gift boxes", "box regalo|confezioni regalo", "gift box(?:es)?|hampers?"],
  ["panettoni", "panettone", "panetton[ei]", "panettone"], ["taralli", "taralli", "taralli", "taralli"], ["dolci", "sweets", "dolci", "sweets|pastries"],
  // home
  ["complementi d'arredo", "home accessories", "complementi d['’]arredo", "home accessories|homeware"], ["tavoli", "tables", "tavol[oi]", "tables?"], ["sedie", "chairs", "sedi[ae]", "chairs?"], ["divani", "sofas", "divan[oi]", "sofas?"],
  ["poltrone", "armchairs", "poltron[ae]", "armchairs?"], ["letti", "beds", "lett[oi]", "beds?"], ["librerie", "bookcases", "librerie", "bookcases?|shelving"], ["lampade", "lamps", "lampad[ae]", "lamps?"],
  ["illuminazione", "lighting", "illuminazione", "lighting"], ["tappeti", "rugs", "tappet[oi]", "rugs?"], ["specchi", "mirrors", "specch(?:io|i)", "mirrors?"], ["tessili per la casa", "home textiles", "tessili(?: per la casa)?|biancheria per la casa", "home textiles|linens"],
  // craft & gifts
  ["candele", "candles", "candel[ae]", "candles?"], ["ceramiche", "ceramics", "ceramiche", "ceramics|pottery"], ["vasi", "vases", "vas[oi]", "vases?"], ["piatti", "plates", "piatt[oi]", "plates?"], ["tazze", "cups", "tazz[ae]", "mugs?|cups?"],
  ["quaderni", "notebooks", "quadern[oi]", "notebooks?"], ["agende", "planners", "agend[ae]", "planners?|diaries"], ["giocattoli", "toys", "giocattol[oi]", "toys?"], ["piante", "plants", "piant[ae]", "plants?"],
];

/** [id, it, en, it regex, en regex, connector] */
const MATERIALS: [string, string, string, string, string, "in" | "with"][] = [
  ["lana-merino", "lana merino", "merino wool", "lana merino", "merino(?: wool)?", "in"], ["lana-vergine", "lana vergine", "virgin wool", "lana vergine", "virgin wool", "in"], ["lana", "lana", "wool", "lana", "wool", "in"],
  ["cashmere", "cashmere", "cashmere", "cashmere|cachemire", "cashmere", "in"], ["seta", "seta", "silk", "seta", "silk", "in"], ["lino", "lino", "linen", "lino", "linen", "in"],
  ["cotone-bio", "cotone biologico", "organic cotton", "cotone biologico", "organic cotton", "in"], ["cotone", "cotone", "cotton", "cotone", "cotton", "in"], ["velluto", "velluto", "velvet", "velluto", "velvet", "in"],
  ["pelle", "pelle", "leather", "pelle|cuoio|nappa", "leather", "in"], ["camoscio", "camoscio", "suede", "camoscio", "suede", "in"], ["denim", "denim", "denim", "denim", "denim", "in"], ["canapa", "canapa", "hemp", "canapa", "hemp", "in"],
  ["legno-massello", "legno massello", "solid wood", "legno massello", "solid wood", "in"], ["rovere", "rovere", "oak", "rovere", "oak", "in"], ["noce", "noce", "walnut", "noce(?! moscata)", "walnut", "in"],
  ["frassino", "frassino", "ash", "frassino", "ash wood", "in"], ["legno", "legno", "wood", "legno", "wood", "in"], ["ceramica", "ceramica", "ceramic", "ceramica", "ceramic|stoneware", "in"], ["porcellana", "porcellana", "porcelain", "porcellana", "porcelain", "in"],
  ["terracotta", "terracotta", "terracotta", "terracotta", "terracotta", "in"], ["vetro-soffiato", "vetro soffiato", "blown glass", "vetro soffiato", "blown glass", "in"], ["vetro", "vetro", "glass", "vetro", "glass", "in"], ["marmo", "marmo", "marble", "marmo", "marble", "in"],
  ["ottone", "ottone", "brass", "ottone", "brass", "in"], ["ferro-battuto", "ferro battuto", "wrought iron", "ferro battuto", "wrought iron", "in"], ["rame", "rame", "copper", "rame", "copper", "in"], ["rattan", "rattan", "rattan", "rattan|midollino|vimini", "rattan|wicker", "in"],
  ["argento-925", "argento 925", "925 silver", "argento\\s?(?:925|sterling)", "sterling silver|925 silver", "in"], ["argento", "argento", "silver", "argento", "silver", "in"],
  ["oro-18", "oro 18kt", "18kt gold", "oro\\s?(?:18\\s?k(?:t|arati)?|750)", "18\\s?k(?:t)? gold", "in"], ["oro", "oro", "gold", "oro(?! di)", "gold", "in"], ["perle", "perle", "pearls", "perl[ae]", "pearls?", "in"],
  ["cera-soia", "cera di soia", "soy wax", "cera di soia", "soy wax", "in"], ["cera-api", "cera d'api", "beeswax", "cera d['’]api", "beeswax", "in"],
  // ingredients (connector "with")
  ["ialuronico", "acido ialuronico", "hyaluronic acid", "acido ialuronico", "hyaluronic acid", "with"], ["niacinamide", "niacinamide", "niacinamide", "niacinamide", "niacinamide", "with"], ["vitamina-c", "vitamina C", "vitamin C", "vitamina c", "vitamin c", "with"],
  ["karite", "burro di karité", "shea butter", "burro di karit[eé]", "shea butter", "with"], ["aloe", "aloe vera", "aloe vera", "aloe(?: vera)?", "aloe(?: vera)?", "with"], ["calendula", "calendula", "calendula", "calendula", "calendula", "with"], ["camomilla", "camomilla", "chamomile", "camomilla", "chamomile", "with"],
  ["argilla", "argilla", "clay", "argilla", "clay", "with"], ["grani-antichi", "grani antichi", "ancient grains", "grani antichi", "ancient grains", "with"], ["pistacchio", "pistacchio", "pistachio", "pistacchi?o?", "pistachios?", "with"],
  ["nocciole", "nocciole", "hazelnuts", "nocciol[ae]", "hazelnuts?", "with"], ["mandorle", "mandorle", "almonds", "mandorl[ae]", "almonds?", "with"], ["agrumi", "agrumi", "citrus", "agrumi|limoni|arance", "citrus|lemons|oranges", "with"], ["cacao", "cacao", "cocoa", "cacao", "cocoa|cacao", "with"],
];

interface PlaceDef { id: string; re: string; it: { name: string; the: string; from: string; in: string }; en: string }
const fem = (n: string) => ({ name: n, the: `la ${n}`, from: `dalla ${n}`, in: `in ${n}` });
const femV = (n: string) => ({ name: n, the: `l'${n}`, from: `dall'${n}`, in: `in ${n}` });
const masc = (n: string, inPrep = `in ${n}`) => ({ name: n, the: `il ${n}`, from: `dal ${n}`, in: inPrep });
const city = (n: string) => ({ name: n, the: n, from: `da ${n}`, in: `a ${n}` });
const PLACES: PlaceDef[] = [
  ...["Basilicata", "Calabria", "Campania", "Liguria", "Lombardia", "Puglia", "Sardegna", "Sicilia", "Toscana", "Maremma", "Brianza", "Franciacorta"].map((n) => ({ id: n, re: n === "Puglia" ? "Puglia|Apulia" : n === "Sicilia" ? "Sicilia|Sicily" : n === "Toscana" ? "Toscana|Tuscany" : n === "Sardegna" ? "Sardegna|Sardinia" : n === "Lombardia" ? "Lombardia|Lombardy" : n, it: fem(n), en: n === "Puglia" ? "Puglia" : n === "Sicilia" ? "Sicily" : n === "Toscana" ? "Tuscany" : n === "Sardegna" ? "Sardinia" : n === "Lombardia" ? "Lombardy" : n })),
  { id: "Umbria", re: "Umbria", it: femV("Umbria"), en: "Umbria" }, { id: "Emilia-Romagna", re: "Emilia[- ]Romagna", it: femV("Emilia-Romagna"), en: "Emilia-Romagna" }, { id: "Abruzzo", re: "Abruzzo", it: { name: "Abruzzo", the: "l'Abruzzo", from: "dall'Abruzzo", in: "in Abruzzo" }, en: "Abruzzo" },
  { id: "Piemonte", re: "Piemonte|Piedmont", it: masc("Piemonte"), en: "Piedmont" }, { id: "Veneto", re: "Veneto", it: masc("Veneto"), en: "Veneto" }, { id: "Friuli", re: "Friuli", it: masc("Friuli"), en: "Friuli" }, { id: "Trentino", re: "Trentino", it: masc("Trentino"), en: "Trentino" },
  { id: "Molise", re: "Molise", it: masc("Molise"), en: "Molise" }, { id: "Lazio", re: "Lazio", it: masc("Lazio", "nel Lazio"), en: "Lazio" }, { id: "Salento", re: "Salento", it: masc("Salento"), en: "Salento" }, { id: "Chianti", re: "Chianti", it: masc("Chianti", "nel Chianti"), en: "Chianti" },
  { id: "Cilento", re: "Cilento", it: masc("Cilento", "nel Cilento"), en: "Cilento" }, { id: "Marche", re: "Marche", it: { name: "Marche", the: "le Marche", from: "dalle Marche", in: "nelle Marche" }, en: "the Marche" },
  { id: "Langhe", re: "Langhe", it: { name: "Langhe", the: "le Langhe", from: "dalle Langhe", in: "nelle Langhe" }, en: "the Langhe" }, { id: "Dolomiti", re: "Dolomiti|Dolomites", it: { name: "Dolomiti", the: "le Dolomiti", from: "dalle Dolomiti", in: "sulle Dolomiti" }, en: "the Dolomites" },
  { id: "Etna", re: "Etna", it: { name: "Etna", the: "l'Etna", from: "dall'Etna", in: "sull'Etna" }, en: "Etna" }, { id: "Costiera", re: "Costiera Amalfitana|Amalfi Coast", it: fem("Costiera Amalfitana"), en: "the Amalfi Coast" },
  { id: "Valle-Aosta", re: "Valle d['’]Aosta", it: fem("Valle d'Aosta"), en: "Aosta Valley" },
  { id: "Italia", re: "Italia|Italy|made in italy", it: femV("Italia"), en: "Italy" }, { id: "Giappone", re: "Giappone|Japan", it: masc("Giappone"), en: "Japan" }, { id: "Francia", re: "Francia|France", it: fem("Francia"), en: "France" },
  { id: "Spagna", re: "Spagna|Spain", it: fem("Spagna"), en: "Spain" }, { id: "Portogallo", re: "Portogallo|Portugal", it: masc("Portogallo"), en: "Portugal" }, { id: "Grecia", re: "Grecia|Greece", it: fem("Grecia"), en: "Greece" },
  ...([["Roma", "Rome"], ["Milano", "Milan"], ["Napoli", "Naples"], ["Torino", "Turin"], ["Firenze", "Florence"], ["Venezia", "Venice"], ["Genova", "Genoa"], ["Palermo"], ["Bologna"], ["Bari"], ["Catania"], ["Verona"], ["Padova", "Padua"], ["Trieste"], ["Brescia"], ["Parma"], ["Modena"], ["Perugia"], ["Cagliari"], ["Lecce"], ["Matera"], ["Siena"], ["Pisa"], ["Lucca"], ["Como"], ["Bergamo"], ["Vicenza"], ["Treviso"], ["Ravenna"], ["Rimini"], ["Ancona"], ["Pescara"], ["Trento"], ["Bolzano"], ["Udine"], ["Sorrento"], ["Amalfi"], ["Positano"], ["Capri"], ["Cremona"], ["Biella"], ["Prato"], ["Murano"], ["Burano"], ["Deruta"], ["Faenza"], ["Caltagirone"], ["Vietri sul Mare", "Vietri"]] as [string, string?][]).map(([n, en]) => ({ id: n, re: en && en !== n ? `${n}|${en}` : n, it: city(n), en: en ?? n })),
];

interface ProcessDef { id: string; re: RegExp; it: { label: string; noun: string; adv?: string }; en: { label: string; adv?: string }; scoped?: boolean }
const PROCESSES: ProcessDef[] = [
  { id: "taglio-mano", re: /\btagliat[oaie] a mano\b|\bhand[- ]cut\b/i, it: { label: "taglio a mano", noun: "il taglio a mano", adv: "a mano" }, en: { label: "cut by hand", adv: "by hand" } },
  { id: "cucito-mano", re: /\bcucit[oaie] a mano\b|\bhand[- ]stitched|hand[- ]sewn\b/i, it: { label: "cuciture a mano", noun: "le cuciture a mano", adv: "a mano" }, en: { label: "stitched by hand", adv: "by hand" } },
  { id: "dipinto-mano", re: /\b(?:dipint|decorat)[oaie] a mano\b|\bhand[- ]painted\b/i, it: { label: "decorazione a mano", noun: "la decorazione a mano", adv: "a mano" }, en: { label: "painted by hand", adv: "by hand" } },
  { id: "fatto-mano", re: /\b(?:fatt|realizzat|lavorat|confezionat|modellat|intrecciat|rifinit|cesellat|incis)[oaie] a mano\b|\bhand[- ]?made\b|\bhand[- ]poured\b|\bmade by hand\b/i, it: { label: "lavorazione a mano", noun: "la lavorazione a mano", adv: "a mano" }, en: { label: "made by hand", adv: "by hand" } },
  { id: "sartoriale", re: /\bsartorial[ei]\b|\btailored\b/i, it: { label: "taglio sartoriale", noun: "il taglio sartoriale" }, en: { label: "tailoring" }, scoped: true },
  { id: "artigianale", re: /\bartigianal[ei]\b|\bartisan(?:al)?\b|\bcraft(?:ed)?\b/i, it: { label: "lavorazione artigianale", noun: "la lavorazione artigianale" }, en: { label: "artisanal making" }, scoped: true },
  { id: "su-misura", re: /\bsu misura\b|\bmade[- ]to[- ](?:measure|order)\b|\bbespoke\b/i, it: { label: "su misura", noun: "il su misura", adv: "su misura" }, en: { label: "made to measure", adv: "made to measure" } },
  { id: "edizione-limitata", re: /\bedizion[ei] limitat[ae]\b|\blimited editions?\b/i, it: { label: "edizione limitata", noun: "le edizioni limitate", adv: "in edizione limitata" }, en: { label: "limited editions", adv: "in limited editions" } },
  { id: "piccoli-lotti", re: /\bpiccoli lotti\b|\bsmall[- ]batch(?:es)?\b/i, it: { label: "piccoli lotti", noun: "i piccoli lotti", adv: "in piccoli lotti" }, en: { label: "small batches", adv: "in small batches" } },
  { id: "stagionali", re: /\bcollezioni stagionali\b|\bseasonal collections?\b/i, it: { label: "collezioni stagionali", noun: "le collezioni stagionali" }, en: { label: "seasonal collections" } },
  { id: "freddo", re: /\bspremut[oa] a freddo\b|\bcold[- ]pressed\b/i, it: { label: "spremitura a freddo", noun: "la spremitura a freddo", adv: "a freddo" }, en: { label: "cold pressing", adv: "cold-pressed" } },
  { id: "bronzo", re: /\btrafilat[ao] al bronzo\b|\bbronze[- ]die\b/i, it: { label: "trafilatura al bronzo", noun: "la trafilatura al bronzo", adv: "al bronzo" }, en: { label: "bronze-die extrusion" } },
  { id: "lievito", re: /\blievitazione naturale\b|\blievito madre\b|\bsourdough\b/i, it: { label: "lievitazione naturale", noun: "la lievitazione naturale" }, en: { label: "slow natural leavening" } },
  { id: "pietra", re: /\bmacinat[oaie] a pietra\b|\bstone[- ]ground\b/i, it: { label: "macinatura a pietra", noun: "la macinatura a pietra", adv: "a pietra" }, en: { label: "stone grinding", adv: "stone-ground" } },
  { id: "essiccazione", re: /\bessiccat[oaie] lentamente\b|\bessiccazione lenta\b|\bslow[- ]dried\b/i, it: { label: "essiccazione lenta", noun: "l'essiccazione lenta", adv: "lentamente" }, en: { label: "slow drying", adv: "slowly" } },
  { id: "raccolta-mano", re: /\braccolt[oaie] a mano\b|\bvendemmia a mano\b|\bhand[- ]picked\b|\bhand[- ]harvested\b/i, it: { label: "raccolta a mano", noun: "la raccolta a mano", adv: "a mano" }, en: { label: "picked by hand", adv: "by hand" } },
  { id: "formule-semplici", re: /\bformul[ae] (?:semplici|essenziali|brevi|pulite|minimal[ei])\b|\bsimple formulas?\b|\bshort ingredient lists?\b/i, it: { label: "formule semplici", noun: "le formule semplici" }, en: { label: "simple formulas" } },
  { id: "seconda-mano", re: /\bseconda mano\b|\bpre-?loved\b|\bsecond[- ]hand\b/i, it: { label: "seconda mano", noun: "la seconda mano", adv: "di seconda mano" }, en: { label: "second hand", adv: "pre-loved" } },
  { id: "vintage", re: /\bvintage\b/i, it: { label: "vintage", noun: "il vintage", adv: "vintage" }, en: { label: "vintage", adv: "vintage" } },
];

/** product-noun followed by a scoped adjective (e.g. "pasta artigianale", "abbigliamento sartoriale") */
const BUSINESS_NOUNS = /\b(gioielleria|oreficeria|sartoria|pelletteria|produzione|laboratorio|bottega|lavorazione|falegnameria|ceramica|pasticceria|gelateria|abbigliamento|moda|cosmesi|skincare|arredamento|jewel(?:le)?ry|production|workshop|studio)\b/i;

interface WorkshopDef { id: string; re: RegExp; it: { the: string; ours: string; inOurs: string }; en: { the: string; ours: string; inOurs: string } }
const ws = (it: [string, string, string], en: [string, string, string]) => ({ it: { the: it[0], ours: it[1], inOurs: it[2] }, en: { the: en[0], ours: en[1], inOurs: en[2] } });
const WORKSHOPS: WorkshopDef[] = [
  { id: "laboratorio", re: /\b(?:nostro|proprio|piccolo|un|il) laboratorio\b|\bour workshop\b/i, ...ws(["il laboratorio", "il nostro laboratorio", "nel nostro laboratorio"], ["the workshop", "our workshop", "in our workshop"]) },
  { id: "atelier", re: /\b(?:nostro|proprio|piccolo|un|l') ?atelier\b|\bour atelier\b/i, ...ws(["l'atelier", "il nostro atelier", "nel nostro atelier"], ["the atelier", "our atelier", "in our atelier"]) },
  { id: "bottega", re: /\b(?:nostra|propria|piccola|una|la) bottega\b|\bbottega di famiglia\b/i, ...ws(["la bottega", "la nostra bottega", "nella nostra bottega"], ["the shop", "our shop", "in our shop"]) },
  { id: "frantoio", re: /\bfrantoio\b|\bolive mill\b/i, ...ws(["il frantoio", "il nostro frantoio", "nel nostro frantoio"], ["the mill", "our mill", "at our mill"]) },
  { id: "forno", re: /\b(?:nostro|proprio|il) forno\b|\bour bakery\b/i, ...ws(["il forno", "il nostro forno", "nel nostro forno"], ["the bakery", "our bakery", "in our bakery"]) },
  { id: "cantina", re: /\b(?:nostra|propria|la) cantina\b|\bour winery\b/i, ...ws(["la cantina", "la nostra cantina", "nella nostra cantina"], ["the winery", "our winery", "at our winery"]) },
  { id: "falegnameria", re: /\bfalegnameria\b|\bjoinery\b/i, ...ws(["la falegnameria", "la nostra falegnameria", "nella nostra falegnameria"], ["the joinery", "our joinery", "in our joinery"]) },
  { id: "studio", re: /\b(?:nostro|piccolo) studio\b|\bour studio\b/i, ...ws(["lo studio", "il nostro studio", "nel nostro studio"], ["the studio", "our studio", "in our studio"]) },
];

const AUDIENCE_MAP: [RegExp, string, string][] = [
  [/\bper pelli (?:sensibili|delicate|reattive)\b|\bfor sensitive skin\b/i, "per pelli sensibili", "for sensitive skin"],
  [/\bper pelli secche\b|\bfor dry skin\b/i, "per pelli secche", "for dry skin"],
  [/\bper pelli grasse\b|\bfor oily skin\b/i, "per pelli grasse", "for oily skin"],
  [/\bper (?:i )?bambini\b|\bfor (?:kids|children)\b/i, "per i più piccoli", "for little ones"],
  [/\bper la casa\b|\bfor the home\b/i, "per la casa", "for the home"],
  [/\bper (?:cani e gatti)\b|\bfor (?:dogs and cats|cats and dogs)\b/i, "per cani e gatti", "for dogs and cats"],
  [/\bper (?:la )?donna\b|\bmoda donna\b|\babbigliamento donna\b|\bwomenswear\b/i, "per lei", "for her"],
  [/\bper (?:l')?uomo\b|\bmoda uomo\b|\babbigliamento uomo\b|\bmenswear\b/i, "per lui", "for him"],
  [/\bper (?:la )?tavola\b|\bfor the table\b/i, "per la tavola", "for the table"],
  [/\bper (?:chi corre|runner)\b|\bfor runners\b/i, "per chi corre", "for runners"],
];

/* ----------------------------------------------------------------- extraction */

function stripBrand(text: string, brand: string) {
  if (!brand.trim()) return text;
  const esc = brand.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.replace(new RegExp(esc, "gi"), (m) => "\u0000".repeat(m.length));
}

export function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?;])\s+(?=[A-ZÀ-Ý“"«])|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 2);
}

function inspirationForms(prep: string, noun: string): { it: Record<string, string> } {
  const art: Record<string, string> = { al: "il", alla: "la", allo: "lo", ai: "i", alle: "le", agli: "gli", "all'": "l'", a: "" };
  const a = art[prep.toLowerCase()] ?? "";
  return { it: { noun: `${a}${a && !a.endsWith("'") ? " " : ""}${noun}`.trim(), prep: `${prep}${prep.endsWith("'") ? "" : " "}${noun}` } };
}

function scanSentence(raw: string, brand: string, lang: Lang): Hit[] {
  const s = stripBrand(raw, brand);
  const hits: Hit[] = [];
  const taken: [number, number][] = [];
  const free = (i: number, len: number) => !taken.some(([a, b]) => i < b && i + len > a);
  const push = (h: Hit, len: number) => {
    taken.push([h.index, h.index + len]);
    hits.push(h);
  };
  // longest alternatives first so "creme viso" beats "creme", "lana merino" beats "lana"
  for (const [it, en, itRe, enRe] of [...PRODUCTS].sort((a, b) => b[0].length - a[0].length)) {
    for (const [re, isEn] of [[wb(itRe), false], [wb(enRe), true]] as [RegExp, boolean][]) {
      const m = re.exec(s);
      if (!m || !free(m.index, m[0].length)) continue;
      const lit = m[0];
      push({ kind: "product", id: `prod:${it}`, literal: lit, index: m.index, forms: { it: { text: isEn ? it : lit.toLowerCase() }, en: { text: isEn ? lit.toLowerCase() : en } } }, lit.length);
      break;
    }
  }
  for (const [id, it, en, itRe, enRe, connector] of [...MATERIALS].sort((a, b) => b[1].length - a[1].length)) {
    for (const [re, isEn] of [[wb(itRe), false], [wb(enRe), true]] as [RegExp, boolean][]) {
      const m = re.exec(s);
      if (!m || !free(m.index, m[0].length)) continue;
      push({ kind: "material", id: `mat:${id}`, literal: m[0], index: m.index, connector, forms: { it: { text: isEn ? it : it }, en: { text: en } } }, m[0].length);
      break;
    }
  }
  for (const p of PLACES) {
    const m = new RegExp(`(?<![\\p{L}])(?:${p.re})(?![\\p{L}])`, p.id === "Italia" ? "iu" : "u").exec(s);
    if (!m || !free(m.index, m[0].length)) continue;
    // "dalla Calabria", "from Tuscany", "fatti a mano in Umbria", "made in Italy" = origin; "selezionati a Bologna" = only a location
    const before = s.slice(Math.max(0, m.index - 50), m.index);
    const origin = p.id === "Italia" && /made in/i.test(m[0]) || /\b(da|dal|dalla|dalle|dall'|dai|dagli|from|di|del|della|delle)\s*$/i.test(before) || /\b(fatt|prodott|realizzat|lavorat|cucit|tagliat|incis|decorat|dipint|confezionat|coltivat|raccolt|made|produced|crafted|poured|grown|baked)\w*(\s+a mano|\s+by hand)?\s+(in|a|at|on)\s*$/i.test(before);
    const itF: Record<string, string> = { ...p.it };
    const enF: Record<string, string> = { name: p.en, in: `in ${p.en}` };
    if (origin) enF.from = `from ${p.en}`;
    else delete itF.from;
    push({ kind: "place", id: `place:${p.id}`, literal: m[0], index: m.index, forms: { it: itF, en: enF } }, m[0].length);
  }
  for (const p of PROCESSES) {
    const m = p.re.exec(s);
    if (!m || !free(m.index, m[0].length)) continue;
    const h: Hit = { kind: "process", id: `proc:${p.id}`, literal: m[0], index: m.index, forms: { it: { ...p.it } as Record<string, string>, en: { ...p.en } as Record<string, string> } };
    if (p.scoped) {
      // adjective: binds to the noun right before it ("pasta artigianale"). Business nouns describe the brand itself.
      const before = s.slice(Math.max(0, m.index - 40), m.index);
      const prod = hits.filter((x) => x.kind === "product" && x.index < m.index && m.index - (x.index + x.literal.length) <= 2).pop();
      if (prod) {
        h.forms = { it: { ...h.forms.it!, scopedTo: prod.id, scopedText: `${prod.forms.it!.text} ${m[0].toLowerCase()}` } };
        if (lang === "en") h.forms.en = { ...p.en, scopedTo: prod.id, scopedText: `${m[0].toLowerCase()} ${prod.forms.en!.text}` };
      } else if (!BUSINESS_NOUNS.test(before.split(/[,.;:]/).pop() ?? "")) {
        continue; // adjective of something we can't name: don't generalise it to the whole brand
      }
    }
    push(h, m[0].length);
  }
  const insp = /\bispirat[oaie]\s+(all'|al|alla|allo|ai|alle|agli|a)\s*([a-zà-ù' ]{3,30}?)(?=\s*(?:[.,;:]|$|\se\s|\scon\s))/i.exec(s);
  if (insp) push({ kind: "inspiration", id: `insp:${insp[2].toLowerCase().trim()}`, literal: insp[0], index: insp.index, forms: { ...inspirationForms(insp[1], insp[2].toLowerCase().trim()) } }, insp[0].length);
  const inspEn = /\binspired by (?:the )?([a-z' ]{3,30}?)(?=\s*(?:[.,;:]|$|\sand\s))/i.exec(s);
  if (inspEn) push({ kind: "inspiration", id: `insp:${inspEn[1].toLowerCase()}`, literal: inspEn[0], index: inspEn.index, forms: { en: { noun: `the ${inspEn[1].toLowerCase()}`, prep: `by the ${inspEn[1].toLowerCase()}` } } }, inspEn[0].length);
  for (const w of WORKSHOPS) {
    const m = w.re.exec(s);
    if (m) push({ kind: "workshop", id: `ws:${w.id}`, literal: m[0], index: m.index, forms: { it: { ...w.it }, en: { ...w.en } } }, 0);
  }
  for (const [re, it, en] of AUDIENCE_MAP) {
    const m = re.exec(s);
    if (m) push({ kind: "audience", id: `aud:${it}`, literal: m[0], index: m.index, forms: { it: { text: it }, en: { text: en } } }, 0);
  }
  const y = /\b(?:dal|since|fondat[oa] nel|founded in|est\.?)\s+(1[5-9]\d\d|20[0-2]\d)\b/i.exec(s);
  if (y) push({ kind: "year", id: `year:${y[1]}`, literal: y[0], index: y.index, forms: { it: { since: `dal ${y[1]}`, year: y[1] }, en: { since: `since ${y[1]}`, year: y[1] } } }, 0);
  return hits.sort((a, b) => a.index - b.index);
}

/** Text of a verified `distinctive` fact: the quoted evidence when present (the label may be a normalisation). */
function distinctiveText(f: Fact<string>): string {
  const q = f.prov.evidence?.match(/“([^”]+)”/);
  return q ? q[1] : f.value;
}

const isVerified = (p?: Provenance) => p?.kind === "verified";

/** Extract typed facts from the brand's own verified texts (and documented products). */
export function extractFacts(dna: BrandDNA, products: ProductLike[] = []): CopyFactSet {
  const brand = dna.name.value;
  const clusters: Cluster[] = [];
  const sources: string[] = [brand];
  const base: Lang = dna.language?.value === "en" ? "en" : "it";
  const add = (text: string | undefined, source: string, origin: Cluster["origin"]) => {
    if (!text) return;
    sources.push(text);
    const textLang = langOf(text, base);
    for (const sentence of splitSentences(text)) {
      const lang = langOf(sentence, textLang);
      const hits = scanSentence(sentence, brand, lang);
      clusters.push({ sentence, source, origin, lang, hits });
    }
  };
  const tagline = dna.tagline && isVerified(dna.tagline.prov) ? dna.tagline.value.trim() : undefined;
  add(tagline, dna.tagline?.prov.source ?? "manual", "tagline");
  if (dna.description && isVerified(dna.description.prov)) add(dna.description.value, dna.description.prov.source, "description");
  for (const f of dna.distinctive) if (isVerified(f.prov)) {
    const txt = distinctiveText(f);
    if (!sources.some((s) => s.includes(txt))) add(txt, f.prov.source, "distinctive");
  }
  for (const f of dna.copyFacts ?? []) if (isVerified(f.prov) && !sources.some((s) => s.includes(f.value))) add(f.value, f.prov.source, "copyFact");
  for (const p of products) {
    if (p.isDemo) continue;
    add([p.title, p.productType].filter(Boolean).join(". "), "product", "product");
    if (p.description) add(p.description.slice(0, 600), "product", "product");
  }

  const seen = new Set<string>();
  const all: Hit[] = [];
  for (const c of clusters) for (const h of c.hits) if (!seen.has(h.id)) {
    seen.add(h.id);
    all.push(h);
  }

  const signatures = clusters
    .filter((c) => c.origin !== "product" && c.sentence.length >= 18 && c.sentence.length <= 95 && !/https?:|@|\d{3,}/.test(c.sentence) && c.hits.some((h) => h.kind === "process" || h.kind === "inspiration" || h.kind === "audience" || h.kind === "workshop"))
    .map((c) => ({ text: /[.!?]$/.test(c.sentence) ? c.sentence : `${c.sentence}.`, lang: c.lang, source: c.source }));

  return { brand, clusters, all, signatures, tagline: tagline ? { text: tagline, lang: langOf(tagline, base), source: dna.tagline!.prov.source } : undefined, sources };
}

const LABEL: Record<FactKind, string> = { product: "prodotto", material: "materiale", place: "luogo", process: "lavorazione", inspiration: "ispirazione", audience: "pubblico", workshop: "laboratorio", year: "anno" };

/**
 * Facts in the `dna.copyFacts` format (verified, quoting the brand's own sentence as evidence).
 * Use when `dna.copyFacts` is empty: the DNA itself is not modified here.
 */
export function deriveCopyFacts(dna: BrandDNA, products: ProductLike[] = []): Fact<string>[] {
  if (dna.copyFacts?.length) return dna.copyFacts;
  const set = extractFacts(dna, products);
  const out: Fact<string>[] = [];
  const seen = new Set<string>();
  for (const c of set.clusters) for (const h of c.hits) {
    if (seen.has(h.id)) continue;
    seen.add(h.id);
    out.push({ value: `${LABEL[h.kind]}: ${h.literal}`.slice(0, 300), prov: { kind: "verified", source: c.source, confidence: 0.8, evidence: `«${c.sentence}»`.slice(0, 500) } });
  }
  return out.slice(0, 40);
}

export const supportsLocale = (h: Hit, locale: Locale): boolean => !!h.forms[(locale === "it" ? "it" : "en") as Lang];

/** Product-noun ids mentioned in a short text (e.g. a collection title "Capispalla" → ["prod:capispalla"]). */
export function productIdsIn(text: string): string[] {
  return scanSentence(text, "", langOf(text)).filter((h) => h.kind === "product").map((h) => h.id);
}
