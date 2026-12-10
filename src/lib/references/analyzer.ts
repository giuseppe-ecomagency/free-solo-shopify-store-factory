/**
 * Visual Reference Engine — analyzer for reference URLs given by the operator.
 *
 * Fetching: robots.txt honoured, SSRF guard (safeFetch), size/time caps, identifies as a bot (safeFetch UA).
 * Output: ABSTRACT features only (section order/types, hero type, nav structure, CTA count above the fold,
 * font families and heading/body size ratio, colour usage ratios, grid columns, image aspect ratios,
 * whitespace density) + takeaway sentences written by the engine. The HTML, CSS, texts and images of
 * the reference are NEVER stored nor reused: inspiration only.
 */
import * as cheerio from "cheerio";
import type { Element } from "domhandler";
import { isNeutral, saturation } from "../brand/color";
import { BlockedUrlError, robotsAllows, safeFetch } from "../security/ssrf";
import { cleanText, safeHttpUrl } from "../security/sanitize";

export type RefSectionType = "hero" | "carousel" | "product-grid" | "collection-list" | "image-with-text" | "rich-text" | "video" | "testimonials" | "newsletter" | "usp-bar" | "logo-list" | "lookbook" | "faq" | "other";

export interface ReferenceFeatures {
  url: string; // origin + path only
  analyzedAt: string;
  sections: RefSectionType[];
  heroType: "video" | "carousel" | "split" | "full-bleed-image" | "type-led" | "none";
  nav: { topItems: number; depth: number; megaMenu: boolean };
  ctaAboveFold: number;
  fonts: { families: string[]; headingBodyRatio?: number };
  colors: { neutralShare: number; accentShare: number; darkBackground: boolean; distinctAccents: number };
  gridColumns?: number;
  imageAspect: { portrait: number; square: number; landscape: number; sample: number };
  whitespace: { score: number; label: "airy" | "balanced" | "dense"; avgSectionPaddingPx?: number; wordsPerSection: number };
  takeaways: string[];
  warnings: string[];
}

/* ------------------------------------------------------------------ CSS helpers */

const px = (v: string): number | undefined => {
  const m = v.trim().match(/^(-?\d*\.?\d+)(px|rem|em)?/);
  if (!m) return undefined;
  const n = parseFloat(m[1]);
  return m[2] === "rem" || m[2] === "em" ? n * 16 : n;
};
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
/** Value of `prop` inside the first rule whose selector list matches `sel` (very small CSS reader). */
function ruleValue(css: string, selRe: RegExp, prop: string): string | undefined {
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!m[1].split(",").some((s) => selRe.test(s.trim()))) continue;
    const v = m[2].match(new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, "i"));
    if (v) return v[1].trim();
  }
  return undefined;
}

const SECTION_RULES: [RefSectionType, RegExp][] = [
  ["carousel", /slide(r|show)|carousel|swiper|splide|slick/],
  ["video", /\bvideo\b/],
  ["newsletter", /newsletter|subscribe|signup|iscriviti/],
  ["testimonials", /testimonial|review|recension|quote/],
  ["usp-bar", /usp|benefit|features?-bar|trust|value-?prop|icon-?list/],
  ["logo-list", /logo-?(list|bar|wall|cloud)|press|as-seen/],
  ["faq", /\bfaq|accordion|domande/],
  ["lookbook", /lookbook|shop-the-look|campaign|editorial/],
  ["collection-list", /collection-?(list|grid)|categor(y|ies)|collezioni/],
  ["product-grid", /product-?(grid|list|card)|featured-?(collection|products)|best-?seller|grid--product/],
  ["image-with-text", /image-?with-?text|media-?text|split|two-?col|text-?image/],
  ["rich-text", /rich-?text|text-?block|intro|about|story|storia/],
  ["hero", /\bhero\b|banner|masthead|jumbotron|cover/],
];

