import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { placeholderSvg } from "../../src/lib/creative/placeholder";

describe("placeholder images", () => {
  it("stay under the 2000-char URL cap, are labelled and render as valid SVG", async () => {
    for (const serif of [true, false]) {
      for (const [w, h] of [[600, 800], [800, 560], [700, 700], [1200, 700]]) {
        for (let i = 0; i < 12; i++) {
          const uri = placeholderSvg({ seed: `s${i}-${w}`, label: "Cappotto vestaglia in lana \"extra\" lungo & più", w, h, c1: "#d9c9c2", c2: "#efe4d8", ink: "#1c1a17", serif });
          expect(uri.length).toBeLessThanOrEqual(1990);
          expect(uri.startsWith("data:image/svg+xml,")).toBe(true);
          const svg = decodeURIComponent(uri.slice("data:image/svg+xml,".length));
          expect(svg).toContain("IMMAGINE SEGNAPOSTO");
          const meta = await sharp(Buffer.from(svg)).metadata();
          expect(meta.width).toBe(w);
        }
      }
    }
  });
});
