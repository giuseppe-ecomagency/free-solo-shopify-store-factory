/**
 * Sartorial Copy Engine (deterministic).
 *
 * 1. Facts: typed facts read from the brand's own words (facts.ts), grouped by sentence so that
 *    combinations ("capispalla in lana e cashmere") only join facts the brand stated together.
 * 2. Candidates: every template of a slot (templates.ts) is rendered against every fact context;
 *    a template whose slot cannot be filled is dropped (never filled with something generic).
 * 3. Ranking: candidates are linted (lint.ts, strict claims mode) and scored on specificity
 *    (distinct facts referenced), length, rhythm, tone fit, brand-name use and repetition against
 *    slots already chosen; a brand-seeded jitter breaks ties so similar brands don't converge.
 * 4. Provenance per slot: verified (brand's own sentence), inferred (composed only from verified
 *    facts) or proposed (claim-free example to confirm with the brand).
 */
import type { BrandDNA, Fact, FactKind as ProvKind, Locale } from "../schema/store";
import type { IndustryProfile } from "../industry/registry";
import { extractFacts, deriveCopyFacts, productIdsIn, type Cluster, type CopyFactSet, type Hit, type Lang, type ProductLike } from "./facts";
import { LIBRARY, LIMITS, type Family, type Slot, type Tone, type Tpl } from "./templates";
import { copyScore, findCliches, lintCopy, norm, type CopyIssue } from "./lint";

export type { Family, Tone } from "./templates";

export interface SlotProvenance {
  kind: ProvKind;
  /** literal brand facts the text relies on */
  facts: string[];
  template: string;
  score: number;
}

export interface SartorialCopy {
  headline: string;
  sub: string;
  ctaKey: "cta.shop" | "cta.discover" | "cta.explore" | "cta.book";
  ctaLabel: string;
  ctaSecondaryLabel: string;
  announcement: string;
  story: { eyebrow: string; heading: string; text: string; paragraphs: string[] };
  sections: {
    featured: { heading: string; sub: string };
    categories: { heading: string };
    lookbook?: { heading: string; text: string };
    newsletter: { heading: string; text: string };
    faq: { heading: string; text: string };
  };
  /** collection title → description */
  collections: Record<string, string>;
  /** product title → short description, only for documented products with verified text */
  products: Record<string, string>;
  microcopy: { emptyCart: string; newsletterNote: string; sizeGuideNote?: string; searchPlaceholder: string };
  provenance: Record<string, SlotProvenance>;
  /** copy facts used (dna.copyFacts, or derived from the brand's own texts when empty) */
  facts: Fact<string>[];
  family: Family;
  tone: Tone;
  quality: { score: number; issues: CopyIssue[] };
}

export interface CopyEngineInput {
  dna: BrandDNA;
  locale: Locale;
  industry: IndustryProfile;
  /** documented (and demo) products, when known: demo products are ignored as facts */
  products?: ProductLike[];
  /** collection titles to describe (category names); demo categories of the industry are always added */
  collections?: { title: string; kind?: string }[];
}

/* ------------------------------------------------------------------ helpers */

export function hash(s: string) {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}
const cap = (s: string) => (s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s);
function joinList(items: string[], lang: Lang | "x") {
  if (items.length <= 1) return items[0] ?? "";
  const and = lang === "en" ? " and " : " e ";
  return `${items.slice(0, -1).join(", ")}${and}${items[items.length - 1]}`;
}

export function familyOf(industryId: string): Family {
  const map: Record<string, Family> = {
    fashion: "fashion", footwear: "fashion", "leather-accessories": "fashion", luxury: "fashion", jewelry: "jewelry", beauty: "beauty", skincare: "beauty", food: "food",
    furniture: "home", artisan: "craft", stationery: "craft", electronics: "tech", digital: "tech", automotive: "tech", b2b: "tech", toys: "play", pet: "play",
  };
  return map[industryId] ?? "general";
}