function classify($: cheerio.CheerioAPI, el: Element, index: number): RefSectionType {
  const $el = $(el);
  const sig = `${$el.attr("class") ?? ""} ${$el.attr("id") ?? ""} ${$el.attr("data-section-type") ?? ""}`.toLowerCase();
  for (const [t, re] of SECTION_RULES) if (re.test(sig)) return t;
  if ($el.find("input[type=email]").length) return "newsletter";
  if ($el.find("video, iframe[src*='youtube'], iframe[src*='vimeo']").length && $el.find("img").length < 2) return "video";
  const priced = $el.find("[class*=price], .money").length;
  if (priced >= 3 || $el.find("[class*=product]").length >= 3) return "product-grid";
  if (index === 0 && ($el.find("h1").length || $el.find("img, picture").length)) return "hero";
  if ($el.find("details, [class*=accordion]").length >= 3) return "faq";
  if ($el.find("img, picture").length >= 1 && $el.find("p").length >= 1 && $el.find("img, picture").length <= 2) return "image-with-text";
  if ($el.find("p").length >= 1 && !$el.find("img").length) return "rich-text";
  if ($el.find("a img, a picture").length >= 3) return "collection-list";
  return "other";
}

/* ------------------------------------------------------------------ main (pure) */

export function analyzeReferenceHtml(html: string, pageUrl: string, externalCss = ""): ReferenceFeatures {
  const $ = cheerio.load(html.slice(0, 2_500_000));
  const warnings: string[] = [];
  const css = ($("style").map((_, e) => $(e).text()).get().join("\n") + "\n" + externalCss).slice(0, 2_000_000);
  let url = pageUrl;
  try {
    const u = new URL(pageUrl);
    url = `${u.origin}${u.pathname}`.slice(0, 500);
  } catch {
    /* keep */
  }

  // ---- sections (top-level blocks of <main>, else of <body> minus header/footer/nav)
  const root = $("main").first().length ? $("main").first() : $("body");
  let blocks = root.children("section, div, article, aside").toArray() as Element[];
  // unwrap single wrappers (common theme pattern: <main><div id=content> … </div></main>)
  for (let i = 0; i < 3 && blocks.length === 1; i++) blocks = $(blocks[0]).children("section, div, article, aside").toArray() as Element[];
  blocks = blocks.filter((b) => !/^(header|footer|nav)$/i.test(b.tagName) && !/(header|footer|announcement|cookie|modal|drawer)/i.test(`${$(b).attr("class") ?? ""} ${$(b).attr("id") ?? ""}`)).slice(0, 25);
  const sections = blocks.map((b, i) => classify($, b, i));

  // ---- hero
  const first = blocks[0] ? $(blocks[0]) : undefined;
  let heroType: ReferenceFeatures["heroType"] = "none";
  if (first) {
    const sig = `${first.attr("class") ?? ""} ${first.attr("id") ?? ""}`.toLowerCase();
    const imgs = first.find("img, picture").length + (/(background(-image)?\s*:\s*url)/i.test(first.attr("style") ?? "") ? 1 : 0);
    if (first.find("video, iframe[src*='youtube'], iframe[src*='vimeo']").length) heroType = "video";
    else if (/slide(r|show)|carousel|swiper|splide|slick/.test(sig) || first.find("[class*=slide]").length >= 2) heroType = "carousel";
    else if (/split|two-?col|image-?with-?text|media-?text/.test(sig) || (imgs >= 1 && first.children().length >= 2 && first.find("h1, h2").length && !/full|bleed|overlay|cover/.test(sig))) heroType = /full|bleed|overlay|cover/.test(sig) ? "full-bleed-image" : "split";
    else if (imgs >= 1) heroType = "full-bleed-image";
    else if (first.find("h1, h2").length) heroType = "type-led";
  }

  // ---- navigation
  const nav = $("header nav, nav").first();
  const topList = nav.find("ul").first();
  const topItems = topList.length ? topList.children("li").length : nav.find("a").length;
  let depth = topList.length ? 1 : nav.length ? 1 : 0;
  topList.find("ul").each((_, ul) => {
    const d = $(ul).parentsUntil(nav).filter("ul").length + 1;
    depth = Math.max(depth, d);
  });
  const megaMenu = nav.find("[class*=mega]").length > 0 || topList.find("li ul ul").length > 0;

  // ---- CTA above the fold (header + first block)
  const ctaSel = "a[class*=btn], a[class*=button], button[class*=btn], a[class*=cta], .button, .btn, a[role=button]";
  const ctaAboveFold = Math.min(20, (first?.find(ctaSel).length ?? 0) + $("header").first().find("a[class*=cta], a[class*=btn]").length);

  // ---- fonts
  const families = new Set<string>();
  $('link[href*="fonts.googleapis.com"]').each((_, el) => {
    for (const m of ($(el).attr("href") ?? "").matchAll(/family=([^&:]+)/g)) families.add(cleanText(decodeURIComponent(m[1]).replace(/\+/g, " ").split(":")[0], 60));
  });
  for (const m of css.matchAll(/font-family\s*:\s*([^;}]+)/gi)) {
    const fam = m[1].split(",")[0].replace(/["']/g, "").trim();
    if (fam && !/^(var\(|inherit|initial|sans-serif|serif|monospace|system-ui|-apple-system|unset)/i.test(fam)) families.add(cleanText(fam, 60));
  }
  const h1 = px(ruleValue(css, /^h1$|^\.h1$|hero.*h1|^\.heading-?xl/, "font-size") ?? "");
  const bodyFs = px(ruleValue(css, /^(body|html)$/, "font-size") ?? "") ?? 16;
  const headingBodyRatio = h1 && bodyFs ? Math.round((h1 / (bodyFs < 4 ? bodyFs * 16 : bodyFs)) * 100) / 100 : undefined;

  // ---- colour usage
  const counts = new Map<string, number>();
  for (const m of (css + " " + $("[style]").map((_, e) => $(e).attr("style")).get().join(";")).matchAll(/(#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\))/g)) {
    const h = normHex(m[1]);
    if (h) counts.set(h, (counts.get(h) ?? 0) + 1);
  }
  const total = [...counts.values()].reduce((a, b) => a + b, 0) || 1;
  const neutral = [...counts.entries()].filter(([h]) => isNeutral(h)).reduce((a, [, n]) => a + n, 0);
  const accents = [...counts.entries()].filter(([h]) => !isNeutral(h) && saturation(h) > 0.25);
  const bodyBg = normHex(ruleValue(css, /^(body|html|:root)$/, "background(?:-color)?") ?? "") ?? normHex($("body").attr("bgcolor") ?? "");
  const darkBackground = bodyBg ? parseInt(bodyBg.slice(1, 3), 16) + parseInt(bodyBg.slice(3, 5), 16) + parseInt(bodyBg.slice(5, 7), 16) < 180 : false;

  // ---- grid columns
  const cols: number[] = [];
  for (const m of css.matchAll(/grid-template-columns\s*:\s*repeat\(\s*(\d+)/gi)) cols.push(Number(m[1]));
  $("[class]").each((_, e) => {
    const c = $(e).attr("class") ?? "";
    let m = c.match(/(?:grid--|columns?-|cols?-|grid-cols-|row-cols-(?:md-|lg-)?)(\d)\b/);
    if (m) cols.push(Number(m[1]));
    m = c.match(/\bcol-(?:md|lg)-(\d{1,2})\b/);
    if (m && 12 % Number(m[1]) === 0) cols.push(12 / Number(m[1]));
  });
  const valid = cols.filter((c) => c >= 1 && c <= 6);
  const gridColumns = valid.length ? Number([...valid.reduce((m, c) => m.set(c, (m.get(c) ?? 0) + 1), new Map<number, number>()).entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0]) : undefined;

  // ---- image aspect ratios (declared dimensions only: images are never downloaded)
  const asp = { portrait: 0, square: 0, landscape: 0, sample: 0 };
  $("img[width][height]").slice(0, 200).each((_, e) => {
    const w = Number($(e).attr("width")), h = Number($(e).attr("height"));
    if (!(w > 40 && h > 40)) return;
    const r = w / h;
    asp[r > 1.15 ? "landscape" : r < 0.87 ? "portrait" : "square"]++;
    asp.sample++;
  });
  for (const m of css.matchAll(/aspect-ratio\s*:\s*(\d+(?:\.\d+)?)\s*(?:\/\s*(\d+(?:\.\d+)?))?/gi)) {
    const r = Number(m[1]) / Number(m[2] ?? 1);
    if (!Number.isFinite(r) || r <= 0) continue;
    asp[r > 1.15 ? "landscape" : r < 0.87 ? "portrait" : "square"]++;
    asp.sample++;
  }

  // ---- whitespace density
  const paddings: number[] = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!/section|hero|block|container|page-width|shopify-section|spacing/i.test(m[1])) continue;
    for (const p of m[2].matchAll(/padding(?:-top|-bottom)?\s*:\s*([^;]+)/gi)) {
      const v = px(p[1].split(/\s+/)[0]);
      if (v !== undefined && v >= 0 && v < 400) paddings.push(v);
    }
  }
  const avgPad = paddings.length ? Math.round(paddings.reduce((a, b) => a + b, 0) / paddings.length) : undefined;
  const words = blocks.reduce((a, b) => a + $(b).text().split(/\s+/).filter(Boolean).length, 0);
  const wordsPerSection = blocks.length ? Math.round(words / blocks.length) : 0;
  const padScore = avgPad === undefined ? 0.5 : Math.min(1, avgPad / 120);
  const wordScore = 1 - Math.min(1, wordsPerSection / 150);
  const score = Math.round((0.6 * padScore + 0.4 * wordScore) * 100) / 100;
  const label = score >= 0.6 ? "airy" : score <= 0.35 ? "dense" : "balanced";

  const f: ReferenceFeatures = {
    url,
    analyzedAt: new Date().toISOString(),
    sections,
    heroType,
    nav: { topItems, depth, megaMenu },
    ctaAboveFold,
    fonts: { families: [...families].slice(0, 6), headingBodyRatio },
    colors: { neutralShare: Math.round((neutral / total) * 100) / 100, accentShare: Math.round((accents.reduce((a, [, n]) => a + n, 0) / total) * 100) / 100, darkBackground, distinctAccents: accents.length },
    gridColumns,
    imageAspect: asp,
    whitespace: { score, label, avgSectionPaddingPx: avgPad, wordsPerSection },
    takeaways: [],
    warnings,
  };
  f.takeaways = takeawaysOf(f);
  return f;
}

/** Abstract, engine-written lessons (never quotes of the reference). */
export function takeawaysOf(f: ReferenceFeatures): string[] {
  const t: string[] = [];
  const heroTxt: Record<ReferenceFeatures["heroType"], string> = { video: "hero video a tutto schermo", carousel: "hero a carosello con più messaggi", split: "hero diviso testo/immagine", "full-bleed-image": "hero con immagine a tutta larghezza", "type-led": "hero tipografico senza immagine", none: "nessun hero: si parte dal catalogo" };
  t.push(`Apertura: ${heroTxt[f.heroType]}, ${f.ctaAboveFold <= 1 ? "una sola CTA sopra la piega" : `${f.ctaAboveFold} CTA sopra la piega`}.`);
  const seq = f.sections.filter((s) => s !== "other").slice(0, 6);
  if (seq.length) t.push(`Sequenza home: ${seq.join(" → ")}.`);
  t.push(`Navigazione ${f.nav.topItems <= 5 ? "essenziale" : "ampia"} (${f.nav.topItems} voci, profondità ${f.nav.depth}${f.nav.megaMenu ? ", mega menu" : ""}).`);
  if (f.fonts.headingBodyRatio) t.push(`Contrasto di scala titolo/testo ≈ ${f.fonts.headingBodyRatio}:1 ${f.fonts.headingBodyRatio >= 3 ? "(titoli molto grandi)" : f.fonts.headingBodyRatio <= 1.8 ? "(gerarchia contenuta)" : ""}`.trim());
  t.push(`Colore: ${Math.round(f.colors.neutralShare * 100)}% neutri, ${f.colors.distinctAccents <= 1 ? "un solo accento" : `${f.colors.distinctAccents} accenti`}${f.colors.darkBackground ? ", fondo scuro" : ""}.`);
  if (f.gridColumns) t.push(`Griglia prodotti a ${f.gridColumns} colonne su desktop.`);
  if (f.imageAspect.sample >= 3) {
    const top = (["portrait", "square", "landscape"] as const).map((k) => [k, f.imageAspect[k]] as const).sort((a, b) => b[1] - a[1])[0];
    t.push(`Immagini prevalentemente ${top[0] === "portrait" ? "verticali" : top[0] === "square" ? "quadrate" : "orizzontali"} (${top[1]}/${f.imageAspect.sample}).`);
  }
  t.push(`Spazio bianco ${f.whitespace.label === "airy" ? "generoso" : f.whitespace.label === "dense" ? "ridotto, layout denso" : "bilanciato"}.`);
  return t.map((x) => (x.length > 200 ? x.slice(0, 199) + "…" : x)).slice(0, 8);
}

/* ------------------------------------------------------------------ network */

export interface RefFetchDeps {
  robots?: (url: string) => Promise<boolean>;
  fetchText?: (url: string, opts: { maxBytes: number; timeoutMs: number; accept: string }) => Promise<{ status: number; url: string; text: string; contentType: string }>;
}

const defaultFetchText: NonNullable<RefFetchDeps["fetchText"]> = async (url, o) => {
  const r = await safeFetch(url, { maxBytes: o.maxBytes, timeoutMs: o.timeoutMs, accept: o.accept, allowTypes: /^(text\/html|application\/xhtml\+xml|text\/css)/ });
  return { status: r.status, url: r.url, text: r.text(), contentType: r.contentType };
};

/** Fetches one reference page (robots + SSRF + caps) and returns abstract features only. */
export async function analyzeReferenceUrl(raw: string, deps: RefFetchDeps = {}): Promise<ReferenceFeatures> {
  const url = safeHttpUrl(raw);
  if (!url) throw new BlockedUrlError("URL di riferimento non valido");
  const robots = deps.robots ?? robotsAllows;
  const fetchText = deps.fetchText ?? defaultFetchText;
  if (!(await robots(url))) throw new Error("robots.txt non consente l'analisi automatica di questo riferimento");
  const page = await fetchText(url, { maxBytes: 2_000_000, timeoutMs: 10_000, accept: "text/html" });
  if (page.status >= 400) throw new Error(`Il riferimento ha risposto HTTP ${page.status}`);
  if (!/html/.test(page.contentType)) throw new Error("Il riferimento non è una pagina HTML");
  // up to 2 same-site stylesheets, for type scale / grid / spacing (CSS read, never stored)
  const $ = cheerio.load(page.text.slice(0, 2_500_000));
  const origin = new URL(page.url).origin;
  const sheets = $('link[rel="stylesheet"]').map((_, el) => {
    try {
      return new URL($(el).attr("href") ?? "", page.url).toString();
    } catch {
      return "";
    }
  }).get().filter((u) => u && new URL(u).origin === origin).slice(0, 2);
  let css = "";
  const warnings: string[] = [];
  for (const s of sheets) {
    try {
      const r = await fetchText(s, { maxBytes: 800_000, timeoutMs: 6000, accept: "text/css" });
      if (r.status < 400) css += "\n" + r.text;
    } catch {
      warnings.push("foglio di stile del riferimento non leggibile");
    }
  }
  const f = analyzeReferenceHtml(page.text, page.url, css);
  f.warnings.push(...warnings);
  return f;
}
