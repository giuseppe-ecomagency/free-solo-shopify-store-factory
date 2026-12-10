/**
 * Quality Engine. Static checks on the StoreSpec + Shopify export, and browser checks with
 * Playwright on the live preview (desktop + mobile screenshots, overflow, broken images, console
 * errors, accessibility basics, performance, above-the-fold composition, typography, image upscaling).
 *
 * Two layers in every report:
 *  - legacy technical score (`score`/`passed`, one global number vs `qa_threshold`): drives the worker
 *    chain (sales drafts) and the auto-regeneration for contrast / low distinctness, as before;
 *  - Commercial QA (`dimensions`, version 2): six separate dimensions with their own score/status/issues
 *    (see ./dimensions.ts) used by the "Pronta per l'invio al cliente" gate together with the human
 *    visual review (./review.ts). Old reports without `dimensions` are shown as "legacy".
 */
import { browserAvailable } from "../runtime";
import { putAsset } from "../assets/store";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { StoreSpec } from "../schema/store";
import { contrast } from "../brand/color";
import { compileTheme } from "../shopify/compile";
import { detectInjection } from "../security/sanitize";
import { TENANT, audit, id, nowIso, repo } from "../db";
import { latestDna, latestSpec } from "../pipeline";
import { SIMILARITY_LIMIT, coherence, nearest } from "./distinct";
import type { StoreSpec as Spec } from "../schema/store";
import { getSetting, setSetting } from "../queue/engine";
import { ARCHETYPES } from "../creative/archetypes";
import { getIndustry } from "../industry/registry";
import { evaluateDimensions, type DimensionId, type DimensionResult, type ImageCensus } from "./dimensions";
import { getThresholds } from "./review";

export interface Issue {
  check: string;
  severity: "blocker" | "major" | "minor";
  message: string;
  where?: string;
}

export interface QaReport {
  projectId: string;
  specVersion: number;
  score: number;
  passed: boolean;
  threshold: number;
  issues: Issue[];
  checks: Record<string, { ok: boolean; detail?: string }>;
  screenshots: { name: string; assetId: string; viewport: string }[];
  metrics: Record<string, number>;
  autoRegenerate?: boolean;
  suggestedArchetype?: string;
  /** creative style differing from both this preview and the most similar one */
  distinctAlternative?: string;
  browser: "ok" | "skipped" | "error";
  browserNote?: string;
  /** 2 = report with the six Commercial QA dimensions; absent = legacy single-score report */
  version?: 2;
  dimensions?: Record<DimensionId, DimensionResult>;
  images?: ImageCensus;
  createdAt?: string;
}

const WEIGHT = { blocker: 25, major: 8, minor: 2 };

