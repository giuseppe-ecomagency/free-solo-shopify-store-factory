/**
 * Human visual review + "ready to send" gate (I/O side).
 *
 * Storage (no DB migration): the current review and a short history live in the existing `settings`
 * table under key `visual_review:<projectId>`; every decision is also written to `audit_log`
 * (action "qa.visual-review"). A review is bound to one spec version: any newer version invalidates it.
 */
import { TENANT, audit, id, nowIso, repo } from "../db";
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

/** Readiness for many projects (dashboard lists); spec versions read from the projects table. */
export async function readinessMap(projectIds: string[]) {
  const th = await getThresholds();
  const ids = [...new Set(projectIds)];
  const projects = ids.length ? await repo().list("projects", { where: { tenant_id: TENANT(), id: ids } }) : [];
  const versions = new Map(projects.map((p) => [String(p.id), Number(p.spec_version) || undefined]));
  const out = new Map<string, ProjectReadiness>();
  await Promise.all(ids.map(async (pid) => out.set(pid, await readinessFor(pid, th, versions.get(pid)))));
  return out;
}

export { DIMENSIONS };
