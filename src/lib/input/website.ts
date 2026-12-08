/**
 * Website extractor. Reads only public pages, honours robots.txt, goes through safeFetch (anti-SSRF).
 * Pure parsing (`parseHtml`, `parseShopifyProducts`) is separated from network for offline tests.
 */
import * as cheerio from "cheerio";
import { cleanText, detectInjection, safeHttpUrl } from "../security/sanitize";
import { robotsAllows, safeFetch } from "../security/ssrf";
import { emptySignals, type ExtractedProduct, type RawSignals } from "./types";

const SOCIAL_HOSTS: [RegExp, string][] = [
  [/instagram\.com/i, "instagram"], [/facebook\.com/i, "facebook"], [/tiktok\.com/i, "tiktok"],
  [/youtube\.com|youtu\.be/i, "youtube"], [/pinterest\./i, "pinterest"], [/linkedin\.com/i, "linkedin"],
  [/(twitter|x)\.com/i, "x"],
];

function abs(u: string | undefined, base: string): string | undefined {
  if (!u) return undefined;
  if (u.startsWith("data:")) return undefined;
  try {
    return safeHttpUrl(new URL(u.startsWith("//") ? "https:" + u : u, base).toString());
  } catch {
    return undefined;
  }
}

function normHex(c: string): string | undefined {
  c = c.trim().toLowerCase();
  let m = c.match(/^#([0-9a-f]{3})$/);
  if (m) return "#" + m[1].split("").map((x) => x + x).join("");
  m = c.match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/);
  if (m) return "#" + m[1];
  m = c.match(/^rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/);
  if (m) return "#" + [m[1], m[2], m[3]].map((x) => Math.min(255, Number(x)).toString(16).padStart(2, "0")).join("");
  return undefined;
}

