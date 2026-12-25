/** Preview ↔ theme parity and storefront accessibility: the theme must render what the client approved. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseBrandKit } from "@/lib/brandkit/import";
import { buildBrandDNA } from "@/lib/brand/dna";
import { composeStore } from "@/lib/compose/build";
import { compileTheme } from "@/lib/shopify/compile";
import { fullCss } from "@/lib/components/css";
import { NEUTRAL_DEMO_CATEGORIES, getIndustry } from "@/lib/industry/registry";
import { foodInput } from "../fixtures/brands";
import type { SourceInput } from "@/lib/input/types";

const kitSpec = (name: string) => {
  const r = parseBrandKit(fs.readFileSync(path.join(__dirname, "../fixtures/brandkit", `${name}.json`), "utf8"));
  if (!r.ok) throw new Error(r.errors.join("; "));
  return composeStore(buildBrandDNA({ input: r.input }), r.input, undefined, { projectId: name });
};
const rota = kitSpec("rotafissa");
const theme = compileTheme(rota);
const layout = theme["layout/theme.liquid"];
const js = theme["assets/theme.js"];
const sections = Object.entries(theme).filter(([p]) => p.startsWith("sections/")).map(([, c]) => c).join("\n");

describe("theme typography matches the preview", () => {
  it("carries heading weight and tracking as theme settings instead of dropping them", () => {
    const data = JSON.parse(theme["config/settings_data.json"]).current;
    expect(data.heading_weight).toBe(String(rota.tokens.typography.heading.weight));
    expect(data.heading_tracking).toBe(Math.round(rota.tokens.typography.heading.tracking * 1000));
    const typo = JSON.parse(theme["config/settings_schema.json"]).find((g: { name: string }) => g.name === "Tipografia").settings;
    const tracking = typo.find((s: { id: string }) => s.id === "heading_tracking");
    expect((tracking.max - tracking.min) / tracking.step).toBeLessThanOrEqual(100); // Shopify range limit: 101 steps
    expect((data.heading_tracking - tracking.min) % tracking.step).toBe(0);
    expect(typo.find((s: { id: string }) => s.id === "heading_weight").options.map((o: { value: string }) => o.value)).toContain(data.heading_weight);
  });
  it("loads the heading font in the chosen weight, falling back to the font's own when the variant is missing", () => {
    expect(layout).toContain("assign header_font = settings.type_header_font | font_modify: 'weight', settings.heading_weight | default: settings.type_header_font");
    expect(layout).toContain("{{ header_font | font_face: font_display: 'swap' }}");
    expect(layout).toContain("--fs-heading-weight: {{ header_font.weight }};");
    expect(layout).toContain("--fs-heading-tracking: {{ settings.heading_tracking | divided_by: 1000.0 }}em;");
    expect(layout).not.toContain("--fs-heading-tracking: 0em");
  });
  it.each(["rotafissa", "quaderno-sila", "officine-brezzi", "lucernaria"])("settings of %s stay inside their schema", (name) => {
    const files = compileTheme(kitSpec(name));
    const data = JSON.parse(files["config/settings_data.json"]).current;
    for (const group of JSON.parse(files["config/settings_schema.json"])) {
      for (const s of group.settings ?? []) {
        if (s.type === "range") {
          expect(data[s.id]).toBeGreaterThanOrEqual(s.min);
          expect(data[s.id]).toBeLessThanOrEqual(s.max);
        }
        if (s.type === "select") expect(s.options.map((o: { value: string }) => o.value)).toContain(data[s.id]);
      }
    }
  });
});

describe("theme correctness", () => {
  it("the collections list prints a translated heading, not the translation key", () => {
    expect(sections).not.toContain("default: 'ui.collections'");
    expect(theme["sections/main-list-collections.liquid"]).toContain("{{ 'ui.collections' | t }}");
  });
  it("no hard-coded interface strings left in breadcrumbs, filters and newsletter", () => {
    expect(sections).not.toMatch(/aria-label="Breadcrumb"|>Home<\/a>|<label>Min |<label>Max |type="submit">OK</);
    expect(sections).not.toContain('<p role="status">✓</p>');
    expect(sections).toContain("form.errors | default_errors");
  });
  it("every translation key used by the theme exists in every locale file", () => {
    const used = new Set<string>();
    for (const [p, c] of Object.entries(theme)) if (p.endsWith(".liquid")) for (const m of c.matchAll(/'([a-z]+\.[A-Za-z0-9_.]+)'\s*\|\s*t\b/g)) used.add(m[1]);
    expect(used.size).toBeGreaterThan(20);
    for (const [p, c] of Object.entries(theme)) {
      if (!p.startsWith("locales/") || p.includes("schema")) continue;
      const loc = JSON.parse(c);
      for (const k of used) expect(k.split(".").reduce((o: unknown, part) => (o as Record<string, unknown> | undefined)?.[part], loc), `${k} in ${p}`).toBeTypeOf("string");
    }
  });
  it("the price follows the selected variant through the section rendering API (rendered by Shopify)", () => {
    expect(theme["sections/main-product.liquid"]).toContain('data-fs-section-id="{{ section.id }}"');
    expect(js).toContain("'&section_id='");
    expect(js).toContain("querySelector('[data-fs-price]')");
  });
  it("social metadata and product structured data come from store data only", () => {
    const meta = theme["snippets/meta-tags.liquid"];
    expect(layout).toContain("{% render 'meta-tags' %}");
    expect(meta).toContain("{{ product | structured_data }}");
    expect(meta).toContain('property="og:image"');
    expect(meta).not.toMatch(/aggregateRating|reviewCount/);
  });
});

describe("accessibility shared by preview and theme", () => {
  const css = fullCss(rota.tokens);
  it("skip link is visible on keyboard focus (it was permanently clipped)", () => {
    expect(layout).toContain('<a class="fs-skip" href="#main">');
    expect(layout).not.toContain('<a class="fs-sr-only" href="#main">');
    expect(css).toMatch(/\.fs-skip:focus\{top:12px\}/);
  });
  it("focus ring uses the ink colour with a ground halo, not the brand's action colour", () => {
    expect(css).toContain(":focus-visible{outline:2px solid var(--fs-text);outline-offset:2px;box-shadow:0 0 0 4px var(--fs-bg)}");
  });
  it("category tiles sit two per row on phones", () => {
    expect(css).toMatch(/@media \(max-width: 640px\)\{[^}]*\.fs-tiles\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  });
});

describe("illustrative catalogue of a brand kit", () => {
  it("does not invent the sector's product lines for the brand", () => {
    const sector = getIndustry(rota.industry.id).demoCategories;
    expect(sector).toContain("Running");
    const titles = rota.collections.map((c) => c.title);
    for (const invented of sector) expect(titles).not.toContain(invented);
    expect(JSON.stringify(rota.pages)).not.toMatch(/Running|Fitness/);
    for (const p of rota.products) {
      expect(p.isDemo).toBe(true);
      expect(NEUTRAL_DEMO_CATEGORIES).toContain(p.productType);
      expect(p.variants.every((v) => v.price === null && v.available === null)).toBe(true);
    }
  });
  it("other sources keep the sector's illustrative categories", () => {
    const input = { ...(foodInput as unknown as SourceInput), assetPolicy: "placeholders-only" as const };
    const spec = composeStore(buildBrandDNA({ input }), input, undefined, { projectId: "food" });
    expect(spec.collections.map((c) => c.title)).toEqual(expect.arrayContaining(getIndustry("food").demoCategories.slice(0, 2)));
  });
});
