/**
 * Optional AI refinement of the Sartorial Copy (through the provider router: budget 0 €, free-tier
 * policy, fallback chain). Brand facts are sent as DATA (escaped, delimited), never as instructions.
 * The answer must be JSON per slot; it is schema-validated, linted (clichés + strict claims) against
 * the brand's own texts and checked for invented numbers. On ANY problem — no provider configured
 * (the default), budget, error, invalid output, a single rejected slot — the deterministic copy is
 * kept unchanged.
 */
import { z } from "zod";
import { dataBlock, runWithFallback, validateCopy, type RunResult } from "../ai/router";
import { detectInjection } from "../security/sanitize";
import { extractFacts } from "./facts";
import { findCliches, lintCopy, norm } from "./lint";
import { LIMITS } from "./templates";
import type { CopyEngineInput, SartorialCopy } from "./engine";

export const AiCopyOut = z.object({
  headline: z.string().min(3).max(LIMITS.headline[2]),
  sub: z.string().min(10).max(LIMITS.sub[2]),
  announcement: z.string().min(5).max(LIMITS.announcement[2]),
  storyHeading: z.string().min(5).max(LIMITS.storyHeading[2]),
  story: z.array(z.string().min(20).max(LIMITS.storyLead[2])).min(2).max(3),
  featuredHeading: z.string().min(3).max(LIMITS.featuredHeading[2]),
  newsletterHeading: z.string().min(3).max(LIMITS.newsletterHeading[2]),
});
export type AiCopyOut = z.infer<typeof AiCopyOut>;

/** Issues that make an AI draft unusable (empty = accepted). */
export function checkAiCopy(v: AiCopyOut, sources: string[], brand: string): string[] {
  const items = [
    { where: "headline", text: v.headline }, { where: "sub", text: v.sub }, { where: "announcement", text: v.announcement }, { where: "storyHeading", text: v.storyHeading },
    ...v.story.map((t, i) => ({ where: `story.p${i + 1}`, text: t })), { where: "featuredHeading", text: v.featuredHeading }, { where: "newsletterHeading", text: v.newsletterHeading },
  ];
  const issues = lintCopy(items, sources, { strict: true }).filter((i) => i.severity !== "minor").map((i) => `${i.where}: ${i.message}`);
  const all = items.map((i) => i.text).join(" ");
  const src = sources.join(" ");
  // numbers / claims not in the brand's own words (router's validator)
  issues.push(...validateCopy({ headline: v.headline, sub: v.sub, story: v.story.join(" ").slice(0, 600) }, `${src} ${brand}`).issues);
  for (const n of all.match(/\d+/g) ?? []) if (!src.includes(n)) issues.push(`numero non presente nella fonte: ${n}`);
  if (detectInjection(all)) issues.push("output contiene istruzioni");
  if (!norm(`${v.headline} ${v.sub} ${v.story.join(" ")}`).includes(norm(brand))) issues.push("il nome del brand non compare");
  if (findCliches(all).length) issues.push(`cliché: ${findCliches(all).join(", ")}`);
  return [...new Set(issues)];
}

export interface RefineResult {
  copy: SartorialCopy;
  provider: string;
  model: string;
  cost: number;
  refined: boolean;
  issues: string[];
  attempts: RunResult<AiCopyOut>["attempts"];
}

export async function refineCopyWithAi(base: SartorialCopy, input: CopyEngineInput, opts: { projectId?: string } = {}): Promise<RefineResult> {
  const { dna, locale } = input;
  const brand = dna.name.value;
  const facts = extractFacts(dna, input.products ?? []);
  const factLines = facts.clusters.flatMap((c) => c.hits.map((h) => `${h.kind}: ${h.literal} — «${c.sentence}»`));
  const prompt = [
    `Rewrite the homepage copy of an e-commerce concept in locale "${locale}" for the brand named in brand_name (industry: ${input.industry.label}; tone: ${base.tone}; family: ${base.family}).`,
    `Return JSON {"headline" (max ${LIMITS.headline[1]} chars), "sub" (max ${LIMITS.sub[1]}), "announcement" (max ${LIMITS.announcement[1]}), "storyHeading" (max ${LIMITS.storyHeading[1]}), "story": 2-3 short paragraphs (max ${LIMITS.storyLead[1]} chars each), "featuredHeading", "newsletterHeading"}.`,
    `Hard rules: use ONLY facts listed in brand_facts or written in brand_texts. Never add materials, places, processes, years, numbers, certifications, awards, reviews, prices, shipping, returns, guarantees, discounts or superlatives. When a fact is missing, write about the experience of choosing and using, not about the product's qualities. Be specific and concrete, avoid stock phrases (e.g. "scopri il mondo", "passione", "qualità", "eleganza senza tempo", "elevate your style"). Natural, grammatical ${locale === "it" ? "Italian; avoid articles or adjectives that need the brand name's gender" : "language"}. Mention the brand name at least once in headline, sub or story.`,
    dataBlock("brand_name", brand),
    dataBlock("brand_texts", facts.sources.join("\n")),
    dataBlock("brand_facts", factLines.join("\n") || "(none)"),
    dataBlock("current_draft", JSON.stringify({ headline: base.headline, sub: base.sub, announcement: base.announcement, storyHeading: base.story.heading, story: base.story.paragraphs, featuredHeading: base.sections.featured.heading, newsletterHeading: base.sections.newsletter.heading })),
  ].join("\n\n");
  const res = await runWithFallback("copy", AiCopyOut, () => ({ prompt, maxOut: 900 }), { validate: (v) => checkAiCopy(v, facts.sources, brand), projectId: opts.projectId, estIn: 1800, estOut: 700 });
  if (!res.ok || !res.value) {
    return { copy: base, provider: "deterministic", model: "rules-v1", cost: res.cost, refined: false, issues: res.attempts.length ? res.attempts.map((a) => `${a.provider}: ${a.outcome}`) : ["nessun fornitore AI configurato"], attempts: res.attempts };
  }
  const v = res.value;
  const source = `ai:${res.provider}/${res.model}`;
  const provenance = { ...base.provenance };
  const prov = (key: string, text: string) => {
    const fs = facts.all.filter((h) => norm(text).includes(norm(h.literal))).map((h) => h.literal);
    provenance[key] = { kind: fs.length ? "inferred" : "proposed", facts: fs, template: source, score: base.provenance[key]?.score ?? 0 };
  };
  const copy: SartorialCopy = {
    ...base,
    headline: v.headline,
    sub: v.sub,
    announcement: v.announcement,
    story: { ...base.story, heading: v.storyHeading, paragraphs: v.story, text: v.story.join("\n\n") },
    sections: { ...base.sections, featured: { ...base.sections.featured, heading: v.featuredHeading }, newsletter: { ...base.sections.newsletter, heading: v.newsletterHeading } },
    provenance,
  };
  prov("headline", v.headline);
  prov("sub", v.sub);
  prov("announcement", v.announcement);
  prov("storyHeading", v.storyHeading);
  prov("story.lead", v.story.join(" "));
  return { copy, provider: res.provider, model: res.model, cost: res.cost, refined: true, issues: [], attempts: res.attempts };
}