export function toneOf(dna: BrandDNA, family: Family, facts?: CopyFactSet): Tone {
  const pos = dna.positioning?.value;
  const voice = (dna.toneOfVoice?.value ?? []).join(" ").toLowerCase();
  const sub = dna.subsector?.value ?? "";
  if (pos === "luxury" || dna.industry.value === "luxury") return "luxury";
  if (family === "play" || sub === "kids" || /giocos|tener|allegr|playful/.test(voice)) return "playful";
  if (pos === "value") return "value";
  if (family === "tech" || sub === "sportswear" || /tecnic|technical/.test(voice)) return "technical";
  if (family === "craft" || sub === "vintage" || /artigian|autentic|narrativ|craft/.test(voice) || facts?.all.some((h) => /proc:(fatto-mano|taglio-mano|cucito-mano|artigianale|piccoli-lotti|lievito|pietra|bronzo|raccolta-mano)/.test(h.id))) return "craft";
  return "warm";
}

/* ------------------------------------------------------------------ contexts */

interface Ctx {
  vars: Record<string, string>;
  facts: Record<string, string[]>; // var → fact ids
  literal: Record<string, string>; // fact id → literal
  global: boolean;
  origin?: Cluster["origin"];
}

const L = (locale: Locale): Lang | null => (locale === "it" ? "it" : locale === "en" ? "en" : null);

function workshopFrom(ours: string, lang: Lang) {
  if (lang === "en") return `From ${ours}`;
  return cap(ours.replace(/^il nostro /, "dal nostro ").replace(/^la nostra /, "dalla nostra ").replace(/^lo nostro /, "dal nostro "));
}

/** adverbs that only work after a verb ("tagliato a mano"), never after a bare noun list */
const VERB_ONLY_ADV = /^(a mano|by hand|lentamente|slowly|a pietra|al bronzo|a freddo)$/i;

function buildCtx(brand: string, hits: Hit[], lang: Lang | null, global: boolean, signature?: string, origin?: Cluster["origin"]): Ctx {
  const vars: Record<string, string> = { brand, placeFromSp: "" };
  const facts: Record<string, string[]> = {};
  const literal: Record<string, string> = {};
  if (!lang) return { vars, facts, literal, global, origin };
  const usable = hits.filter((h) => h.forms[lang]);
  for (const h of usable) literal[h.id] = h.literal;
  const set = (k: string, v: string | undefined, ids: string[]) => {
    if (!v) return;
    vars[k] = v;
    facts[k] = ids;
    const K = cap(k);
    if (K !== k && !vars[K]) {
      vars[K] = cap(v);
      facts[K] = ids;
    }
  };
  const procs = usable.filter((h) => h.kind === "process");
  const scoped = new Map(procs.filter((p) => p.forms[lang]!.scopedTo).map((p) => [p.forms[lang]!.scopedTo, p]));
  const prods = usable.filter((h) => h.kind === "product").slice(0, 3);
  const prodText = (p: Hit) => scoped.get(p.id)?.forms[lang]!.scopedText ?? p.forms[lang]!.text;
  const prodIds = (ps: Hit[]) => ps.flatMap((p) => (scoped.get(p.id) ? [p.id, scoped.get(p.id)!.id] : [p.id]));
  if (prods.length) set("products", joinList(prods.map(prodText), lang), prodIds(prods));
  if (prods.length) set("product", prodText(prods[0]), prodIds([prods[0]]));
  const mats = usable.filter((h) => h.kind === "material");
  if (mats.length) {
    const same = mats.filter((m) => m.connector === mats[0].connector).slice(0, 2);
    const txt = joinList(same.map((m) => m.forms[lang]!.text), lang);
    const ids = same.map((m) => m.id);
    set("material", txt, ids);
    const conn = same[0].connector === "with" ? (lang === "en" ? "with" : "con") : "in";
    set("withMaterial", `${conn} ${txt}`, ids);
    if (!global) {
      // products the material refers to: right before it, same clause
      const m0 = same[0];
      const paired = prods.filter((p) => p.index < m0.index && m0.index - p.index <= 48);
      if (paired.length) set("pairedProducts", joinList(paired.map(prodText), lang), prodIds(paired));
    }
  }
  const place = usable.find((h) => h.kind === "place");
  if (place) {
    const f = place.forms[lang]!;
    set("placeFrom", f.from, [place.id]);
    set("placeIn", f.in, [place.id]);
    if (lang === "it") set("placeThe", f.the, [place.id]);
    set("placeName", f.name, [place.id]);
    if (f.from) {
      vars.placeFromSp = ` ${f.from}`;
      facts.placeFromSp = [place.id];
    }
  }
  const proc = procs.find((p) => !p.forms[lang]!.scopedTo);
  if (proc) {
    const f = proc.forms[lang]!;
    if (f.noun) set("processNoun", f.noun, [proc.id]);
    set("processLabel", f.label, [proc.id]);
    if (f.adv && !VERB_ONLY_ADV.test(f.adv)) set("processAdv", f.adv, [proc.id]);
  }
  const insp = usable.find((h) => h.kind === "inspiration");
  if (insp) {
    set("inspiration", insp.forms[lang]!.noun, [insp.id]);
    set("inspirationPrep", insp.forms[lang]!.prep, [insp.id]);
  }
  const aud = usable.find((h) => h.kind === "audience");
  if (aud) set("audience", aud.forms[lang]!.text, [aud.id]);
  const ws = usable.find((h) => h.kind === "workshop");
  if (ws) {
    set("workshopOurs", ws.forms[lang]!.ours, [ws.id]);
    set("workshopInOurs", ws.forms[lang]!.inOurs, [ws.id]);
    set("workshopThe", ws.forms[lang]!.the, [ws.id]);
    vars.WorkshopFrom = workshopFrom(ws.forms[lang]!.ours, lang);
    facts.WorkshopFrom = [ws.id];
  }
  const yr = usable.find((h) => h.kind === "year");
  if (yr) set("since", yr.forms[lang]!.since, [yr.id]);
  if (signature) {
    vars.signature = signature;
    facts.signature = usable.map((h) => h.id);
  }
  return { vars, facts, literal, global, origin };
}

