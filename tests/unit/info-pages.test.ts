import { describe, expect, it } from "vitest";
import { buildBrandDNA } from "@/lib/brand/dna";
import { composeStore } from "@/lib/compose/build";
import { compileTheme } from "@/lib/shopify/compile";
import { copyQa } from "@/lib/qa/dimensions";
import type { SourceInput } from "@/lib/input/types";

function make() {
  const input = { kind: "manual", assetPolicy: "placeholders-only", locale: "it", manual: { name: "Pagine Prova", description: "Ceramiche fatte a mano a Grottaglie. Pezzi unici.", industryHint: "home" } } as unknown as SourceInput;
  const dna = buildBrandDNA({ input });
  return { spec: composeStore(dna, input, undefined, { projectId: "info" }), dna };
}

describe("contact, shipping/returns and landing pages", () => {
  const { spec, dna } = make();
  const page = (h: string) => spec.pages.find((p) => p.handle === h);

  it("are generated and linked from the footer", () => {
    expect(page("contact")?.sections[0].type).toBe("contact-form");
    expect(page("shipping-returns")?.sections[0].settings.proposed).toBe(true);
    expect(page("landing")?.sections.some((s) => s.type === "hero")).toBe(true);
    expect(spec.navigation.footer.map((n) => n.href)).toEqual(expect.arrayContaining(["/pages/contact", "/pages/shipping-returns"]));
  });

  it("never invent shipping facts: answers are drafts to complete with the brand", () => {
    const answers = page("shipping-returns")!.sections[0].blocks.map((b) => String(b.settings.answer));
    expect(answers.every((a) => a.startsWith("Da completare con il brand"))).toBe(true);
    expect(answers.join(" ")).not.toMatch(/gratuit|€|\d+\s*giorni lavorativi/);
  });

  it("Copywriting QA reports the drafts as one to-do, not as many blockers", () => {
    const d = copyQa(spec, dna);
    const drafts = d.issues.filter((i) => i.check === "copy:placeholder");
    expect(drafts).toHaveLength(1);
    expect(drafts[0].severity).toBe("major");
    expect(d.checks["testi completi"].ok).toBe(false);
  });

  it("theme: native contact form, Shopify policy links, structured data", () => {
    const f = compileTheme(spec) as Record<string, string>;
    expect(f["sections/contact-form.liquid"]).toContain("{%- form 'contact'");
    expect(f["templates/page.contact.json"]).toContain("contact-form");
    expect(f["sections/footer.liquid"]).toContain("shop.policies");
    expect(f["sections/main-product.liquid"]).toContain("product | structured_data");
    expect(Object.values(f).some((c) => typeof c === "string" && c.includes('"@type":"Organization"'))).toBe(true);
    expect(JSON.parse(f["locales/it.default.json"]).contact.send).toBe("Invia");
  });
});
