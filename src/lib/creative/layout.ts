/**
 * Layout grammar — decides, per brand, the STRUCTURE of the store (not just its colours):
 * hero variant, which home sections are used and in which order, product-grid style, how collections
 * are presented, density, motion level, product-page gallery and navigation style.
 *
 * Signals first (BrandDNA.styleSignals, copy facts, positioning, imagery, real images/products,
 * verified reviews), then the archetype, and only then a deterministic seed (brand name) to break ties.
 * Hard rules keep the result honest and sensible:
 *  - no cinematic/mosaic hero when the hero image is a placeholder → type-led / editorial instead;
 *  - no lookbook / shop-the-look without enough products with real (non-placeholder) images;
 *  - testimonials only with verified reviews (otherwise the section stays disabled, never invented);
 *  - pull quotes and numbered chapters only from the brand's own words (description, tagline, copy facts).
 * The industry profile's `homeSections` is the POOL of allowed sections, not the order.
 */
import type { BrandDNA, Collection, Product, Section, SectionType } from "../schema/store";
import type { IndustryProfile } from "../industry/registry";
import type { Archetype } from "./archetypes";

export type HeroVariant = "cinematic" | "type-led" | "editorial" | "split" | "split-asym" | "framed" | "mosaic";
export type GridVariant = "uniform" | "feature" | "staggered" | "carousel";
export type CollectionVariant = "tiles" | "index" | "immersive";
export type Density = "airy" | "balanced" | "dense";
export type Motion = "still" | "subtle" | "expressive";
export type Storytelling = "product-first" | "story-first" | "lookbook-first" | "craft-first";
export type NavStyle = "classic" | "mega" | "minimal";
export type ProductGallery = "stacked" | "grid" | "carousel";
export type ChapterVariant = "numbered" | "alternating";

export interface PlannedSection {
  type: SectionType;
  /** variant written into the section settings (hero layout, grid style, tile style, chapters style...) */
  variant?: string;
  /** featured-collection: primary (first category) or secondary (another collection) */
  role?: "primary" | "secondary";
  /** testimonials without verified reviews are kept but disabled (never invented) */
  disabled?: boolean;
}

export interface LayoutPlan {
  storytelling: Storytelling;
  hero: HeroVariant;
  kenBurns: boolean;
  grid: GridVariant;
  grid2: GridVariant;
  collections: CollectionVariant;
  chapters: ChapterVariant;
  density: Density;
  spacing: number; // tokens.spacing multiplier
  motion: Motion;
  reveal: "none" | "fade" | "rise";
  nav: NavStyle;
  gallery: ProductGallery;
  sequence: PlannedSection[];
  /** brand's own words available to editorial sections (never generated claims) */
  copy: { quote?: string; quoteSource?: "tagline" | "description" | "fact"; statements: string[] };
  rationale: string[];
  fingerprint: string;
}

export interface LayoutInputs {
  dna: BrandDNA;
  industry: IndustryProfile;
  archetype: Archetype;
  products: Product[];
  collections: Collection[];
  /** true when the hero would only show a factory placeholder */
  heroIsPlaceholder: boolean;
  /** hero headline already shown (to avoid quoting the same sentence) */
  headline?: string;
}

/* ------------------------------------------------------------------ seeded helpers */