interface Rendered {
  text: string;
  tpl: string;
  ids: string[];
  kinds: number;
  verbatim: boolean;
  tone?: Tone[];
  fromProduct?: boolean;
}

function render(tpl: Tpl, ctx: Ctx, extra: Record<string, string> = {}): Rendered | null {
  const ids = new Set<string>();
  let ok = true;
  const text = tpl.t.replace(/\{(\w+)\}/g, (_, k: string) => {
    const v = extra[k] ?? ctx.vars[k];
    if (v === undefined) {
      ok = false;
      return "";
    }
    for (const id of ctx.facts[k] ?? []) ids.add(id);
    return v;
  });
  if (!ok) return null;
  // never echo the brand name as if it were a fact ("Casa Rovere … in rovere", "Ritrovo Vintage, vintage")
  const brandWords = new Set(norm(ctx.vars.brand).split(" ").filter((w) => w.length > 3));
  for (const m of tpl.t.matchAll(/\{(\w+)\}/g)) {
    const k = m[1];
    if (k === "brand" || k === "Coll" || k === "signature" || !ctx.facts[k]) continue;
    if (norm(ctx.vars[k] ?? "").split(" ").some((w) => brandWords.has(w))) return null;
  }
  if (tpl.needs && !tpl.needs.test([...ids, ...Object.values(ctx.facts).flat()].join(" "))) return null;
  const kinds = new Set([...ids].map((i) => i.split(":")[0])).size;
  if (ctx.global && kinds >= 2) return null; // combinations only from one brand sentence
  const clean = text.replace(/\s+([,.:;])/g, "$1").replace(/\s{2,}/g, " ").trim();
  return { text: clean, tpl: tpl.id, ids: [...ids], kinds, verbatim: !!ctx.vars.signature && clean === ctx.vars.signature, tone: tpl.tone, fromProduct: ctx.origin === "product" && ids.size > 0 };
}

/* ------------------------------------------------------------------ engine */

interface Chosen {
  slot: string;
  text: string;
  ids: string[];
}

