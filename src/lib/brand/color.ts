/** Color utilities: WCAG contrast, HSL, palette clustering. Pure functions. */

export type RGB = [number, number, number];

export function hexToRgb(hex: string): RGB {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
export function rgbToHex([r, g, b]: RGB): string {
  return "#" + [r, g, b].map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, "0")).join("");
}
function lin(c: number) {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
export function rgbToHsl([r, g, b]: RGB): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}
export function hslToHex(h: number, s: number, l: number): string {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbToHex([f(0) * 255, f(8) * 255, f(4) * 255]);
}
export function saturation(hex: string) {
  return rgbToHsl(hexToRgb(hex))[1];
}
export function lightness(hex: string) {
  return rgbToHsl(hexToRgb(hex))[2];
}
export function mix(a: string, b: string, t: number): string {
  const x = hexToRgb(a), y = hexToRgb(b);
  return rgbToHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
}
export function distance(a: string, b: string) {
  const x = hexToRgb(a), y = hexToRgb(b);
  return Math.sqrt((x[0] - y[0]) ** 2 + (x[1] - y[1]) ** 2 + (x[2] - y[2]) ** 2);
}
/** Darken/lighten `fg` until it reaches `min` contrast against `bg`. */
export function ensureContrast(fg: string, bg: string, min = 4.5): string {
  if (contrast(fg, bg) >= min) return fg;
  const [h, s, l] = rgbToHsl(hexToRgb(fg));
  const dir = luminance(bg) > 0.4 ? -1 : 1;
  for (let i = 1; i <= 20; i++) {
    const c = hslToHex(h, s, Math.max(0, Math.min(1, l + dir * i * 0.05)));
    if (contrast(c, bg) >= min) return c;
  }
  return dir < 0 ? "#111111" : "#ffffff";
}
export function isNeutral(hex: string) {
  return saturation(hex) < 0.12 || lightness(hex) < 0.08 || lightness(hex) > 0.94;
}
/** Merge near-duplicates (euclidean < threshold), keep order by weight. */
export function dedupeColors(colors: { hex: string; weight: number }[], threshold = 28) {
  const out: { hex: string; weight: number }[] = [];
  for (const c of [...colors].sort((a, b) => b.weight - a.weight)) {
    const near = out.find((o) => distance(o.hex, c.hex) < threshold);
    if (near) near.weight += c.weight;
    else out.push({ ...c });
  }
  return out.sort((a, b) => b.weight - a.weight);
}
