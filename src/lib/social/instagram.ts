/**
 * Instagram Graph API adapter — `business_discovery` (official API, operator's own token).
 *
 * NO scraping: instagram.com pages are never fetched. The only calls are
 *  - GET https://graph.facebook.com/<version>/<INSTAGRAM_BUSINESS_ID>?fields=business_discovery.username(<u>){…}
 *    with the operator's token (env INSTAGRAM_GRAPH_TOKEN, INSTAGRAM_BUSINESS_ID; optional INSTAGRAM_GRAPH_VERSION)
 *  - downloads of the `media_url`s returned by the API, through the SSRF-safe fetcher, restricted to the
 *    Meta CDN hosts, images only, size and time capped.
 * Business discovery only returns public data of Business/Creator accounts.
 *
 * Captions and biography are untrusted DATA: cleaned, injection-flagged, never used as instructions.
 * The token is never logged nor included in error messages. Calls are rate limited per instance.
 * Untestable live here: covered by recorded fixtures (tests/fixtures/instagram-*.json).
 */
import { z } from "zod";
import { cleanText, detectInjection } from "../security/sanitize";
import { BlockedUrlError, safeFetch } from "../security/ssrf";

export const GRAPH_HOST = "graph.facebook.com";
const MEDIA_HOSTS = /(^|\.)(cdninstagram\.com|fbcdn\.net)$/i;

export interface InstagramMedia {
  id?: string;
  mediaUrl?: string;
  caption: string;
  mediaType: "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM" | "OTHER";
  timestamp?: string;
  permalink?: string;
  injectionFlagged: boolean;
}

export interface InstagramProfile {
  username: string;
  biography: string;
  followersCount?: number;
  media: InstagramMedia[];
  fetchedAt: string;
  apiVersion: string;
  warnings: string[];
}

/* ------------------------------------------------------------------ response schema */

const MediaNode = z.object({
  id: z.string().optional(),
  media_url: z.string().optional(),
  caption: z.string().optional(),
  media_type: z.string().optional(),
  timestamp: z.string().optional(),
  permalink: z.string().optional(),
}).loose();

export const BusinessDiscoveryResponse = z.object({
  business_discovery: z.object({
    username: z.string(),
    biography: z.string().optional(),
    followers_count: z.number().optional(),
    media: z.object({ data: z.array(MediaNode) }).loose().optional(),
  }).loose(),
  id: z.string().optional(),
}).loose();

const GraphError = z.object({ error: z.object({ message: z.string().optional(), code: z.number().optional(), type: z.string().optional() }).loose() }).loose();

/* ------------------------------------------------------------------ config */

export interface InstagramConfig {
  token: string;
  businessId: string;
  version: string;
}

export function instagramConfig(env: Record<string, string | undefined> = process.env): InstagramConfig | undefined {
  const token = env.INSTAGRAM_GRAPH_TOKEN?.trim();
  const businessId = env.INSTAGRAM_BUSINESS_ID?.trim();
  if (!token || !businessId || !/^\d{5,30}$/.test(businessId)) return undefined;
  const version = /^v\d{1,2}\.\d$/.test(env.INSTAGRAM_GRAPH_VERSION ?? "") ? env.INSTAGRAM_GRAPH_VERSION! : "v21.0";
  return { token, businessId, version };
}

export const USERNAME_RE = /^[A-Za-z0-9._]{1,30}$/;

export function buildDiscoveryUrl(username: string, cfg: InstagramConfig, mediaLimit = 18): string {
  if (!USERNAME_RE.test(username)) throw new Error("Username Instagram non valido");
  const limit = Math.max(1, Math.min(50, Math.floor(mediaLimit)));
  const fields = `business_discovery.username(${username}){username,biography,followers_count,media.limit(${limit}){id,media_url,caption,media_type,timestamp,permalink}}`;
  const u = new URL(`https://${GRAPH_HOST}/${cfg.version}/${cfg.businessId}`);
  u.searchParams.set("fields", fields);
  u.searchParams.set("access_token", cfg.token);
  return u.toString();
}

/* ------------------------------------------------------------------ rate limit (per instance) */

const calls: number[] = [];
/** Conservative: Graph API app-level limit is ~200 calls/user/hour; we stay well below. */
export function rateLimitOk(now = Date.now(), maxPerHour = Number(process.env.INSTAGRAM_MAX_CALLS_PER_HOUR ?? 30)): boolean {
  while (calls.length && now - calls[0] > 3600_000) calls.shift();
  if (calls.length >= maxPerHour) return false;
  calls.push(now);
  return true;
}
export const resetInstagramRateLimit = () => {
  calls.length = 0;
};

/* ------------------------------------------------------------------ parsing (pure) */

const redact = (s: string, token?: string) => (token ? s.split(token).join("[token]") : s).replace(/access_token=[^&\s]+/g, "access_token=[token]");