function trigrams(s: string) {
  const w = norm(s).split(" ").filter((x) => x.length > 2);
  const g = new Set<string>();
  for (let i = 0; i + 2 < w.length; i++) g.add(w.slice(i, i + 3).join(" "));
  for (let i = 0; i + 1 < w.length; i++) g.add(w.slice(i, i + 2).join(" "));
  return g;
}

class Composer {
  readonly lang: Lang | null;
  readonly ctxs: Ctx[];
  readonly chosen: Chosen[] = [];
  readonly provenance: Record<string, SlotProvenance> = {};
  constructor(readonly brand: string, readonly locale: Locale, readonly family: Family, readonly tone: Tone, readonly facts: CopyFactSet) {
    this.lang = L(locale);
    const lang = this.lang;
    const sigs = new Set(facts.signatures.filter((s) => s.lang === lang).map((s) => s.text.replace(/[.!?]$/, "")));
    // global context: one fact per kind (materials/products: all those of the first sentence naming them)
    const globalHits: Hit[] = [];
    const kinds = new Set<string>();
    for (const c of facts.clusters) for (const h of c.hits) {
      if (!lang || !h.forms[lang] || (kinds.has(h.kind) && !globalHits.some((g) => g.kind === h.kind && (h.kind === "material" || h.kind === "product") && c.hits.includes(g)))) continue;
      kinds.add(h.kind);
      globalHits.push(h);
    }
    this.ctxs = [buildCtx(brand, globalHits, lang, true)];
    for (const c of facts.clusters) {
      if (!c.hits.length) continue;
      const sig = sigs.has(c.sentence.replace(/[.!?]$/, "")) ? (/[.!?]$/.test(c.sentence) ? c.sentence : `${c.sentence}.`) : undefined;
      this.ctxs.push(buildCtx(brand, c.hits, lang, false, sig, c.origin));
    }
  }

  private lib(slot: Slot): Tpl[] {
    return (LIBRARY[this.locale] ?? LIBRARY.en)[slot] ?? [];
  }

  private allowed(t: Tpl) {
    if (t.fam && !t.fam.includes(this.family)) return false;
    if (t.notTone?.includes(this.tone)) return false;
    if (t.tone && !t.tone.includes(this.tone)) return false;
    return true;
  }

  private score(slot: Slot, r: Rendered, sources: string[], key: string): number | null {
    const [lo, hi, max] = LIMITS[slot];
    const len = r.text.length;
    if (len > max || len < 3) return null;
    if (!r.verbatim) {
      const issues = lintCopy([{ where: slot, text: r.text }], sources, { strict: true }).filter((i) => i.severity !== "minor");
      if (issues.length) return null;
    }
    const short = ["headline", "announcement", "eyebrow", "featuredHeading", "storyHeading"].includes(slot);
    let s = 40 + 14 * (short ? Math.min(r.kinds, 2) : r.kinds) + 3 * Math.max(0, r.ids.length - r.kinds);
    if (r.fromProduct) s -= 25; // a single product title says less about the brand than its own description
    if (r.verbatim) s += 10;
    if (r.tone?.includes(this.tone)) s += 8;
    if (len > hi) s -= (len - hi) * 0.5;
    if (len < lo) s -= (lo - len) * 0.8;
    if (this.tone === "luxury" && (slot === "headline" || slot === "sub")) s -= Math.max(0, len - (slot === "headline" ? 32 : 70)) * 0.25;
    const words = r.text.split(/\s+/).length;
    if (slot === "headline" && words > 11) s -= 8;
    for (const sent of r.text.split(/(?<=[.!?])\s+/)) if (sent.split(/\s+/).length > 26) s -= 6;
    const hasBrand = norm(r.text).includes(norm(this.brand));
    if (slot === "headline") s += hasBrand ? 6 : r.kinds >= 2 ? 2 : -10;
    if (slot === "sub") {
      const hb = this.chosen.find((c) => c.slot === "headline");
      if (hb && norm(hb.text).includes(norm(this.brand))) s -= hasBrand ? 6 : 0;
      else s += hasBrand ? 4 : 0;
    }
    // repetition against what is already on the page
    const g = trigrams(r.text);
    for (const c of this.chosen) {
      if (norm(c.text) === norm(r.text)) return null;
      const o = trigrams(c.text);
      if (g.size && o.size) {
        const inter = [...g].filter((x) => o.has(x)).length;
        const ratio = inter / Math.min(g.size, o.size);
        s -= 40 * ratio + (ratio >= 0.5 ? 60 : 0);
      }
      if (r.ids.length && c.ids.length && r.ids.length === c.ids.length && r.ids.every((i) => c.ids.includes(i))) s -= 10;
    }
    s += (hash(`${this.brand}|${key}|${r.tpl}`) % 400) / 100;
    return s;
  }

