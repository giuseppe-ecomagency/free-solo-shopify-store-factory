/**
 * Social DNA Engine — deterministic CV on synthetic images generated with sharp (no network, no real photos).
 */
import { describe, expect, it } from "vitest";
import { analyzeRaster, analyzeVisual, isSkin } from "@/lib/social/vision";
import { aggregateFeed, feedToStyleSignals, type FeedImage } from "@/lib/social/feed";
import { analyzeSocialImages } from "@/lib/social/engine";
import { brightPackshot, colourfulScene, moodyPortrait } from "../helpers/synthetic-images";

const feedOf = async (bufs: Buffer[], origin = "upload:social"): Promise<FeedImage[]> =>
  Promise.all(bufs.map(async (b, i) => ({ id: `i${i}`, name: `img-${i}.png`, origin, features: await analyzeVisual(b) })));

describe("per-image visual analysis", () => {
  it("bright packshot on white: product, bright, centred, lots of negative space", async () => {
    const f = await analyzeVisual(await brightPackshot("#4a6fa5", "box"));
    expect(f.subject).toBe("product");
    expect(f.background).toBe("plain-light");
    expect(f.brightness).toBeGreaterThan(0.8);
    expect(f.negativeSpace).toBeGreaterThan(0.7);
    expect(f.subjectSize).toBeLessThan(0.2);
    expect(f.composition).toBe("centered");
    expect(f.orientation).toBe("square");
    expect(f.palette[0].hex).toMatch(/^#f/);
  });

  it("a tan (skin-coloured) product on a white studio background is still a packshot, not a person", async () => {
    const f = await analyzeVisual(await brightPackshot("#b08a5a"));
    expect(f.skinInSubject).toBeGreaterThan(0.5);
    expect(f.subject).toBe("product");
  });

  it("dark moody portrait: person, dark, warm, off-centre (rule of thirds)", async () => {
    const f = await analyzeVisual(await moodyPortrait());
    expect(f.subject).toBe("person");
    expect(f.brightness).toBeLessThan(0.3);
    expect(f.warmth).toBeGreaterThan(0.3);
    expect(f.skinRatio).toBeGreaterThan(0.05);
    expect(f.orientation).toBe("portrait");
    expect(f.composition).toBe("rule-of-thirds");
    expect(f.reasons.join(" ")).toMatch(/pelle/);
  });

  it("colourful scene: saturated, busy, little negative space", async () => {
    const f = await analyzeVisual(await colourfulScene());
    expect(f.subject).toBe("scene");
    expect(f.saturation).toBeGreaterThan(0.6);
    expect(f.edgeDensity).toBeGreaterThan(0.2);
    expect(f.negativeSpace).toBeLessThan(0.4);
    expect(f.orientation).toBe("landscape");
  });

  it("blank frame has no subject and full negative space; skin rule works on known tones", () => {
    const w = 20, h = 20, data = new Uint8Array(w * h * 3).fill(240);
    const f = analyzeRaster(data, w, h, 3);
    expect(f.subjectSize).toBe(0);
    expect(f.negativeSpace).toBeGreaterThan(0.9);
    expect(isSkin(198, 134, 66)).toBe(true);
    expect(isSkin(40, 90, 200)).toBe(false);
  });

  it("rejects non-images without throwing the whole feed", async () => {
    const r = await analyzeSocialImages([{ id: "x", name: "broken.png", origin: "upload:social", bytes: Buffer.from("nope") }, { id: "y", name: "ok.png", origin: "upload:social", bytes: await brightPackshot() }]);
    expect(r.failed).toEqual(["broken.png"]);
    expect(r.feed?.sample).toBe(1);
  });
});

describe("feed aggregation → styleSignals", () => {
  it("bright airy packshots ⇒ airy density, editorial hero, product-first, curated feed", async () => {
    const feed = aggregateFeed(await feedOf(await Promise.all(["#b08a5a", "#a07a4a", "#c09a6a", "#b59060"].map((c) => brightPackshot(c, "box")))))!;
    expect(feed.dominantSubject).toBe("product");
    expect(feed.feedStyle).toBe("curated");
    const { signals, reasons } = feedToStyleSignals(feed);
    expect(signals.density).toBe("airy");
    expect(signals.heroStyle).toBe("editorial");
    expect(signals.storytelling).toBe("product-first");
    expect(signals.gridStyle).toBe("editorial");
    expect(signals.motion).toBe("still");
    expect(signals.photography?.subject).toBe("product");
    expect(signals.photography?.negativeSpace).toBeGreaterThan(0.6);
    expect(reasons.join(" ")).toMatch(/editoriale/);
  });

  it("moody portraits ⇒ cinematic hero, lookbook-first storytelling", async () => {
    const feed = aggregateFeed(await feedOf(await Promise.all(["#c68642", "#d1a17a", "#a8703f"].map((s) => moodyPortrait(s)))))!;
    expect(feed.dominantSubject).toBe("person");
    const { signals } = feedToStyleSignals(feed);
    expect(signals.heroStyle).toBe("cinematic");
    expect(signals.storytelling).toBe("lookbook-first");
    expect(signals.photography?.brightness).toBeLessThan(0.3);
  });

  it("colourful scenes ⇒ dense, saturated photography", async () => {
    const feed = aggregateFeed(await feedOf(await Promise.all([1, 7, 13, 21].map((s) => colourfulScene(s)))))!;
    const { signals } = feedToStyleSignals(feed);
    expect(feed.dominantSubject).toBe("scene");
    expect(signals.density).toBe("dense");
    expect(signals.photography?.saturation).toBeGreaterThan(0.6);
    expect(signals.motion).not.toBe("still");
  });

  it("a mixed feed is less consistent than a curated one (curated vs spontaneous)", async () => {
    const curated = aggregateFeed(await feedOf(await Promise.all(["#b08a5a", "#a07a4a", "#c09a6a"].map((c) => brightPackshot(c, "box")))))!;
    const mixed = aggregateFeed(await feedOf([await brightPackshot(), await moodyPortrait(), await colourfulScene(), await brightPackshot("#4a6fa5", "box"), await colourfulScene(5)]))!;
    expect(mixed.consistency!).toBeLessThan(curated.consistency!);
    expect(mixed.feedStyle).toBe("spontaneous");
    expect(mixed.dominantSubject).toBe("mixed");
    expect(mixed.orientationMix.landscape).toBeGreaterThan(0);
    expect(aggregateFeed([])).toBeUndefined();
  });

  it("text storytelling (craft) overrides imagery when strongly evidenced", async () => {
    const feed = aggregateFeed(await feedOf([await brightPackshot(), await brightPackshot("#4a6fa5", "box")]))!;
    expect(feedToStyleSignals(feed, { storytelling: "craft-first", storyScore: 5 }).signals.storytelling).toBe("craft-first");
    expect(feedToStyleSignals(feed, { storytelling: "craft-first", storyScore: 1 }).signals.storytelling).toBe("product-first");
  });
});
