/**
 * Brand Intelligence Engine: turns raw signals + operator input + image stats into a versioned Brand DNA.
 * Rules:
 *  - verified = literally present in a source (with evidence); inferred = rule/model deduction; proposed = creative.
 *  - prices, reviews, availability, product features are NEVER invented: only taken from sources.
 */
import { BrandDNA, type Fact, type ImageAsset, type Locale, type Provenance } from "../schema/store";
import { classifyIndustry } from "../industry/classify";
import { detectFashionSubsector, statedAttributes } from "../fashion/engine";
import type { RawSignals, SourceInput } from "../input/types";
import { handleFromSocialUrl } from "../input/types";
import { cleanText, safeDisplayText } from "../security/sanitize";
import { dedupeColors, isNeutral, saturation } from "./color";
import type { ImageStats } from "./image-analysis";
import { collectTextDocs, type SocialContext } from "../social/engine";
import { analyzeTexts, type TextAnalysis } from "../social/text";
import { feedToStyleSignals, type StyleSignals } from "../social/feed";
import { mergeStyleSignals, selectReferences } from "../references/selector";
import type { ReferenceFeatures } from "../references/analyzer";

const now = () => new Date().toISOString();
const P = (kind: Provenance["kind"], source: string, confidence: number, evidence?: string): Provenance => ({ kind, source, confidence, evidence: evidence?.slice(0, 500), at: now() });
const F = <T>(value: T, prov: Provenance): Fact<T> => ({ value, prov });

export interface DnaContext {
  input: SourceInput;
  signals?: RawSignals;
  imageStats?: { id: string; name: string; kind: string; stats: ImageStats }[];
  previousVersion?: number;
  /** Social DNA Engine: feed analysis of authorized images / Instagram Graph API data (async, computed by the pipeline) */
  social?: SocialContext;
  /** Visual Reference Engine: abstract features of operator reference URLs */
  references?: ReferenceFeatures[];
}

const STYLE_KEYS = ["heroStyle", "gridStyle", "density", "motion", "storytelling"] as const;

const LANGS: Locale[] = ["it", "en", "fr", "de", "es"];

function guessNameFromTitle(title?: string): string | undefined {
  if (!title) return undefined;
  const parts = title.split(/\s[|\-–—·:]\s/).map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return undefined;
  // brand is usually the shortest segment at either end
  const ends = [parts[0], parts[parts.length - 1]];
  return ends.sort((a, b) => a.length - b.length)[0].slice(0, 120);
}

/** Stored uploads are served by /api/assets/<id>; inline data URLs only for unstored inputs (tests). */
const uploadUrl = (u: { id: string; dataUrl: string }) => (/^[0-9a-f-]{36}$/.test(u.id) ? `/api/assets/${u.id}` : u.dataUrl);