  /** Best candidate for a slot; records it as chosen (for repetition checks) and its provenance. */
  pick(slot: Slot, opts: { key?: string; extra?: Record<string, string>; extraCandidates?: Rendered[]; record?: boolean; ctxs?: Ctx[]; extraSources?: string[] } = {}): Rendered | null {
    const key = opts.key ?? slot;
    const seen = new Set<string>();
    let best: { r: Rendered; s: number } | null = null;
    const consider = (r: Rendered | null) => {
      if (!r || seen.has(r.text)) return;
      seen.add(r.text);
      const s = this.score(slot, r, opts.extraSources ? [...this.facts.sources, ...opts.extraSources] : this.facts.sources, key);
      if (s !== null && (!best || s > best.s)) best = { r, s };
    };
    for (const r of opts.extraCandidates ?? []) consider(r);
    for (const t of this.lib(slot)) if (this.allowed(t)) for (const c of opts.ctxs ?? this.ctxs) consider(render(t, c, opts.extra));
    if (!best) return null;
    const b = best as { r: Rendered; s: number };
    if (opts.record !== false) {
      this.chosen.push({ slot: key, text: b.r.text, ids: b.r.ids });
      this.provenance[key] = this.prov(b.r, b.s);
    }
    return b.r;
  }

  prov(r: Rendered, score: number): SlotProvenance {
    const lit = Object.assign({}, ...this.ctxs.map((c) => c.literal)) as Record<string, string>;
    return { kind: r.verbatim ? "verified" : r.ids.length ? "inferred" : "proposed", facts: [...new Set(r.ids.map((i) => lit[i] ?? i))], template: r.tpl, score: Math.round(score) };
  }

  record(key: string, text: string, ids: string[], kind: ProvKind, tpl: string) {
    this.chosen.push({ slot: key, text, ids });
    const lit = Object.assign({}, ...this.ctxs.map((c) => c.literal)) as Record<string, string>;
    this.provenance[key] = { kind, facts: [...new Set(ids.map((i) => lit[i] ?? i))], template: tpl, score: 0 };
  }