export function extractCssSignals(css: string, into: RawSignals, evidencePrefix: string) {
  const counts = new Map(into.cssColors.map((c) => [c.hex, c.count]));
  for (const m of css.matchAll(/(#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\))/g)) {
    const h = normHex(m[1]);
    if (h) counts.set(h, (counts.get(h) || 0) + 1);
  }
  into.cssColors = [...counts.entries()].map(([hex, count]) => ({ hex, count })).sort((a, b) => b.count - a.count).slice(0, 40);
  for (const m of css.matchAll(/font-family\s*:\s*([^;}]+)/gi)) {
    const fam = m[1].split(",")[0].replace(/["']/g, "").trim();
    if (fam && !/^(var\(|inherit|initial|sans-serif|serif|monospace|system-ui|-apple-system|unset)/i.test(fam) && !into.fonts.some((f) => f.family === fam)) {
      into.fonts.push({ family: cleanText(fam, 60), evidence: `${evidencePrefix}: font-family ${cleanText(m[1], 80)}` });
    }
  }
}

export function parseHtml(html: string, baseUrl: string): RawSignals {
  const s = emptySignals();
  s.sourceUrl = baseUrl;
  const $ = cheerio.load(html);
  const meta = (sel: string) => $(sel).attr("content")?.trim();

  s.title = cleanText($("title").first().text(), 200) || undefined;
  s.description = cleanText(meta('meta[name="description"]') || meta('meta[property="og:description"]'), 500) || undefined;
  s.ogTitle = cleanText(meta('meta[property="og:title"]'), 200) || undefined;
  s.ogSiteName = cleanText(meta('meta[property="og:site_name"]'), 120) || undefined;
  s.ogImage = abs(meta('meta[property="og:image"]'), baseUrl);
  s.lang = ($("html").attr("lang") || "").slice(0, 2).toLowerCase() || undefined;
  const tc = normHex(meta('meta[name="theme-color"]') || "");
  if (tc) s.themeColor = tc;

  // logo candidates
  $("img").each((_, el) => {
    const src = $(el).attr("src") || $(el).attr("data-src");
    const alt = $(el).attr("alt") || "";
    const cls = `${$(el).attr("class") || ""} ${$(el).parent().attr("class") || ""} ${src || ""}`;
    const url = abs(src, baseUrl);
    if (!url) return;
    if (/logo/i.test(cls) || /logo/i.test(alt)) s.logoCandidates.push({ url, evidence: `img logo: ${cleanText(alt || src, 80)}` });
    else if (s.images.length < 60) s.images.push({ url, alt: cleanText(alt, 200) });
  });
  $('link[rel~="icon"], link[rel="apple-touch-icon"]').each((_, el) => {
    const url = abs($(el).attr("href"), baseUrl);
    if (url) s.logoCandidates.push({ url, evidence: `link rel=${$(el).attr("rel")}` });
  });

  // fonts from Google Fonts links
  $('link[href*="fonts.googleapis.com"]').each((_, el) => {
    const href = $(el).attr("href") || "";
    for (const m of href.matchAll(/family=([^&:]+)/g)) {
      const fam = decodeURIComponent(m[1]).replace(/\+/g, " ").split(":")[0];
      if (!s.fonts.some((f) => f.family === fam)) s.fonts.push({ family: cleanText(fam, 60), evidence: `Google Fonts link: ${fam}` });
    }
  });
  $("style").each((_, el) => extractCssSignals($(el).text(), s, "inline <style>"));
  $("[style]").slice(0, 300).each((_, el) => extractCssSignals($(el).attr("style") || "", s, "style attr"));

  $("h1, h2").slice(0, 20).each((_, el) => {
    const t = cleanText($(el).text(), 160);
    if (t) s.headings.push(t);
  });
  $("nav a, header a").slice(0, 40).each((_, el) => {
    const t = cleanText($(el).text(), 40);
    if (t && !s.navLabels.includes(t)) s.navLabels.push(t);
  });
  $("a[href]").each((_, el) => {
    const href = abs($(el).attr("href"), baseUrl);
    if (!href) return;
    for (const [re, platform] of SOCIAL_HOSTS) {
      if (re.test(href) && !s.socials.some((x) => x.url === href)) s.socials.push({ platform, url: href });
    }
  });

  // JSON-LD
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const data = JSON.parse($(el).text());
      const arr = Array.isArray(data) ? data : data["@graph"] ? data["@graph"] : [data];
      for (const d of arr) if (d && typeof d === "object") s.jsonLd.push(d);
    } catch {
      s.warnings.push("JSON-LD non valido ignorato");
    }
  });
  for (const d of s.jsonLd) {
    const t = String(d["@type"] || "");
    if (/Product/i.test(t)) {
      const p = jsonLdProduct(d, baseUrl);
      if (p) s.products.push(p);
    }
  }

  // platform detection
  if (/cdn\.shopify\.com|Shopify\.theme|myshopify\.com/.test(html)) s.platform = { name: "shopify", evidence: "riferimenti cdn.shopify.com / Shopify.theme nel codice HTML" };
  else if (/wp-content\/plugins\/woocommerce|woocommerce/i.test(html)) s.platform = { name: "woocommerce", evidence: "riferimenti woocommerce nel codice HTML" };
  else if (/static\.wixstatic\.com/.test(html)) s.platform = { name: "wix", evidence: "static.wixstatic.com nel codice HTML" };
  else if (/squarespace\.com|static1\.squarespace/.test(html)) s.platform = { name: "squarespace", evidence: "squarespace nel codice HTML" };
  else if (/prestashop/i.test(html)) s.platform = { name: "prestashop", evidence: "prestashop nel codice HTML" };
  else if (/wp-content\//.test(html)) s.platform = { name: "wordpress", evidence: "wp-content nel codice HTML" };

  $("script, style, noscript, svg").remove();
  const body = cleanText($("body").text(), 6000);
  s.bodySample = body;
  s.injectionFlagged = detectInjection(body) || detectInjection(s.description || "");
  if (s.injectionFlagged) s.warnings.push("Il testo della fonte contiene frasi simili a istruzioni per AI: trattate come dati e filtrate.");
  return s;
}

function num(x: unknown): number | undefined {
  const n = typeof x === "number" ? x : parseFloat(String(x ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : undefined;
}

function jsonLdProduct(d: Record<string, unknown>, base: string): ExtractedProduct | undefined {
  const name = cleanText(d.name, 255);
  if (!name) return undefined;
  const offersRaw = d.offers as unknown;
  const offers = (Array.isArray(offersRaw) ? offersRaw : offersRaw ? [offersRaw] : []) as Record<string, unknown>[];
  const imgs = (Array.isArray(d.image) ? d.image : d.image ? [d.image] : []) as unknown[];
  return {
    title: name,
    description: cleanText(d.description, 3000) || undefined,
    vendor: typeof d.brand === "object" && d.brand ? cleanText((d.brand as Record<string, unknown>).name, 120) : undefined,
    variants: (offers.length ? offers : [{}]).map((o) => ({
      title: cleanText(o.name, 100) || "Default",
      price: num(o.price ?? (o.priceSpecification as Record<string, unknown> | undefined)?.price),
      options: {},
      available: typeof o.availability === "string" ? /InStock/i.test(o.availability) : undefined,
      sku: o.sku ? cleanText(o.sku, 100) : undefined,
    })),
    currency: offers[0]?.priceCurrency ? String(offers[0].priceCurrency).toUpperCase().slice(0, 3) : undefined,
    images: imgs.map((i) => abs(typeof i === "string" ? i : String((i as Record<string, unknown>)?.url ?? ""), base)).filter(Boolean).map((url) => ({ url: url!, alt: name })),
    sourceUrl: abs(String(d.url ?? ""), base) || base,
    evidence: "JSON-LD schema.org/Product",
  };
}

/** Shopify public storefront endpoint /products.json (documented, public, read-only). */
export function parseShopifyProducts(json: unknown, origin: string): ExtractedProduct[] {
  const products = (json as { products?: Record<string, unknown>[] })?.products;
  if (!Array.isArray(products)) return [];
  return products.slice(0, 250).map((p) => {
    const options = ((p.options as { name: string; values: string[] }[]) || []).map((o) => ({ name: cleanText(o.name, 40), values: (o.values || []).map((v) => cleanText(v, 40)).slice(0, 50) }));
    const variants = ((p.variants as Record<string, unknown>[]) || []).slice(0, 100).map((v) => {
      const opts: Record<string, string> = {};
      options.forEach((o, i) => {
        const val = v[`option${i + 1}`];
        if (val != null && o.name !== "Title") opts[o.name] = cleanText(val, 40);
      });
      return {
        title: cleanText(v.title, 100) || "Default",
        price: num(v.price),
        compareAt: num(v.compare_at_price),
        options: opts,
        available: typeof v.available === "boolean" ? v.available : undefined,
        sku: v.sku ? cleanText(v.sku, 100) : undefined,
      };
    });
    const handle = cleanText(p.handle, 100);
    return {
      title: cleanText(p.title, 255),
      handle,
      description: cleanText(p.body_html, 3000),
      productType: cleanText(p.product_type, 120) || undefined,
      vendor: cleanText(p.vendor, 120) || undefined,
      tags: (Array.isArray(p.tags) ? p.tags : String(p.tags || "").split(",")).map((t: unknown) => cleanText(t, 60)).filter(Boolean).slice(0, 20),
      options: options.filter((o) => o.name !== "Title"),
      variants: variants.length ? variants : [{ title: "Default", options: {} }],
      images: ((p.images as Record<string, unknown>[]) || []).slice(0, 6).map((i) => ({ url: String(i.src || ""), alt: cleanText(i.alt || p.title, 200) })).filter((i) => safeHttpUrl(i.url)),
      sourceUrl: `${origin}/products/${handle}`,
      evidence: "Shopify /products.json pubblico",
    };
  });
}

export async function extractWebsite(url: string): Promise<RawSignals> {
  if (!(await robotsAllows(url))) {
    const s = emptySignals();
    s.sourceUrl = url;
    s.warnings.push("robots.txt non consente la lettura automatica: usare inserimento manuale o screenshot.");
    return s;
  }
  const res = await safeFetch(url);
  if (res.status >= 400) {
    const s = emptySignals();
    s.sourceUrl = url;
    s.warnings.push(`Il sito ha risposto HTTP ${res.status}`);
    return s;
  }
  const signals = parseHtml(res.text(), res.url);
  // external stylesheets (max 3, same caps)
  const $ = cheerio.load(res.text());
  const sheets = $('link[rel="stylesheet"]').map((_, el) => abs($(el).attr("href"), res.url)).get().filter(Boolean).slice(0, 3) as string[];
  for (const sheet of sheets) {
    try {
      const css = await safeFetch(sheet, { maxBytes: 1_500_000, timeoutMs: 8000, accept: "text/css" });
      if (css.status < 400) extractCssSignals(css.text(), signals, `CSS ${new URL(sheet).pathname.slice(0, 60)}`);
    } catch {
      signals.warnings.push(`Foglio di stile non leggibile: ${sheet.slice(0, 80)}`);
    }
  }
  if (signals.platform?.name === "shopify" && signals.products.length === 0) {
    try {
      const origin = new URL(res.url).origin;
      const pj = await safeFetch(`${origin}/products.json?limit=60`, { accept: "application/json", maxBytes: 4_000_000 });
      if (pj.status < 400) signals.products = parseShopifyProducts(JSON.parse(pj.text()), origin);
    } catch {
      signals.warnings.push("Catalogo Shopify pubblico non leggibile");
    }
  }
  return signals;
}
