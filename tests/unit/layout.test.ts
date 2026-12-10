import { describe, expect, it } from "vitest";
import { buildBrandDNA } from "@/lib/brand/dna";
import { composeStore } from "@/lib/compose/build";
import { structuralDistance, structureOf } from "@/lib/creative/layout";
import type { BrandDNA, ImageAsset, StoreSpec } from "@/lib/schema/store";
import type { SourceInput } from "@/lib/input/types";

type Signals = NonNullable<BrandDNA["styleSignals"]>["value"];
interface Brand { name: string; description: string; tagline?: string; colors?: string[]; products?: { title: string; price?: number; category: string }[]; signals?: Signals; positioning?: "value" | "mid" | "premium" | "luxury"; images?: number; reviews?: number; facts?: string[] }

const P = { kind: "verified" as const, source: "test", confidence: 1 };
const realImage = (i: number, role: ImageAsset["role"] = "lifestyle"): ImageAsset => ({ id: `up-${i}`, url: `/api/assets/test-${i}`, alt: `foto ${i}`, license: "operator-uploaded", role, prov: P });

function make(industry: string, b: Brand): StoreSpec {
  const input = { kind: "manual", assetPolicy: "placeholders-only", locale: "it", manual: { name: b.name, description: b.description, tagline: b.tagline, industryHint: industry, colors: b.colors, products: b.products } } as unknown as SourceInput;
  const dna = buildBrandDNA({ input });
  if (b.signals) dna.styleSignals = { value: b.signals, prov: P };
  if (b.positioning) dna.positioning = { value: b.positioning, prov: P };
  if (b.facts) dna.copyFacts = b.facts.map((f) => ({ value: f, prov: P }));
  for (let i = 0; i < (b.images ?? 0); i++) dna.images.push(realImage(i, i === 0 ? "hero" : "lifestyle"));
  for (let i = 0; i < (b.reviews ?? 0); i++) dna.reviews.push({ text: `Recensione reale ${i}`, author: "Cliente", sourceUrl: "https://example.test/review", prov: P });
  return composeStore(dna, input, undefined, { projectId: b.name });
}
const home = (s: StoreSpec) => s.pages.find((p) => p.template === "index")!.sections;

const FASHION: Brand[] = [
  { name: "Atelier Brina", description: "Sartoria femminile su misura. Ogni capo nasce da un cartamodello disegnato a mano nel nostro laboratorio di Torino. Usiamo solo lane italiane certificate dal produttore.", positioning: "luxury", images: 5 },
  { name: "Neon Drop Club", description: "Streetwear in edizione limitata per la città.", colors: ["#ff2d55", "#111111"], positioning: "value", signals: { heroStyle: "cinematic", motion: "expressive", density: "dense" }, images: 4 },
  { name: "Lino e Sale", description: "Abiti in lino per l'estate mediterranea, colori naturali e tagli morbidi.", signals: { storytelling: "story-first", gridStyle: "editorial" } },
  { name: "Kappa Uomo", description: "Camicie e pantaloni da uomo per tutti i giorni.", products: Array.from({ length: 10 }, (_, i) => ({ title: `Camicia ${i}`, price: 49 + i, category: i % 2 ? "Camicie" : "Pantaloni" })), signals: { gridStyle: "uniform", density: "dense" } },
  { name: "Maglia Lenta", description: "Maglieria fatta a mano. Filati di alpaca e cashmere. Piccoli lotti numerati.", facts: ["Ogni maglione richiede 14 ore di lavoro a mano", "Filati tinti con pigmenti vegetali in Umbria", "Piccoli lotti numerati, mai più di 30 pezzi"], signals: { storytelling: "craft-first", heroStyle: "split" } },
  { name: "Studio Vela", description: "Capispalla minimal per chi viaggia leggero.", signals: { heroStyle: "mosaic", gridStyle: "asymmetric", storytelling: "lookbook-first", density: "airy" }, images: 6 },
  { name: "Petali Bridal", description: "Abiti da sposa romantici con pizzi francesi.", colors: ["#e8c5d0"], signals: { heroStyle: "editorial", gridStyle: "immersive" }, reviews: 2 },
];
const FOOD: Brand[] = [
  { name: "Frantoio Sereno", description: "Olio extravergine dalla Puglia. Raccogliamo a mano le olive. Spremitura a freddo entro sei ore.", facts: ["Raccolta a mano a ottobre", "Spremitura entro 6 ore dalla raccolta", "Uliveti di famiglia a Bitonto"], signals: { storytelling: "craft-first" } },
  { name: "Dolce Forno Lia", description: "Pasticceria artigianale con lievito madre.", colors: ["#f4a259"], signals: { heroStyle: "split", gridStyle: "uniform", density: "dense" }, reviews: 3 },
  { name: "Caffè Brunito", description: "Torrefazione di caffè specialty, monorigine.", signals: { heroStyle: "cinematic", motion: "expressive", gridStyle: "immersive" }, images: 4 },
  { name: "Pasta Grani Antichi", description: "Pasta di grani antichi trafilata al bronzo. Essiccazione lenta. Farine macinate a pietra.", positioning: "premium", signals: { storytelling: "story-first", heroStyle: "type-led", density: "airy" } },
  { name: "Mercato Rapido", description: "Prodotti tipici a prezzi onesti, consegna in tutta Italia.", positioning: "value", products: Array.from({ length: 12 }, (_, i) => ({ title: `Prodotto ${i}`, price: 5 + i, category: ["Dispensa", "Dolci", "Box regalo"][i % 3] })) },
  { name: "Cantina Vigna Alta", description: "Vini di montagna da vitigni autoctoni.", signals: { heroStyle: "split", gridStyle: "asymmetric", storytelling: "product-first" }, images: 3 },
  { name: "Miele delle Valli", description: "Miele crudo di montagna e confetture.", colors: ["#d4a017"], signals: { heroStyle: "mosaic", gridStyle: "editorial", density: "balanced" }, images: 5 },
];

