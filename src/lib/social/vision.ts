/**
 * Social DNA Engine — deterministic per-image visual analysis (no AI, no cost).
 *
 * Works on a downscaled RGB raster (max 96 px side) produced by sharp and computes:
 *  - weighted palette, brightness, contrast, colourfulness (saturation), warmth
 *  - edge density (Sobel) and a saliency map (frequency-tuned centre/surround + distance from the
 *    border colour model), from which negative space, subject size and the saliency centroid derive
 *  - composition (centred / rule-of-thirds / free) from the saliency centroid
 *  - skin-tone ratio (YCbCr rule), background uniformity, dominant subject guess
 *    (product packshot / person / scene / detail) and a cheap text-overlay likelihood (no OCR)
 *
 * Heuristics are documented inline. Every output is an INFERENCE about the imagery, never a fact
 * about the brand; callers must mark derived DNA fields as `inferred`.
 */
import sharp from "sharp";
import { dedupeColors, rgbToHex } from "../brand/color";

export type Subject = "product" | "person" | "scene" | "detail";
export type Composition = "centered" | "rule-of-thirds" | "free";
export type Orientation = "portrait" | "square" | "landscape";

export interface VisualFeatures {
  width: number;
  height: number;
  orientation: Orientation;
  palette: { hex: string; weight: number }[];
  /** mean luminance 0..1 */
  brightness: number;
  /** robust luminance spread 0..1 (percentile range + RMS) */
  contrast: number;
  /** colourfulness 0..1 (mean chroma, scaled) */
  saturation: number;
  /** -1 (cool/blue) .. +1 (warm/red-orange), chroma-weighted */
  warmth: number;
  /** fraction of pixels on a strong edge */
  edgeDensity: number;
  /** fraction of the frame that is calm (not salient, no edges, low local variance) */
  negativeSpace: number;
  /** fraction of the frame occupied by the salient subject */
  subjectSize: number;
  /** saliency centroid, 0..1 */
  centroid: { x: number; y: number };
  composition: Composition;
  /** share of skin-tone pixels overall and inside the salient region */
  skinRatio: number;
  skinInSubject: number;
  /** 1 = perfectly uniform frame border (studio background) */
  backgroundUniformity: number;
  background: "plain-light" | "plain-dark" | "scene";
  subject: Subject;
  /** 0..1 likelihood of typography / graphic text in the frame (stroke-transition heuristic, no OCR) */
  textLikelihood: number;
  /** short reasons for the subject guess (Italian, shown in the DNA evidence) */
  reasons: string[];
}

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const r3 = (v: number) => Math.round(v * 1000) / 1000;

/** Box blur on a single-channel float map (separable, radius r). */
function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let k = -r; k <= r; k++) {
        const xx = x + k;
        if (xx >= 0 && xx < w) { s += src[y * w + xx]; n++; }
      }
      tmp[y * w + x] = s / n;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let k = -r; k <= r; k++) {
        const yy = y + k;
        if (yy >= 0 && yy < h) { s += tmp[yy * w + x]; n++; }
      }
      out[y * w + x] = s / n;
    }
  }
  return out;
}

/** YCbCr skin rule (Chai & Ngan), with a luma floor so very dark pixels are not counted. */
export function isSkin(r: number, g: number, b: number): boolean {
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  return y > 45 && cb >= 77 && cb <= 127 && cr >= 133 && cr <= 173 && r > g && r > b;
}

