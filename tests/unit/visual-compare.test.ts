import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { pixelDiff, verdict } from "@/lib/shopify/visual-compare";

const img = (w: number, h: number, bg: string, box?: { top: number; color: string }) =>
  sharp({ create: { width: w, height: h, channels: 3, background: bg } })
    .composite(box ? [{ input: { create: { width: w, height: 100, channels: 3, background: box.color } }, left: 0, top: box.top }] : [])
    .png()
    .toBuffer();

describe("Shopify visual compare", () => {
  it("identical images are equivalent", async () => {
    const a = await img(800, 1000, "#f4efe6");
    const r = await pixelDiff(a, a);
    expect(r.diffRatio).toBe(0);
    expect(verdict(r)).toBe("equivalente");
  });
  it("locates a different band and builds the side-by-side", async () => {
    const a = await img(800, 1000, "#ffffff");
    const b = await img(800, 1200, "#ffffff", { top: 500, color: "#1b3a2b" });
    const r = await pixelDiff(a, b);
    expect(r.height).toBe(1000); // common height
    expect(r.diffRatio).toBeCloseTo(0.1, 2);
    expect(r.hotBands[0].fromPct).toBeGreaterThanOrEqual(50);
    expect(r.hotBands[0].toPct).toBeLessThanOrEqual(60);
    const meta = await sharp(r.sideBySidePng).metadata();
    expect(meta.width).toBe(800 * 3 + 20);
  });
});
