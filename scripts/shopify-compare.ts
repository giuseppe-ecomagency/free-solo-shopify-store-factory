/**
 * Visual comparison: Store Factory preview vs the same theme rendered by Shopify.
 *   npm run shopify:compare -- --preview https://<app>/p/<token> --shopify "https://<store>.myshopify.com/?preview_theme_id=<id>" [--out dir] [--paths /,/collections/all]
 * Optional env: SHOPIFY_STOREFRONT_PASSWORD (password page of a development store), CHROMIUM_PATH, HTTPS_PROXY.
 * Read-only: opens pages and takes screenshots, never changes the store.
 */
import fs from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";
import { pixelDiff, verdict } from "../src/lib/shopify/visual-compare";

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const preview = arg("--preview"), shop = arg("--shopify");
if (!preview || !shop) { console.error("Uso: --preview <url anteprima> --shopify <url anteprima tema Shopify> [--out dir] [--paths /,/collections/all]"); process.exit(2); }
const out = arg("--out") ?? `compare-${Date.now()}`;
const paths = (arg("--paths") ?? "/").split(",");
const VIEWPORTS = [{ name: "desktop", width: 1366, height: 900 }, { name: "mobile", width: 390, height: 844 }];

function join(base: string, p: string) {
  const u = new URL(base);
  u.pathname = (u.pathname.replace(/\/$/, "") + p).replace(/\/+/g, "/") || "/";
  return u.toString();
}

async function shot(page: Page, url: string) {
  await page.goto(url, { waitUntil: "networkidle", timeout: 60000 });
  if (/\/password/.test(page.url()) && process.env.SHOPIFY_STOREFRONT_PASSWORD) {
    await page.fill('input[type="password"]', process.env.SHOPIFY_STOREFRONT_PASSWORD);
    await Promise.all([page.waitForNavigation({ timeout: 30000 }), page.keyboard.press("Enter")]);
    await page.goto(url, { waitUntil: "networkidle", timeout: 60000 });
  }
  // hide elements that legitimately differ (Shopify preview bar, demo banner, cookie banners)
  await page.addStyleTag({ content: "#preview-bar-iframe,#PBarNextFrameWrapper,.shopify-preview-bar,[data-testid=demo-banner],.fs-demo-banner,#shopify-pc__banner{display:none!important}" }).catch(() => {});
  await page.waitForTimeout(800);
  return page.screenshot({ fullPage: true });
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined });
  const report = [];
  try {
    for (const vp of VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      for (const p of paths) {
        const [a, b] = [await shot(page, join(preview, p)), await shot(page, join(shop, p))];
        const r = await pixelDiff(a, b, { width: vp.width > 800 ? 800 : vp.width });
        const tag = `${vp.name}${p.replace(/\W+/g, "_")}`;
        fs.writeFileSync(path.join(out, `${tag}-confronto.png`), r.sideBySidePng);
        report.push({ viewport: vp.name, path: p, verdict: verdict(r), diffPct: Math.round(r.diffRatio * 1000) / 10, meanDelta: Math.round(r.meanDelta * 10) / 10, hotBands: r.hotBands.map((h) => `${h.fromPct}-${h.toPct}% (${Math.round(h.ratio * 100)}%)`) });
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
  fs.writeFileSync(path.join(out, "report.json"), JSON.stringify(report, null, 2));
  console.table(report.map(({ hotBands, ...r }) => ({ ...r, zone: hotBands.join(" ") })));
  console.log(`Immagini (anteprima | differenze | Shopify) in ${out}/`);
})().catch((e) => { console.error(String(e?.message ?? e)); process.exit(1); });
