/** Shared helpers for the Commercial QA tests (brands are invented test data). */
import { createProject, generate, latestDna, latestSpec } from "@/lib/pipeline";
import { sectionDef } from "@/lib/shopify/sections";
import type { StoreSpec } from "@/lib/schema/store";
import type { Findings } from "@/lib/qa/dimensions";

export async function makeProject(input: object) {
  const pid = await createProject({ ...input, assetPolicy: "placeholders-only" } as never);
  await generate(pid);
  return { pid, spec: (await latestSpec(pid))!, dna: (await latestDna(pid))! };
}

/** Same spec with every visible image replaced by an authorized, high-resolution one. */
export function withAuthorizedImages(spec: StoreSpec): StoreSpec {
  const s = structuredClone(spec);
  let n = 0;
  const lic = (role: "hero" | "product" | "collection" | "editorial" = "product") => ({ id: `lic-${++n}`, url: `https://cdn.example.test/img-${n}.jpg`, alt: "foto autorizzata", license: "licensed" as const, credit: "test", width: 2000, height: 1400, role, prov: { kind: "verified" as const, source: "manual", confidence: 1 } });
  for (const p of s.products) p.images = [lic("product")];
  for (const c of s.collections) c.image = lic("collection");
  for (const pg of s.pages)
    for (const sec of pg.sections) {
      if (typeof sec.settings.image === "string") {
        const img = lic(sec.type === "hero" ? "hero" : "editorial");
        s.products[0].images.push(img); // registered in the catalog so the census knows its licence
        sec.settings.image = img.url;
        if ("image_license" in sec.settings) sec.settings.image_license = "licensed";
      }
      for (const b of sec.blocks) if (typeof b.settings.image === "string") {
        const img = lic("collection");
        s.products[0].images.push(img);
        b.settings.image = img.url;
      }
    }
  return s;
}

/** Disable preview sections that have no Liquid twin yet (keeps tests independent from section work in progress). */
export function onlyLiquidSections(spec: StoreSpec): StoreSpec {
  const s = structuredClone(spec);
  for (const pg of s.pages) pg.sections = pg.sections.filter((x) => sectionDef(x.type));
  return s;
}

export const cleanFindings = (over: Partial<Findings> = {}): Findings => ({ static: [], brand: [], browser: [], browserStatus: "ok", metrics: { maxSimilarity: 30 }, ...over });
