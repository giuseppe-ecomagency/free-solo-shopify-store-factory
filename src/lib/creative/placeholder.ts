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

export function placeholderSvg(opts: { seed: string; label: string; w: number; h: number; c1: string; c2: string; ink: string; badge?: string }): string {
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
  const text = label.slice(0, 40);
  // fit the label inside 84% of the width (approx. 0.56em per glyph for Helvetica/Arial)
  const fs = Math.max(10, Math.min(Math.round(Math.min(w, h) / 16), Math.floor((w * 0.84) / (Math.max(1, text.length) * 0.56))));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${escapeHtml(label)} (immagine segnaposto)">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
<rect width="100%" height="100%" fill="url(#g)"/>${shapes.join("")}
<text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle" font-family="Helvetica, Arial, sans-serif" font-size="${fs}" fill="${ink}" opacity="0.85">${escapeHtml(text)}</text>
<g transform="translate(${w / 2} ${h - 12})"><rect x="-75" y="-26" width="150" height="26" rx="4" fill="#000" opacity="0.45"/><text x="0" y="-9" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="12" fill="#fff">${escapeHtml(opts.badge ?? "IMMAGINE SEGNAPOSTO")}</text></g>
</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}
