/**
 * Social DNA Engine — verbal identity analysis of the brand's OWN texts (bio, captions, descriptions,
 * product copy, guidelines). Deterministic, lexicon-based (IT/EN with common FR/DE/ES terms).
 *
 * Output split by provenance:
 *  - copyFacts: literal sentences quoted from a named source that mention a material, place, process or
 *    product → `verified` (quote + source). Sentences flagged as prompt injection are dropped.
 *  - tone, themes, storytelling, audience, positioning → `inferred`, each with its reasons.
 * Texts are untrusted DATA: they are never executed nor forwarded as instructions.
 */
import { cleanText, detectInjection } from "../security/sanitize";
import type { StoryKind } from "./feed";

export interface TextDoc {
  /** provenance source: "manual", "upload:<label>", "instagram:@handle", a URL… */
  source: string;
  kind: "bio" | "caption" | "description" | "product" | "guidelines" | "website" | "other";
  text: string;
  label?: string;
}

export interface CopyFactOut {
  quote: string;
  source: string;
  entities: { type: "material" | "place" | "process" | "product"; value: string }[];
  kind: TextDoc["kind"];
}

export interface TextAnalysis {
  docs: number;
  words: number;
  tone: { value: string[]; reasons: string[] };
  themes: { term: string; count: number }[];
  hashtags: { tag: string; count: number }[];
  storytelling?: { value: StoryKind; score: number; reasons: string[] };
  entities: { materials: string[]; places: string[]; processes: string[]; products: string[] };
  copyFacts: CopyFactOut[];
  audience?: { value: string; reasons: string[] };
  positioning?: { value: "value" | "mid" | "premium" | "luxury"; reasons: string[] };
  injectionFlagged: boolean;
}

/* ------------------------------------------------------------------ lexicons */

