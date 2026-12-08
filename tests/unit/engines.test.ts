import { beforeEach, describe, expect, it } from "vitest";
import { repo, useMemoryRepo } from "@/lib/db";
import { createBatch, processQueue, queueStats, retryFailed, setBatchStatus, setSetting, sourceKey } from "@/lib/queue/engine";
import { runQa, scoreOf, staticChecks } from "@/lib/qa/engine";
import { approveAssets, buildSalesAssets } from "@/lib/sales/engine";
import { handoffCsv, importLeads, profilesFromCsv, scoreLead, toSourceInput } from "@/lib/radar/adapter";
import { createProject, generate, latestSpec } from "@/lib/pipeline";
import { beautyInput, foodInput, jewelryInput } from "../fixtures/brands";

beforeEach(() => {
  useMemoryRepo();
  process.env.QA_SCREENSHOTS = "0";
});

const withPolicy = <T extends object>(x: T) => ({ ...x, assetPolicy: "placeholders-only" as const });

describe("Mass Production Engine", () => {
  it("normalizes source keys", () => {
    expect(sourceKey({ url: "https://www.Esempio.test/shop?x=1" })).toBe(sourceKey({ url: "http://esempio.test" }));
    expect(sourceKey({ manual: { name: "Bottega  Rossi" } })).toBe(sourceKey({ name: "bottega rossi" }));
  });

  it("dedups, rejects invalid inputs and is idempotent across batches", async () => {
    const b = await createBatch("prova", [withPolicy(beautyInput), withPolicy(beautyInput), withPolicy(foodInput), { kind: 42 }]);
    expect(b.created).toBe(2);
    expect(b.duplicates).toBe(1);
    expect(b.invalid).toHaveLength(1);
    const b2 = await createBatch("ripetuto", [withPolicy(foodInput)]);
    expect(b2.created).toBe(0);
    expect(b2.duplicates).toBe(1);
  });

  it("runs generate → qa → sales chain and respects pause", async () => {
    const b = await createBatch("catena", [withPolicy(beautyInput), withPolicy(jewelryInput)]);
    await setBatchStatus(b.batchId, "paused");
    expect((await processQueue({ maxJobs: 10 })).claimed).toBe(0);
    await setBatchStatus(b.batchId, "active");
    await setSetting("queue_paused", true);
    expect((await processQueue()).skipped[0]).toMatch(/pausa/);
    await setSetting("queue_paused", false);
    const res = await processQueue({ maxJobs: 20, concurrency: 2 });
    expect(res.failed).toBe(0);
    const stats = await queueStats();
    expect(stats.done).toBe(6); // 2 generate + 2 qa + 2 sales
    expect(await repo().count("projects", {})).toBe(2);
    expect(await repo().count("sales_assets", {})).toBe(2);
  });

  it("enforces the daily generation cap", async () => {
    await setSetting("max_generations_per_day", 0);
    await createBatch("cap", [withPolicy(foodInput)]);
    const res = await processQueue();
    expect(res.done).toBe(0);
    expect(res.skipped.join()).toMatch(/limite giornaliero/);
  });

  it("retries with backoff, then fails, and can be re-queued", async () => {
    const b = await createBatch("errore", [{ kind: "manual", manual: { name: "Brand Senza Esito" }, assetPolicy: "placeholders-only" }]);
    const jobs = await repo().list("jobs", { where: { batch_id: b.batchId } });
    await repo().update("jobs", { id: jobs[0].id }, { payload: { projectId: "inesistente" }, max_attempts: 1 });
    const res = await processQueue();
    expect(res.failed).toBe(1);
    expect(await retryFailed(b.batchId)).toBeGreaterThan(0);
    expect((await queueStats()).queued).toBe(1);
  });
});

describe("Visual QA (static)", () => {
  it("passes a clean generated store and blocks bad contrast / missing disclaimer", async () => {
    const pid = await createProject(withPolicy(beautyInput));
    await generate(pid);
    const spec = (await latestSpec(pid))!;
    const ok = staticChecks(spec);
    expect(ok.issues.filter((i) => i.severity === "blocker")).toEqual([]);
    const bad = structuredClone(spec);
    bad.tokens.colors.text = bad.tokens.colors.background;
    bad.disclaimers = [];
    const r = staticChecks(bad);
    expect(r.issues.some((i) => i.check === "contrast")).toBe(true);
    expect(r.issues.some((i) => i.severity === "blocker")).toBe(true);
    expect(scoreOf(r.issues)).toBeLessThan(scoreOf(ok.issues));
  });
  it("stores a report and marks project status", async () => {
    const pid = await createProject(withPolicy(foodInput));
    await generate(pid);
    const rep = await runQa(pid, { screenshots: false });
    expect(rep.passed).toBe(true);
    expect((await repo().get("projects", { id: pid }))?.status).toBe("qa-passed");
  });
});

