// Online smoke test of the deployed app (creates one test project with invented data, then revokes its link).
// Usage: APP_URL=https://... SESSION_SECRET=... CRON_SECRET=... node scripts/online-smoke.mjs <output-dir>
// Secrets are read from the environment and never printed. Uses HTTPS_PROXY when set.
import { createRequire } from "node:module";
import crypto from "node:crypto";
import fs from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const B = (process.env.APP_URL || "https://free-solo-store-factory.vercel.app").replace(/\/$/, "");
const OUT = process.argv[2] || "artifacts/online";
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const step = async (name, fn) => {
  const t0 = Date.now();
  try { const d = await fn(); results.push({ name, ok: true, ms: Date.now() - t0, detail: d ?? "" }); console.log("OK  ", name, d ?? "", `${Date.now() - t0}ms`); }
  catch (e) { results.push({ name, ok: false, ms: Date.now() - t0, detail: String(e.message).slice(0, 300) }); console.log("FAIL", name, String(e.message).slice(0, 300)); }
};
const assert = (c, m) => { if (!c) throw new Error(m); };

function sign(user, ttlH = 2) {
  const payload = `${user}.${Date.now() + ttlH * 3600_000}`;
  const sig = crypto.createHmac("sha256", process.env.SESSION_SECRET).update(payload).digest("base64url");
  return `${Buffer.from(payload).toString("base64url")}.${sig}`;
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined });
const anon = await browser.newContext();
const ctx = await browser.newContext();
await ctx.addCookies([{ name: "fs_session", value: sign("admin"), domain: new URL(B).hostname, path: "/", httpOnly: true, secure: true, sameSite: "Lax" }]);
const page = await ctx.newPage();
const name = `Bottega Prova Online ${new Date().toISOString().slice(0, 16)} (prova)`;
let projectUrl, previewPath;

await step("protezione: /dashboard senza sessione → login", async () => {
  const p = await anon.newPage(); await p.goto(B + "/dashboard"); assert(/\/login/.test(p.url()), "non rediretto: " + p.url()); return p.url().replace(B, "");
});
await step("protezione: /api/worker e /api/handoff senza credenziali → 401", async () => {
  const a = await anon.request.get(B + "/api/worker"), b = await anon.request.get(B + "/api/handoff");
  assert(a.status() === 401 && b.status() === 401, `${a.status()} ${b.status()}`); return "401 / 401";
});
await step("login con password sbagliata rifiutato", async () => {
  const p = await anon.newPage(); await p.goto(B + "/login");
  await p.getByLabel("Password").fill("password-sbagliata-di-prova"); await p.getByRole("button", { name: "Accedi" }).click();
  await p.getByText("Password errata").waitFor({ timeout: 15000 }); assert(!/\/dashboard/.test(p.url()), "entrato"); return "Password errata";
});
await step("dashboard con accesso firmato (legge Supabase)", async () => {
  const r = await page.goto(B + "/dashboard"); assert(r.status() === 200, "HTTP " + r.status()); await page.screenshot({ path: `${OUT}/dashboard.png` }); return "HTTP 200";
});
await step("generazione anteprima (settore food, dati inventati)", async () => {
  await page.goto(B + "/dashboard/new");
  await page.getByLabel("Nome del brand").fill(name);
  await page.getByLabel("Settore (facoltativo, altrimenti rilevato)").selectOption("food");
  await page.getByLabel("Descrizione (testo del brand, bio)").fill("Olio extravergine, conserve e pasta artigianale. Box regalo.");
  await page.getByLabel("Colori del brand (hex, separati da virgola)").fill("#556b2f");
  await page.locator('textarea[name="products"]').fill("Olio extravergine 750 ml | 16.5 | Dispensa\nBox regalo Sapori | 49 | Box regalo\nPasta trafilata al bronzo | | Dispensa");
  const t0 = Date.now();
  await page.getByRole("button", { name: "Genera anteprima" }).click();
  await page.waitForURL(/\/dashboard\/projects\/[0-9a-f-]{36}/, { timeout: 90000 });
  projectUrl = page.url(); previewPath = (await page.locator("section code").first().textContent()).trim();
  await page.screenshot({ path: `${OUT}/progetto.png`, fullPage: true });
  return `${Date.now() - t0}ms, link ${previewPath.slice(0, 12)}…`;
});
for (const vp of [{ n: "desktop", w: 1440, h: 900 }, { n: "mobile", w: 390, h: 844, m: true }]) {
  await step(`anteprima ${vp.n}: home, collezione, prodotto, carrello senza checkout, noindex`, async () => {
    const c = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, isMobile: !!vp.m, hasTouch: !!vp.m });
    const p = await c.newPage();
    const r = await p.goto(B + previewPath); assert(r.status() === 200, "HTTP " + r.status());
    assert((r.headers()["x-robots-tag"] || "").includes("noindex"), "noindex mancante");
    const ov = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); assert(ov <= 1, "overflow " + ov);
    await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 50)); } scrollTo(0, 0); });
    await p.screenshot({ path: `${OUT}/${vp.n}-home.jpg`, quality: 70, fullPage: true });
    await p.goto(B + previewPath + "/collections/all"); await p.locator("a.fs-card").first().click(); await p.waitForURL(/\/products\//);
    await p.screenshot({ path: `${OUT}/${vp.n}-prodotto.jpg`, quality: 70 });
    await p.goto(B + previewPath + "/products/pasta-trafilata-al-bronzo");
    const price = await p.locator(".fs-price").first().textContent(); assert(!/€/.test(price || ""), "prezzo inventato: " + price);
    const add = p.getByRole("button", { name: /aggiungi|add to cart/i });
    await p.goto(B + previewPath + "/products/olio-extravergine-750-ml");
    if (await add.isEnabled()) { await add.click(); await p.goto(B + previewPath + "/cart"); assert(await p.getByRole("button", { name: /checkout|cassa|procedi/i }).isDisabled(), "checkout attivo!"); }
    await c.close(); return "ok";
  });
}
await step("QA su Vercel: messo in coda per il worker (niente browser su Vercel)", async () => {
  await page.goto(projectUrl);
  await page.getByRole("button", { name: "Esegui QA" }).click();
  await page.waitForURL(/qaQueued=1/, { timeout: 30000 });
  await page.getByText("QA completo messo in coda").waitFor(); return "in coda";
});
await step("worker Vercel con CRON_SECRET: lascia il QA al worker GitHub", async () => {
  const r = await anon.request.post(B + "/api/worker", { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` }, timeout: 120000 });
  assert(r.status() === 200, "HTTP " + r.status() + " " + (await r.text()).slice(0, 200)); return JSON.stringify(await r.json());
});
await step("export bundle/tema/csv", async () => {
  const id = new URL(projectUrl).pathname.split("/").pop(); const out = [];
  for (const t of ["theme", "csv", "bundle"]) { const r = await page.request.get(`${B}/api/projects/${id}/export?type=${t}`); assert(r.status() === 200, `${t} HTTP ${r.status()}`); out.push(`${t} ${(await r.body()).length}B`); }
  return out.join(", ");
});
await step("revoca link → 404", async () => {
  await page.goto(projectUrl); await page.getByRole("button", { name: "Revoca link" }).click(); await page.waitForLoadState("networkidle");
  const r = await anon.request.get(B + previewPath); assert(r.status() === 404, "HTTP " + r.status()); return "404";
});
await browser.close();
fs.writeFileSync(`${OUT}/results.json`, JSON.stringify({ at: new Date().toISOString(), projectUrl, results }, null, 2));
process.exit(results.every((r) => r.ok) ? 0 : 1);
