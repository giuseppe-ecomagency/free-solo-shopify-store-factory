/**
 * Repository with interchangeable drivers:
 *  - SQLite (node:sqlite) — default for local dev, tests and single-VM deploys.
 *  - Postgres over HTTP (Neon serverless driver) — cloud (Vercel/Netlify), enabled by DATABASE_URL. Preferred.
 *  - Supabase — legacy, used only when SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are set and DATABASE_URL is not.
 * Every query is scoped by tenant_id (tenant isolation).
 */
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";
import { JSON_COLS, SQLITE_DDL, type Row } from "./schema";

export interface ListOpts {
  where?: Row;
  order?: string; // "created_at desc"
  limit?: number;
}

export interface Since {
  column: string;
  from: string;
}

export interface Repo {
  driver: "sqlite" | "supabase" | "postgres";
  insert(table: string, row: Row): Promise<Row>;
  upsert(table: string, row: Row, conflict: string[]): Promise<Row>;
  update(table: string, where: Row, patch: Row): Promise<number>;
  get(table: string, where: Row): Promise<Row | undefined>;
  list(table: string, opts?: ListOpts): Promise<Row[]>;
  /** Rows matching `where`; `since` adds `column >= from` (ISO timestamps compare as text). */
  count(table: string, where?: Row, since?: Since): Promise<number>;
  /** One row per value of `group`: the one with the highest `by` (lists: latest report of every project in one query). */
  latestPer(table: string, group: string, where?: Row, by?: string): Promise<Row[]>;
  remove(table: string, where: Row): Promise<number>;
  /** Atomically claim up to n ready jobs (status queued, run_after<=now) and lock them. */
  claimJobs(n: number, lockSeconds: number, tenant: string, types?: string[]): Promise<Row[]>;
  /** Insert job unless idempotency_key exists; returns existing row in that case. */
  enqueueJob(row: Row): Promise<{ row: Row; created: boolean }>;
  sumLedger(tenant: string, day: string): Promise<number>;
}

export const id = () => randomUUID();
export const nowIso = () => new Date().toISOString();

function encode(table: string, row: Row): Row {
  const out: Row = {};
  for (const [k, v] of Object.entries(row)) {
    if (v === undefined) continue;
    out[k] = JSON_COLS[table]?.includes(k) && v !== null ? JSON.stringify(v) : typeof v === "boolean" ? (v ? 1 : 0) : v;
  }
  return out;
}
function decode(table: string, row: Row | undefined): Row | undefined {
  if (!row) return row;
  const out: Row = { ...row };
  for (const k of JSON_COLS[table] ?? []) if (typeof out[k] === "string") out[k] = JSON.parse(out[k] as string);
  return out;
}
/** Keep the first row of every group (rows already ordered, or ties of the same maximum). */
function firstPer(rows: Row[], group: string): Row[] {
  const seen = new Set<unknown>();
  return rows.filter((r) => !seen.has(r[group]) && !!seen.add(r[group]));
}
/** Same statement for SQLite and Postgres: the inner query reads only the two key columns, the join fetches the winners. */
function latestPerSql(table: string, group: string, by: string, whereSql: string) {
  const [t, g, b] = [ident(table), ident(group), ident(by)];
  return `SELECT t.* FROM ${t} t JOIN (SELECT ${g} AS g_, max(${b}) AS m_ FROM ${t}${whereSql} GROUP BY ${g}) x ON t.${g} = x.g_ AND t.${b} = x.m_${whereSql}`;
}
const IDENT = /^[a-z_][a-z0-9_]*$/;
function ident(s: string) {
  if (!IDENT.test(s)) throw new Error(`identificatore non valido: ${s}`);
  return s;
}

/* ------------------------------------------------------------------ SQLite */