describe("Sales Asset Engine", () => {
  it("never invents facts, blocks without sender/price list, approves only when clean", async () => {
    const pid = await createProject(withPolicy(jewelryInput));
    await generate(pid);
    await runQa(pid, { screenshots: false });
    const a = await buildSalesAssets(pid);
    expect(a.blockers.join()).toMatch(/Mittente/);
    expect(a.blockers.join()).toMatch(/Listino/);
    expect((await approveAssets([a.id], "ok")).refused).toHaveLength(1);

    await setSetting("sender", { name: "Operatore Demo", company: "Studio Demo (inventato)", email: "demo@example.test" });
    await setSetting("price_list", [{ id: "base", label: "Store Shopify base", price: 1000, currency: "EUR" }]);
    const b = await buildSalesAssets(pid);
    expect(b.blockers).toEqual([]);
    expect(b.message.body).toMatch(/Operatore Demo/);
    expect(b.message.body).toMatch(/NO/);
    expect(b.message.body).toContain(b.previewUrl);
    expect(b.proposal.total).toBe(1000);
    for (const o of b.observations) expect(o.source).toBeTruthy();
    const ap = await approveAssets([b.id], "verificato");
    expect(ap.approved).toEqual([b.id]);
  });
  it("escapes HTML in the proposal", async () => {
    const pid = await createProject({ kind: "manual", manual: { name: "<script>alert(1)</script> Moda", industryHint: "fashion" }, assetPolicy: "placeholders-only" });
    await generate(pid);
    const a = await buildSalesAssets(pid);
    expect(a.proposal.html).not.toContain("<script>alert");
  });
});

describe("Client Radar adapter", () => {
  const csv = "﻿name;platform;username;url;followers;followers_date;sector;category;region;province;city;website;ecommerce;score;contactable\r\n" +
    "Boutique Esempio (inventata);instagram;boutique_esempio;https://instagram.com/boutique_esempio;5400;2026-11-01;abbigliamento;boutique multimarca;Lombardia;MI;Milano;;non rilevato;70;sì\r\n" +
    "Ferramenta Demo (inventata);web;;https://ferramenta-demo.example.test;;;ferramenta;;Lazio;RM;Roma;https://ferramenta-demo.example.test;presente;20;no\r\n";
  it("parses Radar export and scores with reasons", () => {
    const ps = profilesFromCsv(csv);
    expect(ps).toHaveLength(2);
    const a = scoreLead(ps[0]);
    const b = scoreLead(ps[1]);
    expect(a.score).toBeGreaterThan(b.score);
    expect(a.reasons.join()).toMatch(/e-commerce non rilevato/);
    expect(a.disclaimer).toMatch(/euristico/);
    expect(toSourceInput(ps[0]).radarRef).toBe("radar:instagram:boutique_esempio");
  });
  it("imports idempotently", async () => {
    const ps = profilesFromCsv(csv);
    expect(await importLeads(ps)).toEqual({ created: 2, updated: 0 });
    expect(await importLeads(ps)).toEqual({ created: 0, updated: 2 });
  });
  it("handoff CSV uses Radar template headers and neutralizes formulas", () => {
    const out = handoffCsv([{ name: "=HYPERLINK(\"x\")", observation: "Nessun e-commerce; solo Instagram", previewUrl: "https://x.test/p/abc", message: "Ciao" }]);
    const [head, row] = out.replace(/^﻿/, "").split("\r\n");
    expect(head.startsWith("nome;fonte;sito;piva;email;telefono;comune;provincia;regione;problema;servizio;data_pubblicazione")).toBe(true);
    expect(row.startsWith("\"'=HYPERLINK")).toBe(true);
    expect(row).toContain("\"Nessun e-commerce; solo Instagram\"");
  });
});

