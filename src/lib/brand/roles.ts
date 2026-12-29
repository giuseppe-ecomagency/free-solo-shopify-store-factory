/**
 * Palette roles: which brand color is the ground, the ink, the action color and the accent.
 * A flat list of brand colors is not a design: used in the wrong role it produces a storefront the
 * brand would not recognise (a brand ink used as button color, a dark ground replaced by white).
 * Pure functions; every role is optional and callers keep their own contrast safety net.
 */
import { contrast, hexToRgb, lightness, rgbToHsl, saturation } from "./color";

export interface PaletteRoles {
  background?: string;
  surface?: string;
  text?: string;
  muted?: string;
  primary?: string;
  accent?: string;
}

const hue = (hex: string) => rgbToHsl(hexToRgb(hex))[0];
const hueGap = (a: string, b: string) => {
  const d = Math.abs(hue(a) - hue(b)) % 360;
  return d > 180 ? 360 - d : d;
};
/** a color that reads as a hue (not a tinted grey, not almost black/white) */
export const isChromatic = (hex: string) => saturation(hex) >= 0.25 && lightness(hex) > 0.15 && lightness(hex) < 0.88;

/**
 * Infers roles from an ordered brand palette (the Design Engine exports its tokens in declaration
 * order: ground, text, muted text, accent…). The order is only a tie-break: every role is checked
 * against what it must do (a ground is extreme in lightness, an ink reaches 7:1 on it, …), so a
 * palette in any order still gets sensible roles, and a role nobody can fill is left undefined.
 */
export function inferPaletteRoles(colors: string[]): PaletteRoles {
  const pal = [...new Set(colors.map((c) => c.toLowerCase()))].filter((c) => /^#[0-9a-f]{6}$/.test(c));
  if (!pal.length) return {};
  const roles: PaletteRoles = {};
  const extreme = (c: string) => lightness(c) >= 0.88 || lightness(c) <= 0.16;
  // ground: the first color if it can be one, otherwise the lightest very light color
  const first = pal[0];
  if (extreme(first) && !(pal.length > 1 && lightness(first) <= 0.16 && !pal.some((c) => c !== first && contrast(c, first) >= 7))) roles.background = first;
  else roles.background = [...pal].filter((c) => lightness(c) >= 0.9).sort((a, b) => lightness(b) - lightness(a))[0];
  const bg = roles.background;
  if (!bg) {
    // no usable ground: still report the action colors, the archetype supplies the neutrals
    const chroma = pal.filter(isChromatic);
    roles.primary = chroma[0];
    roles.accent = chroma.find((c) => c !== chroma[0] && hueGap(c, chroma[0]) >= 30);
    return roles;
  }
  const rest = pal.filter((c) => c !== bg);
  const darkGround = lightness(bg) <= 0.16;
  // ink: first color that reaches 7:1 on the ground and sits at the opposite end of the lightness scale
  roles.text = rest.find((c) => contrast(c, bg) >= 7 && (darkGround ? lightness(c) >= 0.75 : lightness(c) <= 0.28));
  // action color: first real hue that is not the ink
  roles.primary = rest.find((c) => c !== roles.text && isChromatic(c));
  if (roles.primary) roles.accent = rest.find((c) => c !== roles.text && c !== roles.primary && isChromatic(c) && hueGap(c, roles.primary!) >= 30);
  // secondary text: a quiet color between 4.5:1 and the ink
  const inkContrast = roles.text ? contrast(roles.text, bg) : 21;
  roles.muted = rest.find((c) => c !== roles.text && c !== roles.primary && c !== roles.accent && saturation(c) < 0.25 && contrast(c, bg) >= 4.5 && contrast(c, bg) < inkContrast - 1);
  // surface: a neighbour of the ground that is still distinguishable from it, on the ink's side of the ground
  roles.surface = rest
    .filter((c) => c !== roles.text && contrast(c, bg) > 1.02 && contrast(c, bg) <= 1.25 && !isChromatic(c) && (darkGround ? lightness(c) > lightness(bg) : lightness(c) < lightness(bg)))
    .sort((a, b) => contrast(a, bg) - contrast(b, bg))[0];
  return roles;
}
