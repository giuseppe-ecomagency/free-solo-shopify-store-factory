/** Visual Reference Engine — analyzer on local HTML fixtures, pattern library and selector (no network). */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { analyzeReferenceHtml, analyzeReferenceUrl } from "@/lib/references/analyzer";
import { PATTERNS, patternTakeaways } from "@/lib/references/patterns";
import { mergeStyleSignals, refHints, selectReferences } from "@/lib/references/selector";
import { INDUSTRIES } from "@/lib/industry/registry";
import { BlockedUrlError } from "@/lib/security/ssrf";

const html = (n: string) => readFileSync(path.join(__dirname, "../fixtures/references", n), "utf8");

describe("reference analyzer (abstract features only)", () => {
  const lux = analyzeReferenceHtml(html("luxury-home.html"), "https://ref.example.test/home?utm=x");
  it("extracts structure, typography, colour, grid, aspect and whitespace", () => {
    expect(lux.url).toBe("https://ref.example.test/home");
    expect(lux.sections).toEqual(["hero", "rich-text", "product-grid", "image-with-text", "newsletter"]);
    expect(lux.heroType).toBe("type-led");
    expect(lux.nav).toEqual({ topItems: 4, depth: 2, megaMenu: false });
    expect(lux.ctaAboveFold).toBe(1);
    expect(lux.fonts.families).toEqual(expect.arrayContaining(["Cormorant Garamond", "Jost"]));
    expect(lux.fonts.headingBodyRatio).toBe(4);
    expect(lux.gridColumns).toBe(2);
    expect(lux.imageAspect.portrait).toBeGreaterThanOrEqual(3);
    expect(lux.whitespace.label).toBe("airy");
    expect(lux.colors.neutralShare).toBeGreaterThan(0.5);
    expect(lux.takeaways.length).toBeGreaterThanOrEqual(5);
    expect(lux.takeaways.every((t) => t.length <= 200)).toBe(true);
  });

  it("never stores the reference's HTML, copy or image URLs", () => {
    const blob = JSON.stringify(lux);
    for (const s of ["Silence, crafted", "Short paragraph", "/1.jpg", "<section", "Collezioni"]) expect(blob).not.toContain(s);
  });

  it("dense streetwear reference: carousel hero, deep nav, 4-col grid, dark background", () => {
    const st = analyzeReferenceHtml(html("street-dense.html"), "https://street.example.test/");
    expect(st.heroType).toBe("carousel");
    expect(st.sections).toEqual(["carousel", "product-grid", "lookbook"]);
    expect(st.nav.topItems).toBe(7);
    expect(st.ctaAboveFold).toBe(3);
    expect(st.gridColumns).toBe(4);
    expect(st.colors.darkBackground).toBe(true);
    expect(st.whitespace.label).not.toBe("airy");
    expect(refHints(st)).toMatchObject({ heroStyle: "mosaic", gridStyle: "uniform", motion: "expressive", storytelling: "lookbook-first" });
  });

  it("network path honours robots.txt, reads same-site CSS only, rejects non-HTML and private hosts", async () => {
    const fetched: string[] = [];
    const deps = {
      robots: async () => true,
      fetchText: async (u: string) => {
        fetched.push(u);
        return u.endsWith(".css") ? { status: 200, url: u, text: ".shopify-section{padding:20px}", contentType: "text/css" } : { status: 200, url: u, text: html("street-dense.html"), contentType: "text/html; charset=utf-8" };
      },
    };
    const f = await analyzeReferenceUrl("https://street.example.test/", deps);
    expect(fetched).toEqual(["https://street.example.test/", "https://street.example.test/assets/theme.css"]);
    expect(f.heroType).toBe("carousel");
    await expect(analyzeReferenceUrl("https://street.example.test/", { ...deps, robots: async () => false })).rejects.toThrow(/robots/);
    await expect(analyzeReferenceUrl("https://x.example.test/", { robots: async () => true, fetchText: async (u) => ({ status: 200, url: u, text: "{}", contentType: "application/json" }) })).rejects.toThrow(/HTML/);
    await expect(analyzeReferenceUrl("http://127.0.0.1/admin")).rejects.toBeInstanceOf(BlockedUrlError);
    await expect(analyzeReferenceUrl("file:///etc/passwd")).rejects.toBeInstanceOf(BlockedUrlError);
  });
});

describe("pattern library", () => {
  it("is original and abstract: valid industries, bounded takeaways, no URLs or trademarks", () => {
    const ids = new Set(INDUSTRIES.map((i) => i.id));
    expect(PATTERNS.length).toBeGreaterThanOrEqual(15);
    expect(new Set(PATTERNS.map((p) => p.id)).size).toBe(PATTERNS.length);
    for (const p of PATTERNS) {
      for (const i of p.industries) expect(i === "*" || ids.has(i)).toBe(true);
      const t = patternTakeaways(p);
      expect(t.length).toBeLessThanOrEqual(8);
      expect(t.every((x) => x.length <= 200)).toBe(true);
      expect(JSON.stringify(p)).not.toMatch(/https?:|www\.|®|™/);
    }
  });
});

describe("selector", () => {
  it("picks 3-5 relevant patterns for luxury fashion", () => {
    const s = selectReferences({ industry: "fashion", subsector: "luxury", positioning: "luxury" });
    expect(s.references.length).toBeGreaterThanOrEqual(3);
    expect(s.references.length).toBeLessThanOrEqual(5);
    expect(s.patterns[0].pattern.id).toBe("luxury-type-led");
    expect(s.proposed).toMatchObject({ heroStyle: "type-led", density: "airy" });
  });

  it("dark brand photography pulls cinematic patterns; operator references come first and weigh more", () => {
    const dark = selectReferences({ industry: "general", photography: { brightness: 0.2, subject: "person" } });
    expect(dark.patterns.map((p) => p.pattern.id)).toContain("cinematic-mood");
    const st = analyzeReferenceHtml(html("street-dense.html"), "https://street.example.test/");
    const withRef = selectReferences({ industry: "food", operatorRefs: [st] });
    expect(withRef.references[0].url).toBe("https://street.example.test/");
    expect(withRef.references[0].label).toMatch(/street\.example\.test/);
    expect(withRef.proposed.gridStyle).toBe("uniform");
  });

  it("brand evidence always wins; references only fill the gaps", () => {
    const s = selectReferences({ industry: "fashion", subsector: "luxury", positioning: "luxury" });
    const m = mergeStyleSignals({ heroStyle: "cinematic", photography: { brightness: 0.2 } }, s);
    expect(m.value.heroStyle).toBe("cinematic");
    expect(m.value.density).toBe("airy");
    expect(m.filled).not.toContain("heroStyle");
    expect(m.filled).toContain("density");
    expect(m.value.references!.length).toBeLessThanOrEqual(8);
  });
});