export function staticChecks(spec: StoreSpec): { issues: Issue[]; checks: QaReport["checks"] } {
  const issues: Issue[] = [];
  const checks: QaReport["checks"] = {};
  const c = spec.tokens.colors;
  const pairs: [string, string, string, number][] = [
    ["testo/sfondo", c.text, c.background, 4.5],
    ["testo secondario/sfondo", c.mutedText, c.background, 4.5],
    ["testo su primario", c.onPrimary, c.primary, 4.5],
    ["primario/sfondo (UI)", c.primary, c.background, 3],
    ["testo/superficie", c.text, c.surface, 4.5],
  ];
  for (const [name, fg, bg, min] of pairs) {
    const r = contrast(fg, bg);
    if (r < min) issues.push({ check: "contrast", severity: min >= 4.5 ? "blocker" : "major", message: `Contrasto ${name} ${r.toFixed(2)}:1 < ${min}:1` });
  }
  checks.contrast = { ok: !issues.some((i) => i.check === "contrast") };

  // internal links
  const handles = { collections: new Set(spec.collections.map((x) => x.handle)), products: new Set(spec.products.map((p) => p.handle)), pages: new Set(spec.pages.filter((p) => p.handle).map((p) => p.handle!)) };
  const hrefs: string[] = [];
  for (const n of [...spec.navigation.main, ...spec.navigation.footer]) hrefs.push(n.href, ...(n.children ?? []).map((x) => x.href));
  for (const p of spec.pages) for (const s of p.sections) {
    for (const k of ["cta_link"]) if (typeof s.settings[k] === "string") hrefs.push(s.settings[k] as string);
    if (typeof s.settings.collection === "string" && s.settings.collection !== "__related__") hrefs.push(`/collections/${s.settings.collection}`);
    for (const b of s.blocks) if (typeof b.settings.collection === "string") hrefs.push(`/collections/${b.settings.collection}`);
    for (const b of s.blocks) if (typeof b.settings.products === "string") for (const h of (b.settings.products as string).split(",").filter(Boolean)) hrefs.push(`/products/${h}`);
  }
  for (const h of hrefs) {
    const m = h.match(/^\/(collections|products|pages)\/([^/?#]+)/);
    if (m && !(handles[m[1] as keyof typeof handles] as Set<string>).has(m[2])) issues.push({ check: "links", severity: "blocker", message: `Link interno rotto: ${h}` });
    else if (!m && !["/", "/search", "/cart", "/collections"].includes(h) && !h.startsWith("/#") && !h.startsWith("http")) issues.push({ check: "links", severity: "minor", message: `Link non verificabile: ${h}` });
  }
  checks.links = { ok: !issues.some((i) => i.check === "links" && i.severity === "blocker"), detail: `${hrefs.length} link controllati` };

  // images
  let missing = 0;
  for (const p of spec.products) if (!p.images.length || p.images.some((i) => !i.url)) missing++;
  if (missing) issues.push({ check: "images", severity: "major", message: `${missing} prodotti senza immagine` });
  const placeholderOnly = spec.products.every((p) => p.images.every((i) => i.license === "placeholder"));
  if (placeholderOnly) issues.push({ check: "images", severity: "minor", message: "Solo immagini segnaposto: caricare foto autorizzate per un concept più convincente." });
  const unlicensed = spec.products.flatMap((p) => p.images).filter((i) => !["placeholder", "operator-uploaded", "brand-owned-pending", "licensed"].includes(i.license));
  if (unlicensed.length) issues.push({ check: "licenses", severity: "blocker", message: "Immagini senza licenza registrata" });
  checks.images = { ok: missing === 0 };
  checks.licenses = { ok: unlicensed.length === 0 };

  // accuracy: no invented commercial data
  for (const p of spec.products) {
    if (p.isDemo && p.variants.some((v) => v.price !== null)) issues.push({ check: "accuracy", severity: "blocker", message: `Prezzo inventato su prodotto illustrativo: ${p.title}` });
    if (!p.isDemo && p.prov.kind === "proposed") issues.push({ check: "accuracy", severity: "blocker", message: `Prodotto non documentato senza marcatura demo: ${p.title}` });
  }
  for (const s of spec.pages.flatMap((p) => p.sections).filter((s) => s.type === "testimonials" && !s.disabled)) {
    for (const b of s.blocks) if (!b.settings.source_url) issues.push({ check: "accuracy", severity: "blocker", message: "Recensione senza fonte" });
  }
  checks.accuracy = { ok: !issues.some((i) => i.check === "accuracy") };

  // copy quality
  const home = spec.pages.find((p) => p.template === "index")!;
  const hero = home.sections.find((s) => s.type === "hero");
  const texts = home.sections.flatMap((s) => [s.settings.heading, s.settings.subheading, s.settings.text]).filter((x): x is string => typeof x === "string");
  if (!hero) issues.push({ check: "copy", severity: "major", message: "Hero mancante" });
  else {
    const h = String(hero.settings.heading);
    if (h.length < 4 || h.length > 90) issues.push({ check: "copy", severity: "major", message: `Headline di lunghezza anomala (${h.length})` });
  }
  for (const t of texts) {
    if (/\{[a-z]+\}|undefined|null|lorem ipsum/i.test(t)) issues.push({ check: "copy", severity: "blocker", message: `Testo con segnaposto non risolto: "${t.slice(0, 60)}"` });
    if (detectInjection(t)) issues.push({ check: "copy", severity: "blocker", message: "Testo con istruzioni sospette (prompt injection)" });
  }
  if (spec.brand.name === "Brand") issues.push({ check: "copy", severity: "major", message: "Nome del brand non identificato" });
  checks.copy = { ok: !issues.some((i) => i.check === "copy" && i.severity !== "minor") };

  // demo disclaimer
  if (!spec.disclaimers[0]?.match(/concept|demo|dimostrativ/i)) issues.push({ check: "disclaimer", severity: "blocker", message: "Avviso di concept dimostrativo mancante" });
  checks.disclaimer = { ok: !issues.some((i) => i.check === "disclaimer") };

  // Shopify export coherence (structural parity)
  try {
    const files = compileTheme(spec);
    const t = JSON.parse(files["templates/index.json"]);
    const themeOrder = t.order.filter((x: string) => !t.sections[x].disabled).map((x: string) => t.sections[x].type).join(",");
    const previewOrder = home.sections.filter((s) => !s.disabled && s.type !== "announcement-bar").map((s) => s.type).join(",");
    if (themeOrder !== previewOrder) issues.push({ check: "shopify-parity", severity: "major", message: "Sequenza sezioni diversa tra anteprima e tema" });
    checks["shopify-parity"] = { ok: themeOrder === previewOrder, detail: `${Object.keys(files).length} file tema` };
  } catch (e) {
    issues.push({ check: "shopify-parity", severity: "blocker", message: `Compilazione tema fallita: ${(e as Error).message}` });
    checks["shopify-parity"] = { ok: false };
  }
  return { issues, checks };
}

export function scoreOf(issues: Issue[]) {
  return Math.max(0, 100 - issues.reduce((a, i) => a + WEIGHT[i.severity], 0));
}

/* ------------------------------------------------------------ browser checks */

export async function launchBrowser() {
  const { chromium } = await import("playwright");
  try {
    return await chromium.launch();
  } catch {
    return await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || "/opt/pw-browsers/chromium", args: ["--no-sandbox"] });
  }
}

export async function screenshotPreview(baseUrl: string, token: string, pages: { name: string; path: string }[], viewports = [{ name: "desktop", width: 1440, height: 900 }, { name: "mobile", width: 390, height: 844 }]) {
  const browser = await launchBrowser();
  const shots: { name: string; viewport: string; png: Buffer; metrics: Record<string, number>; issues: Issue[] }[] = [];
  try {
    for (const vp of viewports) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, isMobile: vp.name === "mobile", hasTouch: vp.name === "mobile" });
      const page = await ctx.newPage();
      const consoleErrors: string[] = [];
      page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text().slice(0, 200)));
      for (const pg of pages) {
        const issues: Issue[] = [];
        const t0 = Date.now();
        const res = await page.goto(`${baseUrl}/p/${token}${pg.path}`, { waitUntil: "networkidle", timeout: 45_000 });
        const loadMs = Date.now() - t0;
        if (!res || res.status() >= 400) issues.push({ check: "http", severity: "blocker", message: `HTTP ${res?.status()} su ${pg.path}`, where: vp.name });
        const robots = res?.headers()["x-robots-tag"] ?? "";
        if (!/noindex/.test(robots)) issues.push({ check: "noindex", severity: "blocker", message: "Header X-Robots-Tag noindex mancante", where: pg.path });
        const m = await page.evaluate(() => {
          const doc = document.documentElement;
          const imgs = Array.from(document.images);
          const broken = imgs.filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.src.slice(0, 80));
          const noAlt = imgs.filter((i) => !i.hasAttribute("alt")).length;
          const unnamedButtons = Array.from(document.querySelectorAll("button, a")).filter((b) => !(b.textContent || "").trim() && !b.getAttribute("aria-label") && !b.querySelector("img[alt]:not([alt=''])")).length;
          const overflowEls = Array.from(document.querySelectorAll("body *")).filter((e) => {
            const r = e.getBoundingClientRect();
            return r.width > 0 && r.right > window.innerWidth + 2 && getComputedStyle(e).position !== "fixed" && !e.closest(".fs-gallery--carousel, .fs-table-wrap, .fs-nav__sub");
          }).length;
          const smallTargets = Array.from(document.querySelectorAll("a, button")).filter((e) => {
            const r = e.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && (r.height < 24 || r.width < 24) && getComputedStyle(e).display !== "inline";
          }).length;
          return {
            scrollWidth: doc.scrollWidth, innerWidth: window.innerWidth, broken, noAlt, unnamedButtons, overflowEls, smallTargets,
            domNodes: document.getElementsByTagName("*").length,
            lang: doc.lang || document.querySelector("[lang]")?.getAttribute("lang") || "",
            banner: !!document.querySelector("[data-testid=demo-banner]"),
            h1: document.querySelectorAll("h1").length,
            // checkout must stay disabled in a demo
            checkoutEnabled: Array.from(document.querySelectorAll("button, a, input[type=submit]")).filter((e) => /checkout|cassa|procedi all|completa l.ordine|paga ora|pay now/i.test((e.textContent || (e as HTMLInputElement).value || "").trim()) && !(e as HTMLButtonElement).disabled && e.getAttribute("aria-disabled") !== "true").length,
            navLinks: document.querySelectorAll("header a[href], nav a[href]").length,
            screens: Math.round((doc.scrollHeight / Math.max(1, window.innerHeight)) * 10) / 10,
            // above the fold (first viewport)
            fold: (() => {
              const h1 = document.querySelector("h1")?.getBoundingClientRect();
              const cta = Array.from(document.querySelectorAll(".fs-hero .fs-btn, .fs-hero a, main .fs-btn")).map((e) => e.getBoundingClientRect()).find((r) => r.width > 0);
              const media = document.querySelector(".fs-hero__media")?.getBoundingClientRect();
              const vis = media ? Math.max(0, Math.min(media.bottom, window.innerHeight) - Math.max(media.top, 0)) * Math.max(0, Math.min(media.right, window.innerWidth) - Math.max(media.left, 0)) : 0;
              return { h1: !!h1 && h1.top >= 0 && h1.bottom <= window.innerHeight, cta: !!cta && cta.top < window.innerHeight && cta.bottom > 0, media: Math.round((vis / (window.innerWidth * window.innerHeight)) * 100) };
            })(),
            // typography rendered
            fonts: new Set(Array.from(document.querySelectorAll("h1, h2, h3, p, li, a, button")).filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => getComputedStyle(e).fontFamily.split(",")[0].replace(/["']/g, "").trim().toLowerCase())).size,
            h1Size: parseFloat(getComputedStyle(document.querySelector("h1") ?? document.body).fontSize),
            bodySize: Math.min(...Array.from(document.querySelectorAll("main p, .fs-section p")).filter((e) => (e as HTMLElement).offsetParent !== null && (e.textContent || "").trim().length > 40).map((e) => parseFloat(getComputedStyle(e).fontSize)).concat([99])),
            // radii coherence on interactive elements and cards
            radii: new Set(Array.from(document.querySelectorAll(".fs-btn, .fs-card__media, .fs-tile, .fs-input")).map((e) => getComputedStyle(e).borderTopLeftRadius)).size,
            // raster images shown larger than their intrinsic size (blurry)
            upscaled: imgs.filter((i) => i.naturalWidth > 0 && !/^data:image\/svg|\.svg(\?|$)/.test(i.currentSrc || i.src) && i.getBoundingClientRect().width > i.naturalWidth * 1.15).length,
          };
        });
        if (m.scrollWidth > m.innerWidth + 2) issues.push({ check: "overflow", severity: "blocker", message: `Scroll orizzontale (${m.scrollWidth}px > ${m.innerWidth}px)`, where: `${vp.name} ${pg.path || "/"}` });
        if (m.overflowEls > 0) issues.push({ check: "overflow", severity: "minor", message: `${m.overflowEls} elementi oltre il bordo`, where: `${vp.name} ${pg.path}` });
        if (m.broken.length) issues.push({ check: "images", severity: "major", message: `Immagini non caricate: ${m.broken.join(", ")}`, where: `${vp.name} ${pg.path}` });
        if (m.noAlt) issues.push({ check: "a11y", severity: "minor", message: `${m.noAlt} immagini senza alt`, where: pg.path });
        if (m.unnamedButtons) issues.push({ check: "a11y", severity: "minor", message: `${m.unnamedButtons} link/pulsanti senza nome accessibile`, where: pg.path });
        if (!m.lang) issues.push({ check: "a11y", severity: "minor", message: "Lingua del documento non dichiarata" });
        if (m.h1 !== 1) issues.push({ check: "a11y", severity: "minor", message: `${m.h1} titoli H1 (atteso 1)`, where: pg.path });
        if (!m.banner) issues.push({ check: "disclaimer", severity: "blocker", message: "Banner concept dimostrativo non visibile", where: pg.path });
        if (loadMs > 6000) issues.push({ check: "performance", severity: "minor", message: `Caricamento lento ${loadMs} ms`, where: `${vp.name} ${pg.path}` });
        if (m.domNodes > 3000) issues.push({ check: "performance", severity: "minor", message: `DOM pesante (${m.domNodes} nodi)` });
        const at = `${vp.name} ${pg.path || "/"}`;
        if (m.checkoutEnabled) issues.push({ check: "checkout", severity: "blocker", message: "Pulsante di checkout attivo: nella demo deve restare disattivato", where: at });
        if (!m.navLinks) issues.push({ check: "nav", severity: "major", message: "Nessun link di navigazione visibile", where: at });
        if (m.upscaled) issues.push({ check: "image-quality", severity: "major", message: `${m.upscaled} immagini ingrandite oltre la loro risoluzione (sgranate)`, where: at });
        if (m.fonts > 3) issues.push({ check: "typography", severity: "major", message: `${m.fonts} famiglie di caratteri visibili (massimo 2-3)`, where: at });
        if (m.bodySize < 14) issues.push({ check: "typography", severity: "minor", message: `Testo dei paragrafi a ${m.bodySize}px`, where: at });
        if (m.radii > 3) issues.push({ check: "radius", severity: "minor", message: `${m.radii} raggi d’angolo diversi su bottoni/card/campi`, where: at });
        if (vp.name === "mobile" && m.smallTargets > 5) issues.push({ check: "a11y", severity: "minor", message: `${m.smallTargets} elementi toccabili più piccoli di 24px`, where: at });
        if (pg.name === "home") {
          if (!m.fold.h1) issues.push({ check: "fold", severity: "major", message: "Titolo principale non interamente visibile nella prima schermata", where: vp.name });
          if (!m.fold.cta) issues.push({ check: "fold", severity: "major", message: "Nessun invito all’azione nella prima schermata", where: vp.name });
          if (m.fold.media < 15 && vp.name === "desktop") issues.push({ check: "fold", severity: "minor", message: `Immagine dell’hero poco presente nella prima schermata (${m.fold.media}%)`, where: vp.name });
          if (vp.name === "mobile" && (m.h1Size < 26 || m.h1Size > 64)) issues.push({ check: "typography", severity: "minor", message: `Titolo H1 a ${Math.round(m.h1Size)}px su mobile`, where: vp.name });
          if (vp.name === "desktop" && m.h1Size < 34) issues.push({ check: "typography", severity: "minor", message: `Titolo H1 a ${Math.round(m.h1Size)}px su desktop: poca gerarchia`, where: vp.name });
          if (m.screens > 16) issues.push({ check: "density", severity: "minor", message: `Home lunga ${m.screens} schermate`, where: vp.name });
        }
        // trigger lazy-loaded images before a full-page capture
        await page.evaluate(async () => {
          for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); }
          window.scrollTo(0, 0);
        });
        const png = await page.screenshot({ fullPage: pg.name === "home", type: "jpeg", quality: 72 } as Parameters<typeof page.screenshot>[0]);
        shots.push({ name: pg.name, viewport: vp.name, png: png as Buffer, metrics: { loadMs, domNodes: m.domNodes, smallTargets: m.smallTargets, screens: m.screens, upscaled: m.upscaled, fonts: m.fonts }, issues });
      }
      if (consoleErrors.length) shots[shots.length - 1].issues.push({ check: "console", severity: "minor", message: `${consoleErrors.length} errori console: ${consoleErrors[0]}`, where: vp.name });
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
  return shots;
}