  /** Paragraph 1 of the story, composed only from one brand sentence's facts (+ verbatim brand sentences). */
  storyLead(): { text: string; ids: string[]; verbatimOnly: boolean } | null {
    const lang = this.lang;
    if (!lang) return null;
    const weight = (c: Ctx) => Object.keys(c.facts).length - (c.origin === "product" ? 100 : 0);
    const ranked = this.ctxs.filter((c) => !c.global && c.vars.products).sort((a, b) => weight(b) - weight(a));
    const c = ranked[0];
    const parts: string[] = [];
    const ids: string[] = [];
    const takeVar = (k: string) => {
      ids.push(...(c?.facts[k] ?? []));
      return c?.vars[k];
    };
    if (c) {
      let what: string;
      if (c.vars.pairedProducts && c.vars.withMaterial) {
        what = `${takeVar("pairedProducts")} ${takeVar("withMaterial")}`;
        const paired = new Set(c.facts.pairedProducts);
        const rest = (c.facts.products ?? []).filter((i) => i.startsWith("prod:") && !paired.has(i));
        if (rest.length) {
          const restText = c.vars.products.split(lang === "en" ? /, | and / : /, | e /).slice(-rest.length);
          ids.push(...rest);
          what += lang === "en" ? `, as well as ${joinList(restText, lang)}` : `, ma anche ${joinList(restText, lang)}`;
        }
      } else what = takeVar("products")!;
      if (c.vars.placeFrom) what += ` ${takeVar("placeFrom")}`;
      if (c.vars.audience && !what.includes(c.vars.audience)) what += ` ${takeVar("audience")}`;
      parts.push(lang === "en" ? `At ${this.brand} you will find ${what}.` : `Da ${this.brand} trovi ${what}.`);
    }
    // the brand's own words, verbatim (max 1), then inspiration/year when not already said
    const overlap = (t: string) => {
      const g = trigrams(t);
      return Math.max(0, ...this.chosen.map((ch) => {
        const o = trigrams(ch.text);
        return g.size && o.size ? [...g].filter((x) => o.has(x)).length / Math.min(g.size, o.size) : 0;
      }), ...(c ? [(() => { const o = trigrams(parts[0] ?? ""); return g.size && o.size ? [...g].filter((x) => o.has(x)).length / Math.min(g.size, o.size) : 0; })()] : []));
    };
    const sig = this.ctxs
      .filter((x) => x.vars.signature && x !== c && !this.chosen.some((ch) => norm(ch.text) === norm(x.vars.signature)))
      .sort((a, b) => overlap(a.vars.signature) - overlap(b.vars.signature))
      .find((x) => overlap(x.vars.signature) < 0.5);
    if (sig) {
      parts.push(sig.vars.signature);
      ids.push(...(sig.facts.signature ?? []));
    }
    const all = parts.join(" ");
    const g = this.ctxs[0];
    if (lang === "it" && g.vars.inspirationPrep && !all.includes(g.vars.inspirationPrep)) {
      parts.push(`Pezzi ispirati ${g.vars.inspirationPrep}.`);
      ids.push(...g.facts.inspirationPrep);
    }
    if (g.vars.since && !all.includes(g.vars.since)) {
      parts.push(lang === "en" ? `${this.brand} has been around ${g.vars.since}.` : `${this.brand} c'è ${g.vars.since}.`);
      ids.push(...g.facts.since);
    }
    if (!parts.length) return null;
    return { text: parts.join(" "), ids: [...new Set(ids)], verbatimOnly: !c };
  }
}

/* ------------------------------------------------------------------ public API */

const CTA_KEY = (dna: BrandDNA, industry: IndustryProfile): SartorialCopy["ctaKey"] => {
  const pos = dna.positioning?.value ?? "mid";
  return pos === "luxury" || pos === "premium" ? "cta.discover" : industry.id === "furniture" ? "cta.explore" : "cta.shop";
};

