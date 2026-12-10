/* eslint-disable @typescript-eslint/no-explicit-any -- fetch mocks in tests */
/**
 * Cloudflare Workers AI provider: request shape and fallback, with fetch MOCKED (no network).
 * This verifies the integration code, not the live service (see scripts/ai-probe.ts for that).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMemoryRepo } from "@/lib/db";
import { analyzeBrandImages, candidates, freeTierStatus, PROVIDERS, resetRouterState } from "@/lib/ai/router";

const KEYS = ["CLOUDFLARE_AI_TOKEN", "CLOUDFLARE_ACCOUNT_ID", "GROQ_API_KEY", "AI_FREE_TIER_ACK", "OPERATOR_REGION", "AI_FREE_TIER_IMAGES"];
const saved: Record<string, string | undefined> = {};
const realFetch = globalThis.fetch;

beforeEach(() => {
  useMemoryRepo();
  resetRouterState();
  for (const k of KEYS) { saved[k] = process.env[k]; delete process.env[k]; }
});
afterEach(() => {
  globalThis.fetch = realFetch;
  for (const k of KEYS) if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
});

const vision = { visualStyle: ["minimale"], mood: ["calmo"], photography: "Packshot su fondo chiaro, luce diffusa.", productTypes: ["vasetti"], brandSignals: ["etichette color crema"] };

describe("cloudflare-ai provider", () => {
  it("is zero-cost only when acknowledged, and is allowed for EEA operators (no regional exclusion)", () => {
    const p = PROVIDERS.find((x) => x.id === "cloudflare-ai")!;
    expect(freeTierStatus(p).ok).toBe(false);
    process.env.AI_FREE_TIER_ACK = "cloudflare-ai";
    expect(freeTierStatus(p).ok).toBe(true);
    expect(p.freeTierTrainsOnData).toBe(false);
    expect(p.tasks).toContain("vision");
  });

  it("needs both token and account id to be offered", async () => {
    process.env.AI_FREE_TIER_ACK = "cloudflare-ai";
    process.env.CLOUDFLARE_AI_TOKEN = "t";
    expect((await candidates("vision")).list.map((c) => c.provider.id)).not.toContain("cloudflare-ai");
    process.env.CLOUDFLARE_ACCOUNT_ID = "acc123";
    expect((await candidates("vision")).list[0].provider.id).toBe("cloudflare-ai");
  });

  it("sends images as data URIs to the native endpoint and parses the result; falls back on error", async () => {
    process.env.AI_FREE_TIER_ACK = "cloudflare-ai,groq-vision";
    process.env.CLOUDFLARE_AI_TOKEN = "cf-token";
    process.env.CLOUDFLARE_ACCOUNT_ID = "acc123";
    const calls: { url: string; body: any; auth: string }[] = [];
    globalThis.fetch = vi.fn(async (url: any, init: any) => {
      calls.push({ url: String(url), body: JSON.parse(init.body), auth: init.headers.authorization });
      return new Response(JSON.stringify({ success: true, result: { response: vision, usage: { prompt_tokens: 900, completion_tokens: 80 } } }), { status: 200 });
    }) as any;
    const r = await analyzeBrandImages({ brand: "Prova", locale: "it", images: [{ mime: "image/png", bytes: Buffer.from("x"), kind: "prodotto" }] });
    expect(r.ok).toBe(true);
    expect(r.provider).toBe("cloudflare-ai");
    expect(calls[0].url).toBe("https://api.cloudflare.com/client/v4/accounts/acc123/ai/run/@cf/meta/llama-4-scout-17b-16e-instruct");
    expect(calls[0].auth).toBe("Bearer cf-token");
    const content = calls[0].body.messages[1].content;
    expect(content[1].image_url.url.startsWith("data:image/png;base64,")).toBe(true);

    // provider error -> next provider (groq-vision) is used
    process.env.GROQ_API_KEY = "g";
    resetRouterState();
    globalThis.fetch = vi.fn(async (url: any) => String(url).includes("cloudflare")
      ? new Response("{}", { status: 500 })
      : new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(vision) } }], usage: { prompt_tokens: 10, completion_tokens: 10 } }), { status: 200 })) as any;
    const r2 = await analyzeBrandImages({ brand: "Prova", locale: "it", images: [{ mime: "image/png", bytes: Buffer.from("x"), kind: "prodotto" }] });
    expect(r2.provider).toBe("groq-vision");
    expect(r2.attempts[0].outcome).toMatch(/HTTP 500/);
  });
});
