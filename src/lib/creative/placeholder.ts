/**
 * Placeholder images: generated SVG, always visibly labelled as placeholders (license = "placeholder").
 * Art-directed per archetype so the concept doesn't look like a grey wireframe.
 */
import { mix } from "../brand/color";
import { escapeHtml } from "../security/sanitize";

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function placeholderSvg(opts: { seed: string; label: string; w: number; h: number; c1: string; c2: string; ink: string; badge?: string; serif?: boolean }): string {
  const { seed, label, w, h, c1, c2, ink } = opts;
  const r = hash(seed);
  const shapes: string[] = [];
  const kind = r % 3;
  if (kind === 0) {
    for (let i = 0; i < 3; i++) {
      const cx = ((r >> (i * 5)) % 100) / 100 * w, cy = ((r >> (i * 7 + 3)) % 100) / 100 * h;
      shapes.push(`<circle cx="${cx.toFixed(0)}" cy="${cy.toFixed(0)}" r="${(Math.min(w, h) * (0.25 + i * 0.12)).toFixed(0)}" fill="${mix(c1, c2, 0.3 + i * 0.2)}" opacity="0.55"/>`);
    }
  } else if (kind === 1) {
    for (let i = 0; i < 5; i++) shapes.push(`<rect x="${(i * w) / 5}" y="0" width="${w / 10}" height="${h}" fill="${mix(c1, c2, i / 5)}" opacity="0.35"/>`);
  } else {
    shapes.push(`<path d="M0 ${h * 0.7} Q ${w * 0.35} ${h * 0.45} ${w * 0.6} ${h * 0.65} T ${w} ${h * 0.55} V ${h} H 0 Z" fill="${mix(c1, c2, 0.6)}" opacity="0.7"/>`);
    shapes.push(`<circle cx="${w * 0.72}" cy="${h * 0.3}" r="${Math.min(w, h) * 0.14}" fill="${mix(c2, "#ffffff", 0.4)}" opacity="0.8"/>`);
  }
  // The mark sits in the centre so it survives any object-fit crop (wide hero, square card, mobile), and is
  // sized relative to the image so it stays legible once the image is scaled down in a card. The product
  // title is not repeated here: the storefront already prints it next to the image (alt text keeps it).
  const family = opts.serif ? "Georgia, Times New Roman, serif" : "Helvetica Neue, Helvetica, Arial, sans-serif";
  const badge = escapeHtml(opts.badge ?? "IMMAGINE SEGNAPOSTO");
  const fs = Math.max(12, Math.round(Math.min(w, h) * 0.034));
  const tw = badge.length * fs * 0.74;
  const gap = fs * 1.1, rule = Math.min(w * 0.08, fs * 3);
  const cx = w / 2, cy = h / 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${escapeHtml(label)} (immagine segnaposto)">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
<radialGradient id="v" cx="0.5" cy="0.45" r="0.75"><stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.08"/></radialGradient></defs>
<rect width="100%" height="100%" fill="url(#g)"/>${shapes.join("")}<rect width="100%" height="100%" fill="url(#v)"/>
<g stroke="${ink}" stroke-opacity="0.4" stroke-width="1"><line x1="${(cx - tw / 2 - gap - rule).toFixed(0)}" y1="${cy.toFixed(0)}" x2="${(cx - tw / 2 - gap).toFixed(0)}" y2="${cy.toFixed(0)}"/><line x1="${(cx + tw / 2 + gap).toFixed(0)}" y1="${cy.toFixed(0)}" x2="${(cx + tw / 2 + gap + rule).toFixed(0)}" y2="${cy.toFixed(0)}"/></g>
<text x="${cx.toFixed(0)}" y="${(cy + fs * 0.36).toFixed(0)}" text-anchor="middle" font-family="${family}" font-size="${fs}" letter-spacing="${(fs * 0.18).toFixed(1)}" fill="${ink}" fill-opacity="0.62">${badge}</text>
</svg>`;
  // Compact, URL-safe SVG data URI (smaller than base64; the spec caps image URLs at 2000 characters).
  const uri = (x: string) => `data:image/svg+xml,${x.replace(/[\r\n]+/g, "").replace(/"/g, "'").replace(/\s{2,}/g, " ").replace(/%/g, "%25").replace(/#/g, "%23").replace(/</g, "%3C").replace(/>/g, "%3E")}`;
  const out = uri(svg);
  // Safety net: drop the decorative shapes before ever exceeding the limit.
  return out.length <= 1990 ? out : uri(svg.replace(shapes.join(""), ""));
}
