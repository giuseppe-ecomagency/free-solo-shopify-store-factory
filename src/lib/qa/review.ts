/**
 * Human visual review + "ready to send" gate (I/O side).
 *
 * Storage (no DB migration): the current review and a short history live in the existing `settings`
 * table under key `visual_review:<projectId>`; every decision is also written to `audit_log`
 * (action "qa.visual-review"). A review is bound to one spec version: any newer version invalidates it.
 */
import { TENANT, audit, id, nowIso, repo } from "../db";
import type { Row } from "../db/schema";
import { latestSpec } from "../pipeline";
import { getSetting, setSetting } from "../queue/engine";
import { DEFAULT_THRESHOLDS, DIMENSIONS, REVIEW_CHECKS, normalizeThresholds, readiness, type DimensionId, type GateReport, type Readiness, type VisualReview } from "./dimensions";

const KEY = (projectId: string) => `visual_review:${projectId}`;
interface Stored {
  current: VisualReview | null;
  history: VisualReview[];
}

export async function getThresholds(): Promise<Record<DimensionId, number>> {
  return normalizeThresholds(await getSetting<unknown>("qa_dimension_thresholds", DEFAULT_THRESHOLDS));
}
export async function setThresholds(raw: Partial<Record<DimensionId, number>>) {
  const t = normalizeThresholds({ ...(await getThresholds()), ...raw });
  await setSetting("qa_dimension_thresholds", t);
  return t;
}

export async function getReviewState(projectId: string): Promise<Stored> {
  const row = await repo().get("settings", { tenant_id: TENANT(), key: KEY(projectId) });
  const v = (row?.value as { v?: Stored } | undefined)?.v;
  return { current: v?.current ?? null, history: v?.history ?? [] };
}
export async function getVisualReview(projectId: string) {
  return (await getReviewState(projectId)).current;
}

/**
 * Record a human visual review of the CURRENT spec version.
 *  - "approved": every item of REVIEW_CHECKS ticked, note ≥ 10 characters, and a QA report with the six
 *    dimensions must exist for this exact version (the reviewer looked at what was measured).
 *  - "changes-requested": note required.
 */
export async function recordVisualReview(projectId: string, input: { decision: VisualReview["decision"]; note: string; checks: string[]; by: string }) {
  const spec = await latestSpec(projectId);
  if (!spec) throw new Error("Progetto non generato");
  const note = input.note.trim();
  const checks = input.checks.filter((c) => (REVIEW_CHECKS as readonly string[]).includes(c));
  if (input.decision !== "approved" && input.decision !== "changes-requested") throw new Error("Decisione non valida");
  if (note.length < (input.decision === "approved" ? 10 : 5)) throw new Error(input.decision === "approved" ? "Nota del revisore obbligatoria (almeno 10 caratteri: cosa hai verificato)" : "Nota obbligatoria: descrivere le modifiche richieste");
  const qa = (await repo().list("qa_reports", { where: { project_id: projectId, tenant_id: TENANT() }, order: "created_at desc", limit: 1 }))[0];
  const qd = qa?.data as GateReport | undefined;
  if (input.decision === "approved") {
    const missing = REVIEW_CHECKS.filter((c) => !checks.includes(c));
    if (missing.length) throw new Error(`Verifiche mancanti: ${missing.join("; ")}`);
    if (!qd?.dimensions || qd.specVersion !== spec.version) throw new Error(`Eseguire il QA sulla versione v${spec.version} prima di approvarla`);
  }
  const review: VisualReview = { id: id(), projectId, specVersion: spec.version, decision: input.decision, note: note.slice(0, 1000), checks, by: input.by.slice(0, 120) || "operator", at: nowIso(), qaReportAt: qa ? String(qa.created_at) : undefined };
  const prev = await getReviewState(projectId);
  const value: Stored = { current: review, history: [review, ...prev.history].slice(0, 20) };
  await repo().upsert("settings", { tenant_id: TENANT(), key: KEY(projectId), value: { v: value } }, ["tenant_id", "key"]);
  await audit("qa.visual-review", projectId, { decision: review.decision, specVersion: review.specVersion, note: review.note.slice(0, 300), checks: checks.length }, review.by);
  return review;
}

