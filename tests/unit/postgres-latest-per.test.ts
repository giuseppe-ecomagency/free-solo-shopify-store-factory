/**
 * PostgresRepo.latestPer without a database: the Neon client is replaced by a recorder, so the test checks the
 * statement sent to Postgres (text and parameters) and the handling of the rows it returns.
 * It does NOT prove that Postgres accepts the statement: that is in tests/integration/postgres-repo.test.ts (needs TEST_DATABASE_URL).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const sent: { text: string; params: unknown[] }[] = [];
let answer: Record<string, unknown>[] = [];
vi.mock("@neondatabase/serverless", () => ({ neon: () => ({ query: async (text: string, params: unknown[]) => (sent.push({ text, params }), answer) }) }));

const g = globalThis as unknown as { __fsRepo?: unknown };
const before = process.env.DATABASE_URL;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let r: any;
beforeAll(async () => {
  process.env.DATABASE_URL = "postgres://db.invalid/finto"; // never contacted: the client is mocked
  delete g.__fsRepo;
  r = (await import("@/lib/db")).repo();
});
afterAll(() => {
  if (before === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = before;
  delete g.__fsRepo;
});

describe("PostgresRepo.latestPer (statement only)", () => {
  it("filter applied inside and outside with the SAME numbered parameters, passed once", async () => {
    expect(r.driver).toBe("postgres");
    answer = [];
    await r.latestPer("qa_reports", "project_id", { tenant_id: "t1", project_id: ["a", "b"] });
    const { text, params } = sent.at(-1)!;
    expect(text).toBe(
      "SELECT t.* FROM qa_reports t JOIN (SELECT project_id AS g_, max(created_at) AS m_ FROM qa_reports WHERE tenant_id = $1 AND project_id = ANY($2) GROUP BY project_id) x ON t.project_id = x.g_ AND t.created_at = x.m_ WHERE tenant_id = $1 AND project_id = ANY($2)",
    );
    expect(params).toEqual(["t1", ["a", "b"]]);
  });

  it("no filter ⇒ no WHERE; custom ordering column; identifiers validated", async () => {
    await r.latestPer("sales_assets", "project_id", undefined, "spec_version");
    expect(sent.at(-1)).toEqual({ text: "SELECT t.* FROM sales_assets t JOIN (SELECT project_id AS g_, max(spec_version) AS m_ FROM sales_assets GROUP BY project_id) x ON t.project_id = x.g_ AND t.spec_version = x.m_", params: [] });
    await expect(r.latestPer("qa_reports", "project_id; DROP TABLE x")).rejects.toThrow(/identificatore non valido/);
  });

  it("one row per group even when two rows share the maximum; JSON text decoded", async () => {
    answer = [
      { id: "1", project_id: "a", data: '{"n":1}' },
      { id: "2", project_id: "a", data: '{"n":2}' },
      { id: "3", project_id: "b", data: { n: 3 } },
    ];
    expect(await r.latestPer("qa_reports", "project_id", { tenant_id: "t1" })).toEqual([{ id: "1", project_id: "a", data: { n: 1 } }, { id: "3", project_id: "b", data: { n: 3 } }]);
  });
});
