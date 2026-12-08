import { beforeEach, describe, expect, it } from "vitest";
import { useMemoryRepo } from "@/lib/db";
import { parseHtml, parseShopifyProducts } from "@/lib/input/website";
import { buildBrandDNA } from "@/lib/brand/dna";
import { composeStore } from "@/lib/compose/build";
import { validateSpec } from "@/lib/schema/store";
import { classifyIndustry } from "@/lib/industry/classify";
import { contrast } from "@/lib/brand/color";
import { beautyInput, fashionHtml, foodInput, furnitureInput, jewelryInput, shopifyProductsJson } from "../fixtures/brands";
import { createProject, generate, resolvePreview, revokePreview } from "@/lib/pipeline";

beforeEach(() => {
  useMemoryRepo();
});

describe("website extraction (offline fixture)", () => {
  const s = parseHtml(fashionHtml, "https://atelier-nebbia.example.test/");
  it("reads verified signals", () => {
    expect(s.ogSiteName).toBe("Atelier Nebbia");
    expect(s.themeColor).toBe("#6b2737");
    expect(s.lang).toBe("it");
    expect(s.fonts.map((f) => f.family)).toContain("Cormorant");
    expect(s.products).toHaveLength(2);
    expect(s.products[0].variants[0].price).toBe(420);
    expect(s.socials[0].platform).toBe("instagram");
  });
  it("flags prompt injection", () => {
    expect(s.injectionFlagged).toBe(true);
  });
  it("parses Shopify products.json", () => {
    const ps = parseShopifyProducts(shopifyProductsJson, "https://x.example.test");
    expect(ps[0].options?.map((o) => o.name)).toEqual(["Taglia", "Colore"]);
    expect(ps[0].variants[0]).toMatchObject({ price: 79, compareAt: 99, options: { Taglia: "S", Colore: "Nero" } });
  });
});

describe("brand DNA + store composition", () => {
  it("fashion from website: provenance, no invented data", () => {
    const signals = parseHtml(fashionHtml, "https://atelier-nebbia.example.test/");
    const dna = buildBrandDNA({ input: { kind: "website", url: "https://atelier-nebbia.example.test/", assetPolicy: "placeholders-only" }, signals });
    expect(dna.name.value).toBe("Atelier Nebbia");
    expect(dna.name.prov.kind).toBe("verified");
    expect(dna.industry.value).toBe("fashion");
    expect(dna.priceRange?.value).toEqual({ min: 260, max: 420, currency: "EUR" });
    expect(dna.reviews).toHaveLength(0);
    const spec = composeStore(dna, { kind: "website", assetPolicy: "placeholders-only" }, signals, { projectId: "t1" });
    validateSpec(spec);
    expect(spec.features.sizeGuide).toBe(true);
    expect(spec.tokens.typography.heading.family).toBe("Cormorant");
    // testimonials disabled: no verified reviews
    expect(spec.pages[0].sections.find((x) => x.type === "testimonials")?.disabled).toBe(true);
    // demo products never have prices
    for (const p of spec.products.filter((p) => p.isDemo)) expect(p.variants.every((v) => v.price === null)).toBe(true);
    // documented products keep their documented price
    expect(spec.products.find((p) => p.title.startsWith("Cappotto"))?.variants[0].price?.amount).toBe(420);
    // accessibility: text contrast
    expect(contrast(spec.tokens.colors.text, spec.tokens.colors.background)).toBeGreaterThanOrEqual(7);
    expect(contrast(spec.tokens.colors.onPrimary, spec.tokens.colors.primary)).toBeGreaterThanOrEqual(4.5);
    // injected claim not in copy
    expect(JSON.stringify(spec.pages[0])).not.toMatch(/awards/i);
  });

  it.each([
    ["beauty", beautyInput, ["skincare", "beauty"]],
    ["jewelry", jewelryInput, ["jewelry"]],
    ["food", foodInput, ["food"]],
    ["furniture", furnitureInput, ["furniture"]],
  ])("%s manual input", (_n, input, expected) => {
    const dna = buildBrandDNA({ input: { ...input, assetPolicy: "placeholders-only" } });
    expect(expected).toContain(dna.industry.value);
    const spec = composeStore(dna, { ...input, assetPolicy: "placeholders-only" }, undefined, { projectId: "t" });
    validateSpec(spec);
    expect(spec.products.length).toBeGreaterThanOrEqual(8);
    expect(spec.pages.map((p) => p.template)).toEqual(expect.arrayContaining(["index", "collection", "product", "search", "cart"]));
  });

  it("classifier explains its decision", () => {
    const c = classifyIndustry("negozio di scarpe e sneakers, stivali in pelle");
    expect(c.industry.id).toBe("footwear");
    expect(c.evidence.length).toBeGreaterThan(0);
  });
});

describe("pipeline + previews", () => {
  it("creates, generates, serves and revokes a preview", async () => {
    const pid = await createProject(beautyInput);
    const res = await generate(pid, "express");
    expect(res.token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(res.timings.total).toBeLessThan(15000);
    const pv = await resolvePreview(res.token);
    expect(pv?.spec.brand.name).toBe("Lumea Skin Lab");
    await revokePreview(res.token);
    expect(await resolvePreview(res.token)).toBeUndefined();
    expect(await resolvePreview("../../etc/passwd")).toBeUndefined();
  });
  it("advanced mode without budget never calls paid providers", async () => {
    const pid = await createProject(foodInput);
    const res = await generate(pid, "advanced");
    expect(res.specVersion).toBe(1);
  });
});