export function composeCopy(input: CopyEngineInput): SartorialCopy {
  const { dna, locale, industry } = input;
  const brand = dna.name.value;
  const family = familyOf(industry.id);
  const facts = extractFacts(dna, input.products ?? []);
  const tone = toneOf(dna, family, facts);
  const C = new Composer(brand, locale, family, tone, facts);
  const lang = C.lang;
  const must = (r: Rendered | null, fallback: string) => r?.text ?? fallback.replace(/\{brand\}/g, brand);

  // hero: the brand's own tagline competes with composed headlines
  const tag = facts.tagline && facts.tagline.text.length <= 72 && (!lang || facts.tagline.lang === lang) ? facts.tagline : undefined;
  const tagCand: Rendered[] = tag ? [{ text: tag.text, tpl: "brand:tagline", ids: [], kinds: findCliches(tag.text).length ? 0 : 3, verbatim: true }] : [];
  const headline = C.pick("headline", { extraCandidates: tagCand });
  if (headline?.tpl === "brand:tagline") C.provenance.headline.kind = "verified";
  const sub = C.pick("sub");
  const announcement = C.pick("announcement");

  // story
  const heading = C.pick("storyHeading");
  const eyebrow = C.pick("eyebrow");
  const lead = C.storyLead();
  const paragraphs: string[] = [];
  if (lead) {
    paragraphs.push(lead.text);
    C.record("story.lead", lead.text, lead.ids, lead.verbatimOnly ? "verified" : "inferred", "compose:lead");
  } else paragraphs.push(must(C.pick("storyLead", { key: "story.lead" }), "{brand}"));
  const body = C.pick("storyBody", { key: "story.body" });
  if (body) paragraphs.push(body.text);
  if (paragraphs.join(" ").length < 480) {
    const close = C.pick("storyClose", { key: "story.close" });
    if (close) paragraphs.push(close.text);
  }

  // sections
  const featuredHeading = C.pick("featuredHeading", { key: "sections.featured.heading" });
  const featuredSub = C.pick("featuredSub", { key: "sections.featured.sub" });
  const categories = C.pick("categoriesHeading", { key: "sections.categories.heading" });
  const lbH = C.pick("lookbookHeading", { key: "sections.lookbook.heading" });
  const lbT = lbH ? C.pick("lookbookText", { key: "sections.lookbook.text" }) : null;
  const nlH = C.pick("newsletterHeading", { key: "sections.newsletter.heading" });
  const nlT = C.pick("newsletterText", { key: "sections.newsletter.text" });
  const fqH = C.pick("faqHeading", { key: "sections.faq.heading" });
  const fqT = C.pick("faqText", { key: "sections.faq.text" });

  const cta = C.pick("cta", { key: "cta" });
  const cta2 = C.pick("ctaSecondary", { key: "ctaSecondary" });

  // collections: requested titles + industry demo categories + new/all
  const titles = new Map<string, string | undefined>();
  for (const c of input.collections ?? []) titles.set(c.title, c.kind);
  for (const d of industry.demoCategories) if (!titles.has(d)) titles.set(d, "category");
  const collections: Record<string, string> = {};
  // collection pages are separate pages: repetition is checked among collection texts only
  const CC = new Composer(brand, locale, family, tone, facts);
  for (const [title, kind] of titles) collections[title] = describeWith(CC, title, kind);

  // documented products: short description only from verified text
  const products: Record<string, string> = {};
  for (const p of input.products ?? []) {
    if (p.isDemo) continue;
    const firstSentence = p.description?.split(/(?<=[.!?])\s+/)[0]?.trim();
    if (firstSentence && firstSentence.length >= 12 && firstSentence.length <= 180) products[p.title] = firstSentence;
  }

  const microcopy: SartorialCopy["microcopy"] = {
    emptyCart: must(C.pick("emptyCart", { key: "microcopy.emptyCart" }), "{brand}"),
    newsletterNote: must(C.pick("newsletterNote", { key: "microcopy.newsletterNote" }), ""),
    searchPlaceholder: must(C.pick("searchPlaceholder", { key: "microcopy.searchPlaceholder", ctxs: [C.ctxs.find((c) => !c.global && c.vars.products) ?? C.ctxs[0]] }) ?? C.pick("searchPlaceholder", { key: "microcopy.searchPlaceholder" }), "{brand}"),
  };
  if (industry.features.sizeGuide) {
    const sg = C.pick("sizeGuideNote", { key: "microcopy.sizeGuideNote" });
    if (sg) microcopy.sizeGuideNote = sg.text;
  }

  const out: SartorialCopy = {
    headline: must(headline, "{brand}"),
    sub: must(sub, "{brand}"),
    ctaKey: CTA_KEY(dna, industry),
    ctaLabel: must(cta, "{brand}"),
    ctaSecondaryLabel: must(cta2, "{brand}"),
    announcement: must(announcement, "{brand}"),
    story: { eyebrow: must(eyebrow, "{brand}"), heading: must(heading, "{brand}"), text: paragraphs.join("\n\n"), paragraphs },
    sections: {
      featured: { heading: must(featuredHeading, "{brand}"), sub: must(featuredSub, "{brand}") },
      categories: { heading: must(categories, "{brand}") },
      lookbook: lbH && lbT ? { heading: lbH.text, text: lbT.text } : undefined,
      newsletter: { heading: must(nlH, "{brand}"), text: must(nlT, "{brand}") },
      faq: { heading: must(fqH, "{brand}"), text: must(fqT, "{brand}") },
    },
    collections,
    products,
    microcopy,
    provenance: C.provenance,
    facts: deriveCopyFacts(dna, input.products ?? []),
    family,
    tone,
    quality: { score: 100, issues: [] },
  };
  const issues = lintCopy(copyItems(out), facts.sources, { strict: true });
  out.quality = { score: copyScore(issues), issues };
  return out;
}

