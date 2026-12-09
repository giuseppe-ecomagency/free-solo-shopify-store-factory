import { beforeEach, describe, expect, it } from "vitest";
import { repo, useMemoryRepo } from "@/lib/db";
import { ingestRadar, priorityFromScore } from "@/lib/radar/ingest";
import { POST, GET } from "@/app/api/radar/route";

// Synthetic test profiles (not real businesses): they only exercise validation, dedup and queueing.
const prof = (n: number, extra: object = {}) => ({ name: `Profilo Test ${n}`, platform: "instagram", username: `test_${n}`, url: `https://instagram.example.test/test_${n}`, sector: "abbigliamento boutique", ecommerce: "non rilevato", score: 80, ...extra });

beforeEach(() => {
  useMemoryRepo();
  delete process.env.RADAR_API_TOKEN;
});

describe("Client Radar push API", () => {
  it("validates, dedups and queues by score priority", async () => {
    const r1 = await ingestRadar({ profiles: [prof(1), prof(2, { score: 0, ecommerce: "presente", sector: "consulenza" }), { name: "" }], generate: true });
    expect(r1.created).toBe(2);
    expect(r1.invalid).toHaveLength(1);
    const jobs = await repo().list("jobs", {});
    expect(jobs).toHaveLength(1); // the low-score lead is stored but not queued
    expect(Number(jobs[0].priority)).toBeLessThanOrEqual(2);
    const r2 = await ingestRadar({ profiles: [prof(1)], generate: true });
    expect(r2.updated).toBe(1);
    expect(await repo().count("leads", {})).toBe(2);
    expect(await repo().count("jobs", {})).toBe(1); // idempotent
    expect(priorityFromScore(75)).toBe(1);
    expect(priorityFromScore(10)).toBe(6);
  });
  it("route is disabled without token and rejects wrong tokens", async () => {
    const req = (auth?: string, body?: object) => new Request("http://x/api/radar", { method: body ? "POST" : "GET", headers: { "content-type": "application/json", "x-forwarded-for": "10.0.0.1", ...(auth ? { authorization: `Bearer ${auth}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    expect((await GET(req("x"))).status).toBe(503);
    process.env.RADAR_API_TOKEN = "t".repeat(40);
    expect((await GET(req("sbagliato"))).status).toBe(401);
    const ok = await POST(req("t".repeat(40), { profiles: [prof(3)] }));
    expect(ok.status).toBe(200);
    expect((await ok.json()).created).toBe(1);
    expect((await GET(req("t".repeat(40)))).status).toBe(200);
  });
});

describe("batch priority", () => {
  it("re-prioritises only queued jobs of the batch", async () => {
    const { createBatch, setBatchPriority } = await import("@/lib/queue/engine");
    const b = await createBatch("prio", [{ kind: "manual", manual: { name: "Profilo Priorità" }, assetPolicy: "placeholders-only" }], { priority: 7 });
    expect(await setBatchPriority(b.batchId, 1)).toBe(1);
    expect(Number((await repo().list("jobs", {}))[0].priority)).toBe(1);
    expect((await repo().get("batches", { id: b.batchId }))!.data).toMatchObject({ priority: 1 });
  });
});