function pairStats(specs: StoreSpec[]) {
  let different = 0, total = 0;
  for (let i = 0; i < specs.length; i++) for (let j = i + 1; j < specs.length; j++) {
    total++;
    if (structuralDistance(home(specs[i]), home(specs[j])) >= 0.25) different++;
  }
  return { different, total };
}

describe("layout grammar: structurally different brands within one industry", () => {
  for (const [industry, brands] of [["fashion", FASHION], ["food", FOOD]] as const) {
    it(`${industry}: most pairs of brands have clearly different structures`, () => {
      const specs = brands.map((b) => make(industry, b));
      const { different, total } = pairStats(specs);
      expect(different / total).toBeGreaterThanOrEqual(0.8);
      const fps = new Set(specs.map((s) => structureOf(home(s)).sequence.join(">") + structureOf(home(s)).hero));
      expect(fps.size).toBeGreaterThanOrEqual(brands.length - 1);
      const heroes = new Set(specs.map((s) => structureOf(home(s)).hero));
      expect(heroes.size).toBeGreaterThanOrEqual(4);
      for (const s of specs) expect(s.creative.rationale.some((r) => r.startsWith("Struttura:"))).toBe(true);
    });
  }

  it("is deterministic for the same brand", () => {
    const a = make("fashion", FASHION[2]), b = make("fashion", FASHION[2]);
    expect(structureOf(home(a))).toEqual(structureOf(home(b)));
  });
});

describe("layout grammar: honesty rules", () => {
  it("never uses a cinematic or mosaic hero over a placeholder image", () => {
    for (const heroStyle of ["cinematic", "mosaic"] as const) {
      const s = make("fashion", { name: `Prova ${heroStyle}`, description: "Moda donna contemporanea.", signals: { heroStyle } });
      const hero = home(s).find((x) => x.type === "hero")!;
      expect(hero.settings.image_license).toBe("placeholder");
      expect(["cinematic", "mosaic"]).not.toContain(hero.settings.layout);
    }
  });
  it("honours the hero signal when real images allow it", () => {
    const s = make("fashion", { name: "Prova Cinema", description: "Moda donna contemporanea.", signals: { heroStyle: "cinematic", motion: "subtle" }, images: 3 });
    const hero = home(s).find((x) => x.type === "hero")!;
    expect(hero.settings.layout).toBe("cinematic");
    expect(hero.settings.kenburns).toBe(true);
  });
  it("no lookbook / shop-the-look without at least 3 products with real images", () => {
    const s = make("fashion", { name: "Senza Foto", description: "Moda.", signals: { storytelling: "lookbook-first" } });
    const types = home(s).map((x) => x.type);
    expect(types).not.toContain("lookbook");
    expect(types).not.toContain("lookbook-hotspots");
    expect(types).not.toContain("shop-the-look");
    const withPhotos = make("fashion", { name: "Con Foto", description: "Moda.", signals: { storytelling: "lookbook-first" }, images: 4 });
    expect(home(withPhotos).some((x) => x.type === "lookbook" || x.type === "lookbook-hotspots")).toBe(true);
  });
  it("testimonials only with verified reviews", () => {
    const none = make("food", { name: "Nessuna Recensione", description: "Dolci tipici." });
    expect(home(none).filter((x) => x.type === "testimonials").every((x) => x.disabled)).toBe(true);
    const some = make("food", { name: "Con Recensioni", description: "Dolci tipici.", reviews: 2 });
    const t = home(some).find((x) => x.type === "testimonials")!;
    expect(t.disabled).toBe(false);
    expect(t.blocks.every((b) => String(b.settings.source_url).startsWith("https://"))).toBe(true);
  });
  it("pull quotes and numbered chapters use only the brand's own words", () => {
    const b = FOOD[0];
    const s = make("food", b);
    const words = [b.description, ...(b.facts ?? [])].join(" ");
    for (const sec of home(s)) {
      if (sec.type === "pull-quote") expect(words).toContain(String(sec.settings.quote));
      if (sec.type === "editorial-chapters" && sec.settings.style === "numbered") for (const bl of sec.blocks) expect(words).toContain(String(bl.settings.title));
    }
  });
  it("records an Italian rationale and keeps the industry pool as the only source of sections", () => {
    const s = make("food", FOOD[2]);
    expect(s.creative.rationale.join(" ")).toMatch(/Hero|Griglia|Racconto/);
    const pool = new Set(["announcement-bar", "hero", "category-tiles", "immersive-collection", "featured-collection", "editorial-story", "pull-quote", "editorial-chapters", "image-with-text", "usp-bar", "testimonials", "faq", "newsletter"]);
    for (const sec of home(s)) expect(pool.has(sec.type)).toBe(true);
  });
});
