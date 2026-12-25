/**
 * Benchmark of the "Percorso" column of the projects list: delivery path of N projects.
 * Compares the per-row approach (what the project page does, repeated for every row: N+1 queries) with the
 * batched loader used by the list (deliveryPaths: a fixed number of queries), on an in-memory SQLite database
 * with FICTITIOUS projects at different stages. Every project with a QA has three reports (two of older
 * versions) of about 7.5 kB, the size measured on a real report.
 *
 * Usage: npx tsx scripts/bench-project-list.ts [sizes=50,200] [rounds=15]
 */
export {}; // module scope: the other benchmark scripts declare the same names

const sizes = (process.argv[2] ?? "50,200").split(",").map(Number).filter((n) => n > 0);
const rounds = Number(process.argv[3] ?? 15);

async function main() {
  const { TENANT, repo, useMemoryRepo: memoryRepo } = await import("../src/lib/db");
  const { deliveryPaths } = await import("../src/lib/qa/delivery");
  const { deliveryPath, pathInput } = await import("../src/lib/qa/path");
  const { getThresholds, readinessFor } = await import("../src/lib/qa/review");
  const { seedStage } = await import("../tests/fixtures/delivery-stages");
  type Repo = ReturnType<typeof repo>;
  const g = globalThis as unknown as { __fsRepo?: Repo };

  for (const n of sizes) {
    const real = memoryRepo();
    for (let i = 0; i < n; i++) await seedStage(`p${i}`, (i % 8) as 0, { version: 3, pad: 7000, ageMin: i });
    let q = 0;
    g.__fsRepo = new Proxy(real, { get: (t, k) => (typeof t[k as keyof Repo] === "function" ? (...a: unknown[]) => (q++, (t[k as keyof Repo] as (...x: unknown[]) => unknown).apply(t, a)) : t[k as keyof Repo]) });
    const t = TENANT();
    const load = () => repo().list("projects", { where: { tenant_id: t }, order: "updated_at desc", limit: 500 });

    const perRow = async () => {
      const rows = await load();
      const th = await getThresholds();
      const out = new Map<string, ReturnType<typeof deliveryPath>>();
      for (const p of rows) {
        const pid = String(p.id);
        const [ready, preview, sales] = await Promise.all([
          readinessFor(pid, th, Number(p.spec_version) || undefined),
          repo().get("previews", { project_id: pid, revoked: 0, tenant_id: t }),
          repo().list("sales_assets", { where: { project_id: pid, tenant_id: t }, order: "created_at desc", limit: 1 }),
        ]);
        out.set(pid, deliveryPath(pathInput({ specVersion: Number(p.spec_version), hasLink: !!preview, readiness: ready, sales: sales[0]?.data as never, projectData: p.data })));
      }
      return out;
    };
    const batched = async () => deliveryPaths(await load());

    const time = async (f: () => Promise<Map<string, unknown>>) => {
      await f(); // warm-up (statement cache)
      q = 0;
      const t0 = performance.now();
      let v = new Map<string, unknown>();
      for (let i = 0; i < rounds; i++) v = await f();
      return { ms: (performance.now() - t0) / rounds, queries: q / rounds, v };
    };
    const a = await time(perRow);
    const b = await time(batched);
    const same = a.v.size === b.v.size && [...a.v].every(([k, v]) => JSON.stringify(v) === JSON.stringify(b.v.get(k)));
    console.log(JSON.stringify({ projects: n, qaReports: await real.count("qa_reports"), rounds, perRowMs: +a.ms.toFixed(2), perRowQueries: a.queries, batchedMs: +b.ms.toFixed(2), batchedQueries: b.queries, speedup: +(a.ms / b.ms).toFixed(1), sameResult: same }));
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
