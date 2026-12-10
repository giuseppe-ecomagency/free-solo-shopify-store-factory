import { beforeEach, describe, expect, it } from "vitest";
import { useMemoryRepo } from "@/lib/db";
import { staticChecks } from "@/lib/qa/engine";
import { compileTheme } from "@/lib/shopify/compile";
import {
  AESTHETIC_FLOOR, DEFAULT_THRESHOLDS, brandQa, commercialQa, copyQa, copySlots, distinctScore, evaluateDimensions, functionalQa, imageCensus, normalizeThresholds, shopifyQa, visualQa,
} from "@/lib/qa/dimensions";
import { beautyInput, foodInput, jewelryInput } from "../fixtures/brands";
import { cleanFindings, makeProject, onlyLiquidSections, withAuthorizedImages } from "./qa-helpers";

beforeEach(() => useMemoryRepo());

describe("Functional QA", () => {
  it("passes a generated store with clean browser checks", async () => {
    const { spec } = await makeProject(foodInput);
    const d = functionalQa(spec, cleanFindings({ static: staticChecks(spec).issues }));
    expect(d.status).toBe("pass");
    expect(d.score).toBeGreaterThanOrEqual(DEFAULT_THRESHOLDS.functional);
    expect(d.checks["checkout disattivato"].ok).toBe(true);
  });
  it("fails on broken links, enabled checkout or missing noindex", async () => {
    const { spec } = await makeProject(foodInput);
    const bad = structuredClone(spec);
    bad.navigation.main.push({ title: "Rotto", href: "/collections/non-esiste" });
    const d = functionalQa(bad, cleanFindings({ static: staticChecks(bad).issues, browser: [{ check: "checkout", severity: "blocker", message: "Pulsante di checkout attivo" }, { check: "noindex", severity: "blocker", message: "noindex mancante" }] }));
    expect(d.status).toBe("fail");
    expect(d.checks.links.ok).toBe(false);
    expect(d.checks["checkout disattivato"].ok).toBe(false);
    expect(d.checks.noindex.ok).toBe(false);
  });
  it("is partial (never a clean pass) when the browser checks did not run", async () => {
    const { spec } = await makeProject(foodInput);
    const d = functionalQa(spec, cleanFindings({ browserStatus: "skipped" }));
    expect(d.partial).toBe(true);
    expect(d.status).toBe("warn");
    expect(d.checks.noindex.ok).toBe(false);
  });
});

describe("Visual QA", () => {
  it("is an indicator and fails on poor contrast or horizontal overflow", async () => {
    const { spec } = await makeProject(beautyInput);
    const good = visualQa(spec, cleanFindings({ static: staticChecks(spec).issues }));
    expect(good.indicator).toBe(true);
    expect(good.status).not.toBe("fail");
    const bad = structuredClone(spec);
    bad.tokens.colors.text = bad.tokens.colors.background;
    const d = visualQa(bad, cleanFindings({ static: staticChecks(bad).issues, browser: [{ check: "overflow", severity: "blocker", message: "Scroll orizzontale", where: "mobile /" }] }));
    expect(d.status).toBe("fail");
    expect(d.checks.contrasto.ok).toBe(false);
    expect(d.checks["overflow 390/1440"].ok).toBe(false);
  });
  it("judges image resolution against display size and above-the-fold composition", async () => {
    const { spec } = await makeProject(beautyInput);
    const s = withAuthorizedImages(spec);
    const hero = s.pages[0].sections.find((x) => x.type === "hero")!;
    const heroImg = s.products[0].images.find((i) => i.url === hero.settings.image)!;
    heroImg.width = 500; // shown full width: far too small
    delete hero.settings.cta_label;
    const d = visualQa(s, cleanFindings());
    expect(d.issues.some((i) => i.check === "image-quality" && i.severity === "major")).toBe(true);
    expect(d.checks["prima schermata"].ok).toBe(false);
  });
  it("a mediocre look (several visual majors) scores below the strict threshold", async () => {
    const { spec } = await makeProject(beautyInput);
    const d = visualQa(spec, cleanFindings({ browser: [
      { check: "fold", severity: "major", message: "Nessun invito all’azione nella prima schermata" },
      { check: "image-quality", severity: "major", message: "3 immagini sgranate" },
      { check: "typography", severity: "major", message: "4 famiglie di caratteri" },
    ] }));
    expect(d.blockers).toBe(0);
    expect(d.score).toBeLessThan(DEFAULT_THRESHOLDS.visual);
    expect(d.status).toBe("fail");
  });
});

