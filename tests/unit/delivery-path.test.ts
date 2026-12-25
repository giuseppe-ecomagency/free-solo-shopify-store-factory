import { describe, expect, it } from "vitest";
import { DIMENSIONS, DIMENSION_LABEL, REVIEW_CHECKS, readiness, type DimensionResult, type GateReport, type VisualReview } from "@/lib/qa/dimensions";
import { deliveryPath } from "@/lib/qa/path";

const dim = (d: (typeof DIMENSIONS)[number], score = 95, blockers = 0): DimensionResult => ({ id: d, label: DIMENSION_LABEL[d], score, threshold: 80, status: blockers ? "fail" : "pass", issues: [], checks: {}, metrics: {}, blockers });
const report = (v = 3, over: Partial<GateReport> = {}): GateReport => ({
  specVersion: v,
  browser: "ok",
  dimensions: Object.fromEntries(DIMENSIONS.map((d) => [d, dim(d)])) as GateReport["dimensions"],
  images: { total: 12, byLicense: { placeholder: 0, "operator-uploaded": 4, "brand-owned-pending": 0, licensed: 8, unknown: 0 }, authorized: 12, placeholders: 0, pending: 0, unknown: 0, samples: [] },
  ...over,
});
const review = (v = 3, decision: VisualReview["decision"] = "approved"): VisualReview => ({ id: "r1", projectId: "p", specVersion: v, decision, note: "Controllate home e prodotto su desktop e mobile", checks: [...REVIEW_CHECKS], by: "operatore", at: "2026-12-24T10:00:00.000Z" });
const keys = (p: ReturnType<typeof deliveryPath>) => p.steps.filter((s) => s.done).map((s) => s.key);

describe("delivery path (pure)", () => {
  it("nothing generated ⇒ 0/7, next action is the generation", () => {
    const p = deliveryPath({ specVersion: null, hasLink: false, readiness: readiness(null, null, null) });
    expect(p.done).toBe(0);
    expect(p.total).toBe(7);
    expect(p.percent).toBe(0);
    expect(p.next?.key).toBe("generate");
  });

  it("fresh preview with a link ⇒ 2/7, next action is the QA", () => {
    const p = deliveryPath({ specVersion: 1, hasLink: true, readiness: readiness(null, 1, null) });
    expect(keys(p)).toEqual(["generate", "link"]);
    expect(p.percent).toBe(29);
    expect(p.next).toMatchObject({ key: "qa", href: "#qa" });
  });

  it("revoked link is the next action even when everything else is fine", () => {
    const p = deliveryPath({ specVersion: 3, hasLink: false, readiness: readiness(report(3), 3, review(3)) });
    expect(p.next?.key).toBe("link");
  });

  it("QA without browser ⇒ QA step still open, with the reason", () => {
    const p = deliveryPath({ specVersion: 3, hasLink: true, readiness: readiness(report(3, { browser: "skipped" }), 3, null) });
    expect(p.next?.key).toBe("qa");
    expect(p.next?.detail).toMatch(/browser/);
  });

  it("QA of an older version does not count for the current one", () => {
    const p = deliveryPath({ specVersion: 4, hasLink: true, readiness: readiness(report(3), 4, null) });
    expect(p.next?.key).toBe("qa");
    expect(p.next?.detail).toMatch(/v3/);
  });

  it("placeholder images ⇒ 'fixes' open and names the first requirement to solve", () => {
    const rep = report(3);
    rep.images = { ...rep.images!, placeholders: 5 };
    const p = deliveryPath({ specVersion: 3, hasLink: true, readiness: readiness(rep, 3, null) });
    expect(keys(p)).toEqual(["generate", "link", "qa"]);
    expect(p.next?.key).toBe("fixes");
    expect(p.next?.detail).toMatch(/1 da sistemare/);
    expect(p.next?.detail).toMatch(/5 immagini segnaposto/);
  });

  it("automated checks fine, no human review ⇒ next action is the review", () => {
    const p = deliveryPath({ specVersion: 3, hasLink: true, readiness: readiness(report(3), 3, null) });
    expect(p.done).toBe(4);
    expect(p.next).toMatchObject({ key: "review", href: "#review" });
  });

  it("review of an older version does not count", () => {
    const p = deliveryPath({ specVersion: 3, hasLink: true, readiness: readiness(report(3), 3, review(2)) });
    expect(p.next?.key).toBe("review");
  });

  it("ready to send, no sales assets ⇒ next action prepares them", () => {
    const p = deliveryPath({ specVersion: 3, hasLink: true, readiness: readiness(report(3), 3, review(3)) });
    expect(p.done).toBe(5);
    expect(p.next).toMatchObject({ key: "sales", cta: "Prepara i materiali" });
  });

  it("draft sales assets ⇒ next action approves them; assets of an older version must be prepared again", () => {
    const ready = readiness(report(3), 3, review(3));
    expect(deliveryPath({ specVersion: 3, hasLink: true, readiness: ready, sales: { status: "bozza", specVersion: 3 } }).next).toMatchObject({ key: "sales", cta: "Approva i materiali" });
    const old = deliveryPath({ specVersion: 3, hasLink: true, readiness: ready, sales: { status: "approvato", specVersion: 2 } });
    expect(old.next).toMatchObject({ key: "sales", cta: "Prepara i materiali" });
    expect(old.next?.detail).toMatch(/v2/);
  });

  it("approved assets do not count while the preview is not ready to send", () => {
    const p = deliveryPath({ specVersion: 3, hasLink: true, readiness: readiness(report(3), 3, null), sales: { status: "approvato", specVersion: 3 } });
    expect(p.steps.find((s) => s.key === "sales")?.done).toBe(false);
  });

  it("production approval is bound to the current version", () => {
    const base = { specVersion: 3, hasLink: true, readiness: readiness(report(3), 3, review(3)), sales: { status: "approvato", specVersion: 3 } };
    const stale = deliveryPath({ ...base, approval: { specVersion: 2, store: "prova.myshopify.com" } });
    expect(stale.next?.key).toBe("production");
    expect(stale.next?.detail).toMatch(/riapprovare v3/);
    const done = deliveryPath({ ...base, approval: { specVersion: 3, store: "prova.myshopify.com" } });
    expect(done.done).toBe(7);
    expect(done.percent).toBe(100);
    expect(done.next).toBeNull();
  });
});
