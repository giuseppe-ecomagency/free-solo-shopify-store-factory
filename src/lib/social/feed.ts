/**
 * Social DNA Engine — feed-level aggregation and mapping to `styleSignals`.
 *
 * The mapping rules are explicit and explained (`reasons`), so the operator can see WHY the concept
 * got an "editorial" hero or an "airy" density. Everything produced here is `inferred`.
 */
import { dedupeColors, distance } from "../brand/color";
import type { BrandDNA } from "../schema/store";
import type { Composition, Orientation, Subject, VisualFeatures } from "./vision";

export type StyleSignals = NonNullable<BrandDNA["styleSignals"]>["value"];

export interface FeedImage {
  id: string;
  name: string;
  /** "upload:<kind>" or "instagram" */
  origin: string;
  features: VisualFeatures;
}

export interface FeedAnalysis {
  sample: number;
  palette: { hex: string; weight: number }[];
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
  negativeSpace: number;
  edgeDensity: number;
  subjectSize: number;
  textLikelihood: number;
  orientationMix: Record<Orientation, number>;
  subjectMix: Record<Subject, number>;
  compositionMix: Record<Composition, number>;
  dominantSubject: Subject | "mixed";
  /** 0..1, undefined with fewer than 3 images */
  consistency?: number;
  feedStyle?: "curated" | "mixed" | "spontaneous";
  perImage: { id: string; name: string; origin: string; subject: Subject; brightness: number; negativeSpace: number; composition: Composition; orientation: Orientation }[];
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const sd = (xs: number[]) => {
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
};
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const share = <K extends string>(keys: K[], xs: K[]): Record<K, number> => Object.fromEntries(keys.map((k) => [k, xs.length ? r3(xs.filter((x) => x === k).length / xs.length) : 0])) as Record<K, number>;

export function aggregateFeed(images: FeedImage[]): FeedAnalysis | undefined {
  if (!images.length) return undefined;
  const f = images.map((i) => i.features);
  // each image contributes equally to the feed palette (a big image does not dominate)
  const palette = dedupeColors(f.flatMap((x) => x.palette.map((c) => ({ hex: c.hex, weight: c.weight / f.length }))), 30)
    .slice(0, 8)
    .map((c) => ({ hex: c.hex, weight: r3(c.weight) }));
  const subjectMix = share<Subject>(["product", "person", "scene", "detail"], f.map((x) => x.subject));
  const top = (Object.entries(subjectMix) as [Subject, number][]).sort((a, b) => b[1] - a[1])[0];
  let consistency: number | undefined;
  if (f.length >= 3) {
    // dispersion of exposure, colour and the dominant hue of each image; 0 = all alike
    const domColors = f.map((x) => x.palette[0]?.hex ?? "#808080");
    let pair = 0, pn = 0;
    for (let i = 0; i < domColors.length; i++) for (let j = i + 1; j < domColors.length; j++) { pair += distance(domColors[i], domColors[j]); pn++; }
    const dispersion = mean([
      Math.min(1, sd(f.map((x) => x.brightness)) / 0.22),
      Math.min(1, sd(f.map((x) => x.saturation)) / 0.25),
      Math.min(1, sd(f.map((x) => x.warmth)) / 0.4),
      Math.min(1, sd(f.map((x) => x.negativeSpace)) / 0.3),
      Math.min(1, (pair / Math.max(1, pn)) / 220),
    ]);
    consistency = r3(1 - dispersion);
  }
  return {
    sample: f.length,
    palette,
    brightness: r3(mean(f.map((x) => x.brightness))),
    contrast: r3(mean(f.map((x) => x.contrast))),
    saturation: r3(mean(f.map((x) => x.saturation))),
    warmth: r3(mean(f.map((x) => x.warmth))),
    negativeSpace: r3(mean(f.map((x) => x.negativeSpace))),
    edgeDensity: r3(mean(f.map((x) => x.edgeDensity))),
    subjectSize: r3(mean(f.map((x) => x.subjectSize))),
    textLikelihood: r3(mean(f.map((x) => x.textLikelihood))),
    orientationMix: share<Orientation>(["portrait", "square", "landscape"], f.map((x) => x.orientation)),
    subjectMix,
    compositionMix: share<Composition>(["centered", "rule-of-thirds", "free"], f.map((x) => x.composition)),
    dominantSubject: top[1] >= 0.5 ? top[0] : "mixed",
    consistency,
    feedStyle: consistency === undefined ? undefined : consistency >= 0.68 ? "curated" : consistency <= 0.45 ? "spontaneous" : "mixed",
    perImage: images.map((i) => ({ id: i.id, name: i.name, origin: i.origin, subject: i.features.subject, brightness: i.features.brightness, negativeSpace: i.features.negativeSpace, composition: i.features.composition, orientation: i.features.orientation })),
  };
}

export type StoryKind = NonNullable<StyleSignals["storytelling"]>;

/**
 * Rule-based mapping feed (+ optional text storytelling signal) → styleSignals.
 * Fields stay undefined when the evidence is ambiguous (the reference selector may then propose them).
 */
export function feedToStyleSignals(feed: FeedAnalysis, text?: { storytelling?: StoryKind; storyScore?: number }): { signals: StyleSignals; reasons: string[] } {
  const reasons: string[] = [];
  const s: StyleSignals = {
    photography: {
      brightness: feed.brightness,
      contrast: feed.contrast,
      saturation: feed.saturation,
      warmth: feed.warmth,
      subject: feed.dominantSubject,
      negativeSpace: feed.negativeSpace,
    },
  };
  const bright = feed.brightness >= 0.62;
  const dark = feed.brightness <= 0.38;
  const highContrast = feed.contrast >= 0.45;
  const airy = feed.negativeSpace >= 0.5 && feed.edgeDensity < 0.18;
  const peopleShare = feed.subjectMix.person;
  const productShare = feed.subjectMix.product;
  const pct = (v: number) => `${Math.round(v * 100)}%`;

  // density
  if (airy) s.density = "airy";
  else if (feed.negativeSpace <= 0.28 || feed.edgeDensity >= 0.3) s.density = "dense";
  else s.density = "balanced";
  reasons.push(`densità ${s.density}: spazio negativo medio ${pct(feed.negativeSpace)}, bordi ${pct(feed.edgeDensity)}`);

  // hero
  if (dark && (highContrast || peopleShare >= 0.4)) {
    s.heroStyle = "cinematic";
    reasons.push(`hero cinematico: foto scure (luminosità ${pct(feed.brightness)}) e ${highContrast ? `contrastate (${pct(feed.contrast)})` : `con persone (${pct(peopleShare)})`}`);
  } else if (bright && airy && productShare >= 0.4) {
    s.heroStyle = "editorial";
    reasons.push(`hero editoriale: packshot luminosi (${pct(feed.brightness)}) con molto spazio negativo`);
  } else if (feed.textLikelihood >= 0.35 && feed.saturation < 0.35) {
    s.heroStyle = "type-led";
    reasons.push(`hero tipografico: grafiche con testo nelle immagini (${pct(feed.textLikelihood)})`);
  } else if (feed.feedStyle === "spontaneous" && feed.sample >= 4) {
    s.heroStyle = "mosaic";
    reasons.push("hero a mosaico: feed spontaneo e vario");
  } else if (productShare >= 0.5) {
    s.heroStyle = "split";
    reasons.push(`hero split: prevalenza di foto prodotto (${pct(productShare)})`);
  } else if (peopleShare >= 0.5 && feed.orientationMix.landscape >= 0.4) {
    s.heroStyle = "cinematic";
    reasons.push("hero cinematico: persone in formato orizzontale");
  }

  // grid
  if (feed.feedStyle === "curated" && s.density === "airy") s.gridStyle = "editorial";
  else if (productShare >= 0.6 && feed.subjectMix.scene < 0.25) s.gridStyle = "uniform";
  else if (s.heroStyle === "cinematic" && peopleShare + feed.subjectMix.scene >= 0.6) s.gridStyle = "immersive";
  else if (feed.feedStyle === "spontaneous" || Math.max(feed.orientationMix.portrait, feed.orientationMix.square, feed.orientationMix.landscape) < 0.6) s.gridStyle = "asymmetric";
  if (s.gridStyle) reasons.push(`griglia ${s.gridStyle}: ${feed.feedStyle ? `feed ${feed.feedStyle}` : "campione ridotto"}, prodotti ${pct(productShare)}, persone ${pct(peopleShare)}`);

  // motion
  if (feed.saturation >= 0.55 && feed.feedStyle !== "curated") s.motion = "expressive";
  else if (feed.feedStyle === "curated" && feed.saturation < 0.3 && !dark) s.motion = "still";
  else if (feed.sample >= 2) s.motion = "subtle";
  if (s.motion) reasons.push(`movimento ${s.motion}: saturazione ${pct(feed.saturation)}${feed.feedStyle ? `, feed ${feed.feedStyle}` : ""}`);

  // storytelling: text wins when it is clearly craft/story-driven, else imagery
  if (text?.storytelling && (text.storyScore ?? 0) >= 3 && (text.storytelling === "craft-first" || text.storytelling === "story-first")) {
    s.storytelling = text.storytelling;
    reasons.push(`racconto ${text.storytelling}: lessico dei testi del brand`);
  } else if (peopleShare >= 0.4 || peopleShare + feed.subjectMix.scene >= 0.65) {
    s.storytelling = "lookbook-first";
    reasons.push(`racconto lookbook: persone/ambientazioni ${pct(peopleShare + feed.subjectMix.scene)} delle immagini`);
  } else if (productShare >= 0.6) {
    s.storytelling = "product-first";
    reasons.push(`racconto product-first: packshot ${pct(productShare)}`);
  } else if (text?.storytelling) {
    s.storytelling = text.storytelling;
    reasons.push(`racconto ${text.storytelling}: lessico dei testi del brand`);
  }
  return { signals: s, reasons };
}
