/**
 * Postgres (Neon) driver against a real database. Runs only with TEST_DATABASE_URL set; uses its own tenant and
 * removes its rows at the end. Usage: TEST_DATABASE_URL=... NODE_USE_ENV_PROXY=1 npx vitest run tests/integration/postgres-repo.test.ts
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;
const T = `pgtest-${Date.now()}`;

describe.skipIf(!url)("PostgresRepo (Neon)", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let r: any;
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    const g = globalThis as unknown as { __fsRepo?: unknown };
    delete g.__fsRepo;
    r = (await import("@/lib/db")).repo();
  });
  afterAll(async () => {
    for (const t of ["jobs", "batches", "projects", "settings", "ledger"]) await r.remove(t, { tenant_id: T });
  });

  it("uses the postgres driver", () => expect(r.driver).toBe("postgres"));

  it("insert/get/list/update/count with JSON columns, arrays and nulls", async () => {
    const now = new Date().toISOString();
    for (const [i, name] of ["Alfa", "Beta", "Gamma"].entries())
      await r.insert("projects", { id: `${T}-${i}`, tenant_id: T, name, status: "draft", source_kind: "manual", data: { tags: ["a", "b"], n: i, nested: { ok: true } }, created_at: now, updated_at: now });
    const p = await r.get("projects", { tenant_id: T, id: `${T}-1` });
    expect(p.name).toBe("Beta");
    expect(p.data).toEqual({ tags: ["a", "b"], n: 1, nested: { ok: true } });
    expect(p.lead_ref).toBeNull();
    expect(await r.count("projects", { tenant_id: T })).toBe(3);
    const two = await r.list("projects", { where: { tenant_id: T, name: ["Alfa", "Gamma"] }, order: "name desc", limit: 5 });
    expect(two.map((x: { name: string }) => x.name)).toEqual(["Gamma", "Alfa"]);
    expect(await r.update("projects", { tenant_id: T, id: `${T}-0` }, { status: "ready", data: [1, 2, 3] })).toBe(1);
    expect((await r.get("projects", { id: `${T}-0` })).data).toEqual([1, 2, 3]);
    expect(await r.list("projects", { where: { tenant_id: T, lead_ref: null } })).toHaveLength(3);
  });

  it("latestPer: newest row of every group, filter with array, one row per group", async () => {
    const row = (id: string, key: string, at: string) => ({ id: `${T}-${id}`, tenant_id: T, at, actor: key, action: "test", target: null, detail: id });
    for (const [id, key, at] of [["a1", "A", "2026-12-01T10:00:00.000Z"], ["a2", "A", "2026-12-03T10:00:00.000Z"], ["b1", "B", "2026-12-02T10:00:00.000Z"], ["b2", "B", "2026-12-02T10:00:00.000Z"]]) await r.insert("audit_log", row(id, key, at));
    try {
      const all = await r.latestPer("audit_log", "actor", { tenant_id: T }, "at");
      expect(all.map((x: { actor: string }) => x.actor).sort()).toEqual(["A", "B"]);
      expect(all.find((x: { actor: string }) => x.actor === "A").detail).toBe("a2");
      expect((await r.latestPer("audit_log", "actor", { tenant_id: T, actor: ["A"] }, "at")).map((x: { detail: string }) => x.detail)).toEqual(["a2"]);
    } finally {
      await r.remove("audit_log", { tenant_id: T });
    }
  });

  it("upsert on composite key", async () => {
    await r.upsert("settings", { tenant_id: T, key: "k", value: { v: 1 } }, ["tenant_id", "key"]);
    await r.upsert("settings", { tenant_id: T, key: "k", value: { v: 2 } }, ["tenant_id", "key"]);
    expect((await r.get("settings", { tenant_id: T, key: "k" })).value).toEqual({ v: 2 });
  });

  it("queue: idempotent enqueue, priority claim, no double claim, lock recovery", async () => {
    const past = new Date(Date.now() - 60_000).toISOString();
    const job = (id: string, priority: number) => ({ id: `${T}-${id}`, tenant_id: T, type: "generate", status: "queued", priority, idempotency_key: `${T}-${id}`, payload: { id }, run_after: past, created_at: past, updated_at: past });
    expect((await r.enqueueJob(job("a", 5))).created).toBe(true);
    expect((await r.enqueueJob(job("a", 5))).created).toBe(false);
    await r.enqueueJob(job("b", 1));
    await r.enqueueJob(job("c", 9));
    const [first, second] = await Promise.all([r.claimJobs(2, 60, T), r.claimJobs(2, 60, T)]);
    const ids = [...first, ...second].map((j: { id: string }) => j.id);
    expect(new Set(ids).size).toBe(ids.length); // never the same job twice
    expect(ids).toHaveLength(3);
    const all = [...first, ...second].sort((a: { priority: number }, b: { priority: number }) => a.priority - b.priority);
    expect(all[0].payload).toEqual({ id: "b" });
    expect(all[0].attempts).toBe(1);
    await r.update("jobs", { id: `${T}-a` }, { locked_until: past });
    const again = await r.claimJobs(5, 60, T);
    expect(again.map((j: { id: string }) => j.id)).toEqual([`${T}-a`]);
    expect(again[0].attempts).toBe(2);
  });

  it("ledger sum and guarded remove", async () => {
    const now = new Date().toISOString();
    await r.insert("ledger", { id: `${T}-l1`, tenant_id: T, day: "2026-12-24", provider: "p", model: "m", task: "copy", cost_eur: 0.25, created_at: now });
    await r.insert("ledger", { id: `${T}-l2`, tenant_id: T, day: "2026-12-24", provider: "p", model: "m", task: "copy", cost_eur: 0.5, created_at: now });
    expect(await r.sumLedger(T, "2026-12-24")).toBeCloseTo(0.75);
    await expect(r.remove("ledger", {})).rejects.toThrow();
  });
});
