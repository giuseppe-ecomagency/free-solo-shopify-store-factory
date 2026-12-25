/**
 * FICTITIOUS projects at a chosen stage of the delivery path, written straight into the repository
 * (no pipeline, no browser, no network). Shared by the unit tests, the list benchmark and local visual checks.
 * Relative imports on purpose: the scripts load this file without the "@" alias.
 */
import { DIMENSIONS, DIMENSION_LABEL, REVIEW_CHECKS, type DimensionResult, type GateReport, type VisualReview } from "../../src/lib/qa/dimensions";
import { TENANT, repo } from "../../src/lib/db";

/** 0 = never generated … 7 = approved for the client's store. */
export type Stage = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const STAGE_NEXT: Record<Stage, string> = {
  0: "Primo passo: genera l’anteprima", 1: "Crea il link", 2: "Esegui il QA", 3: "Vedi cosa correggere",
  4: "Registra la revisione", 5: "Prepara i materiali", 6: "Attesa conferma del cliente", 7: "Pronta",
};

const dim = (d: (typeof DIMENSIONS)[number]): DimensionResult => ({ id: d, label: DIMENSION_LABEL[d], score: 95, threshold: 80, status: "pass", issues: [], checks: {}, metrics: {}, blockers: 0 });
export const stageReport = (v: number, placeholders = 0): GateReport => ({
  specVersion: v,
  browser: "ok",
  dimensions: Object.fromEntries(DIMENSIONS.map((d) => [d, dim(d)])) as GateReport["dimensions"],
  images: { total: 12, byLicense: { placeholder: placeholders, "operator-uploaded": 4, "brand-owned-pending": 0, licensed: 8 - placeholders, unknown: 0 }, authorized: 12 - placeholders, placeholders, pending: 0, unknown: 0, samples: [] },
});
export const stageReview = (pid: string, v: number): VisualReview => ({ id: `rev-${pid}`, projectId: pid, specVersion: v, decision: "approved", note: "Controllate home e prodotto su desktop e mobile (dato di prova)", checks: [...REVIEW_CHECKS], by: "operatore di prova", at: "2026-12-24T10:00:00.000Z" });

export interface SeedOpts {
  name?: string;
  /** project status; default "ready" (stage 0: "error", so the first step is an operator action) */
  status?: string;
  /** spec version reached (default 2: one regeneration, so older reports exist) */
  version?: number;
  /** extra bytes in every QA report, to reproduce the size of a real one */
  pad?: number;
  /** minutes subtracted from "now" for updated_at (ordering in lists) */
  ageMin?: number;
}

/** Insert one project at `stage`, with the history a real one would have (older QA reports of previous versions). */
export async function seedStage(pid: string, stage: Stage, o: SeedOpts = {}) {
  const r = repo();
  const t = TENANT();
  const v = stage === 0 ? 0 : (o.version ?? 2);
  const at = (min: number) => new Date(Date.now() - ((o.ageMin ?? 0) + min) * 60_000).toISOString();
  const pad = "x".repeat(o.pad ?? 0);
  await r.insert("projects", {
    id: pid, tenant_id: t, name: o.name ?? `Brand di prova ${pid}`, status: o.status ?? (stage === 0 ? "error" : stage >= 3 ? "qa-passed" : "ready"), source_kind: "manual", industry: "fashion",
    mode: "express", dna_version: v ? 1 : 0, spec_version: v, quality_score: stage >= 3 ? 95 : null,
    data: stage === 7 ? { productionApproval: { specVersion: v, store: "negozio-di-prova.myshopify.com" } } : {}, created_at: at(600), updated_at: at(0),
  });
  if (stage >= 2) await r.insert("previews", { token: `tok-${pid}-`.padEnd(32, "x"), tenant_id: t, project_id: pid, spec_version: null, revoked: 0, views: 0, created_at: at(500), expires_at: null });
  if (stage >= 3) {
    // reports of the previous versions first: the list must pick the latest one only
    for (let old = 1; old < v; old++) await r.insert("qa_reports", { id: `qa-${pid}-${old}`, tenant_id: t, project_id: pid, spec_version: old, score: 70, passed: 0, data: { ...stageReport(old, 6), pad }, created_at: at(400 - old) });
    await r.insert("qa_reports", { id: `qa-${pid}-${v}`, tenant_id: t, project_id: pid, spec_version: v, score: 95, passed: 1, data: { ...stageReport(v, stage === 3 ? 5 : 0), pad }, created_at: at(300) });
  }
  if (stage >= 5) {
    const review = stageReview(pid, v);
    await r.upsert("settings", { tenant_id: t, key: `visual_review:${pid}`, value: { v: { current: review, history: [review] } } }, ["tenant_id", "key"]);
  }
  if (stage >= 6) await r.insert("sales_assets", { id: `sales-${pid}`, tenant_id: t, project_id: pid, spec_version: v, status: "approvato", data: { id: `sales-${pid}`, status: "approvato", specVersion: v, blockers: [] }, created_at: at(200) });
}
