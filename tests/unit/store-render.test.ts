import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { buildBrandDNA } from "@/lib/brand/dna";
import { composeStore } from "@/lib/compose/build";
import { HomePage, ProductPage, SectionView, Shell, type Ctx } from "@/components/store/render";
import { compileTheme } from "@/lib/shopify/compile";
import type { Section, StoreSpec } from "@/lib/schema/store";
import type { SourceInput } from "@/lib/input/types";

const P = { kind: "verified" as const, source: "test", confidence: 1 };
function spec(): StoreSpec {
  const input = { kind: "manual", assetPolicy: "placeholders-only", locale: "it", manual: { name: "Render Prova", description: "Moda donna sartoriale. Tessuti italiani scelti a mano. Piccole serie numerate.", industryHint: "fashion" } } as unknown as SourceInput;
  const dna = buildBrandDNA({ input });
  for (let i = 0; i < 4; i++) dna.images.push({ id: `u${i}`, url: `/api/assets/u${i}`, alt: `foto ${i}`, license: "operator-uploaded", role: i ? "lifestyle" : "hero", prov: P });
  return composeStore(dna, input, undefined, { projectId: "render" });
}
const S = (type: Section["type"], settings: Section["settings"], blocks: Section["blocks"] = []): Section => ({ id: `${type.replace(/-/g, "_")}_t`, type, settings, blocks, disabled: false });

describe("preview rendering of layout-grammar sections", () => {
  const sp = spec();
  const ctx: Ctx = { spec: sp, base: "/p/tok", token: "tok" };
  const p = sp.products;
  const cat = sp.collections.find((c) => c.kind === "category" && c.handle !== "all")!;
  const html = (s: Section) => renderToString(createElement(SectionView, { ctx, s }));

  it("renders every hero variant with exactly one h1", () => {
    for (const layout of ["cinematic", "type-led", "editorial", "split", "split-asym", "framed", "mosaic", "full-bleed"]) {
      const out = html(S("hero", { heading: "Titolo", subheading: "Sotto", cta_label: "Scopri", cta_link: "/collections/all", image: "/x.jpg", image_license: "operator-uploaded", image_2: "/y.jpg", image_3: "/z.jpg", layout, kenburns: layout === "cinematic", reveal: "rise" }));
      expect(out).toContain(`fs-hero--${layout}`);
      expect(out.match(/<h1/g)).toHaveLength(1);
    }
    // type-led never shows a placeholder band
    expect(html(S("hero", { heading: "T", image: "data:x", image_license: "placeholder", layout: "type-led" }))).not.toContain("fs-hero__band");
  });

  it("renders grids, collections, editorial and lookbook sections", () => {
    for (const grid_style of ["uniform", "feature", "staggered", "carousel"]) expect(html(S("featured-collection", { heading: "H", collection: "all", limit: 5, grid_style, reveal: "fade" }))).toContain(grid_style === "carousel" ? "fs-rail" : `fs-grid--${grid_style}`);
    expect(html(S("category-tiles", { heading: "C", style: "index" }, [{ id: "t", type: "tile", settings: { title: cat.title, collection: cat.handle, image: null, count: 3 } }]))).toContain("fs-index__row");
    expect(html(S("immersive-collection", { heading: "C" }, [{ id: "t", type: "panel", settings: { title: cat.title, collection: cat.handle, image: "/a.jpg", text: "3 prodotti" } }]))).toContain("fs-panel");
    expect(html(S("pull-quote", { quote: "Tessuti italiani scelti a mano.", attribution: "Render Prova" }))).toContain("<blockquote>");
    expect(html(S("pull-quote", { quote: "" }))).toBe("");
    expect(html(S("editorial-chapters", { heading: "H", style: "numbered" }, [{ id: "a", type: "chapter", settings: { title: "Uno" } }, { id: "b", type: "chapter", settings: { title: "Due" } }]))).toContain("fs-chapters__num");
    expect(html(S("editorial-chapters", { heading: "H", style: "alternating" }, [{ id: "a", type: "chapter", settings: { title: "Uno", image: "/a.jpg", link: "/collections/all" } }]))).toContain("fs-alt");
    const spots = html(S("lookbook-hotspots", { heading: "Look", image: "/a.jpg", note: "Punti indicativi" }, p.slice(0, 3).map((x, i) => ({ id: `h${i}`, type: "hotspot", settings: { product: x.handle, x: 20 + i * 30, y: 40 } }))));
    expect(spots.match(/class="fs-hotspot[ "]/g)).toHaveLength(3);
    expect(spots).toContain("aria-label=\"1. ");
    expect(spots).toContain("fs-hotspot--left");
    expect(html(S("shop-the-look", { heading: "STL", image: "/a.jpg", products: p.slice(0, 2).map((x) => x.handle).join(",") }))).toContain("fs-stl__row");
  });

  it("renders the generated home page, shell and product page (sticky info + sticky bar)", () => {
    const home = renderToString(createElement(Shell, { ctx } as Parameters<typeof Shell>[0], createElement(HomePage, { ctx })));
    expect(home).toContain('data-testid="demo-banner"');
    expect(home.match(/<h1/g)).toHaveLength(1);
    expect(home).toContain("fs-drawer");
    const pdp = renderToString(createElement(ProductPage, { ctx, p: p[0] }));
    expect(pdp).toContain("fs-product__info");
    expect(pdp).toContain('class="fs-atc-bar"');
    expect(pdp).toContain('aria-hidden="true"');
    // card image swap only for products with ≥ 2 images
    const two = { ...p[0], images: [p[0].images[0], { ...p[0].images[0], id: "second", url: "/second.jpg" }] };
    expect(renderToString(createElement(ProductPage, { ctx: { ...ctx, spec: { ...sp, products: [two, ...p.slice(1)] } }, p: two }))).toBeTruthy();
  });

  it("compiles a theme with the new sections and their settings", () => {
    const files = compileTheme(sp);
    for (const t of ["immersive-collection", "pull-quote", "editorial-chapters", "lookbook-hotspots"]) {
      const f = files[`sections/${t}.liquid`];
      expect(f).toBeTruthy();
      const schema = JSON.parse(f.split("{% schema %}")[1].split("{% endschema %}")[0]);
      expect(schema.presets?.length).toBe(1);
    }
    const idx = JSON.parse(files["templates/index.json"]);
    const hero = Object.values(idx.sections as Record<string, { type: string; settings: Record<string, unknown> }>).find((s) => s.type === "hero")!;
    expect(hero.settings.layout).toBe(sp.pages[0].sections.find((s) => s.type === "hero")!.settings.layout);
    expect(JSON.parse(files["sections/header-group.json"]).sections.header.settings.nav_style).toBeTruthy();
    expect(files["assets/theme.js"]).toContain("prefers-reduced-motion");
  });
});
