/** Synthetic brand imagery generated with sharp (no network, no real photos). */
import sharp from "sharp";

const svg = (w: number, h: number, body: string) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`)).png().toBuffer();

/** bright packshot: small product centred on a white studio background */
export const brightPackshot = (hue = "#b08a5a", shape: "bottle" | "box" = "bottle") =>
  svg(800, 800, `<rect width="800" height="800" fill="#fbfbfa"/>${shape === "bottle" ? `<rect x="340" y="250" width="120" height="300" rx="30" fill="${hue}"/><rect x="375" y="200" width="50" height="60" fill="#3a3a3a"/>` : `<rect x="300" y="300" width="200" height="200" fill="${hue}"/>`}<ellipse cx="400" cy="560" rx="110" ry="12" fill="#e9e9e7"/>`);

/** dark moody portrait: skin-tone face lit on a near-black background, dark clothing */
export const moodyPortrait = (skin = "#c68642") =>
  svg(600, 800, `<rect width="600" height="800" fill="#121110"/><rect x="0" y="0" width="200" height="800" fill="#1a1816"/><ellipse cx="380" cy="300" rx="110" ry="140" fill="${skin}"/><rect x="345" y="430" width="70" height="60" fill="${skin}"/><path d="M200 800 Q380 450 560 800 Z" fill="#2a2420"/><ellipse cx="350" cy="280" rx="25" ry="12" fill="#2b1d14"/><ellipse cx="420" cy="280" rx="25" ry="12" fill="#2b1d14"/>`);

/** colourful busy scene: many saturated shapes, no plain background */
export function colourfulScene(seed = 1) {
  let x = seed;
  const rnd = () => ((x = (x * 9301 + 49297) % 233280) / 233280);
  const colours = ["#e63946", "#f4a261", "#2a9d8f", "#e9c46a", "#457b9d", "#8338ec", "#ff006e", "#3a86ff", "#06d6a0"];
  let body = `<rect width="900" height="600" fill="#2a9d8f"/>`;
  for (let i = 0; i < 70; i++) body += `<rect x="${Math.floor(rnd() * 880)}" y="${Math.floor(rnd() * 580)}" width="${20 + Math.floor(rnd() * 160)}" height="${20 + Math.floor(rnd() * 160)}" fill="${colours[Math.floor(rnd() * colours.length)]}" transform="rotate(${Math.floor(rnd() * 40) - 20} 450 300)"/>`;
  return svg(900, 600, body);
}

export const toDataUrl = (b: Buffer) => `data:image/png;base64,${b.toString("base64")}`;
