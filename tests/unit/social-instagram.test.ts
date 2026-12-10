/**
 * Instagram Graph API business_discovery adapter — recorded fixtures only (no network).
 * Live behaviour is NOT tested here: it requires the operator's INSTAGRAM_GRAPH_TOKEN and INSTAGRAM_BUSINESS_ID.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { buildDiscoveryUrl, downloadMedia, fetchBusinessDiscovery, instagramConfig, parseBusinessDiscovery, rateLimitOk, resetInstagramRateLimit } from "@/lib/social/instagram";
import { brightPackshot } from "../helpers/synthetic-images";

const fx = (n: string) => JSON.parse(readFileSync(path.join(__dirname, "../fixtures/social", n), "utf8"));
const cfg = { token: "TOKEN_abc123", businessId: "17841400000000000", version: "v21.0" };

beforeEach(() => resetInstagramRateLimit());

describe("Instagram Graph API adapter", () => {
  it("builds the business_discovery request on graph.facebook.com only", () => {
    const u = new URL(buildDiscoveryUrl("bottega_lino_test", cfg, 12));
    expect(u.hostname).toBe("graph.facebook.com");
    expect(u.pathname).toBe("/v21.0/17841400000000000");
    expect(u.searchParams.get("fields")).toBe("business_discovery.username(bottega_lino_test){username,biography,followers_count,media.limit(12){id,media_url,caption,media_type,timestamp,permalink}}");
    expect(() => buildDiscoveryUrl("bad){id}", cfg)).toThrow();
  });

  it("is configured only with token + numeric business id", () => {
    expect(instagramConfig({})).toBeUndefined();
    expect(instagramConfig({ INSTAGRAM_GRAPH_TOKEN: "x", INSTAGRAM_BUSINESS_ID: "abc" })).toBeUndefined();
    expect(instagramConfig({ INSTAGRAM_GRAPH_TOKEN: "x", INSTAGRAM_BUSINESS_ID: "1784140000" })?.version).toBe("v21.0");
  });

  it("parses the recorded response; captions are data, foreign media hosts are dropped", () => {
    const p = parseBusinessDiscovery(fx("instagram-business-discovery.json"));
    expect(p.username).toBe("bottega_lino_test");
    expect(p.followersCount).toBe(12840);
    expect(p.media).toHaveLength(4);
    expect(p.media[0].mediaUrl).toMatch(/cdninstagram\.com/);
    expect(p.media[3].mediaUrl).toBeUndefined(); // not a Meta CDN host
    expect(p.media[3].injectionFlagged).toBe(true);
    expect(p.warnings.join(" ")).toMatch(/istruzioni/);
  });

  it("fetches through an injected transport, redacts the token from errors, rate limits", async () => {
    const seen: string[] = [];
    const p = await fetchBusinessDiscovery("@bottega_lino_test", { config: cfg, fetchJson: async (u) => (seen.push(u), { status: 200, json: fx("instagram-business-discovery.json") }) });
    expect(p.media.length).toBe(4);
    expect(new URL(seen[0]).searchParams.get("access_token")).toBe("TOKEN_abc123");
    await expect(fetchBusinessDiscovery("x", { config: cfg, fetchJson: async () => ({ status: 400, json: fx("instagram-error.json") }) })).rejects.toThrow(/codice 190/);
    await expect(fetchBusinessDiscovery("x", { config: cfg, fetchJson: async () => ({ status: 400, json: fx("instagram-error.json") }) })).rejects.not.toThrow(/SECRET123/);
    await expect(fetchBusinessDiscovery("x", { config: cfg, fetchJson: async () => { throw new Error("boom TOKEN_abc123"); } })).rejects.toThrow(/\[token\]/);
    await expect(fetchBusinessDiscovery("x", {})).rejects.toThrow(/non configurata/);
    resetInstagramRateLimit();
    for (let i = 0; i < 30; i++) expect(rateLimitOk(1000)).toBe(true);
    expect(rateLimitOk(1000)).toBe(false);
    expect(rateLimitOk(1000 + 3_600_001)).toBe(true);
  });

  it("downloads only still images from Meta CDN hosts", async () => {
    const p = parseBusinessDiscovery(fx("instagram-business-discovery.json"));
    const img = await brightPackshot();
    const asked: string[] = [];
    const got = await downloadMedia(p, { fetchBytes: async (u) => (asked.push(u), { status: 200, contentType: "image/png", body: img }) });
    expect(got).toHaveLength(2); // IMAGE + CAROUSEL; VIDEO and foreign host skipped
    expect(asked.every((u) => /cdninstagram\.com/.test(u))).toBe(true);
    const none = await downloadMedia(p, { fetchBytes: async () => ({ status: 200, contentType: "text/html", body: Buffer.from("x") }) });
    expect(none).toHaveLength(0);
  });
});
