/**
 * Quick per-section edits on a StoreSpec: each operation touches one section and is saved as a
 * new spec version (the public preview follows the latest version, no regeneration needed).
 */
import { detectInjection, cleanText } from "../security/sanitize";
import type { StoreSpec } from "../schema/store";

export const EDITABLE_FIELDS: Record<string, string[]> = {
  hero: ["heading", "subheading", "button_label"],
  "rich-text": ["heading", "text"],
  "editorial-story": ["heading", "text"],
  "image-with-text": ["heading", "text", "button_label"],
  "featured-collection": ["heading"],
  "category-tiles": ["heading"],
  newsletter: ["heading", "text"],
  faq: ["heading"],
  lookbook: ["heading"],
  "shop-the-look": ["heading"],
  "announcement-bar": ["text"],
  "trust-badges": ["heading"],
  // layout-grammar sections (P0 dynamic design)
  "immersive-collection": ["heading"],
  "lookbook-hotspots": ["heading", "text"],
  "pull-quote": ["eyebrow", "quote", "attribution"],
  "editorial-chapters": ["heading"],
  "collection-list": ["heading"],
};
/** Italian labels for every editable key (dashboards fall back to the key when a label is missing). */
export const FIELD_LABELS: Record<string, string> = {
  heading: "Titolo",
  subheading: "Sottotitolo",
  button_label: "Testo del pulsante",
  text: "Testo",
  eyebrow: "Occhiello",
  quote: "Citazione (solo parole del brand)",
  attribution: "Attribuzione",
};
const MAX: Record<string, number> = { heading: 120, subheading: 240, button_label: 40, text: 2000, eyebrow: 80, quote: 400, attribution: 120 };

export type SectionOp =
  | { op: "save"; sectionId: string; fields: Record<string, string> }
  | { op: "up" | "down" | "toggle"; sectionId: string }
  | { op: "restore"; sectionId: string; from: StoreSpec };

export interface EditResult {
  spec: StoreSpec;
  note: string;
  warnings: string[];
}

function locate(spec: StoreSpec, sectionId: string) {
  for (const page of spec.pages) {
    const i = page.sections.findIndex((s) => s.id === sectionId);
    if (i >= 0) return { page, i, sec: page.sections[i] };
  }
  throw new Error("Sezione non trovata");
}

export function editSection(spec: StoreSpec, op: SectionOp): EditResult {
  const next = structuredClone(spec);
  const { page, i, sec } = locate(next, op.sectionId);
  const warnings: string[] = [];
  let note = "";
  switch (op.op) {
    case "save": {
      const allowed = EDITABLE_FIELDS[sec.type] ?? [];
      const changed: string[] = [];
      for (const [k, raw] of Object.entries(op.fields)) {
        if (!allowed.includes(k)) continue;
        const v = cleanText(raw, MAX[k] ?? 500);
        if (detectInjection(v)) throw new Error(`Testo non accettato nel campo ${k}: contiene istruzioni sospette`);
        if (k === "heading" && sec.type === "hero" && v.length < 4) throw new Error("Il titolo dell’hero deve avere almeno 4 caratteri");
        if (sec.settings[k] !== v) {
          sec.settings[k] = v;
          changed.push(k);
        }
      }
      if (/\b\d+[.,]?\d*\s?(€|eur|euro)\b|\bsconto\b|\b\d+\s?%/i.test(Object.values(op.fields).join(" ")))
        warnings.push("Il testo contiene prezzi o sconti: verificali con l’attività prima di mostrare l’anteprima");
      note = changed.length ? `sezione ${sec.type}: ${changed.join(", ")}` : `sezione ${sec.type}: nessuna modifica`;
      break;
    }
    case "up":
    case "down": {
      const j = op.op === "up" ? i - 1 : i + 1;
      if (j < 0 || j >= page.sections.length) return { spec, note: "", warnings: ["La sezione è già al limite"] };
      if (page.sections[j].type === "announcement-bar" || sec.type === "announcement-bar") return { spec, note: "", warnings: ["La barra annunci resta in cima"] };
      [page.sections[i], page.sections[j]] = [page.sections[j], page.sections[i]];
      note = `sezione ${sec.type}: spostata ${op.op === "up" ? "su" : "giù"}`;
      break;
    }
    case "toggle": {
      if (sec.type === "hero" && !sec.disabled) warnings.push("Hero nascosto: il QA segnalerà la sezione mancante");
      sec.disabled = !sec.disabled;
      note = `sezione ${sec.type}: ${sec.disabled ? "nascosta" : "mostrata"}`;
      break;
    }
    case "restore": {
      const prev = locate(op.from, op.sectionId).sec;
      page.sections[i] = structuredClone(prev);
      note = `sezione ${sec.type}: ripristinata dalla v${op.from.version}`;
      break;
    }
  }
  return { spec: next, note, warnings };
}
