/**
 * Mass Production Engine — persistent queue on the main database (no extra infrastructure).
 * Idempotency keys, deduplication, priorities, retries with exponential backoff, per-job timeout,
 * concurrency limit, per-host rate limit, daily generation cap and AI budget, pause/resume per batch,
 * selective regeneration. The worker is a function called by /api/worker (Vercel schedule / GitHub
 * Actions cron) or by `npm run worker` locally.
 */
import { browserAvailable } from "../runtime";
import { createHash } from "node:crypto";
import { TENANT, audit, id, nowIso, repo, type Repo } from "../db";
import { createProject, generate, type Mode } from "../pipeline";
import { SourceInput } from "../input/types";
import { dailyBudget, estimateCost, isZeroCost, selectProvider, spentToday } from "../ai/router";

export type JobType = "generate" | "qa" | "sales";

export interface EnqueueOpts {
  priority?: number; // 1 = highest
  batchId?: string;
  maxAttempts?: number;
  runAfter?: Date;
  idempotencyKey?: string;
}

export function sourceKey(input: { url?: string; name?: string; manual?: { name?: string } }) {
  const raw = (input.url ? input.url.toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/[/?#].*$/, "").replace(/\/$/, "") : (input.manual?.name || input.name || "").toLowerCase().trim()).replace(/\s+/g, " ");
  return createHash("sha256").update(raw).digest("hex").slice(0, 24);
}

export async function enqueue(type: JobType, payload: Record<string, unknown>, opts: EnqueueOpts = {}) {
  const key = opts.idempotencyKey ?? `${type}:${createHash("sha256").update(JSON.stringify(payload)).digest("hex").slice(0, 32)}`;
  const row = {
    id: id(), tenant_id: TENANT(), batch_id: opts.batchId ?? null, type, status: "queued", priority: opts.priority ?? 5, idempotency_key: key,
    payload, attempts: 0, max_attempts: opts.maxAttempts ?? 3, run_after: (opts.runAfter ?? new Date()).toISOString(), project_id: (payload.projectId as string) ?? null,
    created_at: nowIso(), updated_at: nowIso(),
  };
  return repo().enqueueJob(row);
}

/** Batch import: dedups by normalized source (URL domain or name) within the tenant; same source → same job. */
export async function createBatch(name: string, inputs: unknown[], opts: { mode?: Mode; priority?: number } = {}) {
  const r = repo();
  const batchId = id();
  await r.insert("batches", { id: batchId, tenant_id: TENANT(), name: name.slice(0, 120), status: "active", total: 0, data: { mode: opts.mode ?? "express", priority: opts.priority ?? 5 }, created_at: nowIso() });
  let created = 0, duplicates = 0;
  const invalid: { index: number; error: string }[] = [];
  for (const [i, raw] of inputs.entries()) {
    const parsed = SourceInput.safeParse(raw);
    if (!parsed.success) {
      invalid.push({ index: i, error: parsed.error.issues[0]?.message ?? "input non valido" });
      continue;
    }
    const key = `generate:${sourceKey(parsed.data)}`;
    const res = await enqueue("generate", { input: parsed.data, mode: opts.mode ?? "express" }, { batchId, priority: opts.priority, idempotencyKey: key });
    if (res.created) created++;
    else duplicates++;
  }
  await r.update("batches", { id: batchId }, { total: created });
  await audit("batch.create", batchId, { created, duplicates, invalid: invalid.length });
  return { batchId, created, duplicates, invalid };
}

export async function setBatchStatus(batchId: string, status: "active" | "paused" | "cancelled") {
  const r = repo();
  await r.update("batches", { id: batchId, tenant_id: TENANT() }, { status });
  if (status === "cancelled") await r.update("jobs", { batch_id: batchId, status: "queued", tenant_id: TENANT() }, { status: "cancelled", updated_at: nowIso() });
  await audit(`batch.${status}`, batchId, "");
}

/** Selective regeneration: new jobs with a fresh idempotency key. */
/** Change the priority of a batch: applies to its jobs still waiting in the queue. */
export async function setBatchPriority(batchId: string, priority: number) {
  const pr = Math.max(1, Math.min(9, Math.round(priority)));
  const r = repo();
  const b = await r.get("batches", { id: batchId, tenant_id: TENANT() });
  if (!b) throw new Error("Batch non trovato");
  const n = await r.update("jobs", { batch_id: batchId, tenant_id: TENANT(), status: "queued" }, { priority: pr });
  await r.update("batches", { id: batchId }, { data: { ...(b.data as object), priority: pr } });
  await audit("batch.priority", batchId, { priority: pr, jobs: n });
  return n;
}

export async function regenerate(projectIds: string[], mode: Mode = "express", archetype?: string) {
  const stamp = Date.now();
  const out = [];
  for (const pid of projectIds) out.push(await enqueue("generate", { projectId: pid, mode, archetype }, { priority: 3, idempotencyKey: `regen:${pid}:${stamp}` }));
  await audit("project.regenerate", projectIds.join(",").slice(0, 500), { mode });
  return out.length;
}

export async function retryFailed(batchId?: string) {
  const where = batchId ? { tenant_id: TENANT(), status: "failed", batch_id: batchId } : { tenant_id: TENANT(), status: "failed" };
  return repo().update("jobs", where, { status: "queued", attempts: 0, last_error: null, run_after: nowIso(), updated_at: nowIso() });
}

/* ---------------------------------------------------------------- limits */

const hostLast = new Map<string, number>();
export async function hostRateLimit(url: string | undefined, minIntervalMs = 2500) {
  if (!url) return;
  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {
    return;
  }
  const last = hostLast.get(host) ?? 0;
  const wait = last + minIntervalMs - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  hostLast.set(host, Date.now());
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const s = await repo().get("settings", { tenant_id: TENANT(), key });
  return s ? ((s.value as { v: T }).v ?? fallback) : fallback;
}
export async function setSetting(key: string, v: unknown) {
  await repo().upsert("settings", { tenant_id: TENANT(), key, value: { v } }, ["tenant_id", "key"]);
  await audit("settings.update", key, JSON.stringify(v).slice(0, 200));
}

/**
 * Generations completed today (UTC day). One COUNT query: the previous version loaded every completed
 * job (payload and result included) at each worker round, so a batch slowed down as it grew.
 */
export async function generationsToday(r: Repo = repo()) {
  const day = new Date().toISOString().slice(0, 10);
  return r.count("jobs", { tenant_id: TENANT(), type: "generate", status: "done" }, { column: "updated_at", from: `${day}T00:00:00.000Z` });
}

/** Cost/time estimate before launching a batch (shown in the dashboard). */
export async function estimateBatch(n: number, mode: Mode) {
  const sel = await selectProvider("copy", { estIn: 1500, estOut: 400 });
  const perAi = mode === "advanced" ? (isZeroCost(sel.provider) ? 0 : estimateCost(sel.provider, 1500, 400)) : 0;
  return {
    jobs: n,
    provider: mode === "advanced" ? sel.provider.id : "deterministic",
    aiCostEur: Math.round(perAi * n * 10000) / 10000,
    budgetEur: await dailyBudget(),
    spentTodayEur: await spentToday(),
    estSecondsPerJob: mode === "advanced" ? 20 : 6,
    estMinutesTotal: Math.ceil((n * (mode === "advanced" ? 20 : 6)) / 60 / Math.max(1, await getSetting("worker_concurrency", 2))),
    note: "Stime da verificare con i benchmark (TEST_REPORT.md). Costo AI 0 € finché non è autorizzato un budget.",
  };
}

/* ---------------------------------------------------------------- worker */

async function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  let t: NodeJS.Timeout;
  return Promise.race([p, new Promise<T>((_, rej) => (t = setTimeout(() => rej(new Error(`timeout ${label} dopo ${ms} ms`)), ms)))]).finally(() => clearTimeout(t));
}

export type Handler = (job: Record<string, unknown>) => Promise<unknown>;

const handlers: Record<string, Handler> = {
  async generate(job) {
    const p = job.payload as { input?: unknown; projectId?: string; mode?: Mode; archetype?: string };
    let pid = p.projectId;
    if (!pid) {
      const input = SourceInput.parse(p.input);
      await hostRateLimit(input.url);
      pid = await createProject(input, { mode: p.mode, leadRef: (input.radarRef as string | undefined) ?? `src:${sourceKey(input)}` });
    }
    const res = await generate(pid, p.mode ?? "express", { archetype: p.archetype });
    await repo().update("jobs", { id: job.id }, { project_id: pid });
    // chain QA and sales assets (idempotent per spec version)
    await enqueue("qa", { projectId: pid, specVersion: res.specVersion }, { priority: Math.min(9, Number(job.priority ?? 5) + 1), idempotencyKey: `qa:${pid}:${res.specVersion}`, batchId: job.batch_id as string | undefined });
    return res;
  },
  async qa(job) {
    const { runQa } = await import("../qa/engine");
    const p = job.payload as { projectId: string; specVersion?: number };
    const report = await runQa(p.projectId, { screenshots: process.env.QA_SCREENSHOTS !== "0" });
    if (report.passed) await enqueue("sales", { projectId: p.projectId, specVersion: report.specVersion }, { priority: Math.min(9, Number(job.priority ?? 6) + 1), idempotencyKey: `sales:${p.projectId}:${report.specVersion}`, batchId: job.batch_id as string | undefined });
    else if (report.autoRegenerate && Number(job.attempts) <= 1) await regenerate([p.projectId], "express", report.suggestedArchetype);
    return { score: report.score, passed: report.passed };
  },
  async sales(job) {
    const { buildSalesAssets } = await import("../sales/engine");
    const p = job.payload as { projectId: string };
    const a = await buildSalesAssets(p.projectId);
    return { id: a.id };
  },
};

export function registerHandler(type: string, h: Handler) {
  handlers[type] = h;
}

export interface WorkerResult {
  claimed: number;
  done: number;
  failed: number;
  retried: number;
  skipped: string[];
}

export async function processQueue(opts: { maxJobs?: number; concurrency?: number; timeoutMs?: number } = {}): Promise<WorkerResult> {
  const r = repo();
  const out: WorkerResult = { claimed: 0, done: 0, failed: 0, retried: 0, skipped: [] };
  if (await getSetting("queue_paused", false)) {
    out.skipped.push("coda in pausa globale");
    return out;
  }
  const cap = await getSetting("max_generations_per_day", 200);
  const concurrency = Math.max(1, Math.min(8, opts.concurrency ?? (await getSetting("worker_concurrency", 2))));
  const maxJobs = opts.maxJobs ?? 10;
  const timeoutMs = opts.timeoutMs ?? 120_000;
  let processed = 0;
  while (processed < maxJobs) {
    const remainingToday = cap - (await generationsToday(r));
    const jobs = await r.claimJobs(Math.min(concurrency, maxJobs - processed), 300, TENANT(), browserAvailable() ? undefined : ["generate", "sales"]);
    if (!jobs.length) break;
    out.claimed += jobs.length;
    await Promise.all(
      jobs.map(async (job) => {
        if (job.type === "generate" && remainingToday <= 0) {
          await r.update("jobs", { id: job.id }, { status: "queued", attempts: Number(job.attempts) - 1, run_after: new Date(Date.now() + 3600_000).toISOString(), locked_until: null, last_error: "limite giornaliero di generazioni raggiunto", updated_at: nowIso() });
          out.skipped.push(`${job.id}: limite giornaliero`);
          return;
        }
        try {
          const h = handlers[job.type as string];
          if (!h) throw new Error(`tipo job sconosciuto: ${job.type}`);
          const result = await withTimeout(h(job), timeoutMs, String(job.type));
          await r.update("jobs", { id: job.id }, { status: "done", result: result as object, locked_until: null, last_error: null, updated_at: nowIso() });
          out.done++;
        } catch (e) {
          const msg = (e as Error).message.slice(0, 500);
          const attempts = Number(job.attempts);
          if (attempts < Number(job.max_attempts)) {
            const backoff = Math.min(3600, 15 * 2 ** attempts) * 1000;
            await r.update("jobs", { id: job.id }, { status: "queued", last_error: msg, locked_until: null, run_after: new Date(Date.now() + backoff).toISOString(), updated_at: nowIso() });
            out.retried++;
          } else {
            await r.update("jobs", { id: job.id }, { status: "failed", last_error: msg, locked_until: null, updated_at: nowIso() });
            out.failed++;
          }
        }
      }),
    );
    processed += jobs.length;
    if (out.skipped.length) break;
  }
  return out;
}

export async function queueStats() {
  const r = repo();
  const statuses = ["queued", "running", "done", "failed", "cancelled"];
  const counts: Record<string, number> = {};
  for (const s of statuses) counts[s] = await r.count("jobs", { tenant_id: TENANT(), status: s });
  return counts;
}
