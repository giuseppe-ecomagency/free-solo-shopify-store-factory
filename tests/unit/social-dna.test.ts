/**
 * Social DNA + Visual Reference Engine integrated into the Brand DNA builder and the pipeline.
 * Offline: synthetic images, recorded Instagram fixture, mocked AI transport.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useMemoryRepo } from "@/lib/db";
import { buildBrandDNA } from "@/lib/brand/dna";
import { analyzeSocialImages } from "@/lib/social/engine";
import { parseBusinessDiscovery } from "@/lib/social/instagram";
import { aiSocialReading } from "@/lib/social/ai";
import { analyzeReferenceHtml } from "@/lib/references/analyzer";
import { chooseArchetype } from "@/lib/creative/director";
import { getIndustry } from "@/lib/industry/registry";
import { resetRouterState, setTransport } from "@/lib/ai/router";
import { BrandDNA } from "@/lib/schema/store";
import { SourceInput } from "@/lib/input/types";
import { createProject, generate, latestDna } from "@/lib/pipeline";
import { brightPackshot, moodyPortrait, toDataUrl } from "../helpers/synthetic-images";

const igFixture = JSON.parse(readFileSync(path.join(__dirname, "../fixtures/social/instagram-business-discovery.json"), "utf8"));
const refHtml = readFileSync(path.join(__dirname, "../fixtures/references/luxury-home.html"), "utf8");

const texts = [
  { source: "bio" as const, text: "Bottega di famiglia dal 1962. Camicie in lino fatte a mano a Firenze, in piccoli lotti." },
  { source: "caption" as const, text: "La nuova camicia in lino lavato, cucita a mano nel nostro laboratorio. #fattoamano #linen" },
  { source: "caption" as const, text: "Tinte naturali per il lino: ogni capo è diverso, come le mani del laboratorio. #fattoamano" },
];

const AI_KEYS = ["GEMINI_API_KEY", "AI_FREE_TIER_ACK", "OPERATOR_REGION", "AI_FREE_TIER_IMAGES", "INSTAGRAM_GRAPH_TOKEN", "INSTAGRAM_BUSINESS_ID"];
const saved: Record<string, string | undefined> = {};
beforeEach(() => {
  useMemoryRepo();
  resetRouterState();
  for (const k of AI_KEYS) { saved[k] = process.env[k]; delete process.env[k]; }
});
afterEach(() => {
  setTransport();
  for (const k of AI_KEYS) if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
});

describe("Brand DNA with Social DNA", () => {
  it("fills styleSignals (inferred, with reasons) and copyFacts (verified quotes with source)", async () => {
    const shots = await Promise.all(["#b08a5a", "#a07a4a", "#c09a6a", "#b59060"].map((c) => brightPackshot(c, "box")));
    const { feed } = await analyzeSocialImages(shots.map((b, i) => ({ id: `s${i}`, name: `post-${i}.png`, origin: "upload:social", bytes: b })));
    const input = SourceInput.parse({ kind: "manual", manual: { name: "Bottega Lino", industryHint: "fashion" }, socialTexts: texts, assetPolicy: "placeholders-only" });
    const dna = buildBrandDNA({ input, social: { feed, warnings: [] } });
    expect(() => BrandDNA.parse(dna)).not.toThrow();
    const ss = dna.styleSignals!;
    expect(ss.prov.kind).toBe("inferred");
    expect(ss.prov.evidence).toMatch(/editoriale/);
    expect(ss.value).toMatchObject({ heroStyle: "editorial", density: "airy", storytelling: "craft-first" });
    expect(ss.value.photography?.subject).toBe("product");
    expect(ss.value.references!.length).toBeGreaterThanOrEqual(3);
    expect(dna.copyFacts.length).toBeGreaterThanOrEqual(2);
    for (const f of dna.copyFacts) {
      expect(f.prov.kind).toBe("verified");
      expect(f.prov.source).toMatch(/^upload:|^manual/);
    }
    expect(dna.copyFacts.some((f) => /Firenze/.test(f.value))).toBe(true);
    expect(dna.toneOfVoice?.value).toContain("artigianale");
    expect(dna.toneOfVoice?.prov.source).toBe("rule:social-text-tone");
    expect(dna.distinctive.some((d) => /#fattoamano \(2\)/.test(d.value))).toBe(true);
    expect(dna.visualStyle?.value).toEqual(expect.arrayContaining(["feed curato e coerente", "soggetti: prodotto"]));
  });

  it("without brand imagery, style comes from sector references and is marked proposed", () => {
    const input = SourceInput.parse({ kind: "manual", manual: { name: "Maison Test", industryHint: "luxury" }, assetPolicy: "placeholders-only" });
    const dna = buildBrandDNA({ input });
    expect(dna.styleSignals?.prov.kind).toBe("proposed");
    expect(dna.styleSignals?.prov.source).toBe("rule:reference-selector");
    expect(dna.styleSignals?.value.heroStyle).toBeDefined();
    expect(dna.warnings.join(" ")).toMatch(/proposto dai pattern/);
    expect(dna.copyFacts).toEqual([]);
  });

  it("Instagram Graph API data (fixture) feeds socials, texts and palette; injected captions are dropped", async () => {
    const instagram = parseBusinessDiscovery(igFixture);
    const { feed } = await analyzeSocialImages([{ id: "m1", name: "ig1", origin: "instagram", bytes: await moodyPortrait() }, { id: "m2", name: "ig2", origin: "instagram", bytes: await moodyPortrait("#d1a17a") }]);
    const input = SourceInput.parse({ kind: "instagram", url: "https://www.instagram.com/bottega_lino_test/", instagram: { username: "bottega_lino_test" }, assetPolicy: "placeholders-only" });
    const dna = buildBrandDNA({ input, social: { feed, extraPalette: feed!.palette, instagram, warnings: instagram.warnings } });
    expect(dna.socials.some((s) => s.prov.source === "instagram-graph-api")).toBe(true);
    expect(dna.copyFacts.some((f) => f.prov.source === "https://www.instagram.com/p/AAA111/")).toBe(true);
    expect(dna.copyFacts.some((f) => /Ignore/i.test(f.value))).toBe(false);
    expect(dna.palette.some((p) => p.prov.source === "instagram:@bottega_lino_test")).toBe(true);
    expect(dna.styleSignals?.value.heroStyle).toBe("cinematic");
    expect(dna.warnings.join(" ")).not.toMatch(/non si leggono pagine/);
  });

  it("operator reference URLs (abstract features) appear first in references", () => {
    const ref = analyzeReferenceHtml(refHtml, "https://ref.example.test/");
    const input = SourceInput.parse({ kind: "manual", manual: { name: "Ref Brand", industryHint: "fashion" }, assetPolicy: "placeholders-only", referenceUrls: ["https://ref.example.test/"] });
    const dna = buildBrandDNA({ input, references: [ref] });
    expect(dna.styleSignals?.value.references?.[0].url).toBe("https://ref.example.test/");
    expect(dna.styleSignals?.value.heroStyle).toBe("type-led");
  });

  it("brand-evidenced style signals steer the archetype among the industry preferences", async () => {
    const shots = await Promise.all(["#b08a5a", "#a07a4a", "#c09a6a"].map((c) => brightPackshot(c, "box")));
    const { feed } = await analyzeSocialImages(shots.map((b, i) => ({ id: `s${i}`, name: `p${i}`, origin: "upload:product", bytes: b })));
    const input = SourceInput.parse({ kind: "manual", manual: { name: "Casa Test", industryHint: "furniture" }, assetPolicy: "placeholders-only" });
    const dna = buildBrandDNA({ input, social: { feed, warnings: [] } });
    const res = chooseArchetype(dna, getIndustry("furniture"));
    expect(res.why).toMatch(/stile delle immagini/);
  });
});

describe("optional AI vision pass (mocked transport)", () => {
  it("returns validated structured JSON through the router; invalid output falls back", async () => {
    process.env.GEMINI_API_KEY = "test";
    process.env.AI_FREE_TIER_ACK = "gemini";
    process.env.OPERATOR_REGION = "US";
    process.env.AI_FREE_TIER_IMAGES = "1";
    setTransport(async () => ({ text: JSON.stringify({ heroStyle: "cinematic", density: "dense", mood: ["notturno"], observations: ["luce laterale"] }), inTok: 10, outTok: 10 }));
    const img = { mime: "image/png", bytes: await moodyPortrait() };
    const ok = await aiSocialReading({ brand: "X", locale: "it", images: [img], captions: ["ciao"] });
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.value).toMatchObject({ heroStyle: "cinematic", mood: ["notturno"] });
    resetRouterState();
    setTransport(async () => ({ text: JSON.stringify({ heroStyle: "hollywood" }), inTok: 1, outTok: 1 }));
    expect((await aiSocialReading({ brand: "X", locale: "it", images: [img], captions: [] })).ok).toBe(false);
  });

  it("AI values only fill gaps and are recorded in the provenance source", () => {
    const input = SourceInput.parse({ kind: "manual", manual: { name: "AI Brand" }, assetPolicy: "placeholders-only" });
    const dna = buildBrandDNA({ input, social: { warnings: [], ai: { provider: "gemini", model: "m", value: { heroStyle: "mosaic", mood: ["vivace"], observations: [] } } } });
    expect(dna.styleSignals?.prov.kind).toBe("inferred");
    expect(dna.styleSignals?.prov.source).toMatch(/ai:gemini\/m/);
    expect(dna.styleSignals?.value.heroStyle).toBe("mosaic");
    expect(dna.visualStyle?.value).toContain("vivace");
  });

  it("with no provider configured the pass is skipped (deterministic only)", async () => {
    const r = await aiSocialReading({ brand: "X", locale: "it", images: [{ mime: "image/png", bytes: await brightPackshot() }], captions: [] });
    expect(r.ok).toBe(false);
  });
});

describe("pipeline end-to-end (offline)", () => {
  it("authorized social images + texts flow into the stored DNA; Instagram without env only warns", async () => {
    const imgs = await Promise.all([brightPackshot("#b08a5a", "box"), brightPackshot("#a07a4a", "box"), brightPackshot("#c09a6a", "box")]);
    const pid = await createProject({
      kind: "manual", manual: { name: "Bottega Pipeline", industryHint: "fashion" }, assetPolicy: "placeholders-only",
      images: imgs.map((b, i) => ({ id: `img-${i}`, name: `post-${i}.png`, kind: "social", rightsDeclared: true, dataUrl: toDataUrl(b) })),
      socialTexts: texts, instagram: { username: "bottega_lino_test", useGraphApi: true },
    });
    const r = await generate(pid, "express");
    const dna = (await latestDna(pid))!;
    expect(dna.styleSignals?.prov.kind).toBe("inferred");
    expect(dna.styleSignals?.value.photography?.subject).toBe("product");
    expect(dna.copyFacts.length).toBeGreaterThan(0);
    expect(dna.images.filter((i) => i.role === "editorial")).toHaveLength(3);
    expect(r.warnings.join(" ")).toMatch(/Graph API non configurata/);
  });
});