describe("Brand Coherence QA", () => {
  it("passes a coherent, distinct preview and fails wrong identity or a near-copy", async () => {
    const { spec, dna } = await makeProject(beautyInput);
    expect(brandQa(spec, dna, cleanFindings()).status).toBe("pass");
    const bad = structuredClone(spec);
    bad.brand.name = "Altro Brand";
    bad.industry.id = "automotive";
    expect(brandQa(bad, dna).status).toBe("fail");
    const copy = brandQa(spec, dna, cleanFindings({ brand: [{ check: "distinct", severity: "major", message: "Anteprima troppo simile" }], metrics: { maxSimilarity: 90 } }));
    expect(copy.status).toBe("fail");
    expect(copy.blockers).toBe(1);
    expect(copy.checks.distinzione.ok).toBe(false);
  });
  it("distinctness score decreases with similarity", () => {
    expect(distinctScore(undefined)).toBe(100);
    expect(distinctScore(40)).toBe(100);
    expect(distinctScore(75)).toBeLessThan(100);
    expect(distinctScore(75)).toBeGreaterThan(distinctScore(90));
  });
});

describe("Copywriting QA", () => {
  it("collects every visible text slot (hero, sections, products, announcement, story, CTA)", async () => {
    const { spec } = await makeProject(foodInput);
    const where = copySlots(spec).map((x) => x.where).join(" | ");
    expect(where).toMatch(/hero › heading/);
    expect(where).toMatch(/hero › cta_label/);
    expect(where).toMatch(/announcement-bar/);
    expect(where).toMatch(/editorial-story/);
    expect(where).toMatch(/prodotto › titolo/);
  });
  it("penalises clichés and unsupported claims with the shared linter", async () => {
    const { spec, dna } = await makeProject(jewelryInput);
    const base = copyQa(spec, dna);
    const bad = structuredClone(spec);
    const hero = bad.pages[0].sections.find((x) => x.type === "hero")!;
    hero.settings.heading = "Eleva il tuo stile con qualità superiore";
    hero.settings.subheading = "Il miglior gioielliere d'Italia, n.1 dal 1950, spedizione gratuita";
    const d = copyQa(bad, dna);
    expect(d.score).toBeLessThan(base.score);
    expect(d.issues.some((i) => i.check === "copy:cliche")).toBe(true);
    expect(d.issues.some((i) => i.check === "copy:unsupported-claim" && i.severity === "blocker")).toBe(true);
    expect(d.status).toBe("fail");
    expect(d.indicator).toBe(true);
  });
  it("claims taken from the brand's own texts are allowed", async () => {
    const { spec, dna } = await makeProject(jewelryInput);
    const s = structuredClone(spec);
    const d0 = structuredClone(dna);
    d0.copyFacts = [{ value: "Laboratorio orafo dal 1950", prov: { kind: "verified", source: "manual", confidence: 1 } }];
    s.pages[0].sections.find((x) => x.type === "hero")!.settings.subheading = "Laboratorio orafo dal 1950";
    expect(copyQa(s, d0).issues.some((i) => i.check === "copy:unsupported-claim" && i.where?.includes("hero"))).toBe(false);
  });
});

