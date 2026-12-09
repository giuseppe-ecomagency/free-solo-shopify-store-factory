/**
 * AI router policy. All provider responses here are MOCKED (no network): they test the routing,
 * budget and fallback logic, not the quality of any real model.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useMemoryRepo, repo } from "@/lib/db";
import { CopyOut, candidates, freeTierStatus, PROVIDERS, redactPersonal, refineCopy, resetRouterState, setTransport, spentToday, type Transport } from "@/lib/ai/router";

const KEYS = ["GEMINI_API_KEY", "GROQ_API_KEY", "OPENROUTER_API_KEY", "MISTRAL_API_KEY", "OPENAI_API_KEY", "OPENAI_MODEL", "AI_FREE_TIER_ACK", "OPERATOR_REGION", "AI_DAILY_BUDGET_EUR", "GROQ_RPD"];
const saved: Record<string, string | undefined> = {};
const P = (id: string) => PROVIDERS.find((p) => p.id === id)!;
const good = JSON.stringify({ headline: "Olio di famiglia", sub: "Dalla nostra bottega di Calabria", story: "Olio extravergine e conserve artigianali dalla Calabria, scelti con cura." });
const base = { headline: "Base", sub: "Base sub", story: "Storia di base del brand." };
const src = "Olio extravergine, conserve e pasta artigianale dalla Calabria. Bottega di famiglia.";

beforeEach(() => {
  useMemoryRepo();
  resetRouterState();
  for (const k of KEYS) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
});
afterEach(() => {
  setTransport();
  for (const k of KEYS) if (saved[k] === undefined) delete process.env[k];
  else process.env[k] = saved[k];
});

describe("free-tier policy", () => {
  it("Gemini free tier is never zero-cost for an operator in the EEA, even if acknowledged", () => {
    process.env.GEMINI_API_KEY = "test";
    process.env.AI_FREE_TIER_ACK = "gemini";
    expect(freeTierStatus(P("gemini")).ok).toBe(false);
    expect(freeTierStatus(P("gemini")).reason).toMatch(/EEA/);
    process.env.OPERATOR_REGION = "US";
    expect(freeTierStatus(P("gemini")).ok).toBe(true);
  });

  it("a free tier without operator acknowledgement is treated as paid (blocked with budget 0)", async () => {
    process.env.GROQ_API_KEY = "test";
    expect(freeTierStatus(P("groq")).ok).toBe(false);
    const c = await candidates("copy");
    expect(c.list).toHaveLength(0);
    expect(c.skipped.join(" ")).toMatch(/groq/);
  });

  it("with budget 0 a paid provider is never called", async () => {
    process.env.OPENAI_API_KEY = "test";
    process.env.OPENAI_MODEL = "m";
    let called = 0;
    setTransport(async () => {
      called++;
      return { text: good, inTok: 10, outTok: 10 };
    });
    const r = await refineCopy({ brand: "Bottega", industry: "food", locale: "it", tone: [], sourceText: src, base });
    expect(called).toBe(0);
    expect(r.provider).toBe("deterministic");
    expect(await spentToday()).toBe(0);
  });
});

describe("fallback chain", () => {
  it("falls back to the next free provider on error and records zero cost", async () => {
    process.env.GROQ_API_KEY = "t";
    process.env.MISTRAL_API_KEY = "t";
    process.env.AI_FREE_TIER_ACK = "groq,mistral";
    const seen: string[] = [];
    const t: Transport = async (p) => {
      seen.push(p.id);
      if (p.id === "groq") throw new Error("HTTP 429 (limite del fornitore)");
      return { text: good, inTok: 100, outTok: 50 };
    };
    setTransport(t);
    const r = await refineCopy({ brand: "Bottega", industry: "food", locale: "it", tone: [], sourceText: src, base });
    expect(seen).toEqual(["groq", "mistral"]);
    expect(r.provider).toBe("mistral");
    expect(r.cost).toBe(0);
    expect(await spentToday()).toBe(0);
    expect((await repo().list("ledger", { where: {} })).length).toBe(1); // failed calls have no usage to record
  });

  it("rejects invented claims and tries the next provider", async () => {
    process.env.GROQ_API_KEY = "t";
    process.env.MISTRAL_API_KEY = "t";
    process.env.AI_FREE_TIER_ACK = "groq,mistral";
    setTransport(async (p) => ({ text: p.id === "groq" ? JSON.stringify({ headline: "Premiato n.1 in Italia", sub: "Spedizione gratuita in 24h", story: "Oltre 5000 recensioni a 5 stelle per il nostro olio." }) : good, inTok: 1, outTok: 1 }));
    const r = await refineCopy({ brand: "Bottega", industry: "food", locale: "it", tone: [], sourceText: src, base });
    expect(r.provider).toBe("mistral");
    expect(r.attempts?.[0].outcome).toMatch(/scartato/);
    expect(CopyOut.parse(r.copy).headline).toBe("Olio di famiglia");
  });

  it("respects the daily cap and the circuit breaker", async () => {
    process.env.GROQ_API_KEY = "t";
    process.env.AI_FREE_TIER_ACK = "groq";
    process.env.GROQ_RPD = "2";
    let n = 0;
    setTransport(async () => {
      n++;
      throw new Error("HTTP 500");
    });
    for (let i = 0; i < 4; i++) await refineCopy({ brand: "B", industry: "food", locale: "it", tone: [], sourceText: src, base });
    expect(n).toBe(2); // third and fourth call skipped: daily cap
    const c = await candidates("copy");
    expect(c.skipped.join(" ")).toMatch(/limite giornaliero/);
  });

  it("all providers failing → deterministic copy kept", async () => {
    process.env.GROQ_API_KEY = "t";
    process.env.AI_FREE_TIER_ACK = "groq";
    setTransport(async () => ({ text: "non json", inTok: 1, outTok: 1 }));
    const r = await refineCopy({ brand: "B", industry: "food", locale: "it", tone: [], sourceText: src, base });
    expect(r.copy).toEqual(base);
    expect(r.provider).toBe("deterministic");
  });
});

describe("privacy", () => {
  it("redacts emails, phone numbers and IBANs before free tiers that may train on data", () => {
    const t = redactPersonal("Scrivi a mario.rossi@example.com o chiama +39 333 123 4567. IBAN IT60X0542811101000000123456. Dal 1998.");
    expect(t).not.toMatch(/mario|333|IT60/);
    expect(t).toContain("1998");
  });
});
