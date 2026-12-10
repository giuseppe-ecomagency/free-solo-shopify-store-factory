import { beforeEach, describe, expect, it } from "vitest";
import { useMemoryRepo } from "@/lib/db";
import { createProject, generate, latestDna, latestSpec } from "@/lib/pipeline";
import { runQa } from "@/lib/qa/engine";
import { SIMILARITY_LIMIT, coherence, fingerprint, nearest, similarity } from "@/lib/qa/distinct";
import { beautyInput, foodInput, jewelryInput } from "../fixtures/brands";

beforeEach(() => useMemoryRepo());
const p = <T extends object>(x: T) => ({ ...x, assetPolicy: "placeholders-only" as const });
async function make(input: object) {
  const pid = await createProject(p(input));
  await generate(pid);
  return { pid, spec: (await latestSpec(pid))!, dna: (await latestDna(pid))! };
}

describe("distinctness", () => {
  it("different brands produce clearly different previews", async () => {
    const [a, b, c] = [await make(beautyInput), await make(foodInput), await make(jewelryInput)];
    for (const [x, y] of [[a, b], [a, c], [b, c]]) expect(similarity(fingerprint(x.spec), fingerprint(y.spec)).score).toBeLessThan(SIMILARITY_LIMIT);
    expect(similarity(fingerprint(a.spec), fingerprint(a.spec)).score).toBe(1);
  });

  it("flags a near-copy of another preview in QA", async () => {
    const a = await make(foodInput);
    const b = await make(beautyInput);
    const copy = structuredClone(a.spec);
    copy.projectId = b.pid;
    copy.brand.name = b.spec.brand.name;
    expect(nearest(copy, [a.spec])!.score).toBeGreaterThanOrEqual(SIMILARITY_LIMIT);
    const rep = await runQa(a.pid, { screenshots: false });
    expect(rep.checks.distinct.ok).toBe(true);
    expect(rep.metrics.compared).toBe(1);
  });
});

describe("brand coherence", () => {
  it("a generated preview is coherent with its own DNA", async () => {
    const { spec, dna } = await make(beautyInput);
    const c = coherence(spec, dna);
    expect(c.issues.filter((i) => i.severity === "major")).toEqual([]);
    expect(c.score).toBeGreaterThanOrEqual(80);
  });
  it("detects wrong name, language, colours and sector", async () => {
    const { spec, dna } = await make(beautyInput);
    const bad = structuredClone(spec);
    bad.brand.name = "Altro Brand";
    bad.locale = bad.locale === "it" ? "en" : "it";
    bad.tokens.colors.primary = "#00ff00";
    bad.tokens.colors.accent = "#00ff00";
    bad.industry.id = "automotive";
    const c = coherence(bad, dna);
    const msgs = c.issues.map((i) => i.message).join(" | ");
    expect(msgs).toMatch(/nome/);
    expect(msgs).toMatch(/Lingua/);
    expect(msgs).toMatch(/Settore/);
    if (dna.palette.some((x) => !/^#(?:f{6}|0{6})$/i.test(x.value))) expect(msgs).toMatch(/colori del brand/);
    expect(c.score).toBeLessThan(70);
  });
});

describe("distinctness in the QA gate", () => {
  it("a near-copy fails QA and is regenerated with a different creative style until distinct", async () => {
    const a = await make(foodInput);
    const b = await make({ ...foodInput, manual: { ...(foodInput as { manual: object }).manual, name: "Bottega Ulivo Gemella" } });
    const rep = await runQa(b.pid, { screenshots: false });
    expect(rep.checks.distinct.ok).toBe(false);
    expect(rep.passed).toBe(false);
    expect(rep.autoRegenerate).toBe(true);
    expect(rep.suggestedArchetype).not.toBe(b.spec.tokens.archetype);
    expect(rep.suggestedArchetype).not.toBe(a.spec.tokens.archetype);
    await generate(b.pid, "express", { archetype: rep.suggestedArchetype });
    const rep2 = await runQa(b.pid, { screenshots: false });
    expect(rep2.checks.distinct.ok).toBe(true);
    expect(rep2.metrics.maxSimilarity).toBeLessThan(82);
  });
});
