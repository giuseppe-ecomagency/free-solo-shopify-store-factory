import { beforeEach, describe, expect, it } from "vitest";
import { TENANT, repo, useMemoryRepo as freshRepo } from "@/lib/db";
import type { Repo } from "@/lib/db";
import { deliveryPaths } from "@/lib/qa/delivery";
import { byProgress, deliveryPath, needsOperator, pathAttention, pathInput, pathSummary } from "@/lib/qa/path";
import { readinessFor, readinessMap, visualReviewsFor } from "@/lib/qa/review";
import { STAGE_NEXT, seedStage, stageReport, type Stage } from "../fixtures/delivery-stages";

const STAGES: Stage[] = [0, 1, 2, 3, 4, 5, 6, 7];
const projects = () => repo().list("projects", { where: { tenant_id: TENANT() }, order: "id asc" });
const g = globalThis as unknown as { __fsRepo?: Repo };
/** Count the queries sent to the repository while `f` runs. */
async function queries<T>(f: () => Promise<T>) {
  const real = g.__fsRepo!;
  let n = 0;
  g.__fsRepo = new Proxy(real, { get: (t, k) => (typeof t[k as keyof Repo] === "function" ? (...a: unknown[]) => (n++, (t[k as keyof Repo] as (...x: unknown[]) => unknown).apply(t, a)) : t[k as keyof Repo]) });
  try {
    return { value: await f(), n };
  } finally {
    g.__fsRepo = real;
  }
}

beforeEach(() => freshRepo());

describe("repo.latestPer (SQLite)", () => {
  it("returns the newest row of every group, honours the filter, never two rows for a group", async () => {
    const r = repo();
    const row = (id: string, pid: string, at: string, tenant = TENANT()) => ({ id, tenant_id: tenant, project_id: pid, spec_version: 1, score: 1, passed: 1, data: { id }, created_at: at });
    await r.insert("qa_reports", row("a1", "A", "2026-12-01T10:00:00.000Z"));
    await r.insert("qa_reports", row("a2", "A", "2026-12-03T10:00:00.000Z"));
    await r.insert("qa_reports", row("a3", "A", "2026-12-02T10:00:00.000Z"));
    await r.insert("qa_reports", row("b1", "B", "2026-12-05T10:00:00.000Z"));
    await r.insert("qa_reports", row("b2", "B", "2026-12-05T10:00:00.000Z")); // same instant: still one row for B
    await r.insert("qa_reports", row("c1", "C", "2026-12-09T10:00:00.000Z", "altro-tenant"));
    const all = await r.latestPer("qa_reports", "project_id", { tenant_id: TENANT() });
    expect(all.map((x) => x.project_id).sort()).toEqual(["A", "B"]);
    expect(all.find((x) => x.project_id === "A")).toMatchObject({ id: "a2", data: { id: "a2" } }); // JSON column decoded
    expect((await r.latestPer("qa_reports", "project_id", { tenant_id: TENANT(), project_id: ["A"] })).map((x) => x.id)).toEqual(["a2"]);
    expect(await r.latestPer("qa_reports", "project_id", { tenant_id: "nessuno" })).toEqual([]);
    expect((await r.latestPer("qa_reports", "project_id", { tenant_id: TENANT() }, "id")).find((x) => x.project_id === "A")?.id).toBe("a3");
  });
});