export function buildBrandDNA(ctx: DnaContext): BrandDNA {
  const { input, signals } = ctx;
  const m = input.manual ?? {};
  const src = signals?.sourceUrl ?? input.url ?? "manual";
  const warnings: string[] = [...(signals?.warnings ?? [])];

  // ---------- name
  let name: Fact<string>;
  if (m.name) name = F(cleanText(m.name, 120), P("verified", "manual", 0.95, "inserito dall'operatore"));
  else if (input.name) name = F(cleanText(input.name, 120), P("verified", "manual", 0.9, "nome attività inserito"));
  else if (signals?.ogSiteName) name = F(signals.ogSiteName, P("verified", src, 0.9, `og:site_name="${signals.ogSiteName}"`));
  else if (signals?.title && guessNameFromTitle(signals.title)) name = F(guessNameFromTitle(signals.title)!, P("inferred", src, 0.6, `<title>${signals.title}</title>`));
  else if (input.url && handleFromSocialUrl(input.url)) {
    const h = handleFromSocialUrl(input.url)!;
    name = F(h.replace(/[._]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()), P("inferred", input.url, 0.5, `handle @${h}`));
  } else {
    name = F("Brand", P("proposed", "rule:fallback-name", 0.1));
    warnings.push("Nome del brand non trovato: inserirlo manualmente.");
  }

  // ---------- text corpus for classification (data only)
  const kit = input.brandKit;
  const corpus = [m.description, m.industryHint, m.notes, kit?.guidelines, signals?.title, signals?.description, signals?.headings.join(" "), signals?.navLabels.join(" "), signals?.bodySample?.slice(0, 3000), (m.products ?? []).map((p) => `${p.title} ${p.category ?? ""}`).join(" "), (signals?.products ?? []).map((p) => `${p.title} ${p.productType ?? ""} ${(p.tags ?? []).join(" ")}`).join(" ")].filter(Boolean).join(" \n ");
  const cls = classifyIndustry(corpus, m.industryHint);
  const industry = F(cls.industry.id, P(m.industryHint ? "verified" : "inferred", m.industryHint ? "manual" : `rule:industry-classifier`, m.industryHint ? 0.9 : cls.confidence, cls.evidence.join(", ")));
  const subsector = cls.subsector ? F(cls.subsector.id, P("inferred", "rule:subsector", Math.max(0.3, cls.confidence - 0.15), cls.subsector.label)) : undefined;

  // ---------- language
  let lang: Fact<Locale>;
  if (input.locale) lang = F(input.locale, P("verified", "manual", 1));
  else if (signals?.lang && LANGS.includes(signals.lang as Locale)) lang = F(signals.lang as Locale, P("verified", src, 0.9, `<html lang="${signals.lang}">`));
  else lang = F("it", P("inferred", "rule:default-market-it", 0.5));

  // ---------- palette
  const palette: Fact<string>[] = [];
  for (const c of m.colors ?? []) palette.push(F(c.toLowerCase(), P("verified", "manual", 0.95)));
  const weighted: { hex: string; weight: number; prov: Provenance }[] = [];
  if (signals?.themeColor) weighted.push({ hex: signals.themeColor, weight: 5, prov: P("verified", src, 0.85, `meta theme-color ${signals.themeColor}`) });
  for (const c of signals?.cssColors.slice(0, 15) ?? []) weighted.push({ hex: c.hex, weight: Math.log2(1 + c.count), prov: P("verified", src, 0.6, `colore CSS usato ${c.count} volte`) });
  for (const im of ctx.imageStats ?? []) {
    const w = im.kind === "logo" ? 4 : im.kind === "screenshot" ? 2 : 1;
    for (const c of im.stats.palette.slice(0, 5)) weighted.push({ hex: c.hex, weight: c.weight * w * 6, prov: P("inferred", `image:${im.name}`, 0.55, `colore dominante (${Math.round(c.weight * 100)}%) in ${im.kind}`) });
  }
  // Instagram media (Graph API): feed palette, each post weighted equally
  if (ctx.social?.extraPalette?.length && ctx.social.instagram) {
    const ig = ctx.social.instagram;
    for (const c of ctx.social.extraPalette.slice(0, 5)) weighted.push({ hex: c.hex, weight: c.weight * 6, prov: P("inferred", `instagram:@${ig.username}`, 0.5, `colore ricorrente (${Math.round(c.weight * 100)}%) nel feed Instagram (Graph API)`) });
  }
  const merged = dedupeColors(weighted.map((w) => ({ hex: w.hex, weight: w.weight })), 30);
  for (const c of merged.slice(0, 8)) {
    if (palette.some((p) => p.value === c.hex)) continue;
    const origin = weighted.find((w) => w.hex === c.hex) ?? weighted[0];
    palette.push(F(c.hex, origin.prov));
  }

  // ---------- fonts
  const fonts: Fact<string>[] = [];
  for (const f of m.fonts ?? []) fonts.push(F(f, P("verified", "manual", 0.95)));
  for (const f of signals?.fonts.slice(0, 4) ?? []) if (!fonts.some((x) => x.value === f.family)) fonts.push(F(f.family, P("verified", src, 0.8, f.evidence)));

  // ---------- logo
  let logo: ImageAsset | undefined;
  const upLogo = input.images?.find((i) => i.kind === "logo");
  if (upLogo) logo = { id: upLogo.id, url: uploadUrl(upLogo), alt: `${name.value} logo`, license: upLogo.rightsDeclared ? "operator-uploaded" : "brand-owned-pending", role: "logo", prov: P("verified", "upload", 0.95, upLogo.name) };
  else if (signals?.logoCandidates.length && input.assetPolicy === "brand-owned-demo") {
    const best = signals.logoCandidates.find((l) => /logo/i.test(l.evidence)) ?? signals.logoCandidates[0];
    logo = { id: "logo-src", url: best.url, alt: `${name.value} logo`, license: "brand-owned-pending", role: "logo", prov: P("verified", src, 0.7, best.evidence) };
  }

  // ---------- images (only with policy or rights declared)
  const images: ImageAsset[] = [];
  for (const up of input.images ?? []) {
    if (up.kind === "logo" || up.kind === "screenshot" || up.kind === "guidelines") continue;
    images.push({ id: up.id, url: uploadUrl(up), alt: cleanText(up.name, 200), license: up.rightsDeclared ? "operator-uploaded" : "brand-owned-pending", role: up.kind === "product" ? "product" : up.kind === "social" ? "editorial" : "lifestyle", prov: P("verified", "upload", 0.9, up.name) });
  }
  if (input.assetPolicy === "brand-owned-demo" && signals) {
    const pool = [signals.ogImage ? { url: signals.ogImage, alt: "og:image" } : undefined, ...signals.images.filter((i) => !/icon|sprite|pixel|badge|payment|flag/i.test(i.url))].filter(Boolean) as { url: string; alt: string }[];
    for (const [i, im] of pool.slice(0, 12).entries()) images.push({ id: `src-img-${i}`, url: im.url, alt: im.alt || name.value, license: "brand-owned-pending", role: i === 0 ? "hero" : "lifestyle", prov: P("verified", src, 0.7, "immagine pubblicata sul sito del brand") });
    warnings.push("Immagini del brand usate solo come demo: autorizzazione del titolare da ottenere prima della pubblicazione.");
  }

  // ---------- price range: only documented prices
  const prices: { v: number; cur: string }[] = [];
  for (const p of m.products ?? []) if (p.price != null) prices.push({ v: p.price, cur: p.currency ?? "EUR" });
  for (const p of signals?.products ?? []) for (const v of p.variants) if (v.price != null) prices.push({ v: v.price, cur: p.currency ?? signals?.currency ?? "EUR" });
  const priceRange = prices.length
    ? F({ min: Math.min(...prices.map((p) => p.v)), max: Math.max(...prices.map((p) => p.v)), currency: prices[0].cur }, P("verified", m.products?.some((p) => p.price != null) ? "manual" : src, 0.9, `${prices.length} prezzi documentati`))
    : undefined;

  // ---------- positioning: inferred from documented prices + subsector + vocabulary
  let positioning: BrandDNA["positioning"];
  const fs = ["fashion", "luxury", "footwear", "leather-accessories"].includes(cls.industry.id) ? detectFashionSubsector(corpus) : undefined;
  if (cls.industry.id === "luxury" || fs?.positioning === "luxury") positioning = F("luxury", P("inferred", "rule:positioning-vocabulary", 0.6, fs?.label ?? "lessico luxury"));
  else if (priceRange) {
    const median = prices.map((p) => p.v).sort((a, b) => a - b)[Math.floor(prices.length / 2)];
    const tier = median > 400 ? "luxury" : median > 120 ? "premium" : median > 35 ? "mid" : "value";
    positioning = F(tier, P("inferred", "rule:positioning-price", 0.65, `prezzo mediano documentato ${median}`));
  } else if (fs) positioning = F(fs.positioning, P("inferred", "rule:fashion-subsector", 0.45, fs.label));

  // ---------- Social DNA: verbal identity of the brand's own texts (bio, captions, descriptions, site)
  const productTitles = [...(m.products ?? []).map((p) => p.title), ...(signals?.products ?? []).map((p) => p.title)];
  const docs = collectTextDocs(input, signals, ctx.social?.instagram);
  const text: TextAnalysis | undefined = docs.length ? analyzeTexts(docs, { productTitles }) : undefined;
  if (!positioning && text?.positioning) positioning = F(text.positioning.value, P("inferred", "rule:social-text-positioning", 0.4, `ipotesi dal lessico: ${text.positioning.reasons.join(", ")}`));

  // ---------- tone of voice & visual style (inferred)
  const ruleTone = fs?.voice ?? (positioning?.value === "luxury" ? ["raffinato", "essenziale"] : ["chiaro", "accogliente"]);
  const toneOfVoice = text && text.tone.value.length >= 1 && text.docs >= 2
    ? F([...new Set([...text.tone.value, ...ruleTone])].slice(0, 6), P("inferred", "rule:social-text-tone", Math.min(0.75, 0.4 + text.docs * 0.03), `${text.docs} testi del brand — ${text.tone.reasons.join("; ")}`))
    : F(ruleTone, P("inferred", "rule:tone", 0.4, fs ? `sottosettore ${fs.label}` : "posizionamento"));
  const kitTone = kit?.personality?.length ? F(kit.personality.slice(0, 6), P("verified", `design-engine:brand-kit:${kit.slug}`, 0.9, "personalità dichiarata nel brand kit")) : undefined;
  const vis: string[] = [];
  const sat = palette.length ? palette.map((p) => saturation(p.value)).reduce((a, b) => a + b, 0) / palette.length : 0;
  vis.push(sat > 0.45 ? "colori saturi" : sat < 0.15 ? "palette neutra" : "palette morbida");
  const shots = ctx.imageStats?.filter((i) => i.kind === "screenshot" || i.kind === "lifestyle" || i.kind === "social") ?? [];
  if (shots.length) {
    const l = shots.reduce((a, s) => a + s.stats.meanLightness, 0) / shots.length;
    vis.push(l > 0.65 ? "fotografia luminosa" : l < 0.35 ? "fotografia scura/contrastata" : "fotografia bilanciata");
    const portrait = shots.filter((s) => s.stats.orientation === "portrait").length;
    if (portrait > shots.length / 2) vis.push("formato verticale (social-first)");
  }
  // product photos: dominant format and background drive card ratio and product styling
  const prods = ctx.imageStats?.filter((i) => i.kind === "product" || i.kind === "catalog") ?? [];
  let imagery: Fact<{ productOrientation?: "portrait" | "square" | "landscape"; background?: "plain-light" | "plain-dark" | "scene" | "mixed"; sample: number }> | undefined;
  if (prods.length) {
    const majority = <T extends string>(xs: T[]) => {
      const c = new Map<T, number>();
      for (const x of xs) c.set(x, (c.get(x) ?? 0) + 1);
      const [top, n] = [...c.entries()].sort((a, b) => b[1] - a[1])[0];
      return n / xs.length >= 0.6 ? top : undefined;
    };
    const orient = majority(prods.map((p) => p.stats.orientation));
    const bg = majority(prods.map((p) => p.stats.background)) ?? (prods.length > 1 ? "mixed" : undefined);
    imagery = F({ productOrientation: orient, background: bg, sample: prods.length }, P("inferred", "rule:product-photos", Math.min(0.85, 0.45 + prods.length * 0.1), `${prods.length} foto prodotto analizzate`));
    if (bg === "plain-light") vis.push("packshot su fondo chiaro");
    else if (bg === "plain-dark") vis.push("packshot su fondo scuro");
    else if (bg === "scene") vis.push("prodotti ambientati");
  }
  const feed = ctx.social?.feed;
  if (feed) {
    if (feed.feedStyle === "curated") vis.push("feed curato e coerente");
    else if (feed.feedStyle === "spontaneous") vis.push("feed spontaneo e vario");
    const subj = { product: "soggetti: prodotto", person: "soggetti: persone", scene: "soggetti: ambientazioni", detail: "soggetti: dettagli", mixed: "soggetti misti" }[feed.dominantSubject];
    vis.push(subj);
    if (feed.negativeSpace >= 0.5) vis.push("molto spazio negativo");
  }
  for (const mood of ctx.social?.ai?.value.mood.slice(0, 2) ?? []) vis.push(cleanText(mood, 40));
  const visualStyle = F([...new Set(vis)].slice(0, 8), P("inferred", "rule:visual-analysis", shots.length || prods.length || feed ? 0.55 : 0.35, feed ? `${feed.sample} immagini analizzate (Social DNA)` : undefined));

  // ---------- styleSignals: brand evidence (feed + texts [+ AI]) first, sector references fill the gaps
  let brandSig: StyleSignals | undefined;
  const sigReasons: string[] = [];
  const storyHint = text?.storytelling ? { storytelling: text.storytelling.value, storyScore: text.storytelling.score } : undefined;
  if (feed) {
    const r = feedToStyleSignals(feed, storyHint);
    brandSig = r.signals;
    sigReasons.push(...r.reasons);
  } else if (storyHint && storyHint.storyScore >= 3) {
    brandSig = { storytelling: storyHint.storytelling };
    sigReasons.push(`racconto ${storyHint.storytelling}: lessico dei testi (${text!.storytelling!.reasons.join(", ")})`);
  }
  const ai = ctx.social?.ai;
  if (ai) {
    brandSig = brandSig ?? {};
    const aiFilled: string[] = [];
    for (const k of STYLE_KEYS) {
      if (brandSig[k] === undefined && ai.value[k] !== undefined) {
        (brandSig as Record<string, unknown>)[k] = ai.value[k];
        aiFilled.push(k);
      }
    }
    if (ai.value.subject && !brandSig.photography?.subject) brandSig.photography = { ...(brandSig.photography ?? {}), subject: ai.value.subject };
    if (aiFilled.length) sigReasons.push(`AI ${ai.provider}: ${aiFilled.join(", ")} (deduzione da verificare)`);
  }
  const sel = selectReferences({ industry: industry.value, subsector: subsector?.value, positioning: positioning?.value, photography: brandSig?.photography, operatorRefs: ctx.references });
  const mergedSig = mergeStyleSignals(brandSig, sel);
  const brandFields = STYLE_KEYS.filter((k) => brandSig?.[k] !== undefined).length;
  const fromBrand = !!brandSig && (brandFields > 0 || !!brandSig.photography);
  const styleSignals = F(mergedSig.value, P(
    fromBrand ? "inferred" : "proposed",
    fromBrand ? `rule:social-dna${feed ? `(${feed.sample} img)` : "(testi)"}${ai ? `+ai:${ai.provider}/${ai.model}` : ""}` : "rule:reference-selector",
    fromBrand ? Math.min(0.8, 0.35 + (feed?.sample ?? 0) * 0.04 + (feed?.consistency !== undefined ? 0.1 : 0) + (text ? 0.05 : 0)) : 0.3,
    [sigReasons.join("; "), mergedSig.filled.length ? `proposti dai riferimenti di settore (non dal brand): ${mergedSig.filled.join(", ")}` : "", `riferimenti: ${sel.patterns.map((p) => p.pattern.id).join(", ")}`].filter(Boolean).join(" | "),
  ));

  // ---------- copyFacts: literal quotes from the brand's own sources (verified) + stated product attributes
  const copyFacts: Fact<string>[] = [];
  const seenFact = new Set<string>();
  for (const cf of text?.copyFacts ?? []) {
    const v = safeDisplayText(cf.quote, 300);
    if (!v || seenFact.has(v.toLowerCase())) continue;
    seenFact.add(v.toLowerCase());
    const conf = cf.source.startsWith("instagram:") || /instagram\.com/.test(cf.source) ? 0.8 : cf.source === "manual" || cf.source.startsWith("upload:") ? 0.85 : 0.75;
    copyFacts.push(F(v, P("verified", cf.source.slice(0, 500), conf, `citazione letterale (${cf.kind}) — ${cf.entities.map((e) => `${e.type}: ${e.value}`).join(", ")}`)));
  }

  // ---------- e-commerce status
  let hasEcommerce: Fact<"yes" | "no" | "unknown">;
  if (signals?.products.length) hasEcommerce = F("yes", P("verified", src, 0.85, `${signals.products.length} prodotti con dati strutturati`));
  else if (signals?.platform && ["shopify", "woocommerce", "prestashop"].includes(signals.platform.name)) hasEcommerce = F("yes", P("inferred", src, 0.6, signals.platform.evidence));
  else if (signals?.sourceUrl && signals.bodySample) hasEcommerce = F("unknown", P("inferred", src, 0.4, "nessun catalogo strutturato rilevato"));
  else hasEcommerce = F("unknown", P("inferred", "rule:no-website", 0.3));

  // ---------- opportunities (inferred, explained, never presented as facts)
  const opp: Fact<string>[] = [];
  const add = (s: string, ev: string, c = 0.5) => opp.push(F(s, P("inferred", "rule:opportunity", c, ev)));
  if (hasEcommerce.value !== "yes") add("Vendita online diretta con catalogo navigabile", hasEcommerce.prov.evidence ?? "e-commerce non rilevato");
  if (signals?.platform && signals.platform.name !== "shopify" && hasEcommerce.value === "yes") add(`Migrazione da ${signals.platform.name} a Shopify`, signals.platform.evidence, 0.55);
  if (input.kind && ["instagram", "tiktok", "facebook"].includes(input.kind)) add("Trasformare il pubblico social in vendite tracciabili (shop collegato ai social)", `fonte principale: ${input.kind}`);
  if (cls.industry.id === "fashion" && !signals?.products.some((p) => p.options?.some((o) => /size|taglia/i.test(o.name)))) add("Varianti taglia/colore e guida taglie per ridurre i resi", "nessuna variante taglia documentata");
  if (signals && !signals.lang) add("Store multilingua per vendere all'estero", "lingua non dichiarata nel sito");
  if (signals && !signals.jsonLd.length) add("Dati strutturati prodotto per una migliore visibilità su Google", "nessun JSON-LD trovato");

  const distinctive: Fact<string>[] = [];
  if (signals?.description) distinctive.push(F(safeDisplayText(signals.description, 300), P("verified", src, 0.8, "meta description")));
  if (m.description) distinctive.push(F(safeDisplayText(m.description, 300), P("verified", "manual", 0.9)));
  // materials / origin / certifications literally stated on the brand's own products (any sector)
  const stated = statedAttributes([...(signals?.products ?? []), ...(m.products ?? []).map((x) => ({ title: x.title, description: x.description, sourceUrl: "manual" }))]);
  for (const a of stated) {
    distinctive.push(F(a.label, P("verified", a.sourceUrl ?? src, 0.75, `${a.count} prodotti — “${a.evidence}”`)));
    const q = safeDisplayText(a.evidence, 300);
    if (q.length >= 12 && !seenFact.has(q.toLowerCase())) {
      seenFact.add(q.toLowerCase());
      copyFacts.push(F(q, P("verified", a.sourceUrl ?? src, 0.75, `attributo dichiarato: ${a.label} (${a.count} prodotti)`)));
    }
  }
  if (text?.hashtags.length && text.hashtags[0].count >= 2) {
    const tags = text.hashtags.filter((h) => h.count >= 2).slice(0, 6);
    distinctive.push(F(`Hashtag ricorrenti: ${tags.map((h) => `${h.tag} (${h.count})`).join(", ")}`.slice(0, 300), P("verified", ctx.social?.instagram ? `instagram:@${ctx.social.instagram.username}` : "upload", 0.8, `${text.docs} testi analizzati`)));
  }
  if (text?.themes.length) distinctive.push(F(`Temi ricorrenti nei testi: ${text.themes.slice(0, 6).map((t) => t.term).join(", ")}`.slice(0, 300), P("inferred", "rule:social-text-themes", 0.5, text.themes.slice(0, 6).map((t) => `${t.term}×${t.count}`).join(", "))));
  if (feed?.dominantSubject === "person" || (feed && feed.subjectMix.person >= 0.4)) opp.push(F("Lookbook e shop-the-look dai contenuti social autorizzati del brand", P("inferred", "rule:opportunity", 0.5, `persone nel ${Math.round(feed.subjectMix.person * 100)}% delle immagini`)));

  const igUrl = ctx.social?.instagram ? `https://www.instagram.com/${ctx.social.instagram.username}/` : undefined;
  const socials = [...(m.socials ?? []), ...(signals?.socials.map((s) => s.url) ?? []), ...(input.url && input.kind !== "website" ? [input.url] : []), ...(igUrl ? [igUrl] : [])]
    .filter((u, i, a) => a.indexOf(u) === i).slice(0, 8)
    .map((url) => {
      const pl = /instagram/.test(url) ? "instagram" : /facebook/.test(url) ? "facebook" : /tiktok/.test(url) ? "tiktok" : /youtube/.test(url) ? "youtube" : /pinterest/.test(url) ? "pinterest" : /linkedin/.test(url) ? "linkedin" : /(twitter|x)\.com/.test(url) ? "x" : "other";
      return { platform: pl as BrandDNA["socials"][number]["platform"], url, prov: P("verified", url === igUrl ? "instagram-graph-api" : url === input.url ? "manual" : src, 0.9) };
    });

  if (input.kind && ["instagram", "tiktok", "facebook", "gbp"].includes(input.kind) && !input.images?.length && !m.products?.length && !input.socialTexts?.length && !ctx.social?.instagram) {
    warnings.push(`Per ${input.kind} non si leggono pagine automaticamente (termini della piattaforma): caricare screenshot o inserire i prodotti manualmente.`);
  }
  if (kit) {
    warnings.push(`Identità dal brand kit del Design Engine (${kit.slug}, impronta ${kit.fingerprint.slice(0, 12)}…): colori, font e tono non sono dedotti ma decisi a monte.`);
    if (kit.demo) warnings.push("Brand dimostrativo con dati fittizi (dichiarato nel brand kit): non è un'attività reale.");
    if (!logo && kit.logoFile) warnings.push(`Logo non caricato: il kit lo indica in ${kit.logoFile}. L'anteprima usa il nome del brand in forma tipografica.`);
  }
  if (signals?.injectionFlagged) warnings.push("Possibile prompt injection nella fonte: il testo è stato trattato solo come dato.");
  if (text?.injectionFlagged && !signals?.injectionFlagged) warnings.push("Possibile prompt injection nei testi social: frasi sospette escluse dai fatti, trattate solo come dati.");
  warnings.push(...(ctx.social?.warnings ?? []));
  if (styleSignals.prov.kind === "proposed") warnings.push("Stile visivo proposto dai pattern di settore: nessuna immagine del brand analizzata (caricare materiali social autorizzati per uno stile basato sul brand).");

  const dna = {
    version: (ctx.previousVersion ?? 0) + 1,
    name,
    tagline: m.tagline ? F(cleanText(m.tagline, 200), P("verified", "manual", 0.9)) : undefined,
    description: m.description ? F(safeDisplayText(m.description, 2000), P("verified", "manual", 0.9)) : signals?.description ? F(safeDisplayText(signals.description, 2000), P("verified", src, 0.8, "meta description")) : undefined,
    website: input.kind === "website" || (!input.kind && input.url && !handleFromSocialUrl(input.url)) ? signals?.sourceUrl ?? input.url : undefined,
    socials,
    logo,
    palette,
    fonts,
    paletteRoles: m.colorRoles && Object.values(m.colorRoles).some(Boolean) ? F(m.colorRoles, P("verified", kit ? `design-engine:brand-kit:${kit.slug}` : "manual", kit ? 0.9 : 0.8, kit ? (kit.rolesFromKit?.length ? `ruoli dichiarati dai token del brand kit (${kit.rolesFromKit.join(", ")}), gli altri dedotti da ordine e contrasto` : "ruoli dedotti dall'ordine e dal contrasto dei token del brand kit") : "ruoli indicati dall'operatore")) : undefined,
    fontRoles: m.fontRoles && (m.fontRoles.heading || m.fontRoles.body) ? F(m.fontRoles, P("verified", kit ? `design-engine:brand-kit:${kit.slug}` : "manual", 0.9)) : undefined,
    brandKit: kit ? { externalRef: kit.externalRef, slug: kit.slug, fingerprint: kit.fingerprint, demo: kit.demo, toneOfVoice: kit.toneOfVoice, logoFile: kit.logoFile, licenseNote: kit.licenseNote, ...(kit.fingerprintVerified ? { fingerprintVerified: true } : {}), ...(kit.rolesFromKit?.length ? { rolesFromKit: kit.rolesFromKit } : {}) } : undefined,
    language: lang,
    country: input.country || m.country ? F((input.country || m.country)!.toUpperCase(), P("verified", "manual", 0.9)) : undefined,
    industry,
    subsector,
    positioning,
    priceRange,
    toneOfVoice: kitTone ?? toneOfVoice,
    visualStyle,
    imagery,
    styleSignals,
    copyFacts: copyFacts.slice(0, 40),
    targetAudience: text?.audience ? F(text.audience.value, P("inferred", "rule:social-text-audience", 0.4, `ipotesi: ${text.audience.reasons.join(", ")}`)) : fs ? F(`Clienti interessati a ${fs.label.toLowerCase()}${positioning ? `, fascia ${positioning.value}` : ""}`, P("inferred", "rule:target", 0.35)) : undefined,
    distinctive,
    opportunities: opp,
    competitors: [],
    reviews: (m.reviews ?? []).map((r) => ({ text: safeDisplayText(r.text, 1000), author: r.author, rating: r.rating, sourceUrl: r.sourceUrl, prov: P("verified", r.sourceUrl, 0.9, "recensione inserita con URL della fonte") })),
    hasEcommerce,
    platformDetected: signals?.platform ? F(signals.platform.name, P("verified", src, 0.8, signals.platform.evidence)) : undefined,
    images,
    warnings,
    createdAt: now(),
  };
  return BrandDNA.parse(dna);
}

/** Picks a brand primary candidate from palette facts: most prominent non-neutral color. */
export function brandPrimary(dna: BrandDNA): string | undefined {
  return dna.palette.find((p) => !isNeutral(p.value))?.value;
}
