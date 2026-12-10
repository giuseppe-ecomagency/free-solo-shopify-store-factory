import { beforeEach, describe, expect, it } from "vitest";
import { TENANT, id, nowIso, repo, useMemoryRepo } from "@/lib/db";
import { latestSpec, saveSpecVersion } from "@/lib/pipeline";
import { setSetting } from "@/lib/queue/engine";
import { runQa } from "@/lib/qa/engine";
import { DIMENSIONS, DIMENSION_LABEL, REVIEW_CHECKS, readiness, readinessBucket, type DimensionResult, type GateReport, type VisualReview } from "@/lib/qa/dimensions";
import { getVisualReview, readinessFor, recordVisualReview, setThresholds } from "@/lib/qa/review";
import { approveAssets, buildSalesAssets, sendableApprovedAssets } from "@/lib/sales/engine";
import { foodInput, jewelryInput } from "../fixtures/brands";
import { makeProject } from "./qa-helpers";

beforeEach(() => {
  useMemoryRepo();
  process.env.QA_SCREENSHOTS = "0";
});

const dim = (d: (typeof DIMENSIONS)[number], score = 95, blockers = 0): DimensionResult => ({ id: d, label: DIMENSION_LABEL[d], score, threshold: 80, status: blockers ? "fail" : "pass", issues: [], checks: {}, metrics: {}, blockers });
const goodReport = (v = 3, over: Partial<GateReport> = {}): GateReport => ({
  specVersion: v,
  browser: "ok",
  dimensions: Object.fromEntries(DIMENSIONS.map((d) => [d, dim(d)])) as GateReport["dimensions"],
  images: { total: 12, byLicense: { placeholder: 0, "operator-uploaded": 4, "brand-owned-pending": 0, licensed: 8, unknown: 0 }, authorized: 12, placeholders: 0, pending: 0, unknown: 0, samples: [] },
  ...over,
});
const review = (v = 3, decision: VisualReview["decision"] = "approved"): VisualReview => ({ id: "r1", projectId: "p", specVersion: v, decision, note: "Controllate home e prodotto su desktop e mobile", checks: [...REVIEW_CHECKS], by: "operatore", at: nowIso() });

describe("ready-to-send gate (pure)", () => {
  it("all good + human review of the same version ⇒ ready", () => {
    const r = readiness(goodReport(3), 3, review(3));
    expect(r.reasons).toEqual([]);
    expect(r.ready).toBe(true);
    expect(readinessBucket(r)).toBe("ready");
  });
  it("placeholder images ⇒ not ready (even with everything else fine)", () => {
    const rep = goodReport(3);
    rep.images = { ...rep.images!, placeholders: 5, byLicense: { ...rep.images!.byLicense, placeholder: 5 } };
    const r = readiness(rep, 3, review(3));
    expect(r.ready).toBe(false);
    expect(r.blocked).toBe(true);
    expect(r.reasons.join()).toMatch(/5 immagini segnaposto/);
  });
  it("images pending authorization ⇒ not ready", () => {
    const rep = goodReport(3);
    rep.images = { ...rep.images!, pending: 2 };
    expect(readiness(rep, 3, review(3)).reasons.join()).toMatch(/in attesa di autorizzazione/);
  });
  it("missing human review ⇒ not ready (automated checks fine, bucket 'da rivedere')", () => {
    const r = readiness(goodReport(3), 3, null);
    expect(r.ready).toBe(false);
    expect(r.automatedOk).toBe(true);
    expect(readinessBucket(r)).toBe("review");
    expect(r.reasons.join()).toMatch(/Manca la revisione visiva umana/);
  });
  it("review on an older spec version ⇒ not ready", () => {
    const r = readiness(goodReport(4), 4, review(3));
    expect(r.ready).toBe(false);
    expect(r.reasons.join()).toMatch(/riguarda v3/);
  });
  it("review requesting changes ⇒ not ready", () => {
    expect(readiness(goodReport(3), 3, review(3, "changes-requested")).ready).toBe(false);
  });
  it("mediocre visual score (no blockers) ⇒ not ready", () => {
    const rep = goodReport(3);
    rep.dimensions!.visual = dim("visual", 72);
    const r = readiness(rep, 3, review(3));
    expect(r.ready).toBe(false);
    expect(r.blocked).toBe(true);
    expect(r.reasons.join()).toMatch(/Visual QA.*72 sotto la soglia 85/);
  });
  it("a blocker in any dimension ⇒ not ready even with a high score", () => {
    const rep = goodReport(3);
    rep.dimensions!.functional = dim("functional", 90, 1);
    expect(readiness(rep, 3, review(3)).ready).toBe(false);
  });
  it("QA on an older version, without browser or legacy report ⇒ not ready", () => {
    expect(readiness(goodReport(2), 3, review(3)).reasons.join()).toMatch(/QA eseguito su v2/);
    expect(readiness(goodReport(3, { browser: "skipped" }), 3, review(3)).reasons.join()).toMatch(/browser/);
    const legacy = readiness({ specVersion: 3 } as GateReport, 3, review(3));
    expect(legacy.legacy).toBe(true);
    expect(legacy.ready).toBe(false);
    expect(readiness(null, 3, review(3)).ready).toBe(false);
  });
  it("uses the configured thresholds (stricter wins)", () => {
    const t = { functional: 85, visual: 96, brand: 85, copy: 80, commercial: 85, shopify: 90 };
    expect(readiness(goodReport(3), 3, review(3), t).ready).toBe(false);
  });
});

