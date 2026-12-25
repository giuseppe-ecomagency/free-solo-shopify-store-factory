/**
 * Micro-benchmark of the daily generation counter used by every worker round.
 * Compares the previous approach (load every completed job, filter in JS) with the COUNT query now in
 * generationsToday(), on an in-memory SQLite database with FICTITIOUS completed jobs.
 *
 * Usage: npx tsx scripts/bench-daily-count.ts [sizes=100,1000,5000] [rounds=25]
 */
const sizes = (process.argv[2] ?? "100,1000,5000").split(",").map(Number).filter((n) => n > 0);
const rounds = Number(process.argv[3] ?? 25);

async function main() {
  const { TENANT, nowIso, useMemoryRepo: memoryRepo } = await import("../src/lib/db");
  const { generationsToday } = await import("../src/lib/queue/engine");
  // payload/result sized like a real "generate" job (input + timings)
  const payload = { input: { kind: "manual", manual: { name: "Brand fittizio (benchmark)", description: "x".repeat(400), industry: "fashion" }, extraLocales: [] }, mode: "express" };
  const result = { projectId: "p", token: "t".repeat(32), dnaVersion: 1, specVersion: 1, timings: { extract: 1, images: 2, social: 3, dna: 4, compose: 5, total: 6 }, warnings: ["w".repeat(120)] };
  const day = new Date().toISOString().slice(0, 10);
  for (const n of sizes) {
    const r = memoryRepo();
    for (let i = 0; i < n; i++) await r.insert("jobs", { id: `j${i}`, tenant_id: TENANT(), type: "generate", status: "done", idempotency_key: `k${i}`, payload, result, run_after: nowIso(), created_at: nowIso(), updated_at: nowIso() });
    const before = async () => (await r.list("jobs", { where: { tenant_id: TENANT(), type: "generate", status: "done" }, order: "updated_at desc", limit: 5000 })).filter((j) => String(j.updated_at).startsWith(day)).length;
    const time = async (f: () => Promise<number>) => {
      const t0 = performance.now();
      let v = 0;
      for (let i = 0; i < rounds; i++) v = await f();
      return { ms: (performance.now() - t0) / rounds, v };
    };
    const a = await time(before);
    const b = await time(() => generationsToday(r));
    console.log(JSON.stringify({ completedJobs: n, rounds, listAndFilterMs: +a.ms.toFixed(3), countQueryMs: +b.ms.toFixed(3), speedup: +(a.ms / b.ms).toFixed(1), sameResult: a.v === b.v, counted: b.v }));
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