export function parseBusinessDiscovery(json: unknown, apiVersion = "v21.0"): InstagramProfile {
  const err = GraphError.safeParse(json);
  if (err.success) throw new Error(`Instagram Graph API: ${cleanText(redact(err.data.error.message ?? "errore"), 160)}${err.data.error.code ? ` (codice ${err.data.error.code})` : ""}`);
  const parsed = BusinessDiscoveryResponse.safeParse(json);
  if (!parsed.success) throw new Error("Risposta Instagram Graph API non valida");
  const bd = parsed.data.business_discovery;
  const warnings: string[] = [];
  const media: InstagramMedia[] = (bd.media?.data ?? []).slice(0, 50).map((m) => {
    const caption = cleanText(m.caption ?? "", 2200);
    const injectionFlagged = detectInjection(caption);
    const type = ["IMAGE", "VIDEO", "CAROUSEL_ALBUM"].includes(m.media_type ?? "") ? (m.media_type as InstagramMedia["mediaType"]) : "OTHER";
    let mediaUrl: string | undefined;
    try {
      const u = new URL(m.media_url ?? "");
      if (u.protocol === "https:" && MEDIA_HOSTS.test(u.hostname)) mediaUrl = u.toString();
    } catch {
      /* no usable media url */
    }
    let permalink: string | undefined;
    try {
      const u = new URL(m.permalink ?? "");
      if (u.protocol === "https:" && /(^|\.)instagram\.com$/i.test(u.hostname)) permalink = u.toString();
    } catch {
      /* ignore */
    }
    return { id: m.id ? cleanText(m.id, 40) : undefined, mediaUrl, caption, mediaType: type, timestamp: m.timestamp && !Number.isNaN(Date.parse(m.timestamp)) ? m.timestamp : undefined, permalink, injectionFlagged };
  });
  const biography = cleanText(bd.biography ?? "", 300);
  if (media.some((m) => m.injectionFlagged) || detectInjection(biography)) warnings.push("Alcune didascalie Instagram contengono frasi simili a istruzioni: trattate solo come dati.");
  return {
    username: cleanText(bd.username, 30),
    biography,
    followersCount: typeof bd.followers_count === "number" && bd.followers_count >= 0 ? Math.floor(bd.followers_count) : undefined,
    media,
    fetchedAt: new Date().toISOString(),
    apiVersion,
    warnings,
  };
}

/* ------------------------------------------------------------------ network (injectable for tests) */

export type JsonFetcher = (url: string) => Promise<{ status: number; json: unknown }>;
export type BytesFetcher = (url: string) => Promise<{ status: number; contentType: string; body: Buffer }>;

const defaultJson: JsonFetcher = async (url) => {
  const r = await safeFetch(url, { accept: "application/json", allowTypes: /^(application\/json|text\/javascript|text\/plain)/, maxBytes: 2_000_000, timeoutMs: 10_000 });
  let json: unknown = undefined;
  try {
    json = JSON.parse(r.text());
  } catch {
    /* non-JSON body */
  }
  return { status: r.status, json };
};
const defaultBytes: BytesFetcher = async (url) => {
  const r = await safeFetch(url, { accept: "image/*", allowTypes: /^image\/(jpeg|png|webp)/, maxBytes: 6_000_000, timeoutMs: 10_000 });
  return { status: r.status, contentType: r.contentType, body: r.body };
};

export async function fetchBusinessDiscovery(username: string, opts: { config?: InstagramConfig; mediaLimit?: number; fetchJson?: JsonFetcher } = {}): Promise<InstagramProfile> {
  const cfg = opts.config ?? instagramConfig();
  if (!cfg) throw new Error("Instagram Graph API non configurata (INSTAGRAM_GRAPH_TOKEN e INSTAGRAM_BUSINESS_ID)");
  if (!rateLimitOk()) throw new Error("Limite di chiamate Instagram Graph API raggiunto: riprovare più tardi");
  const url = buildDiscoveryUrl(username.replace(/^@/, ""), cfg, opts.mediaLimit);
  let res;
  try {
    res = await (opts.fetchJson ?? defaultJson)(url);
  } catch (e) {
    const msg = e instanceof BlockedUrlError ? e.message : (e as Error).message;
    throw new Error(`Instagram Graph API non raggiungibile: ${cleanText(redact(msg, cfg.token), 140)}`);
  }
  if (res.status >= 400 && !GraphError.safeParse(res.json).success) throw new Error(`Instagram Graph API: HTTP ${res.status}`);
  return parseBusinessDiscovery(res.json, cfg.version);
}

/** Downloads still images of the feed (IMAGE / CAROUSEL cover), Meta CDN hosts only, SSRF-safe. */
export async function downloadMedia(profile: InstagramProfile, opts: { max?: number; fetchBytes?: BytesFetcher } = {}): Promise<{ media: InstagramMedia; bytes: Buffer; mime: string }[]> {
  const out: { media: InstagramMedia; bytes: Buffer; mime: string }[] = [];
  for (const m of profile.media) {
    if (out.length >= (opts.max ?? 12)) break;
    if (!m.mediaUrl || (m.mediaType !== "IMAGE" && m.mediaType !== "CAROUSEL_ALBUM")) continue;
    if (!MEDIA_HOSTS.test(new URL(m.mediaUrl).hostname)) continue;
    try {
      const r = await (opts.fetchBytes ?? defaultBytes)(m.mediaUrl);
      if (r.status >= 400 || !/^image\/(jpeg|png|webp)/.test(r.contentType) || !r.body.length) continue;
      out.push({ media: m, bytes: r.body, mime: r.contentType.split(";")[0] });
    } catch {
      /* one unreadable media does not stop the analysis */
    }
  }
  return out;
}