describe("QA report, human review and sales (integration)", () => {
  it("runQa stores the six dimensions; generated previews with placeholders are not ready", async () => {
    const { pid } = await makeProject(foodInput);
    const rep = await runQa(pid, { screenshots: false });
    expect(rep.version).toBe(2);
    expect(Object.keys(rep.dimensions!)).toHaveLength(6);
    expect(rep.images!.placeholders).toBeGreaterThan(0);
    expect(rep.dimensions!.commercial.status).toBe("fail");
    const ready = await readinessFor(pid);
    expect(ready.ready).toBe(false);
    expect(ready.reasons.join()).toMatch(/segnaposto/);
    expect(ready.reasons.join()).toMatch(/revisione visiva umana/);
  });

  it("records the human review per version; a new version invalidates it", async () => {
    const { pid } = await makeProject(foodInput);
    await expect(recordVisualReview(pid, { decision: "approved", note: "tutto ok davvero", checks: [...REVIEW_CHECKS], by: "op" })).rejects.toThrow(/Eseguire il QA/);
    await runQa(pid, { screenshots: false });
    await expect(recordVisualReview(pid, { decision: "approved", note: "ok", checks: [...REVIEW_CHECKS], by: "op" })).rejects.toThrow(/Nota/);
    await expect(recordVisualReview(pid, { decision: "approved", note: "Verificata la home su mobile", checks: REVIEW_CHECKS.slice(0, 2), by: "op" })).rejects.toThrow(/Verifiche mancanti/);
    const ch = await recordVisualReview(pid, { decision: "changes-requested", note: "Hero troppo vuoto", checks: [], by: "op" });
    expect(ch.decision).toBe("changes-requested");
    const r = await recordVisualReview(pid, { decision: "approved", note: "Verificate home, collezione e prodotto", checks: [...REVIEW_CHECKS], by: "op" });
    expect((await getVisualReview(pid))?.id).toBe(r.id);
    expect((await readinessFor(pid)).checklist.find((c) => c.key === "review")?.ok).toBe(true);
    const audit = await repo().list("audit_log", { where: { action: "qa.visual-review" } });
    expect(audit).toHaveLength(2);
    const spec = (await latestSpec(pid))!;
    await saveSpecVersion(pid, spec, "modifica");
    const after = await readinessFor(pid);
    expect(after.checklist.find((c) => c.key === "review")?.ok).toBe(false);
    expect(after.reasons.join()).toMatch(/serve una nuova revisione/);
  });

  it("sales approval and outreach export require ready-to-send", async () => {
    const { pid } = await makeProject(jewelryInput);
    await setSetting("sender", { name: "Operatore Demo", company: "Studio Demo (inventato)", email: "demo@example.test" });
    await setSetting("price_list", [{ id: "base", label: "Store Shopify base", price: 1000, currency: "EUR" }]);
    const spec = (await latestSpec(pid))!;
    // a QA report on the current version where every dimension passes and every image is authorized
    await repo().insert("qa_reports", { id: id(), tenant_id: TENANT(), project_id: pid, spec_version: spec.version, score: 95, passed: 1, data: { ...goodReport(spec.version), projectId: pid, score: 95, passed: true, threshold: 80, issues: [], checks: {}, screenshots: [], metrics: {} }, created_at: nowIso() });
    const a = await buildSalesAssets(pid);
    expect(a.blockers).toEqual([]);
    expect(a.readiness?.ready).toBe(false);
    expect((await approveAssets([a.id], "verificato")).approved).toEqual([]); // no human review yet
    await recordVisualReview(pid, { decision: "approved", note: "Verificate home, collezione e prodotto", checks: [...REVIEW_CHECKS], by: "op" });
    const ok = await approveAssets([a.id], "verificato");
    expect(ok.approved).toEqual([a.id]);
    expect((await sendableApprovedAssets()).map((x) => x.id)).toEqual([a.id]);
    // a new spec version invalidates review and approval for outreach
    await saveSpecVersion(pid, spec, "modifica");
    expect(await sendableApprovedAssets()).toEqual([]);
  });

  it("stricter configured thresholds are applied", async () => {
    const t = await setThresholds({ visual: 50, shopify: 99 });
    expect(t.visual).toBe(70);
    expect(t.shopify).toBe(99);
  });

  it("old single-score reports are read as legacy", async () => {
    const { pid } = await makeProject(foodInput);
    await repo().insert("qa_reports", { id: id(), tenant_id: TENANT(), project_id: pid, spec_version: 1, score: 92, passed: 1, data: { projectId: pid, specVersion: 1, score: 92, passed: true, threshold: 80, issues: [], checks: {}, screenshots: [], metrics: {}, browser: "ok" }, created_at: nowIso() });
    const r = await readinessFor(pid);
    expect(r.legacy).toBe(true);
    expect(r.ready).toBe(false);
    expect(r.reasons.join()).toMatch(/legacy/);
  });
});
