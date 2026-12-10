/**
 * Copy lint: shared by the Sartorial Copy Engine (to reject drafts) and by Copywriting QA (to score a
 * preview). Detects stock phrases that read as generic/AI-written, repetition across sections,
 * unsupported claims (numbers, certifications, reviews, prices, superlatives) and placeholder text.
 * Pure functions, no I/O.
 */

export type CopyIssueKind = "cliche" | "repetition" | "unsupported-claim" | "placeholder" | "too-long" | "empty" | "generic";

export interface CopyIssue {
  kind: CopyIssueKind;
  severity: "blocker" | "major" | "minor";
  message: string;
  where?: string;
  match?: string;
}

export interface CopyItem {
  where: string;
  text: string;
  /** soft limit in characters for this slot (headline ~70, sub ~160, cta ~28) */
  max?: number;
}

/** Stock phrases (it/en). Lower-case, matched on word boundaries after normalisation. */
export const CLICHES: string[] = [
  // it
  "scopri il mondo", "scopri la nostra", "scopri le nostre", "eleva il tuo stile", "il tuo stile, la tua", "qualità superiore", "alta qualità",
  "prodotti di qualità", "massima qualità", "con passione", "passione e dedizione", "fatto con amore", "realizzati con amore", "unico nel suo genere",
  "esperienza unica", "esperienza indimenticabile", "a 360 gradi", "nel cuore di", "un viaggio", "viaggio sensoriale", "non è solo un", "non è solo una",
  "più di un semplice", "più di una semplice", "il meglio per te", "tutto ciò di cui hai bisogno", "a portata di click", "a portata di clic",
  "benvenuti da", "benvenuto nel", "ora anche online", "vesti il tuo stile", "il tuo partner ideale", "soluzioni innovative", "all'avanguardia",
  "eccellenza italiana", "made with love", "senza compromessi", "lasciati ispirare", "lasciati conquistare", "per ogni occasione", "per tutti i gusti",
  "rendi speciale", "tocco di classe", "stile senza tempo", "eleganza senza tempo", "design senza tempo", "la scelta perfetta", "perfetto per te",
  "sapori autentici", "gusto autentico", "tradizione e innovazione", "qualità e convenienza", "sfumature", "immergiti",
  // en
  "elevate your style", "discover the world of", "unlock", "look no further", "second to none", "high quality", "premium quality", "crafted with love",
  "made with passion", "one of a kind experience", "unforgettable experience", "take your", "to the next level", "game changer", "game-changer",
  "seamless", "elevate your", "curated just for you", "timeless elegance", "whether you're", "in today's world", "welcome to", "dive into", "delve into",
  "embark on", "tapestry", "testament to", "nestled in",
  // added by the Sartorial Copy Engine (stock AI-isms, it/en)
  "pensato per te", "pensati per te", "pensata per te", "pensate per te", "ogni dettaglio conta", "cura dei dettagli", "attenzione ai dettagli", "cura del dettaglio",
  "dove la tradizione incontra", "incontra l'innovazione", "tra tradizione e modernità", "ridefinisce", "ridefinire", "in un mondo", "esperienza di acquisto",
  "qualità artigianale", "amore per il", "amore per la", "must have", "iconico", "iconici", "iconica", "straordinario", "straordinaria", "straordinari",
  "incredibile", "magia", "magico", "emozioni uniche", "il lusso accessibile", "a misura di te", "il tuo benessere", "coccola", "lasciati coccolare",
  "regalati", "concediti", "da non perdere", "imperdibile", "imperdibili", "esclusivo", "esclusivi", "esclusiva", "eccellenza", "eccellenze", "cura e passione",
  "where tradition meets", "a celebration of", "redefine", "redefines", "in a world where", "shopping experience", "attention to detail", "love for",
  "must-have", "iconic", "stunning", "exquisite", "treat yourself", "indulge", "pamper", "exclusive", "excellence", "carefully curated", "handpicked for you",
];

/** Claims that need a verified source (never invented): flagged unless the text was taken from the brand. */
const CLAIM_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /\b\d+([.,]\d+)?\s?(%|€|eur|euro|\$|usd)\b/i, label: "cifra, prezzo o percentuale" },
  { re: /\b(dal|since|dal lontano)\s+(1[89]\d\d|20[0-2]\d)\b/i, label: "anno di fondazione" },
  { re: /\b\d+\s?(anni|years)\s+(di|of)\b/i, label: "anni di esperienza" },
  { re: /\b(bio(logico)?|organic|dop|igp|doc|docg|vegan|cruelty[- ]free|gots|fsc|ecocert|certificat\w*|certified)\b/i, label: "certificazione o attributo regolamentato" },
  { re: /\b(n\.?\s?1|numero uno|il migliore|i migliori|the best|best[- ]seller|leader( di| in)? (mercato|settore)|market leader)\b/i, label: "superlativo non verificabile" },
  { re: /\b(\d[\d.,]*\s?(clienti|recensioni|reviews|customers)|stelle|★)\b/i, label: "recensioni o numero di clienti" },
  { re: /\b(spedizione gratuita|free shipping|resi gratuiti|free returns|consegna in 24|garanzia di \d+)\b/i, label: "condizione commerciale" },
];

