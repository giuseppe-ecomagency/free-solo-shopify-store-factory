/**
 * Visual comparison between the Store Factory preview and the same theme rendered by Shopify
 * (unpublished theme preview on a development/test store). Pure image maths with sharp:
 * both screenshots are cropped to the common height and compared per pixel.
 */
import sharp from "sharp";

export interface DiffResult {
  width: number;
  height: number;
  /** share of pixels whose max channel delta exceeds the tolerance (0..1) */
  diffRatio: number;
  /** mean absolute channel delta (0..255) */
  meanDelta: number;
  /** row bands (in % of height) with the most differences: where to look first */
  hotBands: { fromPct: number; toPct: number; ratio: number }[];
  diffPng: Buffer;
  sideBySidePng: Buffer;
}

export async function pixelDiff(a: Buffer, b: Buffer, opts: { width?: number; tolerance?: number; maxHeight?: number } = {}): Promise<DiffResult> {
  const width = opts.width ?? 800;
  const tol = opts.tolerance ?? 24;
  const norm = async (buf: Buffer) => {
    const img = sharp(buf).resize({ width }).removeAlpha();
    const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
    return { data, h: info.height };
  };
  const [A, B] = await Promise.all([norm(a), norm(b)]);
  const height = Math.min(A.h, B.h, opts.maxHeight ?? 6000);
  const diff = Buffer.alloc(width * height * 3);
  let over = 0, sum = 0;
  const bands = 20;
  const bandOver = new Array(bands).fill(0);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      const d = Math.max(Math.abs(A.data[i] - B.data[i]), Math.abs(A.data[i + 1] - B.data[i + 1]), Math.abs(A.data[i + 2] - B.data[i + 2]));
      sum += (Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2])) / 3;
      const g = Math.round(A.data[i] * 0.3 + A.data[i + 1] * 0.59 + A.data[i + 2] * 0.11);
      if (d > tol) {
        over++;
        bandOver[Math.min(bands - 1, Math.floor((y / height) * bands))]++;
        diff[i] = 230; diff[i + 1] = 30; diff[i + 2] = 60;
      } else {
        diff[i] = diff[i + 1] = diff[i + 2] = 200 + Math.round(g / 5);
      }
    }
  }
  const px = width * height || 1;
  const bandPx = px / bands;
  const hotBands = bandOver.map((n, k) => ({ fromPct: (k * 100) / bands, toPct: ((k + 1) * 100) / bands, ratio: n / bandPx })).filter((b) => b.ratio > 0.05).sort((p, q) => q.ratio - p.ratio).slice(0, 5);
  const diffPng = await sharp(diff, { raw: { width, height, channels: 3 } }).png().toBuffer();
  const crop = (d: Buffer) => sharp(d, { raw: { width, height: Math.min(height, d.length / (width * 3)), channels: 3 } }).extract({ left: 0, top: 0, width, height }).png().toBuffer();
  const [pa, pb] = await Promise.all([crop(A.data), crop(B.data)]);
  const sideBySidePng = await sharp({ create: { width: width * 3 + 20, height, channels: 3, background: "#ffffff" } })
    .composite([{ input: pa, left: 0, top: 0 }, { input: diffPng, left: width + 10, top: 0 }, { input: pb, left: width * 2 + 20, top: 0 }])
    .png()
    .toBuffer();
  return { width, height, diffRatio: over / px, meanDelta: sum / px, hotBands, diffPng, sideBySidePng };
}

/** Verdict used by the compare script; thresholds are deliberately loose (fonts/antialiasing differ). */
export function verdict(r: Pick<DiffResult, "diffRatio">) {
  return r.diffRatio < 0.03 ? "equivalente" : r.diffRatio < 0.12 ? "differenze minori" : "differenze rilevanti";
}
