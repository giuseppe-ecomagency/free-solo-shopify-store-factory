import { z } from "zod";
import { Locale } from "../schema/store";

export const SourceKind = z.enum(["website", "instagram", "facebook", "tiktok", "gbp", "name", "manual", "csv", "radar"]);
export type SourceKind = z.infer<typeof SourceKind>;

export const ManualProduct = z.object({
  title: z.string().min(1).max(255),
  price: z.number().nonnegative().optional(),
  currency: z.string().length(3).optional(),
  description: z.string().max(5000).optional(),
  sizes: z.array(z.string().max(20)).max(30).optional(),
  colors: z.array(z.string().max(30)).max(30).optional(),
  category: z.string().max(80).optional(),
  imageUrls: z.array(z.string().url()).max(10).optional(),
  sourceUrl: z.string().url().optional(),
});
export type ManualProduct = z.infer<typeof ManualProduct>;

export const ManualBrand = z.object({
  name: z.string().max(120).optional(),
  tagline: z.string().max(200).optional(),
  description: z.string().max(3000).optional(),
  industryHint: z.string().max(60).optional(),
  colors: z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).max(8).optional(),
  fonts: z.array(z.string().max(60)).max(4).optional(),
  city: z.string().max(80).optional(),
  country: z.string().length(2).optional(),
  socials: z.array(z.string().url()).max(10).optional(),
  products: z.array(ManualProduct).max(200).optional(),
  reviews: z.array(z.object({ text: z.string().max(1000), author: z.string().max(120).optional(), rating: z.number().min(0).max(5).optional(), sourceUrl: z.string().url() })).max(20).optional(),
  notes: z.string().max(3000).optional(),
});
export type ManualBrand = z.infer<typeof ManualBrand>;

export const UploadedImage = z.object({
  id: z.string(),
  dataUrl: z.string().max(8_000_000), // data:image/...;base64
  name: z.string().max(200),
  kind: z.enum(["screenshot", "logo", "product", "lifestyle", "catalog"]).default("screenshot"),
  rightsDeclared: z.boolean(), // operator declares right to use as demo asset
});
export type UploadedImage = z.infer<typeof UploadedImage>;

export const SourceInput = z.object({
  kind: SourceKind.optional(), // auto-detected from url when omitted
  url: z.string().url().optional(),
  name: z.string().max(120).optional(),
  manual: ManualBrand.optional(),
  images: z.array(UploadedImage).max(20).optional(),
  locale: Locale.optional(),
  extraLocales: z.array(Locale).max(4).optional(),
  country: z.string().length(2).optional(),
  assetPolicy: z.enum(["placeholders-only", "brand-owned-demo"]).default("placeholders-only"),
  radarRef: z.string().max(200).optional(),
});
export type SourceInput = z.infer<typeof SourceInput>;

/** Raw signals extracted from a source, before interpretation. */
export interface RawSignals {
  sourceUrl?: string;
  fetchedAt: string;
  title?: string;
  description?: string;
  ogTitle?: string;
  ogSiteName?: string;
  ogImage?: string;
  lang?: string;
  themeColor?: string;
  logoCandidates: { url: string; evidence: string }[];
  cssColors: { hex: string; count: number }[];
  fonts: { family: string; evidence: string }[];
  headings: string[];
  navLabels: string[];
  bodySample: string;
  images: { url: string; alt: string }[];
  socials: { platform: string; url: string }[];
  platform?: { name: string; evidence: string };
  jsonLd: Record<string, unknown>[];
  products: ExtractedProduct[];
  currency?: string;
  warnings: string[];
  injectionFlagged: boolean;
}

export interface ExtractedProduct {
  title: string;
  handle?: string;
  description?: string;
  productType?: string;
  vendor?: string;
  tags?: string[];
  options?: { name: string; values: string[] }[];
  variants: { title: string; price?: number; compareAt?: number; options: Record<string, string>; available?: boolean; sku?: string }[];
  images: { url: string; alt: string }[];
  currency?: string;
  sourceUrl: string;
  evidence: string;
}

export function emptySignals(): RawSignals {
  return {
    fetchedAt: new Date().toISOString(),
    logoCandidates: [],
    cssColors: [],
    fonts: [],
    headings: [],
    navLabels: [],
    bodySample: "",
    images: [],
    socials: [],
    jsonLd: [],
    products: [],
    warnings: [],
    injectionFlagged: false,
  };
}

export function detectSourceKind(url?: string): SourceKind {
  if (!url) return "manual";
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "manual";
  }
  if (host.endsWith("instagram.com")) return "instagram";
  if (host.endsWith("facebook.com") || host === "fb.com") return "facebook";
  if (host.endsWith("tiktok.com")) return "tiktok";
  if (host.startsWith("google.") || host.endsWith("goo.gl") || host === "maps.app.goo.gl" || host.startsWith("maps.google.")) return "gbp";
  return "website";
}

export function handleFromSocialUrl(url: string): string | undefined {
  try {
    const p = new URL(url).pathname.split("/").filter(Boolean)[0];
    if (!p || ["p", "reel", "explore", "stories", "pages", "profile.php"].includes(p)) return undefined;
    return p.replace(/^@/, "");
  } catch {
    return undefined;
  }
}
