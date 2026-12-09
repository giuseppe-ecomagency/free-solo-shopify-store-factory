/**
 * Deterministic multimodal analysis (no AI cost): dominant palette, brightness, saturation,
 * orientation of screenshots / logos / product photos, using sharp.
 */
import sharp from "sharp";
import { dedupeColors, rgbToHex, rgbToHsl } from "./color";

export interface ImageStats {
  width: number;
  height: number;
  palette: { hex: string; weight: number }[];
  meanLightness: number;
  meanSaturation: number;
  orientation: "portrait" | "square" | "landscape";
  /** border uniformity: plain studio background (packshot) vs. a scene */
  background: "plain-light" | "plain-dark" | "scene";
}

export function decodeDataUrl(dataUrl: string): Buffer {
  const m = dataUrl.match(/^data:image\/(png|jpe?g|webp|gif|avif);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) throw new Error("Formato immagine non supportato (usare PNG, JPG, WEBP, GIF, AVIF)");
  return Buffer.from(m[2], "base64");
}

export async function analyzeImage(buf: Buffer): Promise<ImageStats> {
  const img = sharp(buf, { limitInputPixels: 40_000_000 }).rotate();
  const meta = await img.metadata();
  const { data, info } = await img.resize(48, 48, { fit: "inside" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const buckets = new Map<string, { sum: [number, number, number]; n: number }>();
  let lsum = 0, ssum = 0, px = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const [, s, l] = rgbToHsl([r, g, b]);
    lsum += l; ssum += s; px++;
    const key = `${r >> 5}-${g >> 5}-${b >> 5}`; // 8 levels per channel
    const bk = buckets.get(key) || { sum: [0, 0, 0], n: 0 };
    bk.sum[0] += r; bk.sum[1] += g; bk.sum[2] += b; bk.n++;
    buckets.set(key, bk);
  }
  const raw = [...buckets.values()].map((b) => ({ hex: rgbToHex([b.sum[0] / b.n, b.sum[1] / b.n, b.sum[2] / b.n]), weight: b.n / px }));
  const palette = dedupeColors(raw, 40).slice(0, 8).map((c) => ({ hex: c.hex, weight: Math.round(c.weight * 1000) / 1000 }));
  const w = meta.width || info.width, h = meta.height || info.height;
  const ratio = w / h;
  return {
    width: w,
    height: h,
    palette,
    meanLightness: lsum / px,
    meanSaturation: ssum / px,
    orientation: ratio > 1.15 ? "landscape" : ratio < 0.87 ? "portrait" : "square",
    background: borderBackground(data, info.width, info.height, info.channels),
  };
}

/** Classifies the frame border: low variance + light/dark mean = plain background (typical packshot). */
export function borderBackground(data: Buffer | Uint8Array, w: number, h: number, ch: number): ImageStats["background"] {
  const px: number[] = [];
  const at = (x: number, y: number) => {
    const i = (y * w + x) * ch;
    px.push((data[i] + data[i + 1] + data[i + 2]) / 3);
  };
  for (let x = 0; x < w; x++) {
    at(x, 0);
    at(x, h - 1);
  }
  for (let y = 1; y < h - 1; y++) {
    at(0, y);
    at(w - 1, y);
  }
  const mean = px.reduce((a, b) => a + b, 0) / px.length;
  const sd = Math.sqrt(px.reduce((a, b) => a + (b - mean) ** 2, 0) / px.length);
  if (sd < 14 && mean > 200) return "plain-light";
  if (sd < 14 && mean < 60) return "plain-dark";
  return "scene";
}
