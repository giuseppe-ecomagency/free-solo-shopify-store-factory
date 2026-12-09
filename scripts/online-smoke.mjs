// Online smoke test of the deployed app (creates one test project with invented data, then revokes its link).
// Usage: APP_URL=https://... SESSION_SECRET=... CRON_SECRET=... node scripts/online-smoke.mjs <output-dir>
// Secrets are read from the environment and never printed. Uses HTTPS_PROXY when set.
import { createRequire } from "node:module";
import crypto from "node:crypto";
import fs from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const sharp = require("sharp");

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

// Session format user.exp.epoch (epoch = SESSION_EPOCH, 0 unless "Esci da tutti i dispositivi" was used)
function sign(user, ttlH = 2, legacy = false) {
  const payload = legacy ? `${user}.${Date.now() + ttlH * 3600_000}` : `${user}.${Date.now() + ttlH * 3600_000}.${process.env.SESSION_EPOCH || 0}`;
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
await step("sicurezza: header (CSP frame-ancestors, referrer, permissions)", async () => {
  const r = await anon.request.get(B + "/login"); const h = r.headers();
  assert(/frame-ancestors 'self'/.test(h["content-security-policy"] || ""), "CSP mancante");
  assert(h["referrer-policy"] && h["permissions-policy"] && h["x-content-type-options"] === "nosniff", "header mancanti");
  return "ok";
});
await step("sicurezza: token di sessione vecchio formato rifiutato", async () => {
  const c = await browser.newContext(); await c.addCookies([{ name: "fs_session", value: sign("admin", 2, true), domain: new URL(B).hostname, path: "/", httpOnly: true, secure: true, sameSite: "Lax" }]);
  const p = await c.newPage(); await p.goto(B + "/dashboard"); const u = p.url(); await c.close(); assert(/\/login/.test(u), "accettato: " + u); return "→ login";
});
await step("API Client Radar: senza token configurato → 503, token errato → 401/503", async () => {
  const r = await anon.request.post(B + "/api/radar", { headers: { authorization: "Bearer prova-token-sbagliato" }, data: { profiles: [] } });
  assert([401, 503].includes(r.status()), "HTTP " + r.status()); return "HTTP " + r.status();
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
  // synthetic test image (generated here, not a real brand asset): verifies upload → compression → storage
  const png = await sharp({ create: { width: 2400, height: 3000, channels: 3, background: "#e9e2d0" } }).composite([{ input: { create: { width: 1200, height: 1600, channels: 3, background: "#556b2f" } }, left: 600, top: 700 }]).png().toBuffer();
  await page.locator('input[name="images"]').setInputFiles({ name: "prova-prodotto.png", mimeType: "image/png", buffer: png });
  await page.locator('select[name="imageKind"]').selectOption("product");
  await page.locator('input[name="rights"]').check();
  await page.locator('select[name="assetPolicy"]').selectOption("brand-owned-demo");
  const t0 = Date.now();
  await page.getByRole("button", { name: "Genera anteprima" }).click();
  await page.waitForURL(/\/dashboard\/projects\/[0-9a-f-]{36}/, { timeout: 90000 });
  projectUrl = page.url(); previewPath = (await page.locator("section code").first().textContent()).trim();
  await page.screenshot({ path: `${OUT}/progetto.png`, fullPage: true });
  return `${Date.now() - t0}ms, link ${previewPath.slice(0, 12)}…`;
});
await step("archivio immagini: asset compresso, ETag e 304 (Supabase Storage)", async () => {
  const p = await ctx.newPage(); await p.goto(B + previewPath);
  const src = await p.evaluate(() => [...document.querySelectorAll("img")].map((i) => i.getAttribute("src")).find((x) => /\/api\/assets\/[0-9a-f-]{36}/.test(x || "")));
  await p.close(); assert(src, "nessuna immagine caricata nell'anteprima");
  const url = new URL(src, B).toString();
  const a = await anon.request.get(url); assert(a.status() === 200, "HTTP " + a.status());
  const h = a.headers(); const body = await a.body();
  assert(h.etag && /immutable/.test(h["cache-control"] || ""), "cache header mancanti");
  const b = await anon.request.get(url, { headers: { "if-none-match": h.etag } }); assert(b.status() === 304, "revalidation HTTP " + b.status());
  const meta = await sharp(body).metadata();
  return `${h["content-type"]} ${body.length}B ${meta.width}x${meta.height} (origine 2400x3000 PNG), 304 ok`;
});
await step("modifica rapida di una sezione (hero) → anteprima aggiornata", async () => {
  await page.goto(projectUrl);
  const heroInput = page.locator('input[name$="_heading"]').first();
  const nuovo = "Titolo modificato dalla prova online";
  await heroInput.fill(nuovo);
  const id = (await heroInput.getAttribute("name")).replace(/^s_/, "").replace(/_heading$/, "");
  await page.locator(`button[value="save:${id}"]`).click();
  await page.waitForURL(/saved=1/, { timeout: 30000 });
  const r = await anon.request.get(B + previewPath); const html = await r.text();
  assert(html.includes(nuovo), "titolo non presente nell'anteprima"); return "ok";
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