/**
 * Product/process claims (handmade, made in Italy, limited editions, natural/organic…): checked only in
 * strict mode (opt-in), so existing callers keep the previous behaviour.
 */
export const STRICT_CLAIM_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /\b(fatt[oaie] a mano|cucit[oaie] a mano|tagliat[oaie] a mano|handmade|hand[- ]made|made by hand)\b/i, label: "lavorazione a mano" },
  { re: /\b(made in italy|prodott[oaie] in italia|italian[oaie]? al 100|100% italian[oaie]?)\b/i, label: "origine dichiarata" },
  { re: /\b(edizion[ei] limitat[ae]|limited edition|pezz[oi] unic[oi]|one of a kind|numerat[oaie])\b/i, label: "tiratura limitata" },
  { re: /\b(natural[ei] al 100|100% natural[ei]?|senza conservanti|preservative[- ]free|ipoallergenic[oaie]|hypoallergenic|dermatologicamente testat[oaie]|dermatologically tested|sostenibil[ei]|sustainable|eco[- ]?friendly|km ?0|chilometro zero)\b/i, label: "attributo di prodotto non documentato" },
  { re: /\b(garantit[oaie]|guaranteed|consegna (rapida|veloce|gratuita)|fast delivery|reso gratuito|sconto|sconti|discount|offerta|promo)\b/i, label: "promessa commerciale" },
  { re: /\b(tradizione (secolare|centenaria)|antica ricetta|ricetta della nonna|da generazioni|for generations|family recipe)\b/i, label: "storia non documentata" },
];

const PLACEHOLDER = /\b(lorem ipsum|da completare|to be completed|todo|tbd|xxx|placeholder|segnaposto|testo di esempio)\b/i;

export const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, " ").replace(/\s+/g, " ").trim();

export function findCliches(text: string): string[] {
  const t = ` ${norm(text)} `;
  return CLICHES.filter((c) => t.includes(` ${norm(c)} `));
}

/** Claims in `text` that are not supported by any of the `sources` (brand-provided texts). */
export function unsupportedClaims(text: string, sources: string[] = [], opts: { strict?: boolean } = {}): string[] {
  const src = norm(sources.join(" \n "));
  const out: string[] = [];
  for (const { re, label } of opts.strict ? [...CLAIM_PATTERNS, ...STRICT_CLAIM_PATTERNS] : CLAIM_PATTERNS) {
    const m = text.match(re);
    if (m && !src.includes(norm(m[0]))) out.push(`${label}: «${m[0]}»`);
  }
  return out;
}

function trigrams(s: string) {
  const w = norm(s).split(" ").filter((x) => x.length > 2);
  const g = new Set<string>();
  for (let i = 0; i + 2 < w.length; i++) g.add(w.slice(i, i + 3).join(" "));
  return g;
}

/**
 * Lint a set of copy slots. `sources` are brand-provided texts: claims found there are allowed,
 * and text copied verbatim from the brand is not penalised as a cliché.
 */
export function lintCopy(items: CopyItem[], sources: string[] = [], opts: { strict?: boolean } = {}): CopyIssue[] {
  const issues: CopyIssue[] = [];
  const srcNorm = norm(sources.join(" \n "));
  const seen = new Map<string, string>();
  const grams: { where: string; g: Set<string> }[] = [];
  for (const it of items) {
    const text = (it.text ?? "").trim();
    if (!text) {
      issues.push({ kind: "empty", severity: "major", message: "Testo vuoto", where: it.where });
      continue;
    }
    const fromBrand = srcNorm.includes(norm(text));
    if (PLACEHOLDER.test(text)) issues.push({ kind: "placeholder", severity: "blocker", message: "Testo provvisorio o da completare", where: it.where, match: text.match(PLACEHOLDER)?.[0] });
    if (!fromBrand) {
      for (const c of findCliches(text)) issues.push({ kind: "cliche", severity: "major", message: `Espressione generica: «${c}»`, where: it.where, match: c });
      for (const c of unsupportedClaims(text, sources, opts)) issues.push({ kind: "unsupported-claim", severity: "blocker", message: `Affermazione non verificata (${c})`, where: it.where });
    }
    if (it.max && text.length > it.max) issues.push({ kind: "too-long", severity: "minor", message: `Troppo lungo: ${text.length}/${it.max} caratteri`, where: it.where });
    const key = norm(text);
    if (key.length > 12 && seen.has(key)) issues.push({ kind: "repetition", severity: "major", message: `Testo identico a «${seen.get(key)}»`, where: it.where });
    else seen.set(key, it.where);
    const g = trigrams(text);
    if (g.size >= 3) {
      for (const o of grams) {
        const inter = [...g].filter((x) => o.g.has(x)).length;
        if (inter / Math.min(g.size, o.g.size) >= 0.5 && key !== norm(items.find((x) => x.where === o.where)?.text ?? "")) {
          issues.push({ kind: "repetition", severity: "minor", message: `Formulazione molto simile a «${o.where}»`, where: it.where });
          break;
        }
      }
      grams.push({ where: it.where, g });
    }
  }
  return issues;
}

/** 0..100 copy score from issues (blockers dominate). */
export function copyScore(issues: CopyIssue[]): number {
  const w = { blocker: 30, major: 8, minor: 2 } as const;
  return Math.max(0, 100 - issues.reduce((a, i) => a + w[i.severity], 0));
}