function hash(s: string) {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h >>> 0;
}
function rng(seed: number) {
  let a = seed || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** weighted pick: highest-scoring candidates win; the seed only chooses among near-equals */
function pick<T extends string>(scores: Partial<Record<T, number>>, r: () => number, tolerance = 1): T {
  const entries = (Object.entries(scores) as [T, number][]).filter(([, v]) => v > 0);
  if (!entries.length) return Object.keys(scores)[0] as T;
  const max = Math.max(...entries.map(([, v]) => v));
  const pool = entries.filter(([, v]) => v >= max - tolerance);
  const total = pool.reduce((a, [, v]) => a + v, 0);
  let x = r() * total;
  for (const [k, v] of pool) {
    x -= v;
    if (x <= 0) return k;
  }
  return pool[pool.length - 1][0];
}
const add = <T extends string>(o: Partial<Record<T, number>>, k: T, n: number) => {
  o[k] = (o[k] ?? 0) + n;
};

/** brand statements usable verbatim: copy facts + description sentences (25..220 chars) */
export function brandStatements(dna: BrandDNA, exclude: string[] = []): string[] {
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  const ex = new Set(exclude.filter(Boolean).map(norm));
  const out: string[] = [];
  const push = (s: string) => {
    const t = s.replace(/\s+/g, " ").trim();
    if (t.length < 25 || t.length > 220) return;
    if (ex.has(norm(t)) || out.some((o) => norm(o) === norm(t))) return;
    out.push(t);
  };
  for (const f of dna.copyFacts ?? []) if (f.prov.kind !== "proposed") push(f.value);
  if (dna.description?.value && dna.description.prov.kind !== "proposed") for (const s of dna.description.value.split(/(?<=[.!?])\s+/)) push(s);
  return out;
}

/* ------------------------------------------------------------------ the grammar */

const REAL = (u: { license: string }) => u.license !== "placeholder";

export function planLayout(inp: LayoutInputs): LayoutPlan {
  const { dna, industry, archetype: a, products, collections } = inp;
  const r = rng(hash(`${dna.name.value}|layout`));
  const sig = dna.styleSignals?.value;
  const why: string[] = [];
  const pool = new Set<SectionType>(industry.homeSections);
  const pos = dna.positioning?.value;
  const photo = sig?.photography;

  const realImages = dna.images.filter((i) => i.role !== "logo" && REAL(i));
  const realScenes = realImages.filter((i) => i.role !== "product");
  const realProducts = products.filter((p) => !p.isDemo).length;
  const withImages = products.filter((p) => p.images.some(REAL)).length;
  const hasReviews = dna.reviews.length > 0;
  const cats = collections.filter((c) => c.kind === "category" && c.handle !== "all");

  /* ---- density */
  let density: Density;
  if (sig?.density) {
    density = sig.density;
    why.push(`Densità ${density}: dal segnale di stile del brand.`);
  } else {
    const d: Partial<Record<Density, number>> = { balanced: 2 };
    if (a.spacing >= 1.3) add(d, "airy", 3);
    if (a.spacing <= 1.0) add(d, "dense", 3);
    if (pos === "luxury" || pos === "premium") add(d, "airy", 2);
    if (pos === "value") add(d, "dense", 2);
    if (realProducts >= 12) add(d, "dense", 1);
    if ((photo?.negativeSpace ?? 0) > 0.55) add(d, "airy", 2);
    density = pick(d, r, 0);
    why.push(`Densità ${density}: ${density === "airy" ? "molto respiro, poche sezioni e grandi immagini" : density === "dense" ? "più prodotti per schermata, ritmo da catalogo" : "equilibrio tra racconto e prodotto"} (archetipo ${a.label}${pos ? `, posizionamento ${pos}` : ""}).`);
  }
  const spacing = density === "airy" ? Math.max(a.spacing, 1.35) : density === "dense" ? Math.min(a.spacing, 0.92) : Math.min(1.25, Math.max(1.05, a.spacing));

  /* ---- storytelling: what leads after the hero */
  // product titles are catalogue data, not brand statements: never reuse them as chapters or quotes
  const statements = brandStatements(dna, [inp.headline ?? "", ...products.map((p) => p.title)]);
  const canLookbook = withImages >= 3 && (pool.has("lookbook") || pool.has("lookbook-hotspots"));
  let storytelling: Storytelling;
  if (sig?.storytelling && (sig.storytelling !== "lookbook-first" || canLookbook)) {
    storytelling = sig.storytelling;
    why.push(`Racconto "${storytelling}": dal segnale di stile del brand.`);
  } else {
    const s: Partial<Record<Storytelling, number>> = { "product-first": 2, "story-first": 1, "craft-first": 1 };
    if (canLookbook) add(s, "lookbook-first", industry.features.lookbook ? 3 : 1);
    if (canLookbook && (photo?.subject === "person" || photo?.subject === "scene")) add(s, "lookbook-first", 2);
    if ((dna.copyFacts?.length ?? 0) >= 3) add(s, "craft-first", 3);
    if (["food", "artisan", "furniture", "leather-accessories"].includes(industry.id)) add(s, "craft-first", 1.5);
    if (pos === "luxury" || pos === "premium" || a.id === "editorial-luxe") add(s, "story-first", 2);
    if (statements.length >= 2) add(s, "story-first", 1);
    if (realProducts >= 6 || pos === "value") add(s, "product-first", 2);
    if (a.id === "street-bold" || a.id === "tech-clean") add(s, "product-first", 1);
    if (sig?.storytelling === "lookbook-first") why.push("Segnale lookbook-first ignorato: servono almeno 3 prodotti con foto reali.");
    storytelling = pick(s, r, 1);
    why.push(`Racconto "${storytelling}": ${storytelling === "lookbook-first" ? `${withImages} prodotti con foto reali permettono un lookbook subito dopo l'hero` : storytelling === "craft-first" ? "il brand ha materia da raccontare (origine, processo, fatti)" : storytelling === "story-first" ? "il tono richiede di presentare prima il mondo del brand" : "il catalogo è protagonista, i prodotti arrivano subito"}.`);
  }

  /* ---- hero */
  const realHero = !inp.heroIsPlaceholder;
  const h: Partial<Record<HeroVariant, number>> = { "type-led": 1, editorial: 1, split: 1, "split-asym": 1, framed: 1 };
  const byArch: Record<string, Partial<Record<HeroVariant, number>>> = {
    "editorial-luxe": { cinematic: 3, "type-led": 3, editorial: 3 },
    "street-bold": { cinematic: 4, mosaic: 3, "type-led": 2.5 },
    "modern-minimal": { split: 3, "split-asym": 2, "type-led": 2 },
    "soft-feminine": { framed: 3, "split-asym": 2.5, editorial: 1.5 },
    "warm-artisan": { "split-asym": 3, framed: 2, editorial: 2 },
    "fresh-organic": { framed: 3, split: 2.5, mosaic: 1 },
    "tech-clean": { split: 3, "type-led": 2.5 },
    "playful-color": { framed: 3, mosaic: 2.5, "split-asym": 1.5 },
  };
  for (const [k, v] of Object.entries(byArch[a.id] ?? {})) add(h, k as HeroVariant, v);
  if (realHero && (photo?.subject === "scene" || photo?.subject === "person")) add(h, "cinematic", 2);
  if (photo?.subject === "product") { add(h, "split", 2); add(h, "split-asym", 1); }
  if ((photo?.negativeSpace ?? 0) > 0.5) { add(h, "type-led", 1); add(h, "editorial", 1); }
  if (storytelling === "story-first") add(h, "editorial", 1);
  if (storytelling === "product-first") add(h, "split", 1);
  if (density === "airy") add(h, "type-led", 1);
  if (sig?.heroStyle) add(h, sig.heroStyle === "split" ? "split" : sig.heroStyle, 6);
  // hard rules
  const heroNotes: string[] = [];
  if (!realHero) {
    if ((h.cinematic ?? 0) > 0 || (h.mosaic ?? 0) > 0) heroNotes.push("niente hero cinematografico/mosaico: l'immagine disponibile è solo un segnaposto");
    delete h.cinematic;
    delete h.mosaic;
    add(h, "type-led", 2.5);
    add(h, "editorial", 1);
  } else if (realImages.length < 3) {
    if ((h.mosaic ?? 0) > 0) heroNotes.push("mosaico scartato: servono almeno 3 immagini reali");
    delete h.mosaic;
  }
  const hero = pick(h, r, 1);
  why.push(`Hero ${hero}${sig?.heroStyle && sig.heroStyle === hero ? " (dal segnale di stile)" : ""}${heroNotes.length ? `: ${heroNotes.join("; ")}` : ""}.`);

  /* ---- motion */
  let motion: Motion;
  if (sig?.motion) motion = sig.motion;
  else {
    const m: Partial<Record<Motion, number>> = { subtle: 3 };
    if (a.id === "street-bold" || a.id === "playful-color") add(m, "expressive", 3);
    if (hero === "cinematic") add(m, "expressive", 1);
    if (pos === "value" && density === "dense") add(m, "still", 4);
    if (a.id === "tech-clean") add(m, "subtle", 1);
    motion = pick(m, r, 0.5);
  }
  const reveal = motion === "still" ? "none" : motion === "subtle" ? "fade" : "rise";
  const kenBurns = hero === "cinematic" && motion !== "still";
  why.push(`Movimento ${motion}: ${motion === "still" ? "nessuna animazione" : `rivelazione allo scroll (${reveal}, ≤400 ms)${kenBurns ? " e lento ken-burns sull'hero" : ""}`}, disattivato con "riduci movimento".`);

  /* ---- product grid */
  const gridOk = (g: GridVariant) => (g === "feature" ? products.length >= 5 : g === "carousel" ? products.length >= 5 : true);
  const g: Partial<Record<GridVariant, number>> = { uniform: 2, feature: 1, staggered: 1, carousel: 1 };
  if (sig?.gridStyle === "uniform") add(g, "uniform", 6);
  if (sig?.gridStyle === "asymmetric") { add(g, "feature", 5); add(g, "staggered", 5); }
  if (sig?.gridStyle === "editorial") add(g, "staggered", 6);
  if (sig?.gridStyle === "immersive") add(g, "carousel", 6);
  if (density === "airy") { add(g, "feature", 2); add(g, "staggered", 1.5); }
  if (density === "dense") { add(g, "uniform", 2); add(g, "carousel", 1); }
  if (a.id === "street-bold") add(g, "carousel", 1.5);
  if (a.id === "editorial-luxe" || a.id === "soft-feminine") add(g, "staggered", 1);
  if (a.id === "warm-artisan" || a.id === "fresh-organic") add(g, "feature", 1);
  for (const k of Object.keys(g) as GridVariant[]) if (!gridOk(k)) delete g[k];
  const grid = pick(g, r, 1.5);
  const g2: Partial<Record<GridVariant, number>> = { ...g };
  delete g2[grid];
  const grid2 = Object.keys(g2).length ? pick(g2, r, 2) : grid;
  why.push(`Griglia prodotti ${grid}${sig?.gridStyle ? ` (segnale ${sig.gridStyle})` : ""}: ${grid === "feature" ? "un prodotto grande + quattro piccoli" : grid === "staggered" ? "colonne sfalsate, ritmo editoriale" : grid === "carousel" ? "scorrimento orizzontale con snap" : "griglia regolare, confronto immediato"}.`);

  /* ---- collections */
  const c: Partial<Record<CollectionVariant, number>> = { tiles: 2, index: 1, immersive: 1 };
  if (inp.collections.every((x) => !x.image || !REAL(x.image))) add(c, "index", 1.5); // placeholder-only tiles look weak: typographic index
  if (density === "airy") add(c, "immersive", 2);
  if (density === "dense") add(c, "tiles", 1);
  if (sig?.gridStyle === "immersive") add(c, "immersive", 3);
  if (a.id === "editorial-luxe" || a.id === "tech-clean") add(c, "index", 1);
  // immersive full-bleed panels only when most collections have a real photo (placeholders at full width look empty)
  const realCollImgs = cats.filter((x) => x.image && REAL(x.image)).length;
  if (cats.length < 3 || !pool.has("immersive-collection") || realCollImgs * 2 < cats.length) delete c.immersive;
  if (!pool.has("category-tiles")) delete c.index;
  const coll = pick(c, r, 1);
  if (cats.length >= 2) why.push(`Collezioni come ${coll === "immersive" ? "pannelli a tutta larghezza con testo sticky (scroll-snap su mobile)" : coll === "index" ? "indice tipografico numerato con anteprima" : "riquadri immagine"}.`);

  /* ---- navigation */
  const n: Partial<Record<NavStyle, number>> = { classic: 2 };
  if (cats.length >= 3) add(n, "mega", 2 + (industry.features.lookbook ? 1 : 0) + (density === "dense" ? 1 : 0));
  if (density === "airy" || pos === "luxury") add(n, "minimal", 2.5);
  if (cats.length >= 5) add(n, "mega", 1);
  const nav = pick(n, r, 1);
  why.push(`Navigazione ${nav === "mega" ? "mega-menu con immagini delle collezioni" : nav === "minimal" ? "minimale con menu a tutto schermo" : "classica"}; su mobile drawer a schermo intero.`);

  /* ---- product page */
  const multi = products.filter((p) => p.images.length >= 2).length >= 2;
  const gal: Partial<Record<ProductGallery, number>> = { stacked: 2 };
  if (inp.products[0] && (dna.imagery?.value.productOrientation ?? industry.imageRatio) === "landscape") add(gal, "carousel", 3);
  if (multi) add(gal, "grid", 2.5);
  if (density === "dense") add(gal, "carousel", 1);
  const gallery = pick(gal, r, 0.5);
  why.push(`Scheda prodotto: galleria ${gallery}, colonna informazioni sticky su desktop e barra "aggiungi" fissa su mobile.`);

  /* ---- sequence */
  const quoteFromTagline = dna.tagline?.value && dna.tagline.prov.kind !== "proposed" && dna.tagline.value.length >= 20 && dna.tagline.value !== inp.headline ? dna.tagline.value : undefined;
  // prefer a statement with some weight (>= 40 chars) for the pull quote; short taglines stay for the hero
  const quote = quoteFromTagline ?? statements.find((x) => x.length >= 40) ?? statements[0];
  const quoteSource: LayoutPlan["copy"]["quoteSource"] = quoteFromTagline ? "tagline" : quote ? ((dna.copyFacts ?? []).some((f) => f.value === quote) ? "fact" : "description") : undefined;
  const chapterStatements = statements.filter((s) => s !== quote);
  // numbered chapters only from the brand's own statements; otherwise image+text rows of collections
  const chapters: ChapterVariant = chapterStatements.length >= 3 && !(cats.length >= 2 && r() < 0.3) ? "numbered" : "alternating";

  const can: Record<string, boolean> = {
    usp: pool.has("usp-bar"),
    grid: pool.has("featured-collection"),
    grid2: pool.has("featured-collection") && collections.length >= 2 && density !== "airy",
    collections: cats.length >= 2 && (pool.has("category-tiles") || pool.has("collection-list") || pool.has("immersive-collection")),
    story: pool.has("editorial-story"),
    iwt: pool.has("image-with-text") && cats.length >= 1,
    quote: pool.has("pull-quote") && !!quote,
    chapters: pool.has("editorial-chapters") && (chapters === "numbered" ? chapterStatements.length >= 3 : cats.length >= 2),
    lookbook: canLookbook,
    stl: pool.has("shop-the-look") && withImages >= 2,
    faq: pool.has("faq"),
    newsletter: pool.has("newsletter"),
  };
  const NARRATIVE: Record<Storytelling, string[]> = {
    "product-first": ["usp", "grid", "collections", "grid2", "quote", "iwt", "stl", "faq", "newsletter"],
    "story-first": ["quote", "collections", "grid", "story", "chapters", "lookbook", "grid2", "newsletter"],
    "lookbook-first": ["lookbook", "grid", "stl", "quote", "collections", "story", "grid2", "usp", "newsletter"],
    "craft-first": ["chapters", "grid", "story", "collections", "quote", "usp", "grid2", "faq", "newsletter"],
  };
  let slots = NARRATIVE[storytelling].filter((s) => can[s]);
  // density shapes how much is shown
  if (density === "airy") slots = slots.filter((s) => !["usp", "faq", "grid2"].includes(s) || storytelling === "product-first");
  if (density === "dense" && can.story && !slots.includes("story") && !slots.includes("chapters")) slots.splice(Math.min(3, slots.length - 1), 0, "story");
  if (!slots.includes("grid") && can.grid) slots.unshift("grid");
  // collection-based chapters and a collection block would repeat the same content: keep the first one
  if (chapters === "alternating" && slots.includes("chapters") && slots.includes("collections")) {
    const drop = slots.indexOf("chapters") < slots.indexOf("collections") ? "collections" : "chapters";
    slots = slots.filter((s) => s !== drop);
  }
  // craft-first leads with the craft: without the brand's own statements, the story opens the page
  if (storytelling === "craft-first" && slots[0] === "chapters" && chapters === "alternating" && can.story) slots = ["story", ...slots.filter((s) => s !== "story")];
  // story-first with no quote leads with the story
  if (storytelling === "story-first" && !slots.includes("quote") && can.story && slots[0] !== "story") slots = ["story", ...slots.filter((s) => s !== "story")];
  // seeded perturbation of the middle of the page (never the lead slot, never the newsletter)
  const swaps = Math.floor(r() * 3);
  for (let k = 0; k < swaps; k++) {
    const mid = slots.length - (slots.at(-1) === "newsletter" ? 1 : 0);
    if (mid - 1 < 2) break;
    const i = 1 + Math.floor(r() * (mid - 2));
    const next = [...slots];
    [next[i], next[i + 1]] = [next[i + 1], next[i]];
    if (next.some((s, j) => j > 0 && ["grid", "grid2"].includes(s) && ["grid", "grid2"].includes(next[j - 1]))) continue;
    slots = next;
  }
  // a cinematic hero is better followed by breathing copy than by a dense USP strip
  if (hero === "cinematic" && slots[0] === "usp" && slots.length > 2) slots = [slots[1], "usp", ...slots.slice(2)];

  const sequence: PlannedSection[] = [];
  if (pool.has("announcement-bar")) sequence.push({ type: "announcement-bar" });
  sequence.push({ type: "hero", variant: hero });
  const usedChapters = new Set<string>();
  for (const s of slots) {
    switch (s) {
      case "usp": sequence.push({ type: "usp-bar" }); break;
      case "grid": sequence.push({ type: "featured-collection", variant: grid, role: "primary" }); break;
      case "grid2": sequence.push({ type: "featured-collection", variant: grid2, role: "secondary" }); break;
      case "collections":
        if (coll === "immersive") sequence.push({ type: "immersive-collection", variant: "immersive" });
        else if (pool.has("category-tiles")) sequence.push({ type: "category-tiles", variant: coll });
        else sequence.push({ type: "collection-list", variant: "tiles" });
        break;
      case "story": sequence.push({ type: "editorial-story" }); break;
      case "iwt": sequence.push({ type: "image-with-text" }); break;
      case "quote": sequence.push({ type: "pull-quote" }); break;
      case "chapters": if (!usedChapters.has(chapters)) { usedChapters.add(chapters); sequence.push({ type: "editorial-chapters", variant: chapters }); } break;
      case "lookbook": {
        const hotspots = pool.has("lookbook-hotspots") && (realScenes.length >= 1 || withImages >= 3) && (pool.has("lookbook") ? r() < 0.6 || sig?.storytelling === "lookbook-first" : true);
        sequence.push(hotspots ? { type: "lookbook-hotspots", variant: "hotspots" } : { type: "lookbook", variant: "grid" });
        break;
      }
      case "stl": sequence.push({ type: "shop-the-look" }); break;
      case "faq": sequence.push({ type: "faq" }); break;
      case "newsletter":
        if (pool.has("testimonials")) sequence.push({ type: "testimonials", disabled: !hasReviews });
        sequence.push({ type: "newsletter" });
        break;
    }
  }
  if (pool.has("testimonials") && !sequence.some((x) => x.type === "testimonials")) sequence.push({ type: "testimonials", disabled: !hasReviews });
  if (hasReviews) why.push(`Recensioni: ${dna.reviews.length} verificate con fonte, mostrate.`);
  else if (pool.has("testimonials")) why.push("Recensioni: nessuna verificabile, sezione disattivata (mai inventate).");
  if (sequence.some((x) => x.type === "pull-quote")) why.push(`Citazione in evidenza dalle parole del brand (${quoteSource === "tagline" ? "slogan" : quoteSource === "fact" ? "fatto documentato" : "descrizione"}).`);
  if (!canLookbook && (pool.has("lookbook") || pool.has("lookbook-hotspots"))) why.push(`Lookbook escluso: ${withImages} prodotti con foto reali (ne servono almeno 3).`);

  const plan: Omit<LayoutPlan, "fingerprint"> = {
    storytelling, hero, kenBurns, grid, grid2, collections: coll, chapters, density, spacing, motion, reveal, nav, gallery, sequence,
    copy: { quote, quoteSource, statements: chapterStatements },
    rationale: why,
  };
  const fingerprint = layoutFingerprint(plan);
  return { ...plan, rationale: [`Struttura: ${fingerprint}`, ...why], fingerprint };
}

/* ------------------------------------------------------------------ fingerprints */

function token(p: PlannedSection) {
  return p.variant ? `${p.type}:${p.variant}` : p.type;
}

export function layoutFingerprint(p: Pick<LayoutPlan, "hero" | "grid" | "collections" | "nav" | "density" | "sequence">) {
  return [`hero=${p.hero}`, `grid=${p.grid}`, `coll=${p.collections}`, `nav=${p.nav}`, `density=${p.density}`, `seq=${p.sequence.filter((s) => !s.disabled && s.type !== "announcement-bar").map(token).join(">")}`].join(" | ");
}

/** Structure actually present in a home page (works on any StoreSpec, also older ones). */
export function structureOf(sections: Section[]): { hero: string; grids: string[]; sequence: string[] } {
  const live = sections.filter((s) => !s.disabled && s.type !== "announcement-bar");
  const variant = (s: Section) => String(s.settings.layout ?? s.settings.grid_style ?? s.settings.style ?? "");
  return {
    hero: String(live.find((s) => s.type === "hero")?.settings.layout ?? ""),
    grids: live.filter((s) => s.type === "featured-collection").map((s) => String(s.settings.grid_style ?? "uniform")),
    sequence: live.map((s) => (variant(s) ? `${s.type}:${variant(s)}` : s.type)),
  };
}

function lcsRatio(a: string[], b: string[]) {
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  return (2 * dp[a.length][b.length]) / Math.max(1, a.length + b.length);
}

/** 0 = same structure, 1 = completely different (hero, grids and ordered section sequence). */
export function structuralDistance(a: Section[], b: Section[]) {
  const x = structureOf(a), y = structureOf(b);
  const hero = x.hero === y.hero ? 0 : 1;
  const grids = x.grids.join(",") === y.grids.join(",") ? 0 : 1;
  const seq = 1 - lcsRatio(x.sequence, y.sequence);
  return Math.round((hero * 0.3 + grids * 0.2 + seq * 0.5) * 1000) / 1000;
}