export async function runQa(projectId: string, opts: { screenshots?: boolean; baseUrl?: string } = {}): Promise<QaReport> {
  const r = repo();
  const spec = await latestSpec(projectId);
  if (!spec) throw new Error("Spec non trovata");
  const threshold = await getSetting("qa_threshold", 80);
  const { issues, checks } = staticChecks(spec);
  const staticIssues = [...issues];
  const report: QaReport = { projectId, specVersion: spec.version, score: 0, passed: false, threshold, issues, checks, screenshots: [], metrics: {}, browser: "skipped", version: 2 };
  await brandChecks(spec, report);
  const brandIssues = issues.slice(staticIssues.length);
  const browserStart = issues.length;
  const baseUrl = opts.baseUrl ?? process.env.QA_BASE_URL;
  if (opts.screenshots && !browserAvailable()) {
    report.browserNote = "Browser non disponibile in questo ambiente: screenshot e controlli browser li esegue il worker";
    issues.push({ check: "browser", severity: "minor", message: report.browserNote });
  } else if (opts.screenshots && baseUrl) {
    const preview = await r.get("previews", { project_id: projectId, revoked: 0 });
    if (preview) {
      try {
        const prod = spec.products.find((p) => !p.isDemo) ?? spec.products[0];
        const coll = spec.collections.find((c) => c.kind === "category" && c.handle !== "all") ?? spec.collections[0];
        const shots = await screenshotPreview(baseUrl, preview.token as string, [{ name: "home", path: "" }, { name: "collection", path: `/collections/${coll.handle}` }, { name: "product", path: `/products/${prod.handle}` }, { name: "cart", path: "/cart" }]);
        for (const s of shots) {
          const { id: aid } = await putAsset({ bytes: s.png, kind: `screenshot-${s.viewport}-${s.name}`, projectId, license: "operator-uploaded", name: `${s.viewport}-${s.name}`, maxWidth: 1440 });
          report.screenshots.push({ name: s.name, assetId: aid, viewport: s.viewport });
          issues.push(...s.issues);
          for (const [k, v] of Object.entries(s.metrics)) report.metrics[`${s.viewport}.${s.name}.${k}`] = v;
        }
        report.browser = "ok";
        checks.responsive = { ok: !issues.some((i) => i.check === "overflow" && i.severity !== "minor") };
        checks.a11y = { ok: !issues.some((i) => i.check === "a11y" && i.severity !== "minor") };
        checks.performance = { ok: !issues.some((i) => i.check === "performance") };
      } catch (e) {
        report.browser = "error";
        report.browserNote = (e as Error).message.slice(0, 300);
        issues.push({ check: "browser", severity: "major", message: `Controlli browser non eseguiti: ${report.browserNote}` });
      }
    } else {
      report.browserNote = "Nessun link di anteprima attivo (revocato o scaduto): screenshot e controlli browser saltati";
      issues.push({ check: "browser", severity: "minor", message: report.browserNote });
    }
  } else if (opts.screenshots) {
    report.browserNote = "QA_BASE_URL non configurato: screenshot e controlli browser saltati";
    issues.push({ check: "browser", severity: "minor", message: report.browserNote });
  }
  // Commercial QA: six dimensions (the browser issues are those added after the static/brand ones)
  const dna = await latestDna(projectId);
  const assetLicenses = await licensesOfAssets(spec);
  const { dimensions, images } = evaluateDimensions(spec, dna, { static: staticIssues, brand: brandIssues, browser: issues.slice(browserStart), browserStatus: report.browser, metrics: report.metrics }, { thresholds: await getThresholds(), assetLicenses });
  report.dimensions = dimensions;
  report.images = images;
  report.createdAt = nowIso();
  report.score = scoreOf(issues);
  report.passed = report.score >= threshold && !issues.some((i) => i.severity === "blocker");
  // a near-copy of another preview is not ready for sales, even with a good score
  if (report.checks.distinct && !report.checks.distinct.ok) report.passed = false;
  const regens = await getSetting<number>(`autoregen:${projectId}`, 0);
  if (!report.passed && regens < 2) {
    if (issues.some((i) => i.check === "contrast")) report.suggestedArchetype = "modern-minimal";
    else if (report.checks.distinct && !report.checks.distinct.ok) report.suggestedArchetype = report.distinctAlternative;
    report.autoRegenerate = !!report.suggestedArchetype;
    if (report.autoRegenerate) await setSetting(`autoregen:${projectId}`, regens + 1);
  }
  await r.insert("qa_reports", { id: id(), tenant_id: TENANT(), project_id: projectId, spec_version: spec.version, score: report.score, passed: report.passed ? 1 : 0, data: report, created_at: nowIso() });
  await r.update("projects", { id: projectId }, { quality_score: report.score, status: report.passed ? "qa-passed" : "qa-blocked", updated_at: nowIso() });
  await audit("qa.run", projectId, { score: report.score, passed: report.passed, dimensions: Object.fromEntries(Object.values(dimensions).map((d) => [d.id, `${d.score}:${d.status}`])) });
  return report;
}