function describeWith(C: Composer, title: string, kind?: string): string {
  const lang = C.lang;
  const isNew = kind === "new" || /^(novit[aà]|new( in)?|nouveaut|neuheit|novedad)/i.test(title);
  const isAll = kind === "all" || /^(tutti i prodotti|all products|tous les produits|alle produkte|todos los productos)$/i.test(title);
  const isGift = /regal|gift|cadeau|geschenk/i.test(title);
  const slot: Slot = isAll ? "collectionAll" : isNew ? "collectionNew" : isGift ? "collectionGift" : "collection";
  const key = `collections.${title}`;
  let ctxs = C.ctxs;
  if (slot === "collection" && lang) {
    // facts about this category only when the brand stated them together with it
    const ids = productIdsIn(title);
    const brandOnly: Ctx = { vars: { brand: C.brand }, facts: {}, literal: {}, global: true };
    ctxs = [brandOnly];
    for (const c of C.ctxs) {
      if (c.global) continue;
      if (ids.some((i) => (c.facts.pairedProducts ?? []).includes(i))) ctxs.push(c);
      else if (ids.some((i) => (c.facts.products ?? []).includes(i))) {
        // material not stated for this category: keep only the place
        const vars = Object.fromEntries(Object.entries(c.vars).filter(([k]) => !/aterial|airedProducts/.test(k)));
        ctxs.push({ ...c, vars });
      }
    }
  } else ctxs = [{ vars: { brand: C.brand }, facts: {}, literal: {}, global: true }];
  // the collection title belongs to the catalog: whatever it says is not a claim made by the copy
  const r = C.pick(slot, { key, extra: { Coll: title }, ctxs, extraSources: [title] });
  return r?.text ?? title;
}

/** Describe an arbitrary collection title with the same facts/tone (for the page composer). */
export function describeCollection(input: CopyEngineInput, title: string, kind?: string): string {
  const facts = extractFacts(input.dna, input.products ?? []);
  const family = familyOf(input.industry.id);
  const C = new Composer(input.dna.name.value, input.locale, family, toneOf(input.dna, family, facts), facts);
  return describeWith(C, title, kind);
}

/** Flat list of all copy slots (for linting / QA). */
export function copyItems(c: Pick<SartorialCopy, "headline" | "sub" | "announcement" | "story" | "sections" | "ctaLabel" | "microcopy"> & Partial<Pick<SartorialCopy, "collections">>) {
  const [hl, sb] = [LIMITS.headline[2], LIMITS.sub[2]];
  const items = [
    { where: "hero.headline", text: c.headline, max: hl },
    { where: "hero.sub", text: c.sub, max: sb },
    { where: "announcement", text: c.announcement, max: LIMITS.announcement[2] },
    { where: "story.eyebrow", text: c.story.eyebrow, max: LIMITS.eyebrow[2] },
    { where: "story.heading", text: c.story.heading, max: LIMITS.storyHeading[2] },
    ...c.story.paragraphs.map((p, i) => ({ where: `story.p${i + 1}`, text: p, max: LIMITS.storyLead[2] })),
    { where: "cta", text: c.ctaLabel, max: LIMITS.cta[2] },
    { where: "featured.heading", text: c.sections.featured.heading },
    { where: "featured.sub", text: c.sections.featured.sub },
    { where: "newsletter.heading", text: c.sections.newsletter.heading },
    { where: "newsletter.text", text: c.sections.newsletter.text },
    { where: "faq.text", text: c.sections.faq.text },
    { where: "microcopy.emptyCart", text: c.microcopy.emptyCart },
  ];
  return items;
}

export type { Cluster, CopyFactSet, ProductLike };
