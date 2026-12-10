/**
 * Social DNA Engine — orchestrates the analysis of the brand's own visual and verbal identity from
 * ALLOWED sources only:
 *  1. operator-uploaded authorized materials (post/profile screenshots, product photos, catalog pages,
 *     guidelines, text exports) — rights declared in the generator form;
 *  2. the Instagram Graph API `business_discovery` with the operator's own token (no scraping);
 *  3. the brand website (signals already extracted by input/website.ts).
 *
 * `analyzeSocialImages` is async (pixels); the text part runs inside the DNA builder (sync) via
 * `collectTextDocs` + `analyzeTexts`, so the DNA stays reproducible from stored inputs.
 */
import type { RawSignals, SourceInput } from "../input/types";
import { aggregateFeed, type FeedAnalysis, type FeedImage } from "./feed";
import type { InstagramProfile } from "./instagram";
import type { TextDoc } from "./text";
import { analyzeVisual } from "./vision";
import type { SocialVisionOut } from "./ai";

export interface SocialContext {
  feed?: FeedAnalysis;
  /** palette of images NOT already in DnaContext.imageStats (i.e. Instagram media) */
  extraPalette?: { hex: string; weight: number }[];
  instagram?: InstagramProfile;
  ai?: { value: SocialVisionOut; provider: string; model: string };
  warnings: string[];
}

export interface SocialImageIn {
  id: string;
  name: string;
  origin: string;
  bytes: Buffer;
}

export async function analyzeSocialImages(images: SocialImageIn[]): Promise<{ feed?: FeedAnalysis; images: FeedImage[]; failed: string[] }> {
  const out: FeedImage[] = [];
  const failed: string[] = [];
  for (const im of images.slice(0, 40)) {
    try {
      out.push({ id: im.id, name: im.name, origin: im.origin, features: await analyzeVisual(im.bytes) });
    } catch {
      failed.push(im.name);
    }
  }
  return { feed: aggregateFeed(out), images: out, failed };
}

/** Upload kinds that describe the brand's imagery (logos and brand guidelines pages are excluded from the feed). */
export const FEED_KINDS = new Set(["screenshot", "product", "lifestyle", "catalog", "social"]);

/** Gathers the brand's own texts with their source, for the verbal analysis. */
export function collectTextDocs(input: SourceInput, signals?: RawSignals, instagram?: InstagramProfile): TextDoc[] {
  const docs: TextDoc[] = [];
  const m = input.manual ?? {};
  if (m.description) docs.push({ source: "manual", kind: "bio", text: m.description, label: "descrizione inserita dall'operatore" });
  if (m.tagline) docs.push({ source: "manual", kind: "bio", text: m.tagline });
  if (m.notes) docs.push({ source: "manual", kind: "other", text: m.notes });
  for (const [i, t] of (input.socialTexts ?? []).entries()) {
    docs.push({ source: `upload:${t.label ? t.label.slice(0, 80) : `testo social ${i + 1}`}`, kind: t.source === "export" ? "caption" : t.source === "other" ? "other" : t.source, text: t.text, label: t.label });
  }
  for (const p of m.products ?? []) if (p.description) docs.push({ source: p.sourceUrl ?? "manual", kind: "product", text: `${p.title}. ${p.description}` });
  if (instagram) {
    const src = `instagram:@${instagram.username}`;
    if (instagram.biography) docs.push({ source: src, kind: "bio", text: instagram.biography, label: "bio (Graph API)" });
    for (const md of instagram.media) if (md.caption && !md.injectionFlagged) docs.push({ source: md.permalink ?? src, kind: "caption", text: md.caption });
  }
  if (signals?.sourceUrl) {
    const src = signals.sourceUrl;
    if (signals.description) docs.push({ source: src, kind: "website", text: signals.description });
    if (signals.headings.length) docs.push({ source: src, kind: "website", text: signals.headings.join(". ") });
    if (signals.bodySample && !signals.injectionFlagged) docs.push({ source: src, kind: "website", text: signals.bodySample.slice(0, 4000) });
    for (const p of signals.products.slice(0, 40)) if (p.description) docs.push({ source: p.sourceUrl, kind: "product", text: `${p.title}. ${p.description.slice(0, 1200)}` });
  }
  return docs;
}
