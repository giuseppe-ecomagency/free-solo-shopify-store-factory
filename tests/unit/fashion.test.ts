import { describe, expect, it } from "vitest";
import { observedSizes, statedAttributes } from "@/lib/fashion/engine";

describe("fashion engine — only what the source states", () => {
  it("detects the size system actually sold", () => {
    expect(observedSizes([{ options: [{ name: "Taglia", values: ["M", "S", "XL"] }] }])).toEqual({ sizes: ["S", "M", "XL"], system: "alpha" });
    expect(observedSizes([{ options: [{ name: "Numero", values: ["38", "39", "40.5"] }] }]).system).toBe("shoe-eu");
    expect(observedSizes([{ options: [{ name: "Size", values: ["42", "44", "46"] }] }]).system).toBe("eu-numeric");
    expect(observedSizes([{ options: [{ name: "Colore", values: ["Nero"] }] }]).sizes).toEqual([]);
  });
  it("extracts materials/origin/certifications with evidence, across sectors", () => {
    const a = statedAttributes([
      { title: "Camicia", description: "Camicia in cotone biologico. Prodotta in Italia.", sourceUrl: "https://x.test/p/1" },
      { title: "Pantalone", description: "Tessuto in lino lavato." },
      { title: "Anello", description: "Anello in argento 925 fatto a mano." },
      { title: "Olio", description: "Olio extravergine D.O.P. biologico." },
    ], 10);
    const labels = a.map((x) => x.label);
    expect(labels).toEqual(expect.arrayContaining(["cotone biologico", "lino", "argento 925", "Made in Italy", "DOP", "biologico", "fatto a mano"]));
    expect(labels).not.toContain("cotone");
    expect(labels).not.toContain("seta");
    expect(a.find((x) => x.label === "cotone biologico")!.evidence).toMatch(/cotone biologico/);
  });
});