/** Pure analysis of an RGB(A) raster. Exposed for tests and for callers that already have pixels. */
export function analyzeRaster(data: Uint8Array | Buffer, w: number, h: number, ch: number, origW = w, origH = h): VisualFeatures {
  const n = w * h;
  const R = new Float32Array(n), G = new Float32Array(n), B = new Float32Array(n), Y = new Float32Array(n);
  let ySum = 0, chromaSum = 0, warmNum = 0, warmDen = 0, skin = 0;
  const skinMask = new Uint8Array(n);
  const buckets = new Map<string, { s: [number, number, number]; n: number }>();
  for (let i = 0; i < n; i++) {
    const r = data[i * ch], g = data[i * ch + 1], b = data[i * ch + 2];
    R[i] = r; G[i] = g; B[i] = b;
    const yy = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    Y[i] = yy;
    ySum += yy;
    const chroma = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
    chromaSum += chroma;
    if (chroma > 0.08) {
      warmNum += ((r - b) / 255) * chroma;
      warmDen += chroma;
    }
    if (isSkin(r, g, b)) { skin++; skinMask[i] = 1; }
    const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
    const bk = buckets.get(key) ?? { s: [0, 0, 0], n: 0 };
    bk.s[0] += r; bk.s[1] += g; bk.s[2] += b; bk.n++;
    buckets.set(key, bk);
  }
  const brightness = ySum / n;
  const sortedY = Float32Array.from(Y).sort();
  const p = (q: number) => sortedY[Math.min(n - 1, Math.floor(q * n))];
  const std = Math.sqrt(Y.reduce((a, v) => a + (v - brightness) ** 2, 0) / n);
  const contrast = clamp(0.5 * (p(0.95) - p(0.05)) + 0.5 * Math.min(1, std * 2.2));
  const saturation = clamp((chromaSum / n) * 1.6);
  const warmth = warmDen ? clamp((warmNum / warmDen) * 1.5, -1, 1) : 0;
  const palette = dedupeColors([...buckets.values()].map((b) => ({ hex: rgbToHex([b.s[0] / b.n, b.s[1] / b.n, b.s[2] / b.n]), weight: b.n / n })), 40)
    .slice(0, 8).map((c) => ({ hex: c.hex, weight: r3(c.weight) }));

  // ---- edges (Sobel on luminance)
  const mag = new Float32Array(n);
  let edges = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const at = (dx: number, dy: number) => Y[(y + dy) * w + x + dx];
      const gx = -at(-1, -1) - 2 * at(-1, 0) - at(-1, 1) + at(1, -1) + 2 * at(1, 0) + at(1, 1);
      const gy = -at(-1, -1) - 2 * at(0, -1) - at(1, -1) + at(-1, 1) + 2 * at(0, 1) + at(1, 1);
      const m = Math.sqrt(gx * gx + gy * gy) / 4;
      mag[y * w + x] = m;
      if (m > 0.08) edges++;
    }
  }
  const inner = Math.max(1, (w - 2) * (h - 2));
  const edgeDensity = edges / inner;

  // ---- border colour model (background uniformity)
  const border: number[] = [];
  let bR = 0, bG = 0, bB = 0;
  const pushB = (i: number) => { border.push(Y[i]); bR += R[i]; bG += G[i]; bB += B[i]; };
  for (let x = 0; x < w; x++) { pushB(x); pushB((h - 1) * w + x); }
  for (let y = 1; y < h - 1; y++) { pushB(y * w); pushB(y * w + w - 1); }
  bR /= border.length; bG /= border.length; bB /= border.length;
  const bMean = border.reduce((a, v) => a + v, 0) / border.length;
  const bStd = Math.sqrt(border.reduce((a, v) => a + (v - bMean) ** 2, 0) / border.length);
  const backgroundUniformity = clamp(1 - (bStd * 255) / 40);
  const background: VisualFeatures["background"] = bStd * 255 < 14 && bMean * 255 > 200 ? "plain-light" : bStd * 255 < 14 && bMean * 255 < 60 ? "plain-dark" : "scene";

  // ---- saliency: frequency-tuned (|mean colour − blurred pixel|) blended with distance from border colour
  const blurR = boxBlur(R, w, h, 1), blurG = boxBlur(G, w, h, 1), blurB = boxBlur(B, w, h, 1);
  let mR = 0, mG = 0, mB = 0;
  for (let i = 0; i < n; i++) { mR += R[i]; mG += G[i]; mB += B[i]; }
  mR /= n; mG /= n; mB /= n;
  const sal = new Float32Array(n);
  const wBorder = 0.35 + 0.5 * backgroundUniformity; // a uniform border is a reliable background model
  let sMax = 0;
  for (let i = 0; i < n; i++) {
    const ft = Math.hypot(blurR[i] - mR, blurG[i] - mG, blurB[i] - mB) / 441;
    const bd = Math.hypot(blurR[i] - bR, blurG[i] - bG, blurB[i] - bB) / 441;
    sal[i] = (1 - wBorder) * ft + wBorder * bd;
    if (sal[i] > sMax) sMax = sal[i];
  }
  const localVar = boxBlur(mag, w, h, 2);
  let salient = 0, cx = 0, cy = 0, cw = 0, skinSal = 0, calm = 0;
  const flat = sMax < 0.06; // nothing stands out (blank or evenly textured frame)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const s = flat ? 0 : sal[i] / sMax;
      if (s > 0.4) {
        salient++;
        cx += x * s; cy += y * s; cw += s;
        if (skinMask[i]) skinSal++;
      }
      if (s < 0.25 && mag[i] < 0.06 && localVar[i] < 0.05) calm++;
    }
  }
  const subjectSize = salient / n;
  const negativeSpace = calm / n;
  const centroid = cw ? { x: cx / cw / Math.max(1, w - 1), y: cy / cw / Math.max(1, h - 1) } : { x: 0.5, y: 0.5 };
  const dCenter = Math.hypot(centroid.x - 0.5, centroid.y - 0.5);
  const nearThird = (v: number) => Math.min(Math.abs(v - 1 / 3), Math.abs(v - 2 / 3)) < 0.08;
  const composition: Composition = dCenter < 0.1 ? "centered" : nearThird(centroid.x) || nearThird(centroid.y) ? "rule-of-thirds" : "free";
  const skinRatio = skin / n;
  const skinInSubject = salient ? skinSal / salient : 0;

  // ---- text overlay likelihood: rows with many short, sharp luminance flips (glyph strokes)
  let textRows = 0;
  for (let y = 0; y < h; y++) {
    let flips = 0;
    for (let x = 1; x < w; x++) if (Math.abs(Y[y * w + x] - Y[y * w + x - 1]) > 0.35) flips++;
    if (flips / w > 0.12) textRows++;
  }
  const textLikelihood = clamp((textRows / h) * 2.5);

  // ---- subject guess
  const reasons: string[] = [];
  const top2 = palette.slice(0, 2).reduce((a, c) => a + c.weight, 0);
  let subject: Subject;
  // a small, entirely skin-toned object isolated on a plain light studio background is far more often a
  // tan product (leather, wood, kraft, cosmetics) than a person: people bring hair/clothes into the subject
  const tanPackshot = background === "plain-light" && subjectSize < 0.15 && skinInSubject > 0.8;
  if (skinInSubject > 0.3 && skinRatio > 0.05 && !tanPackshot) {
    subject = "person";
    reasons.push(`pelle ${Math.round(skinRatio * 100)}% del frame, ${Math.round(skinInSubject * 100)}% del soggetto`);
  } else if (backgroundUniformity > 0.7 && subjectSize > 0.02 && subjectSize < 0.6) {
    subject = "product";
    reasons.push(`fondo uniforme (${Math.round(backgroundUniformity * 100)}%), soggetto isolato ${Math.round(subjectSize * 100)}% del frame`);
  } else if (top2 > 0.7 && edgeDensity > 0.15) {
    subject = "detail";
    reasons.push(`texture ravvicinata: 2 colori = ${Math.round(top2 * 100)}% del frame, bordi ${Math.round(edgeDensity * 100)}%`);
  } else {
    subject = "scene";
    reasons.push(`fondo non uniforme, ${palette.length} colori principali, bordi ${Math.round(edgeDensity * 100)}%`);
  }

  const ratio = origW / origH;
  return {
    width: origW,
    height: origH,
    orientation: ratio > 1.15 ? "landscape" : ratio < 0.87 ? "portrait" : "square",
    palette,
    brightness: r3(brightness),
    contrast: r3(contrast),
    saturation: r3(saturation),
    warmth: r3(warmth),
    edgeDensity: r3(edgeDensity),
    negativeSpace: r3(negativeSpace),
    subjectSize: r3(subjectSize),
    centroid: { x: r3(centroid.x), y: r3(centroid.y) },
    composition,
    skinRatio: r3(skinRatio),
    skinInSubject: r3(skinInSubject),
    backgroundUniformity: r3(backgroundUniformity),
    background,
    subject,
    textLikelihood: r3(textLikelihood),
    reasons,
  };
}

/** Decodes (sharp, EXIF-rotated, pixel-capped) and analyses one image. */
export async function analyzeVisual(buf: Buffer, size = 96): Promise<VisualFeatures> {
  const img = sharp(buf, { limitInputPixels: 40_000_000 }).rotate();
  const meta = await img.metadata();
  const { data, info } = await img
    .flatten({ background: "#ffffff" })
    .resize(size, size, { fit: "inside" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  // EXIF orientations 5-8 swap width/height
  const swap = (meta.orientation ?? 1) >= 5;
  const ow = (swap ? meta.height : meta.width) || info.width;
  const oh = (swap ? meta.width : meta.height) || info.height;
  return analyzeRaster(data, info.width, info.height, info.channels, ow, oh);
}
