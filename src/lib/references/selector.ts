/**
 * Visual Reference Engine — selector.
 *
 * Given the Brand DNA facts (industry, subsector, positioning) and the brand's own visual evidence
 * (photography signals), picks 3-5 relevant patterns from the curated library plus up to 3 operator
 * references (abstract features), and proposes heroStyle / gridStyle / density / motion / storytelling
 * ONLY for the fields the brand evidence left undefined. Proposed values are never presented as facts.
 */
import type { StyleSignals } from "../social/feed";
import { PATTERNS, patternTakeaways, type DesignPattern } from "./patterns";
import type { ReferenceFeatures } from "./analyzer";

export interface SelectorInput {
  industry: string;
  subsector?: string;
  positioning?: "value" | "mid" | "premium" | "luxury";
  photography?: StyleSignals["photography"];
  /** feed palette saturation etc. are inside photography */
  operatorRefs?: ReferenceFeatures[];
}

export interface Selection {
  patterns: { pattern: DesignPattern; score: number; why: string[] }[];
  references: NonNullable<StyleSignals["references"]>;
  proposed: Pick<StyleSignals, "heroStyle" | "gridStyle" | "density" | "motion" | "storytelling">;
  reasons: string[];
}

export function scorePattern(p: DesignPattern, x: SelectorInput): { score: number; why: string[] } {
  const why: string[] = [];
  let s = 0;
  if (p.industries.includes(x.industry)) { s += 3; why.push(`settore ${x.industry}`); }
  else if (p.industries.includes("*")) s += 0.5;
  else s -= 2;
  if (x.subsector && p.subsectors?.includes(x.subsector)) { s += 3; why.push(`sottosettore ${x.subsector}`); }
  else if (p.subsectors?.length) s -= 1.5;
  if (x.positioning && p.positioning?.includes(x.positioning)) { s += 2; why.push(`posizionamento ${x.positioning}`); }
  else if (x.positioning && p.positioning?.length) s -= 1.5;
  const ph = x.photography;
  if (ph && p.affinity) {
    if (ph.subject && ph.subject !== "mixed" && p.affinity.subject?.includes(ph.subject)) { s += 1.5; why.push(`foto: soggetto ${ph.subject}`); }
    if (p.affinity.dark && ph.brightness !== undefined && ph.brightness <= 0.4) { s += 2; why.push("foto scure"); }
    if (p.affinity.dark && ph.brightness !== undefined && ph.brightness >= 0.6) s -= 2;
    if (p.affinity.bright && ph.brightness !== undefined && ph.brightness >= 0.6) { s += 1; why.push("foto luminose"); }
    if (p.affinity.colorful && ph.saturation !== undefined) s += ph.saturation >= 0.5 ? 1.5 : ph.saturation < 0.25 ? -1 : 0;
  }
  return { score: Math.round(s * 10) / 10, why };
}

const KEYS = ["heroStyle", "gridStyle", "density", "motion", "storytelling"] as const;

/** Maps operator reference features to style hints (abstract). */
export function refHints(f: ReferenceFeatures): Selection["proposed"] {
  const h: Selection["proposed"] = {};
  h.heroStyle = f.heroType === "video" || (f.heroType === "full-bleed-image" && f.colors.darkBackground) ? "cinematic" : f.heroType === "split" ? "split" : f.heroType === "type-led" ? "type-led" : f.heroType === "carousel" ? "mosaic" : f.heroType === "full-bleed-image" ? "editorial" : undefined;
  h.density = f.whitespace.label;
  h.gridStyle = f.gridColumns && f.gridColumns >= 4 ? "uniform" : f.gridColumns === 2 && f.whitespace.label === "airy" ? "editorial" : f.sections.includes("lookbook") ? "asymmetric" : f.gridColumns === 3 ? "uniform" : undefined;
  h.storytelling = f.sections.includes("lookbook") ? "lookbook-first" : f.sections.indexOf("product-grid") > -1 && f.sections.indexOf("product-grid") <= 2 ? "product-first" : f.sections.includes("image-with-text") || f.sections.includes("rich-text") ? "story-first" : undefined;
  h.motion = f.heroType === "video" || f.heroType === "carousel" ? "expressive" : f.whitespace.label === "airy" ? "still" : "subtle";
  return h;
}

export function selectReferences(x: SelectorInput, opts: { min?: number; max?: number } = {}): Selection {
  const max = Math.min(5, opts.max ?? 5), min = Math.max(1, opts.min ?? 3);
  const ranked = PATTERNS.map((p) => ({ pattern: p, ...scorePattern(p, x) })).sort((a, b) => b.score - a.score || a.pattern.id.localeCompare(b.pattern.id));
  const ops = (x.operatorRefs ?? []).slice(0, 3);
  const nPatterns = Math.max(min - ops.length, Math.min(max - ops.length, ranked.filter((r) => r.score >= 2).length));
  const patterns = ranked.slice(0, Math.max(0, Math.min(max, nPatterns)));

  const references: Selection["references"] = [
    ...ops.map((f) => ({ label: `Riferimento operatore: ${new URL(f.url).hostname}`.slice(0, 120), url: f.url, takeaways: f.takeaways.slice(0, 8) })),
    ...patterns.map((r) => ({ label: `Pattern: ${r.pattern.label}`.slice(0, 120), takeaways: patternTakeaways(r.pattern) })),
  ].slice(0, 5);

  // vote per field: operator references weigh more (the operator chose them), then patterns by rank
  const proposed: Selection["proposed"] = {};
  const reasons: string[] = [];
  for (const k of KEYS) {
    const votes = new Map<string, number>();
    ops.forEach((f) => {
      const v = refHints(f)[k];
      if (v) votes.set(v, (votes.get(v) ?? 0) + 3);
    });
    patterns.forEach((r, i) => {
      const v = r.pattern.hints[k];
      if (v) votes.set(v, (votes.get(v) ?? 0) + Math.max(0.5, 2 - i * 0.4) * Math.max(0.2, r.score / 6));
    });
    const top = [...votes.entries()].sort((a, b) => b[1] - a[1])[0];
    if (top) {
      (proposed as Record<string, string>)[k] = top[0];
      reasons.push(`${k}=${top[0]} (${ops.length ? "riferimenti operatore + " : ""}pattern di settore)`);
    }
  }
  return { patterns: patterns.map((p) => ({ pattern: p.pattern, score: p.score, why: p.why })), references, proposed, reasons };
}

/**
 * Merges brand-evidence signals with reference proposals: brand values always win; reference values fill
 * the gaps. Returns which fields were filled by references (for provenance/evidence).
 */
export function mergeStyleSignals(brand: StyleSignals | undefined, sel: Selection): { value: StyleSignals; filled: string[] } {
  const value: StyleSignals = { ...(brand ?? {}) };
  const filled: string[] = [];
  for (const k of KEYS) {
    if (value[k] === undefined && sel.proposed[k] !== undefined) {
      (value as Record<string, unknown>)[k] = sel.proposed[k];
      filled.push(k);
    }
  }
  value.references = [...(brand?.references ?? []), ...sel.references].slice(0, 8);
  return { value, filled };
}