describe("deliveryPaths: the path of many projects with a fixed number of queries", () => {
  it("empty list ⇒ empty map, no query", async () => {
    const { value, n } = await queries(() => deliveryPaths([]));
    expect(value.size).toBe(0);
    expect(n).toBe(0);
  });

  it("one project per stage ⇒ N/7 and the expected next step", async () => {
    for (const st of STAGES) await seedStage(`p${st}`, st);
    const paths = await deliveryPaths(await projects());
    for (const st of STAGES) {
      const path = paths.get(`p${st}`)!;
      expect(path.done, `stage ${st}`).toBe(st);
      expect(pathSummary(path, st === 0 ? "error" : "ready").label, `stage ${st}`).toBe(STAGE_NEXT[st]);
    }
    expect(pathSummary(paths.get("p3")!).count).toBe("3/7");
    expect(paths.get("p7")!.next).toBeNull();
  });

  it("project without enough data ⇒ 0/7 and the first step", async () => {
    await seedStage("vuoto", 0);
    const path = (await deliveryPaths(await projects())).get("vuoto")!;
    expect(pathSummary(path, "error")).toEqual({ count: "0/7", label: "Primo passo: genera l’anteprima", attention: "operator" });
    expect(path.next).toMatchObject({ key: "generate", href: "#link" });
  });

  it("same result as the project page (one project at a time)", async () => {
    for (const st of STAGES) await seedStage(`p${st}`, st);
    const rows = await projects();
    const paths = await deliveryPaths(rows);
    for (const p of rows) {
      const pid = String(p.id);
      const [ready, preview, sales] = await Promise.all([
        readinessFor(pid, undefined, Number(p.spec_version) || undefined),
        repo().get("previews", { project_id: pid, revoked: 0, tenant_id: TENANT() }),
        repo().list("sales_assets", { where: { project_id: pid, tenant_id: TENANT() }, order: "created_at desc", limit: 1 }),
      ]);
      const single = deliveryPath(pathInput({ specVersion: Number(p.spec_version), hasLink: !!preview, readiness: ready, sales: sales[0]?.data as never, projectData: p.data }));
      expect(paths.get(pid), pid).toEqual(single);
    }
  });

  it("uses only the LATEST report: a newer QA of a new version reopens the QA step", async () => {
    await seedStage("p", 5, { version: 2 });
    await repo().update("projects", { id: "p" }, { spec_version: 3 });
    expect((await deliveryPaths(await projects())).get("p")!.next).toMatchObject({ key: "qa" }); // report and review are for v2
    await repo().insert("qa_reports", { id: "qa-p-3", tenant_id: TENANT(), project_id: "p", spec_version: 3, score: 95, passed: 1, data: stageReport(3), created_at: new Date().toISOString() });
    expect((await deliveryPaths(await projects())).get("p")!.next).toMatchObject({ key: "review" });
  });

  it("revoked link and other tenants are ignored", async () => {
    await seedStage("p", 2);
    await repo().update("previews", { project_id: "p" }, { revoked: 1 });
    expect((await deliveryPaths(await projects())).get("p")!.next).toMatchObject({ key: "link" });
  });

  it("previews passed by the caller are used instead of a query", async () => {
    await seedStage("p", 2);
    const rows = await projects();
    const previews = await repo().list("previews", { where: { tenant_id: TENANT(), revoked: 0 } });
    const a = await queries(() => deliveryPaths(rows));
    const b = await queries(() => deliveryPaths(rows, { previews }));
    expect(b.n).toBe(a.n - 1);
    expect(b.value).toEqual(a.value);
  });

  it("query count does not grow with the number of projects (8, 40, 160: below and above the IN limit)", async () => {
    const counts: number[] = [];
    let seeded = 0;
    for (const n of [8, 40, 160]) {
      for (; seeded < n; seeded++) await seedStage(`p${seeded}`, STAGES[seeded % 8]);
      const { value, n: q } = await queries(async () => deliveryPaths(await projects()));
      expect(value.size).toBe(n);
      expect([...value.values()].filter((p) => !p.next).length).toBe(n / 8); // stage 7 only
      counts.push(q);
    }
    expect(new Set(counts).size).toBe(1);
    expect(counts[0]).toBeLessThanOrEqual(6); // projects + QA + reviews + thresholds + sales + previews
  });

  it("readinessMap and visualReviewsFor are batched too", async () => {
    for (const st of STAGES) await seedStage(`p${st}`, st);
    const ids = STAGES.map((st) => `p${st}`);
    const { value, n } = await queries(() => readinessMap(ids));
    expect(n).toBeLessThanOrEqual(4);
    expect(ids.filter((pid) => value.get(pid)!.ready)).toEqual(["p5", "p6", "p7"]);
    for (const pid of ids) expect(value.get(pid), pid).toEqual(await readinessFor(pid, undefined, Number((await repo().get("projects", { id: pid }))!.spec_version) || undefined));
    const reviews = await visualReviewsFor([...ids, "inesistente"]);
    expect(reviews.get("p4")).toBeNull();
    expect(reviews.get("p5")?.decision).toBe("approved");
    expect(reviews.get("inesistente")).toBeNull();
  });
});

describe("list helpers (pure)", () => {
  const at = async (st: Stage, status?: string) => {
    freshRepo();
    await seedStage("p", st, { status });
    return { path: (await deliveryPaths(await projects())).get("p")!, status: status ?? (st === 0 ? "error" : "ready") };
  };

  it("\"Da fare adesso\" keeps the rows whose next step is an operator action", async () => {
    const rows = [];
    for (const st of STAGES) rows.push({ st, ...(await at(st)) });
    expect(rows.filter(needsOperator).map((x) => x.st)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(pathAttention(rows[6].path, "ready")).toBe("waiting"); // client confirmation
    expect(pathAttention(rows[7].path, "ready")).toBe("done");
  });

  it("generation still running ⇒ waiting, not an operator task", async () => {
    for (const status of ["created", "queued", "generating"]) {
      const row = await at(0, status);
      expect(needsOperator(row), status).toBe(false);
      expect(pathSummary(row.path, status).label).toBe("Generazione in corso");
    }
    expect(needsOperator(await at(0, "error"))).toBe(true);
  });

  it("sort by progress in both directions, stable for equal progress", async () => {
    const rows = [];
    for (const [i, st] of ([4, 7, 0, 4, 2] as Stage[]).entries()) rows.push({ i, ...(await at(st)) });
    expect(byProgress(rows).map((x) => x.i)).toEqual([2, 4, 0, 3, 1]);
    expect(byProgress(rows, "desc").map((x) => x.i)).toEqual([1, 0, 3, 4, 2]);
    expect(rows.map((x) => x.i)).toEqual([0, 1, 2, 3, 4]); // input untouched
  });
});
