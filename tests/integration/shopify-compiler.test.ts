import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { check } from "@shopify/theme-check-node";
import { parseHtml, parseShopifyProducts } from "@/lib/input/website";
import { buildBrandDNA } from "@/lib/brand/dna";
import { composeStore } from "@/lib/compose/build";
import { buildExportZip, compileTheme, productCsv } from "@/lib/shopify/compile";
import { SECTIONS } from "@/lib/shopify/sections";
import { beautyInput, fashionHtml, foodInput, furnitureInput, jewelryInput, shopifyProductsJson } from "../fixtures/brands";
import type { SourceInput } from "@/lib/input/types";

function specFor(name: string) {
  if (name === "fashion") {
    const signals = parseHtml(fashionHtml, "https://atelier-nebbia.example.test/");
    signals.products.push(...parseShopifyProducts(shopifyProductsJson, "https://atelier-nebbia.example.test"));
    const input: SourceInput = { kind: "website", url: "https://atelier-nebbia.example.test/", assetPolicy: "placeholders-only", extraLocales: ["en"] };
    return composeStore(buildBrandDNA({ input, signals }), input, signals, { projectId: "fashion" });
  }
  const input = ({ beauty: beautyInput, jewelry: jewelryInput, food: foodInput, furniture: furnitureInput } as unknown as Record<string, SourceInput>)[name];
  const full = { ...input, assetPolicy: "placeholders-only" as const };
  return composeStore(buildBrandDNA({ input: full }), full, undefined, { projectId: name });
}

describe.each(["fashion", "beauty", "jewelry", "food", "furniture"])("Shopify theme for %s", (name) => {
  const spec = specFor(name);
  it("passes Shopify Theme Check with zero offenses", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `fs-${name}-`));
    for (const [p, c] of Object.entries(compileTheme(spec))) {
      fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
      fs.writeFileSync(path.join(dir, p), c);
    }
    const offenses = await check(dir);
    expect(offenses.map((o) => `${o.check} ${o.uri.split("/").slice(-2).join("/")} ${o.message}`)).toEqual([]);
  });
  it("templates only reference existing sections and declared settings", () => {
    const files = compileTheme(spec);
    for (const [p, c] of Object.entries(files)) {
      if (!p.startsWith("templates/") || !p.endsWith(".json")) continue;
      const t = JSON.parse(c) as { sections: Record<string, { type: string; settings: Record<string, unknown>; blocks?: Record<string, { type: string; settings: Record<string, unknown> }> }>; order: string[] };
      for (const id of t.order) {
        const s = t.sections[id];
        const def = SECTIONS.find((d) => d.type === s.type);
        expect(def, `${p}: ${s.type}`).toBeTruthy();
        for (const k of Object.keys(s.settings)) expect(def!.settings.map((x) => x.id), `${p} ${s.type}.${k}`).toContain(k);
        for (const b of Object.values(s.blocks ?? {})) expect(def!.blocks?.map((x) => x.type)).toContain(b.type);
      }
    }
  });
  it("preview and theme share the same home section sequence (structural parity)", () => {
    const files = compileTheme(spec);
    const t = JSON.parse(files["templates/index.json"]);
    const themeOrder = t.order.filter((id: string) => !t.sections[id].disabled).map((id: string) => t.sections[id].type);
    const previewOrder = spec.pages[0].sections.filter((s) => !s.disabled && s.type !== "announcement-bar").map((s) => s.type);
    expect(themeOrder).toEqual(previewOrder);
    const data = JSON.parse(files["config/settings_data.json"]).current;
    expect(data.color_primary).toBe(spec.tokens.colors.primary);
    expect(data.type_header_font).toBe(spec.tokens.typography.heading.shopify);
  });
});

describe("catalog export", () => {
  it("never exports invented prices; demo products excluded by default", () => {
    const spec = specFor("jewelry");
    const { csv, warnings } = productCsv(spec);
    expect(csv).not.toContain("demo-");
    expect(csv).toContain("anello-onda-argento-925");
    expect(warnings.some((w) => w.includes("Orecchini Perla"))).toBe(true);
    const line = csv.split("\n").find((l) => l.startsWith("orecchini-perla,"))!;
    expect(line).toContain(",draft");
  });
  it("variants with options are exported one per row", () => {
    const spec = specFor("fashion");
    const { csv } = productCsv(spec);
    const rows = csv.split("\n").filter((l) => l.startsWith("felpa-oversize-logo,"));
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain("Taglia,S,Colore,Nero");
    expect(rows[0]).toContain("79.00,99.00");
  });
  it("builds a downloadable bundle", async () => {
    const { zip } = await buildExportZip(specFor("food"));
    const z = await JSZip.loadAsync(zip);
    expect(Object.keys(z.files)).toEqual(expect.arrayContaining(["products.csv", "store-setup-plan.json", "store-spec.json", "LEGGIMI.txt"]));
    const plan = JSON.parse(await z.file("store-setup-plan.json")!.async("string"));
    expect(plan.metafieldDefinitions.map((m: { key: string }) => m.key)).toContain("allergens");
    expect(plan.locales).toEqual(["it", "en"]);
  });
});