describe("Shopify production gate", () => {
  it("refuses push without approval, wrong store or outdated version", async () => {
    const { pushThemeToTransferStore, recordProductionApproval, REQUIRED_CHECKS } = await import("@/lib/shopify/deploy");
    const { saveSpecVersion } = await import("@/lib/pipeline");
    const pid = await createProject(withPolicy(foodInput));
    await generate(pid);
    await expect(pushThemeToTransferStore(pid, { store: "cliente-prova.myshopify.com", dryRun: true })).rejects.toThrow(/approvazione/);
    await expect(recordProductionApproval(pid, { store: "cliente-prova.myshopify.com", specVersion: 1, note: "ok firmato", checks: [], by: "t" })).rejects.toThrow(/Conferme mancanti/);
    await expect(recordProductionApproval(pid, { store: "evil.example.com", specVersion: 1, note: "ok firmato", checks: REQUIRED_CHECKS, by: "t" })).rejects.toThrow(/Dominio/);
    await recordProductionApproval(pid, { store: "cliente-prova.myshopify.com", specVersion: 1, note: "ok firmato", checks: REQUIRED_CHECKS, by: "t" });
    await expect(pushThemeToTransferStore(pid, { store: "altro.myshopify.com", dryRun: true })).rejects.toThrow(/approvato/);
    const dry = await pushThemeToTransferStore(pid, { store: "cliente-prova.myshopify.com", dryRun: true });
    expect(dry.command).toContain("--unpublished");
    expect(dry.command).not.toContain("--publish");
    await saveSpecVersion(pid, (await latestSpec(pid))!, "modifica");
    await expect(pushThemeToTransferStore(pid, { store: "cliente-prova.myshopify.com", dryRun: true })).rejects.toThrow(/riapprovare/);
  });
});

describe("uploaded images", () => {
  it("generates with a large upload: stored resized, referenced by asset URL", async () => {
    const sharp = (await import("sharp")).default;
    const png = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: { r: 200, g: 120, b: 90 } } }).png().toBuffer();
    const pid = await createProject({ kind: "manual", manual: { name: "Brand Immagine (prova)", industryHint: "fashion" }, assetPolicy: "brand-owned-demo", images: [{ id: "x", name: "foto.png", kind: "lifestyle", rightsDeclared: true, dataUrl: `data:image/png;base64,${png.toString("base64")}` }] });
    await generate(pid);
    const spec = (await latestSpec(pid))!;
    const json = JSON.stringify(spec);
    expect(json).toMatch(/\/api\/assets\/[0-9a-f-]{36}/);
    expect(json).not.toContain("data:image/png;base64,iVBOR");
    const asset = (await repo().list("assets", { where: { project_id: pid } }))[0];
    const meta = await sharp(Buffer.from(String(asset.b64), "base64")).metadata();
    expect(Math.max(meta.width!, meta.height!)).toBeLessThanOrEqual(2000);
  });
});

describe("serverless runtime (Vercel)", () => {
  it("without a browser the queue leaves QA jobs to the browser worker", async () => {
    process.env.QA_BROWSER = "off";
    try {
      await createBatch("vercel", [withPolicy(foodInput)]);
      await processQueue({ maxJobs: 10 });
      const jobs = await repo().list("jobs", { where: {} });
      expect(jobs.find((j) => j.type === "generate")?.status).toBe("done");
      expect(jobs.find((j) => j.type === "qa")?.status).toBe("queued");
      expect(jobs.some((j) => j.type === "sales")).toBe(false);
    } finally {
      delete process.env.QA_BROWSER;
    }
    // a worker with a browser picks the QA job up
    process.env.QA_SCREENSHOTS = "0";
    try {
      await processQueue({ maxJobs: 10 });
      const jobs = await repo().list("jobs", { where: {} });
      expect(jobs.find((j) => j.type === "qa")?.status).toBe("done");
    } finally {
      delete process.env.QA_SCREENSHOTS;
    }
  });

  it("QA with screenshots requested but no browser reports it honestly", async () => {
    process.env.QA_BROWSER = "off";
    try {
      const pid = await createProject(withPolicy(beautyInput) as never);
      await generate(pid, "express");
      const rep = await runQa(pid, { screenshots: true, baseUrl: "http://127.0.0.1:1" });
      expect(rep.browser).toBe("skipped");
      expect(rep.issues.some((i) => i.check === "browser")).toBe(true);
    } finally {
      delete process.env.QA_BROWSER;
    }
  });
});
