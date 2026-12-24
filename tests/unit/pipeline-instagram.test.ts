import { beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { useMemoryRepo } from "@/lib/db";

// the Instagram API is replaced by the recorded response + a generated image (no network)
vi.mock("@/lib/social/instagram", async (orig) => {
  const real = await orig<typeof import("@/lib/social/instagram")>();
  const fs = await import("node:fs");
  const json = JSON.parse(fs.readFileSync("tests/fixtures/social/instagram-business-discovery.json", "utf8"));
  return {
    ...real,
    instagramConfig: () => ({ token: "t", businessId: "17841400000000000", version: "v26.0" }),
    fetchBusinessDiscovery: async () => real.parseBusinessDiscovery(json),
    downloadMedia: async (p: { media: { mediaUrl?: string }[] }) => {
      const bytes = await sharp({ create: { width: 800, height: 1000, channels: 3, background: "#b0563a" } }).jpeg().toBuffer();
      return p.media.filter((m) => m.mediaUrl).slice(0, 3).map((media) => ({ media, bytes, mime: "image/jpeg" }));
    },
  };
});

import { createProject, generate } from "@/lib/pipeline";
import { latestSpec } from "@/lib/pipeline";

beforeEach(() => useMemoryRepo());

describe("Instagram photos in the generated store", () => {
  const base = { kind: "manual", locale: "it", manual: { name: "Bottega Lino Prova", description: "Lino lavato a mano in Puglia. Piccole serie.", industryHint: "fashion" }, instagram: { username: "bottega_lino_test", useGraphApi: true } };

  it("uses feed photos marked 'authorization pending' when brand images are allowed", async () => {
    const pid = await createProject({ ...base, assetPolicy: "brand-owned-demo" });
    await generate(pid);
    const spec = (await latestSpec(pid))!;
    const json = JSON.stringify(spec);
    expect(json).toMatch(/\/api\/assets\/[0-9a-f-]{36}/);
    expect(spec.disclaimers.join(" ")).toMatch(/autorizzazion/);
  });

  it("keeps placeholders when the operator chose placeholders only", async () => {
    const pid = await createProject({ ...base, assetPolicy: "placeholders-only" });
    await generate(pid);
    expect(JSON.stringify(await latestSpec(pid))).not.toMatch(/\/api\/assets\//);
  });
});