export interface ProjectReadiness extends Readiness {
  specVersion: number | null;
  report: (GateReport & { score?: number; passed?: boolean }) | null;
  review: VisualReview | null;
}

/** Live readiness of a project (latest spec version, latest QA report, current human review). */
export async function readinessFor(projectId: string, thresholds?: Record<DimensionId, number>, knownSpecVersion?: number): Promise<ProjectReadiness> {
  const [specVersion, rows, review, th] = await Promise.all([
    knownSpecVersion != null ? Promise.resolve(knownSpecVersion) : latestSpec(projectId).then((s) => s?.version ?? null),
    repo().list("qa_reports", { where: { project_id: projectId, tenant_id: TENANT() }, order: "created_at desc", limit: 1 }),
    getVisualReview(projectId),
    thresholds ? Promise.resolve(thresholds) : getThresholds(),
  ]);
  const report = (rows[0]?.data as ProjectReadiness["report"]) ?? null;
  return { ...readiness(report, specVersion, review, th), specVersion, report, review };
}

/** Above this many ids the lists read the whole tenant instead of sending a long IN filter (URL limits on Supabase). */
const IN_LIMIT = 100;
export const projectScope = (ids: string[]) => (ids.length <= IN_LIMIT ? { tenant_id: TENANT(), project_id: ids } : { tenant_id: TENANT() });

/** Current human review of many projects: one query on `settings`. */
export async function visualReviewsFor(projectIds: string[]): Promise<Map<string, VisualReview | null>> {
  const ids = [...new Set(projectIds)];
  const out = new Map<string, VisualReview | null>(ids.map((pid) => [pid, null]));
  if (!ids.length) return out;
  const rows = await repo().list("settings", { where: ids.length <= IN_LIMIT ? { tenant_id: TENANT(), key: ids.map(KEY) } : { tenant_id: TENANT() } });
  const prefix = KEY("");
  for (const row of rows) {
    const key = String(row.key);
    if (!key.startsWith(prefix) || !out.has(key.slice(prefix.length))) continue;
    out.set(key.slice(prefix.length), (row.value as { v?: Stored } | undefined)?.v?.current ?? null);
  }
  return out;
}

/**
 * Readiness of many projects with a fixed number of queries (latest QA report per project, reviews, thresholds),
 * whatever the number of projects. Spec versions come from the rows of the `projects` table (0 = never generated).
 */
export async function readinessMany(projects: Row[]): Promise<Map<string, ProjectReadiness>> {
  const out = new Map<string, ProjectReadiness>();
  if (!projects.length) return out;
  const ids = projects.map((p) => String(p.id));
  const [reports, reviews, th] = await Promise.all([repo().latestPer("qa_reports", "project_id", projectScope(ids)), visualReviewsFor(ids), getThresholds()]);
  const reportOf = new Map(reports.map((q) => [String(q.project_id), q.data as ProjectReadiness["report"]]));
  for (const p of projects) {
    const pid = String(p.id);
    const specVersion = Number(p.spec_version) || null;
    const report = reportOf.get(pid) ?? null;
    const review = reviews.get(pid) ?? null;
    out.set(pid, { ...readiness(report, specVersion, review, th), specVersion, report, review });
  }
  return out;
}

/** Readiness for many projects (dashboard lists); spec versions read from the projects table. */
export async function readinessMap(projectIds: string[]) {
  const ids = [...new Set(projectIds)];
  return readinessMany(ids.length ? await repo().list("projects", { where: { tenant_id: TENANT(), id: ids } }) : []);
}

export { DIMENSIONS };