class SqliteRepo implements Repo {
  driver = "sqlite" as const;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any;
  constructor(file: string) {
    const { DatabaseSync } = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite"); // not bundled by Turbopack
    if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;");
    // additive migrations for databases created by older versions (ignored when already applied)
    for (const col of ["sha256 TEXT", "src_sha256 TEXT", "size INTEGER", "width INTEGER", "height INTEGER"]) {
      try {
        this.db.exec(`ALTER TABLE assets ADD COLUMN ${col}`);
      } catch {
        /* column exists */
      }
    }
    this.db.exec(SQLITE_DDL);
  }
  private whereSql(where: Row = {}) {
    const keys = Object.keys(where);
    if (!keys.length) return { sql: "", vals: [] as unknown[] };
    const parts: string[] = [];
    const vals: unknown[] = [];
    for (const k of keys) {
      const v = where[k];
      if (v === null) parts.push(`${ident(k)} IS NULL`);
      else if (Array.isArray(v)) {
        parts.push(`${ident(k)} IN (${v.map(() => "?").join(",")})`);
        vals.push(...v);
      } else {
        parts.push(`${ident(k)} = ?`);
        vals.push(typeof v === "boolean" ? (v ? 1 : 0) : v);
      }
    }
    return { sql: ` WHERE ${parts.join(" AND ")}`, vals };
  }
  async insert(table: string, row: Row) {
    const r = encode(table, row);
    const keys = Object.keys(r).map(ident);
    this.db.prepare(`INSERT INTO ${ident(table)} (${keys.join(",")}) VALUES (${keys.map(() => "?").join(",")})`).run(...Object.values(r));
    return row;
  }
  async upsert(table: string, row: Row, conflict: string[]) {
    const r = encode(table, row);
    const keys = Object.keys(r).map(ident);
    const upd = keys.filter((k) => !conflict.includes(k)).map((k) => `${k}=excluded.${k}`).join(",");
    this.db.prepare(`INSERT INTO ${ident(table)} (${keys.join(",")}) VALUES (${keys.map(() => "?").join(",")}) ON CONFLICT(${conflict.map(ident).join(",")}) DO UPDATE SET ${upd}`).run(...Object.values(r));
    return row;
  }
  async update(table: string, where: Row, patch: Row) {
    const p = encode(table, patch);
    const w = this.whereSql(where);
    const set = Object.keys(p).map((k) => `${ident(k)}=?`).join(",");
    const res = this.db.prepare(`UPDATE ${ident(table)} SET ${set}${w.sql}`).run(...Object.values(p), ...w.vals);
    return Number(res.changes);
  }
  async get(table: string, where: Row) {
    const w = this.whereSql(where);
    return decode(table, this.db.prepare(`SELECT * FROM ${ident(table)}${w.sql} LIMIT 1`).get(...w.vals));
  }
  async list(table: string, opts: ListOpts = {}) {
    const w = this.whereSql(opts.where);
    let sql = `SELECT * FROM ${ident(table)}${w.sql}`;
    if (opts.order) {
      const [col, dir] = opts.order.split(" ");
      sql += ` ORDER BY ${ident(col)} ${dir?.toLowerCase() === "desc" ? "DESC" : "ASC"}`;
    }
    if (opts.limit) sql += ` LIMIT ${Math.max(1, Math.min(5000, Math.floor(opts.limit)))}`;
    return this.db.prepare(sql).all(...w.vals).map((r: Row) => decode(table, r)!);
  }
  async count(table: string, where?: Row, since?: Since) {
    const w = this.whereSql(where);
    const more = since ? `${w.sql ? " AND" : " WHERE"} ${ident(since.column)} >= ?` : "";
    return Number(this.db.prepare(`SELECT count(*) n FROM ${ident(table)}${w.sql}${more}`).get(...w.vals, ...(since ? [since.from] : [])).n);
  }
  async latestPer(table: string, group: string, where?: Row, by = "created_at") {
    const w = this.whereSql(where);
    // positional placeholders: the filter appears twice (inner and outer query)
    return firstPer(this.db.prepare(latestPerSql(table, group, by, w.sql)).all(...w.vals, ...w.vals), group).map((r: Row) => decode(table, r)!);
  }
  async remove(table: string, where: Row) {
    const w = this.whereSql(where);
    if (!w.sql) throw new Error("remove senza filtro non ammesso");
    return Number(this.db.prepare(`DELETE FROM ${ident(table)}${w.sql}`).run(...w.vals).changes);
  }
  async claimJobs(n: number, lockSeconds: number, tenant: string, types?: string[]) {
    const now = nowIso();
    const until = new Date(Date.now() + lockSeconds * 1000).toISOString();
    this.db.exec("BEGIN IMMEDIATE");
    try {
      // recover expired locks
      this.db.prepare("UPDATE jobs SET status='queued', locked_until=NULL WHERE status='running' AND locked_until < ? AND tenant_id=?").run(now, tenant);
      const rows = this.db.prepare(
        `SELECT j.* FROM jobs j LEFT JOIN batches b ON b.id=j.batch_id WHERE j.tenant_id=? AND j.status='queued' AND j.run_after<=? AND (b.status IS NULL OR b.status='active')${types?.length ? ` AND j.type IN (${types.map(() => "?").join(",")})` : ""} ORDER BY j.priority ASC, j.created_at ASC LIMIT ?`,
      ).all(tenant, now, ...(types ?? []), n);
      for (const r of rows) this.db.prepare("UPDATE jobs SET status='running', locked_until=?, attempts=attempts+1, updated_at=? WHERE id=?").run(until, now, r.id);
      this.db.exec("COMMIT");
      return rows.map((r: Row) => decode("jobs", { ...r, attempts: Number(r.attempts) + 1, status: "running" })!);
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
  async enqueueJob(row: Row) {
    const existing = await this.get("jobs", { tenant_id: row.tenant_id, idempotency_key: row.idempotency_key });
    if (existing) return { row: existing, created: false };
    await this.insert("jobs", row);
    return { row, created: true };
  }
  async sumLedger(tenant: string, day: string) {
    return Number(this.db.prepare("SELECT coalesce(sum(cost_eur),0) s FROM ledger WHERE tenant_id=? AND day=?").get(tenant, day).s);
  }
}

/* ---------------------------------------------------------------- Supabase */

class SupabaseRepo implements Repo {
  driver = "supabase" as const;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sb: any;
  constructor(url: string, key: string) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createClient } = require("@supabase/supabase-js");
    this.sb = createClient(url, key, { auth: { persistSession: false } });
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private filter(q: any, where: Row = {}) {
    for (const [k, v] of Object.entries(where)) q = v === null ? q.is(ident(k), null) : Array.isArray(v) ? q.in(ident(k), v) : q.eq(ident(k), v);
    return q;
  }
  private ok<T>(res: { data: T; error: { message: string } | null }) {
    if (res.error) throw new Error(`Supabase: ${res.error.message}`);
    return res.data;
  }
  private enc(row: Row) {
    const o: Row = {};
    for (const [k, v] of Object.entries(row)) if (v !== undefined) o[k] = v;
    return o;
  }
  async insert(table: string, row: Row) {
    this.ok(await this.sb.from(ident(table)).insert(this.enc(row)));
    return row;
  }
  async upsert(table: string, row: Row, conflict: string[]) {
    this.ok(await this.sb.from(ident(table)).upsert(this.enc(row), { onConflict: conflict.join(",") }));
    return row;
  }
  async update(table: string, where: Row, patch: Row) {
    const data = this.ok(await this.filter(this.sb.from(ident(table)).update(this.enc(patch)), where).select("*")) as Row[];
    return data?.length ?? 0;
  }
  async get(table: string, where: Row) {
    const data = this.ok(await this.filter(this.sb.from(ident(table)).select("*"), where).limit(1)) as Row[];
    return data?.[0];
  }
  async list(table: string, opts: ListOpts = {}) {
    let q = this.filter(this.sb.from(ident(table)).select("*"), opts.where);
    if (opts.order) {
      const [col, dir] = opts.order.split(" ");
      q = q.order(ident(col), { ascending: dir?.toLowerCase() !== "desc" });
    }
    if (opts.limit) q = q.limit(opts.limit);
    return (this.ok(await q) as Row[]) ?? [];
  }
  async count(table: string, where?: Row, since?: Since) {
    let q = this.filter(this.sb.from(ident(table)).select("*", { count: "exact", head: true }), where);
    if (since) q = q.gte(ident(since.column), since.from);
    const res = await q;
    if (res.error) throw new Error(res.error.message);
    return res.count ?? 0;
  }
  async latestPer(table: string, group: string, where?: Row, by = "created_at") {
    // PostgREST has no GROUP BY: newest first, first row of every group kept here (bounded by the API row cap)
    return firstPer(await this.list(table, { where, order: `${ident(by)} desc` }), ident(group));
  }
  async remove(table: string, where: Row) {
    if (!Object.keys(where).length) throw new Error("remove senza filtro non ammesso");
    const data = this.ok(await this.filter(this.sb.from(ident(table)).delete(), where).select("*")) as Row[];
    return data?.length ?? 0;
  }
  async claimJobs(n: number, lockSeconds: number, tenant: string, types?: string[]) {
    return (this.ok(await this.sb.rpc("claim_jobs", { p_tenant: tenant, p_limit: n, p_lock_seconds: lockSeconds, p_types: types?.length ? types : null })) as Row[]) ?? [];
  }
  async enqueueJob(row: Row) {
    const res = await this.sb.from("jobs").insert(this.enc(row));
    if (res.error) {
      if (/duplicate|unique/i.test(res.error.message)) return { row: (await this.get("jobs", { tenant_id: row.tenant_id, idempotency_key: row.idempotency_key }))!, created: false };
      throw new Error(res.error.message);
    }
    return { row, created: true };
  }
  async sumLedger(tenant: string, day: string) {
    const rows = await this.list("ledger", { where: { tenant_id: tenant, day } });
    return rows.reduce((a, r) => a + Number(r.cost_eur), 0);
  }
}

/* ------------------------------------------------- Postgres (Neon over HTTP) */

class PostgresRepo implements Repo {
  driver = "postgres" as const;
  private sql: ReturnType<typeof neon>;
  constructor(url: string) {
    this.sql = neon(url);
  }
  private async q(text: string, params: unknown[] = []): Promise<Row[]> {
    return (await this.sql.query(text, params)) as Row[];
  }
  private whereSql(where: Row = {}, start = 1) {
    const parts: string[] = [];
    const vals: unknown[] = [];
    for (const [k, v] of Object.entries(where)) {
      if (v === undefined) continue;
      if (v === null) parts.push(`${ident(k)} IS NULL`);
      else if (Array.isArray(v)) {
        vals.push(v.map((x) => (typeof x === "boolean" ? (x ? 1 : 0) : x)));
        parts.push(`${ident(k)} = ANY($${start + vals.length - 1})`);
      } else {
        vals.push(typeof v === "boolean" ? (v ? 1 : 0) : v);
        parts.push(`${ident(k)} = $${start + vals.length - 1}`);
      }
    }
    return { sql: parts.length ? ` WHERE ${parts.join(" AND ")}` : "", vals };
  }
  private norm(table: string, row: Row | undefined): Row | undefined {
    if (!row) return row;
    const out: Row = { ...row };
    for (const k of JSON_COLS[table] ?? []) {
      if (typeof out[k] !== "string") continue;
      try {
        out[k] = JSON.parse(out[k] as string);
      } catch {
        /* plain text */
      }
    }
    return out;
  }
  private values(r: Row) {
    return Object.keys(r).map((_, i) => `$${i + 1}`).join(",");
  }
  async insert(table: string, row: Row) {
    const r = encode(table, row);
    await this.q(`INSERT INTO ${ident(table)} (${Object.keys(r).map(ident).join(",")}) VALUES (${this.values(r)})`, Object.values(r));
    return row;
  }
  async upsert(table: string, row: Row, conflict: string[]) {
    const r = encode(table, row);
    const keys = Object.keys(r).map(ident);
    const upd = keys.filter((k) => !conflict.includes(k)).map((k) => `${k}=excluded.${k}`).join(",");
    await this.q(`INSERT INTO ${ident(table)} (${keys.join(",")}) VALUES (${this.values(r)}) ON CONFLICT(${conflict.map(ident).join(",")}) DO ${upd ? `UPDATE SET ${upd}` : "NOTHING"}`, Object.values(r));
    return row;
  }
  async update(table: string, where: Row, patch: Row) {
    const p = encode(table, patch);
    const keys = Object.keys(p);
    if (!keys.length) return 0;
    const w = this.whereSql(where, keys.length + 1);
    const rows = await this.q(`UPDATE ${ident(table)} SET ${keys.map((k, i) => `${ident(k)}=$${i + 1}`).join(",")}${w.sql} RETURNING 1`, [...Object.values(p), ...w.vals]);
    return rows.length;
  }
  async get(table: string, where: Row) {
    const w = this.whereSql(where);
    return this.norm(table, (await this.q(`SELECT * FROM ${ident(table)}${w.sql} LIMIT 1`, w.vals))[0]);
  }
  async list(table: string, opts: ListOpts = {}) {
    const w = this.whereSql(opts.where);
    let sql = `SELECT * FROM ${ident(table)}${w.sql}`;
    if (opts.order) {
      const [col, dir] = opts.order.split(" ");
      sql += ` ORDER BY ${ident(col)} ${dir?.toLowerCase() === "desc" ? "DESC" : "ASC"}`;
    }
    if (opts.limit) sql += ` LIMIT ${Math.max(1, Math.min(5000, Math.floor(opts.limit)))}`;
    return (await this.q(sql, w.vals)).map((r) => this.norm(table, r)!);
  }
  async count(table: string, where?: Row, since?: Since) {
    const w = this.whereSql(where);
    const more = since ? `${w.sql ? " AND" : " WHERE"} ${ident(since.column)} >= $${w.vals.length + 1}` : "";
    return Number((await this.q(`SELECT count(*) AS n FROM ${ident(table)}${w.sql}${more}`, since ? [...w.vals, since.from] : w.vals))[0]?.n ?? 0);
  }
  async latestPer(table: string, group: string, where?: Row, by = "created_at") {
    const w = this.whereSql(where);
    // numbered placeholders: the filter appears twice but its values are passed once
    return firstPer(await this.q(latestPerSql(table, group, by, w.sql), w.vals), group).map((r) => this.norm(table, r)!);
  }
  async remove(table: string, where: Row) {
    const w = this.whereSql(where);
    if (!w.sql) throw new Error("remove senza filtro non ammesso");
    return (await this.q(`DELETE FROM ${ident(table)}${w.sql} RETURNING 1`, w.vals)).length;
  }
  async claimJobs(n: number, lockSeconds: number, tenant: string, types?: string[]) {
    const now = nowIso();
    const until = new Date(Date.now() + lockSeconds * 1000).toISOString();
    // recover expired locks, then claim atomically: SKIP LOCKED never gives one job to two workers
    await this.q("UPDATE jobs SET status='queued', locked_until=NULL WHERE status='running' AND locked_until < $1 AND tenant_id=$2", [now, tenant]);
    const rows = await this.q(
      `UPDATE jobs SET status='running', locked_until=$1, attempts=attempts+1, updated_at=$2 WHERE id IN (
         SELECT j.id FROM jobs j LEFT JOIN batches b ON b.id=j.batch_id
         WHERE j.tenant_id=$3 AND j.status='queued' AND j.run_after<=$2 AND (b.status IS NULL OR b.status='active')${types?.length ? " AND j.type = ANY($5)" : ""}
         ORDER BY j.priority ASC, j.created_at ASC LIMIT $4 FOR UPDATE OF j SKIP LOCKED) RETURNING *`,
      types?.length ? [until, now, tenant, n, types] : [until, now, tenant, n],
    );
    return rows.map((r) => this.norm("jobs", r)!).sort((a, b) => Number(a.priority) - Number(b.priority) || String(a.created_at).localeCompare(String(b.created_at)));
  }
  async enqueueJob(row: Row) {
    const r = encode("jobs", row);
    const ins = await this.q(`INSERT INTO jobs (${Object.keys(r).map(ident).join(",")}) VALUES (${this.values(r)}) ON CONFLICT (tenant_id, idempotency_key) DO NOTHING RETURNING id`, Object.values(r));
    if (ins.length) return { row, created: true };
    return { row: (await this.get("jobs", { tenant_id: row.tenant_id, idempotency_key: row.idempotency_key }))!, created: false };
  }
  async sumLedger(tenant: string, day: string) {
    return Number((await this.q("SELECT coalesce(sum(cost_eur),0) AS s FROM ledger WHERE tenant_id=$1 AND day=$2", [tenant, day]))[0]?.s ?? 0);
  }
}

/* ---------------------------------------------------------------- factory */

const g = globalThis as unknown as { __fsRepo?: Repo };

export function repo(): Repo {
  if (g.__fsRepo) return g.__fsRepo;
  if (process.env.DATABASE_URL) {
    g.__fsRepo = new PostgresRepo(process.env.DATABASE_URL);
  } else if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    g.__fsRepo = new SupabaseRepo(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  } else {
    if (process.env.VERCEL || process.env.NETLIFY) throw new Error("Su Vercel/Netlify serve DATABASE_URL (Postgres/Neon): il filesystem è in sola lettura");
    g.__fsRepo = new SqliteRepo(process.env.FACTORY_DB_PATH || path.join(process.cwd(), ".data", "factory.db"));
  }
  return g.__fsRepo;
}

/** For tests: fresh in-memory database. */
export function useMemoryRepo(): Repo {
  g.__fsRepo = new SqliteRepo(":memory:");
  return g.__fsRepo;
}

export const TENANT = () => process.env.FACTORY_TENANT || "default";

export async function audit(action: string, target: string | null, detail: string | Row = "", actor = "operator") {
  await repo().insert("audit_log", { id: id(), tenant_id: TENANT(), at: nowIso(), actor, action, target, detail: typeof detail === "string" ? detail.slice(0, 2000) : JSON.stringify(detail).slice(0, 2000) });
}