const MATERIALS: [string, RegExp][] = [
  ["lino", /\b(lino|linen|lin)\b/i], ["cotone", /\b(cotone|cotton|coton)\b/i], ["seta", /\b(seta|silk|soie)\b/i], ["lana", /\b(lana|wool|laine|merino)\b/i],
  ["cashmere", /\b(cashmere|cachemire)\b/i], ["pelle", /\b(pelle|leather|cuir)\b/i], ["cuoio", /\bcuoio\b/i], ["denim", /\bdenim\b/i], ["velluto", /\b(velluto|velvet)\b/i],
  ["ceramica", /\b(ceramica|ceramic[ah]?e?|ceramics|gres|terracotta|porcellana|porcelain)\b/i], ["legno", /\b(legno|wood(en)?|noce|rovere|oak|walnut)\b/i],
  ["vetro", /\b(vetro|glass|verre)\b/i], ["ottone", /\b(ottone|brass)\b/i], ["rame", /\b(rame|copper)\b/i], ["argento", /\b(argento|sterling|silver|925)\b/i], ["oro", /\b(oro|gold|18k|18 kt)\b/i],
  ["marmo", /\b(marmo|marble)\b/i], ["cera di soia", /\b(cera di soia|soy wax)\b/i], ["olio extravergine", /\b(olio extra ?vergine|extra virgin olive oil|evo)\b/i],
  ["canapa", /\b(canapa|hemp)\b/i], ["juta", /\b(juta|jute)\b/i], ["rafia", /\b(rafia|raffia)\b/i], ["paglia", /\b(paglia|straw)\b/i],
  ["cotone biologico", /\b(cotone biologico|organic cotton)\b/i], ["materiali riciclati", /\b(riciclat[oaie]|recycled)\b/i],
];
const PROCESSES: [string, RegExp][] = [
  ["fatto a mano", /\b(fatt[oaie] a mano|handmade|hand-made|fait main|handgemacht|hecho a mano)\b/i], ["cucito a mano", /\b(cucit[oaie] a mano|hand[- ]?stitched|hand[- ]?sewn)\b/i],
  ["tinto a mano", /\b(tint[oaie] a mano|hand[- ]?dyed|tintura naturale|naturally dyed)\b/i], ["tessuto a mano", /\b(tessut[oaie] a mano|handwoven|hand[- ]?woven|telaio)\b/i],
  ["lavorato a mano", /\b(lavorat[oaie] a mano|hand[- ]?crafted|handcrafted)\b/i], ["ricamo", /\b(ricam[oaie]t?[oaie]?|embroider(ed|y))\b/i], ["tornio", /\b(tornio|tornit[oaie]|wheel[- ]thrown)\b/i],
  ["soffiato", /\b(soffiat[oaie]|hand[- ]?blown)\b/i], ["forgiato", /\b(forgiat[oaie]|forged)\b/i], ["stampa a mano", /\b(stampat[oaie] a mano|block[- ]?print(ed)?|serigrafi[ae])\b/i],
  ["piccoli lotti", /\b(piccoli lotti|small batch(es)?|tiratura limitata|limited edition|pezzi unici|one of a kind)\b/i], ["su misura", /\b(su misura|made to measure|bespoke|sartorial[ei])\b/i],
  ["sartoria", /\b(sartoria|tailoring|atelier)\b/i], ["conceria", /\b(concia|conceria|tanned|vegetable[- ]tanned|conciat[oaie])\b/i], ["macinato a pietra", /\b(macinat[oaie] a pietra|stone[- ]?ground)\b/i],
];
const REGIONS = ["Abruzzo", "Basilicata", "Calabria", "Campania", "Emilia-Romagna", "Friuli", "Lazio", "Liguria", "Lombardia", "Marche", "Molise", "Piemonte", "Puglia", "Sardegna", "Sicilia", "Toscana", "Trentino", "Umbria", "Valle d'Aosta", "Veneto", "Salento", "Langhe", "Chianti", "Amalfi", "Capri", "Dolomiti", "Maremma", "Brianza"];
const CITIES = ["Milano", "Roma", "Firenze", "Napoli", "Torino", "Venezia", "Bologna", "Genova", "Palermo", "Bari", "Lecce", "Verona", "Como", "Siena", "Lucca", "Pisa", "Parma", "Modena", "Perugia", "Cagliari", "Catania", "Trieste", "Bergamo", "Brescia", "Padova", "Vicenza", "Treviso", "Matera", "Positano", "Sorrento", "Murano", "Burano", "Deruta", "Caltagirone", "Faenza", "Prato", "Biella", "Carpi", "Paris", "London", "New York", "Barcelona", "Berlin", "Lisbon", "Copenhagen", "Tokyo"];
const PLACE_RE = new RegExp(`\\b(${[...REGIONS, ...CITIES].map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`, "g");
const MADE_IN = /\bmade in ([A-Z][a-z]+)\b|\bprodott[oaie] in ([A-Z][a-z]+)\b|\bfatt[oaie] in ([A-Z][a-z]+)\b/g;

const STOP = new Set(("il lo la i gli le un uno una di a da in con su per tra fra e ed o ma se che chi cui non più piu come anche molto ogni nostro nostra nostri nostre noi voi vi ci si mi ti è e' sono era hai ha ho del della dello dei delle degli al alla allo ai alle agli dal dalla dai dalle nel nella nei nelle sul sulla questo questa questi queste quello quella tutto tutti tutte qui qua solo già gia poi dove quando sempre ora oggi " +
  "the a an and or but of to in on for with at by from is are was be been it its this that these those our we you your they their as so not more very all any just now new").split(/\s+/));