describe("Commercial QA", () => {
  it("blocks placeholder images and counts images by licence", async () => {
    const { spec, dna } = await makeProject(foodInput);
    const census = imageCensus(spec, dna);
    expect(census.placeholders).toBeGreaterThan(0);
    expect(census.authorized).toBe(0);
    const d = commercialQa(spec, dna, census);
    expect(d.status).toBe("fail");
    expect(d.issues.some((i) => i.check === "img-placeholder" && i.severity === "blocker")).toBe(true);
  });
  it("blocks images pending authorization and unlicensed images", async () => {
    const { spec, dna } = await makeProject(foodInput);
    const s = withAuthorizedImages(spec);
    s.products[1].images = [{ ...s.products[1].images[0], url: "https://brand.example.test/a.jpg", license: "brand-owned-pending" }];
    s.pages[0].sections.find((x) => x.type === "hero")!.settings.image = "https://elsewhere.example.test/x.jpg";
    s.pages[0].sections.find((x) => x.type === "hero")!.settings.image_license = null;
    const c = imageCensus(s, dna);
    expect(c.pending).toBe(1);
    expect(c.unknown).toBe(1);
    const d = commercialQa(s, dna, c);
    expect(d.issues.map((i) => i.check)).toEqual(expect.arrayContaining(["img-pending", "img-unknown"]));
  });
  it("is sellable with authorized images, verified prices and labelled trust elements", async () => {
    const { spec, dna } = await makeProject(foodInput);
    const s = withAuthorizedImages(spec);
    const d = commercialQa(s, dna, imageCensus(s, dna), cleanFindings({ static: staticChecks(s).issues }));
    expect(d.blockers).toBe(0);
    expect(d.score).toBeGreaterThanOrEqual(DEFAULT_THRESHOLDS.commercial);
    expect(d.checks["immagini autorizzate"].ok).toBe(true);
    expect(d.metrics.documented).toBeGreaterThan(0);
  });
  it("blocks invented prices and unverified trust claims", async () => {
    const { spec, dna } = await makeProject(foodInput);
    const s = withAuthorizedImages(spec);
    const demo = s.products.find((p) => p.isDemo)!;
    demo.variants[0].price = { amount: 10, currency: "EUR" };
    const usp = s.pages[0].sections.find((x) => x.type === "usp-bar");
    if (usp) {
      usp.settings.proposed = false;
      usp.blocks[0].settings.text = "Spedizione gratuita in 24 ore";
    }
    const d = commercialQa(s, dna, imageCensus(s, dna), cleanFindings({ static: staticChecks(s).issues }));
    expect(d.status).toBe("fail");
    expect(d.issues.some((i) => i.check === "accuracy" && /Prezzo inventato/.test(i.message))).toBe(true);
    if (usp) expect(d.issues.some((i) => i.check === "trust" && i.severity === "blocker")).toBe(true);
  });
});

describe("Shopify Compatibility QA", () => {
  it("compiles the theme with required templates, valid schemas and a Liquid twin for each section", async () => {
    const { spec } = await makeProject(beautyInput);
    const d = shopifyQa(onlyLiquidSections(spec));
    expect(d.blockers).toBe(0);
    expect(d.checks["template e sezioni"].ok).toBe(true);
    expect(d.checks["schema impostazioni"].ok).toBe(true);
    expect(d.checks["equivalente Liquid"].ok).toBe(true);
    expect(d.metrics.themeKb).toBeGreaterThan(0);
  });
  it("flags preview sections without Liquid, missing templates and a broken settings schema", async () => {
    const { spec } = await makeProject(beautyInput);
    const s = onlyLiquidSections(spec);
    const files = compileTheme(s);
    delete files["templates/cart.json"];
    files["config/settings_schema.json"] = "[{\"name\":\"oops\"}]";
    const noTwin = structuredClone(s);
    noTwin.pages[0].sections.push({ id: "x_1", type: "hero", settings: {}, blocks: [{ id: "b1", type: "inesistente", settings: {} }], disabled: false });
    const d = shopifyQa(noTwin, undefined, undefined, files);
    expect(d.status).toBe("fail");
    expect(d.issues.some((i) => /templates\/cart\.json/.test(i.message))).toBe(true);
    expect(d.issues.some((i) => i.check === "settings" && i.severity === "blocker")).toBe(true);
    expect(d.issues.some((i) => i.check === "parity" && /inesistente/.test(i.message))).toBe(true);
  });
});

describe("thresholds", () => {
  it("aesthetic thresholds cannot be lowered below the floor; others are configurable", () => {
    const t = normalizeThresholds({ visual: 10, brand: 40, copy: 99, functional: 50, shopify: "x" });
    expect(t.visual).toBe(AESTHETIC_FLOOR);
    expect(t.brand).toBe(AESTHETIC_FLOOR);
    expect(t.copy).toBe(99);
    expect(t.functional).toBe(50);
    expect(t.shopify).toBe(DEFAULT_THRESHOLDS.shopify);
  });
  it("evaluateDimensions returns the six dimensions with their thresholds", async () => {
    const { spec, dna } = await makeProject(foodInput);
    const { dimensions, images } = evaluateDimensions(spec, dna, cleanFindings());
    expect(Object.keys(dimensions)).toEqual(["functional", "visual", "brand", "copy", "commercial", "shopify"]);
    for (const d of Object.values(dimensions)) {
      expect(d.score).toBeGreaterThanOrEqual(0);
      expect(d.score).toBeLessThanOrEqual(100);
      expect(["pass", "warn", "fail"]).toContain(d.status);
      expect(d.threshold).toBe(DEFAULT_THRESHOLDS[d.id]);
    }
    expect(images.total).toBeGreaterThan(0);
  });
});