/** Licences of /api/assets/<id> images referenced by the spec, read from the assets table. */
async function licensesOfAssets(spec: Spec): Promise<Record<string, string>> {
  const urls = new Set<string>();
  const add = (u: unknown) => typeof u === "string" && /^\/api\/assets\/[0-9a-zA-Z-]+$/.test(u) && urls.add(u);
  for (const p of spec.pages) for (const s of p.sections) {
    add(s.settings.image);
    for (const b of s.blocks) add(b.settings.image);
  }
  for (const p of spec.products) p.images.forEach((i) => add(i.url));
  const out: Record<string, string> = {};
  for (const u of [...urls].slice(0, 200)) {
    const row = await repo().get("assets", { id: u.split("/").pop()!, tenant_id: TENANT() });
    if (row?.license) out[u] = String(row.license);
  }
  return out;
}

/** Brand coherence (vs its own DNA) and distinctness (vs the other previews of the tenant). */
export async function brandChecks(spec: Spec, report: QaReport) {
  const dna = await latestDna(spec.projectId);
  if (dna) {
    const c = coherence(spec, dna);
    report.issues.push(...c.issues);
    report.metrics.coherence = c.score;
    report.checks.coherence = { ok: !c.issues.some((i) => i.severity !== "minor"), detail: Object.entries(c.checks).map(([k, v]) => `${k} ${v ? "ok" : "no"}`).join(", ") };
  }
  // latest spec per other project (newest first, bounded so mass batches stay cheap)
  const rows = await repo().list("store_specs", { where: { tenant_id: TENANT() }, order: "created_at desc", limit: 150 });
  const seen = new Set<string>([spec.projectId]);
  const others: Spec[] = [];
  for (const row of rows) {
    const pid = row.project_id as string;
    if (seen.has(pid)) continue;
    seen.add(pid);
    others.push(row.data as Spec);
  }
  const n = nearest(spec, others);
  report.metrics.compared = others.length;
  if (n) {
    report.metrics.maxSimilarity = Math.round(n.score * 100);
    const ok = n.score < SIMILARITY_LIMIT;
    const top = Object.entries(n.parts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(", ");
    report.checks.distinct = { ok, detail: `Anteprima più simile: ${n.brand} (${Math.round(n.score * 100)}%; ${top})` };
    if (!ok) {
      const near = others.find((o) => o.projectId === n.projectId);
      const used = new Set([spec.tokens.archetype, near?.tokens.archetype]);
      const pref = getIndustry(spec.industry.id).archetypes ?? [];
      report.distinctAlternative = [...pref, ...ARCHETYPES.map((a) => a.id)].find((a) => !used.has(a));
    }
    if (!ok) report.issues.push({ check: "distinct", severity: "major", message: `Anteprima troppo simile a “${n.brand}” (${Math.round(n.score * 100)}%): ${top}` });
  } else report.checks.distinct = { ok: true, detail: "Nessun’altra anteprima da confrontare" };
}

export function tmpDir(prefix: string) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}