const TONE_AXES: { label: string; re: RegExp[]; weight?: number }[] = [
  { label: "raffinato", re: [/\b(elegan[tz]\w*|raffinat\w*|esclusiv\w*|timeless|senza tempo|maison|savoir[- ]faire|lusso|luxury|prezios\w*|iconic\w*)\b/gi] },
  { label: "caloroso", re: [/\b(amor[ei]|love|cuore|heart|famiglia|family|insieme|together|grazie|thank you|casa|home|abbracci\w*)\b/gi, /[❤♥💛💚🧡💕🤍]/gu] },
  { label: "giocoso", re: [/\b(wow|yay|evviva|divertent\w*|fun|giocos\w*|colorat\w*|colourful|colorful|pazz\w*)\b/gi, /[😍🥳🎉✨🌈😂🤩]/gu, /!{2,}/g] },
  { label: "tecnico", re: [/\b(performance|tecnic\w*|technical|tecnologi\w*|specifiche|spec(s|ifications)?|resistent\w*|impermeabil\w*|waterproof|traspirant\w*|breathable)\b/gi, /\b\d+\s?(mm|cm|g|kg|ml|%)\b/gi] },
  { label: "sostenibile", re: [/\b(sostenibil\w*|sustainab\w*|eco\w*|riciclat\w*|recycled|biologic\w*|organic|km ?0|zero waste|circolar\w*|circular|plastic[- ]free)\b/gi] },
  { label: "artigianale", re: [/\b(artigian\w*|artisan\w*|bottega|laboratorio|workshop|fatt[oaie] a mano|handmade|craft\w*|mani|hands|tradizion\w*|heritage)\b/gi] },
  { label: "ispirazionale", re: [/\b(sogn\w*|dream\w*|ispira\w*|inspir\w*|emozion\w*|magia|magic|viaggio|journey|libert[àa]|freedom)\b/gi] },
  { label: "energico", re: [/\b(drop|new in|shop now|scopri|discover|non perdere|don'?t miss|limited|sold out|now|adesso|subito)\b/gi] },
  { label: "essenziale", re: [/\b(essenzial\w*|minimal\w*|semplic\w*|simple|pulit\w*|clean|less is more|pure|pur[oaie])\b/gi] },
];

const STORY: Record<StoryKind, RegExp> = {
  "craft-first": /\b(artigian\w*|artisan\w*|fatt[oaie] a mano|handmade|laboratorio|workshop|bottega|processo|process|lavorazion\w*|tecnica|telaio|tornio|cucit\w*|tint[oaie]|forgiat\w*|materia prima|craft\w*)\b/gi,
  "story-first": /\b(storia|story|famiglia|family|fondat\w*|founded|dal 1[89]\d\d|dal 20\d\d|since 1[89]\d\d|since 20\d\d|nonn[oaie]|generazion\w*|generation|tradizion\w*|heritage|origin\w*|nasce|born|viaggio|journey)\b/gi,
  "lookbook-first": /\b(outfit|look|lookbook|ootd|indossa\w*|wearing|styling|shooting|campagna|campaign|collezione|collection|stagione|season|editorial|model[lo]?\w*)\b/gi,
  "product-first": /\b(disponibile|available|nuovo arrivo|new arrival|new in|in stock|prezzo|price|shop now|acquista|buy|ordina|order|taglie|sizes|varianti|sconto|sale|link in bio)\b/gi,
};

const AUDIENCE: { label: string; re: RegExp }[] = [
  { label: "donne", re: /\b(donna|donne|woman|women|lei|her|femminil\w*|ragazze|girls)\b/gi },
  { label: "uomini", re: /\b(uomo|uomini|man|men|him|maschil\w*|gentleman|gentlemen)\b/gi },
  { label: "famiglie con bambini", re: /\b(bambin\w*|bimb\w*|kids|baby|neonat\w*|mamm[ae]|mom|mum|genitori|parents)\b/gi },
  { label: "coppie e cerimonie", re: /\b(spos[aio]|bride|wedding|matrimoni\w*|cerimoni\w*)\b/gi },
  { label: "sportivi", re: /\b(sport\w*|running|fitness|outdoor|trekking|yoga|allenament\w*|training)\b/gi },
  { label: "amanti di casa e design", re: /\b(casa|home|interior\w*|arredament\w*|design|living)\b/gi },
  { label: "appassionati di gastronomia", re: /\b(ricett\w*|recipe|cucina|kitchen|chef|gusto|taste|degustazion\w*)\b/gi },
  { label: "chi regala", re: /\b(regal\w*|gift\w*|idea regalo)\b/gi },
];

const POS_VOCAB: { tier: "value" | "premium" | "luxury"; re: RegExp }[] = [
  { tier: "value", re: /\b(sconto|sconti|saldi|offert\w*|promo\w*|low cost|economic\w*|cheap|deal|-\d{2}%|black friday|3x2|outlet)\b/gi },
  { tier: "premium", re: /\b(qualit[àa]|quality|selezion\w*|curated|premium|artigian\w*|made in italy|materiali pregiati|fine)\b/gi },
  { tier: "luxury", re: /\b(lusso|luxury|maison|haute|couture|esclusiv\w*|exclusive|prezios\w*|precious|atelier|bespoke|su misura)\b/gi },
];

/* ------------------------------------------------------------------ helpers */

const countRe = (text: string, re: RegExp) => (text.match(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g")) ?? []).length;

function sentences(text: string): string[] {
  return text.split(/(?<=[.!?…])\s+|\n+|\s[•·|]\s/).map((s) => s.trim()).filter((s) => s.length >= 12);
}

/** strips hashtags/mentions/emoji-only noise from a quote but keeps it literal otherwise */
function quoteOf(s: string): string {
  return cleanText(s.replace(/(^|\s)@[\w.]+/g, " ").replace(/(\s#[\p{L}\p{N}_]+)+\s*$/u, ""), 280);
}

/* ------------------------------------------------------------------ main */

export function analyzeTexts(docsIn: TextDoc[], opts: { productTitles?: string[] } = {}): TextAnalysis {
  const docs = docsIn.map((d) => ({ ...d, text: cleanText(d.text, 5000) })).filter((d) => d.text.length > 0).slice(0, 200);
  const injectionFlagged = docs.some((d) => detectInjection(d.text));
  const all = docs.map((d) => d.text).join("\n");
  const words = all.split(/\s+/).filter(Boolean).length;

  // ---- hashtags
  const tags = new Map<string, number>();
  for (const m of all.matchAll(/#([\p{L}\p{N}_]{2,40})/gu)) {
    const t = m[1].toLowerCase();
    tags.set(t, (tags.get(t) ?? 0) + 1);
  }
  const hashtags = [...tags.entries()].map(([tag, count]) => ({ tag: `#${tag}`, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag)).slice(0, 15);

  // ---- recurring themes: document frequency of content words (≥2 docs, or ≥3 hits in one doc)
  const df = new Map<string, number>();
  const tf = new Map<string, number>();
  for (const d of docs) {
    const seen = new Set<string>();
    for (const raw of d.text.toLowerCase().replace(/#[\p{L}\p{N}_]+|@[\w.]+|https?:\S+/gu, " ").split(/[^\p{L}']+/u)) {
      const w = raw.replace(/^'+|'+$/g, "");
      if (w.length < 4 || STOP.has(w)) continue;
      tf.set(w, (tf.get(w) ?? 0) + 1);
      if (!seen.has(w)) { seen.add(w); df.set(w, (df.get(w) ?? 0) + 1); }
    }
  }
  const themes = [...tf.entries()]
    .filter(([w, n]) => (df.get(w) ?? 0) >= 2 || n >= 3)
    .map(([term, count]) => ({ term, count }))
    .sort((a, b) => b.count - a.count || a.term.localeCompare(b.term))
    .slice(0, 10);

  // ---- tone
  const toneScores = TONE_AXES.map((a) => ({ label: a.label, n: a.re.reduce((s, re) => s + countRe(all, re), 0) }))
    .filter((t) => t.n >= 2)
    .sort((a, b) => b.n - a.n);
  const exclam = countRe(all, /!/g);
  const toneVal = toneScores.slice(0, 4).map((t) => t.label);
  const toneReasons = toneScores.slice(0, 4).map((t) => `${t.label}: ${t.n} espressioni`);
  if (docs.length && exclam / Math.max(1, docs.length) >= 1.5 && !toneVal.includes("energico")) {
    toneVal.push("energico");
    toneReasons.push(`${exclam} punti esclamativi in ${docs.length} testi`);
  }

  // ---- storytelling
  const story = (Object.entries(STORY) as [StoryKind, RegExp][]).map(([k, re]) => ({ k, n: countRe(all, re) })).sort((a, b) => b.n - a.n);
  const storytelling = story[0] && story[0].n >= 2 && story[0].n > (story[1]?.n ?? 0) ? { value: story[0].k, score: story[0].n, reasons: story.filter((s) => s.n).map((s) => `${s.k}: ${s.n}`) } : undefined;

  // ---- entities + copy facts (literal sentences, verified with source)
  const ent = { materials: new Set<string>(), places: new Set<string>(), processes: new Set<string>(), products: new Set<string>() };
  const productRes = (opts.productTitles ?? []).filter((t) => t.length >= 4).slice(0, 80).map((t) => ({ t, re: new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i") }));
  const facts: CopyFactOut[] = [];
  const seenQuotes = new Set<string>();
  for (const d of docs) {
    for (const s of sentences(d.text)) {
      if (detectInjection(s)) continue;
      const found: CopyFactOut["entities"] = [];
      for (const [label, re] of MATERIALS) if (re.test(s)) found.push({ type: "material", value: label });
      for (const [label, re] of PROCESSES) if (re.test(s)) found.push({ type: "process", value: label });
      for (const m of s.matchAll(PLACE_RE)) found.push({ type: "place", value: m[1] });
      for (const m of s.matchAll(MADE_IN)) found.push({ type: "place", value: `Made in ${m[1] ?? m[2] ?? m[3]}` });
      for (const p of productRes) if (p.re.test(s)) found.push({ type: "product", value: p.t });
      if (!found.length) continue;
      // "cotone biologico" supersedes "cotone"
      const uniq = found.filter((e, i, a) => a.findIndex((x) => x.type === e.type && x.value === e.value) === i)
        .filter((e) => !(e.type === "material" && found.some((x) => x.type === "material" && x.value !== e.value && x.value.includes(e.value))));
      for (const e of uniq) ent[e.type === "material" ? "materials" : e.type === "place" ? "places" : e.type === "process" ? "processes" : "products"].add(e.value);
      const quote = quoteOf(s);
      const key = quote.toLowerCase();
      if (quote.length < 12 || seenQuotes.has(key)) continue;
      seenQuotes.add(key);
      facts.push({ quote, source: d.source, entities: uniq, kind: d.kind });
    }
  }
  // most informative first: more entities, brand-authored long-form before captions
  const kindRank: Record<TextDoc["kind"], number> = { guidelines: 0, bio: 1, description: 2, website: 3, product: 4, caption: 5, other: 6 };
  facts.sort((a, b) => b.entities.length - a.entities.length || kindRank[a.kind] - kindRank[b.kind]);

  // ---- audience hypothesis
  const aud = AUDIENCE.map((a) => ({ label: a.label, n: countRe(all, a.re) })).filter((a) => a.n >= 2).sort((a, b) => b.n - a.n).slice(0, 2);
  const interests = [...ent.processes].slice(0, 1).concat(toneVal.includes("sostenibile") ? ["sostenibilità"] : []).concat(toneVal.includes("raffinato") ? ["qualità e stile"] : []);
  const audience = aud.length || interests.length
    ? {
      value: cleanText(`${aud.length ? aud.map((a) => a.label).join(" e ") : "Clienti"}${interests.length ? ` attenti a ${interests.join(", ")}` : ""}`, 300),
      reasons: [...aud.map((a) => `${a.label}: ${a.n} riferimenti nei testi`), ...interests.map((i) => `interesse: ${i}`)],
    }
    : undefined;

  // ---- positioning hypothesis
  const pos = POS_VOCAB.map((p) => ({ tier: p.tier, n: countRe(all, p.re) })).sort((a, b) => b.n - a.n);
  const positioning = pos[0].n >= 2 && pos[0].n >= (pos[1]?.n ?? 0) * 1.5 ? { value: pos[0].tier, reasons: pos.filter((p) => p.n).map((p) => `lessico ${p.tier}: ${p.n}`) } : undefined;

  return {
    docs: docs.length,
    words,
    tone: { value: toneVal.slice(0, 5), reasons: toneReasons },
    themes,
    hashtags,
    storytelling,
    entities: { materials: [...ent.materials], places: [...ent.places], processes: [...ent.processes], products: [...ent.products] },
    copyFacts: facts.slice(0, 30),
    audience,
    positioning,
    injectionFlagged,
  };
}
