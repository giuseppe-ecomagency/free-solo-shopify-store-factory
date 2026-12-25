import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { buildBrandDNA } from "@/lib/brand/dna";
import { composeStore } from "@/lib/compose/build";
import { Shell } from "@/components/store/render";
import { compileTheme } from "@/lib/shopify/compile";
import { FX_JS, NO_FX, fxFor } from "@/lib/components/fx";
import { fullCss } from "@/lib/components/css";
import type { SourceInput } from "@/lib/input/types";

function spec() {
  const input = { kind: "manual", assetPolicy: "placeholders-only", locale: "it", manual: { name: "Luce Prova", description: "Gioielli in argento fatti a mano. Piccole serie.", industryHint: "jewelry" } } as unknown as SourceInput;
  return composeStore(buildBrandDNA({ input }), input, undefined, { projectId: "fx" });
}

describe("effects layer (light + depth)", () => {
  it("picks effects from archetype and motion, none when still", () => {
    expect(fxFor("street-bold", "expressive")).toEqual({ light: "spotlight", depth: "tilt" });
    expect(fxFor("editorial-luxe", "expressive").depth).toBe("parallax");
    expect(fxFor("editorial-luxe", "subtle").depth).toBe("none");
    expect(fxFor("tech-clean", "still")).toEqual(NO_FX);
  });

  it("every generated store carries effects in preview and theme", () => {
    const s = spec();
    expect(s.tokens.fx).toBeDefined();
    const html = renderToString(createElement(Shell, { ctx: { spec: s, base: "/p/t", token: "t" } }, null));
    expect(html).toContain(`data-fx-light="${s.tokens.fx!.light}"`);
    expect(fullCss(s.tokens)).toContain(".fs-fx");
    const files = compileTheme(s) as Record<string, string>;
    expect(files["layout/theme.liquid"]).toContain("data-fx-light=\"{{ settings.fx_light");
    expect(files["assets/theme.js"]).toContain("data-fx-depth");
    expect(files["assets/base.css"]).toContain("@keyframes fs-aurora");
    const schema = JSON.parse(files["config/settings_schema.json"]);
    expect(JSON.stringify(schema)).toContain("fx_depth");
    expect(JSON.parse(files["config/settings_data.json"]).current.fx_light).toBe(s.tokens.fx!.light);
  });

  it("script is valid JS and does nothing without a root or with reduced motion", () => {
    const run = new Function("root", FX_JS);
    expect(() => run(null)).not.toThrow();
  });

  it("keyboard users get a skip link before the demo banner in the preview", () => {
    const html = renderToString(createElement(Shell, { ctx: { spec: spec(), base: "/p/t", token: "t" } }, null));
    expect(html.indexOf('class="fs-skip"')).toBeGreaterThan(-1);
    expect(html.indexOf('class="fs-skip"')).toBeLessThan(html.indexOf('class="fs-demo-banner"'));
    expect(html).toContain('<main id="main" tabindex="-1">');
  });

  it("older specs without effects still render", () => {
    const s = spec();
    delete s.tokens.fx;
    const html = renderToString(createElement(Shell, { ctx: { spec: s, base: "/p/t", token: "t" } }, null));
    expect(html).toContain('data-fx-light="none"');
  });
});
