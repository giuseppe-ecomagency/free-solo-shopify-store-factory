/**
 * Design Engine → Store Factory: import of freesolo.brand_kit.v1.
 * The fixtures in tests/fixtures/brandkit are real envelopes written by `fsde export store-factory`
 * for the Design Engine's benchmark projects (fictional brands, declared as such in the kit).
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BRAND_KIT_SCHEMA, brandKitFingerprint, parseBrandKit, personalityKeywords } from "@/lib/brandkit/import";
import { inferPaletteRoles } from "@/lib/brand/roles";
import { buildBrandDNA } from "@/lib/brand/dna";
import { contrast } from "@/lib/brand/color";
import { composeStore } from "@/lib/compose/build";
import { compileTheme } from "@/lib/shopify/compile";
import { FONT_LIBRARY, fontStack, nearestWeight, resolveBrandFont } from "@/lib/creative/archetypes";
import { googleFontsHref } from "@/lib/components/css";
import { SourceInput } from "@/lib/input/types";

const kit = (name: string) => JSON.parse(fs.readFileSync(path.join(__dirname, "../fixtures/brandkit", `${name}.json`), "utf8"));
const KITS = ["rotafissa", "quaderno-sila", "officine-brezzi", "lucernaria"];
/** a test that edits a kit re-seals it, as a re-export would: otherwise the fingerprint check refuses it */
const reseal = <T extends { data: Record<string, unknown> }>(k: T): T => {
  k.data.fingerprint = brandKitFingerprint(k.data);
  return k;
};
const ok = (raw: unknown) => {
  const r = parseBrandKit(raw);
  if (!r.ok) throw new Error(r.errors.join("; "));
  return r;
};
const storeFrom = (raw: unknown) => {
  const r = ok(raw);
  const dna = buildBrandDNA({ input: r.input });
  return { r, dna, spec: composeStore(dna, r.input, undefined, { projectId: "kit-test" }) };
};

describe("brand kit: validation", () => {
  it.each(KITS)("accepts the real envelope of %s and yields a valid SourceInput", (name) => {
    const r = ok(kit(name));
    expect(SourceInput.safeParse(r.input).success).toBe(true);
    expect(r.input.kind).toBe("manual");
    expect(r.input.assetPolicy).toBe("placeholders-only");
    expect(r.kit.schema).toBe(BRAND_KIT_SCHEMA);
    expect(r.kit.demo).toBe(true);
    expect(r.kit.fingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(r.summary.colors.length).toBeGreaterThan(0);
  });

  it("accepts JSON text and refuses broken JSON, other schemas, other types and missing data", () => {
    expect(parseBrandKit(JSON.stringify(kit("rotafissa"))).ok).toBe(true);
    const bad = (raw: unknown) => {
      const r = parseBrandKit(raw);
      return r.ok ? [] : r.errors;
    };
    expect(bad("{not json")[0]).toMatch(/JSON non valido/);
    expect(bad(null)[0]).toMatch(/oggetto JSON/);
    expect(bad([kit("rotafissa")])[0]).toMatch(/oggetto JSON/);
    expect(bad({ ...kit("rotafissa"), schema: "freesolo.concept_approved.v1" })[0]).toMatch(/non supportato/);
    expect(bad({ ...kit("rotafissa"), type: "concept.approvato" })[0]).toMatch(/tipo/);
    expect(bad({ schema: BRAND_KIT_SCHEMA })).toContain("data mancante");
    expect(bad("x".repeat(250_000))[0]).toMatch(/troppo grande/);
  });

  it("refuses invalid colors, a kit without colors and a non-manual sourceInput", () => {
    const k = kit("rotafissa");
    const withManual = (patch: object) => ({ ...k, data: { ...k.data, sourceInput: { ...k.data.sourceInput, manual: { ...k.data.sourceInput.manual, ...patch } } } });
    expect(parseBrandKit(withManual({ colors: ["red"] })).ok).toBe(false);
    expect(parseBrandKit(withManual({ colors: [] })).ok).toBe(false);
    expect(parseBrandKit(withManual({ colors: ["javascript:alert(1)"] })).ok).toBe(false);
    expect(parseBrandKit({ ...k, data: { ...k.data, sourceInput: { ...k.data.sourceInput, kind: "website" } } }).ok).toBe(false);
    expect(parseBrandKit({ ...k, data: { ...k.data, slug: "../../etc" } }).ok).toBe(false);
  });

  it("drops products and reviews smuggled into a kit: the catalogue only comes from the client", () => {
    const k = kit("rotafissa");
    k.data.sourceInput.manual.products = [{ title: "Bici finta", price: 999 }];
    k.data.sourceInput.manual.reviews = [{ text: "Ottimo!", sourceUrl: "https://example.test/r" }];
    const r = ok(reseal(k));
    expect(r.input.manual?.products).toBeUndefined();
    expect(r.input.manual?.reviews).toBeUndefined();
    expect(r.warnings.filter((w) => /contratto non prevede/.test(w))).toHaveLength(2);
    const { spec, dna } = storeFrom(k);
    expect(dna.reviews).toHaveLength(0);
    expect(spec.products.every((p) => p.isDemo && p.variants.every((v) => v.price === null))).toBe(true);
    expect(JSON.stringify(spec)).not.toContain("Bici finta");
  });

  it("never upgrades the asset policy and strips markup from names", () => {
    const k = kit("rotafissa");
    k.data.sourceInput.assetPolicy = "brand-owned-demo";
    k.data.sourceInput.manual.name = "Rota<script>alert(1)</script>fissa";
    const r = ok(reseal(k));
    expect(r.input.assetPolicy).toBe("placeholders-only");
    expect(r.input.manual?.name).not.toMatch(/[<>]/);
  });

  it("warns about personal data, unknown origin and missing logo", () => {
    const k = kit("rotafissa");
    k.data.fonte = "altro-sistema";
    k.data.sourceInput.manual.notes = "Scrivere a titolare@example.test";
    const w = ok(reseal(k)).warnings.join("\n");
    expect(w).toMatch(/dati personali/);
    expect(w).toMatch(/altro-sistema/);
    expect(w).toMatch(/logo \(00-inputs\/logo\/rotafissa\.svg\)/);
  });

  it("fingerprint depends on the content, not on the envelope id, date or key order", () => {
    const a = kit("rotafissa");
    const b = { ...a, id: "another-id", created_at: "2027-01-01T00:00:00.000Z", data: Object.fromEntries(Object.entries(a.data).reverse()) };
    expect(ok(a).kit.fingerprint).toBe(ok(b).kit.fingerprint);
    const c = structuredClone(a);
    c.data.sourceInput.manual.colors[3] = "#226633";
    expect(ok(reseal(c)).kit.fingerprint).not.toBe(ok(a).kit.fingerprint);
    expect(brandKitFingerprint({ a: 1, b: [1, 2] })).toBe(brandKitFingerprint({ b: [1, 2], a: 1 }));
  });
});

describe("brand kit: palette roles", () => {
  it("reads ground, ink, action and accent from the Design Engine token order", () => {
    expect(ok(kit("rotafissa")).summary.roles).toEqual({ background: "#f8faff", text: "#15171d", muted: "#616670", primary: "#1f3c96", accent: "#d8352c", surface: "#eff3fc" });
    // a dark-green ink is an ink, not the button color; the terracotta is the action color
    const q = ok(kit("quaderno-sila")).summary.roles;
    expect(q.text).toBe("#1c3b33");
    expect(q.primary).toBe("#c4532f");
    expect(q.accent).toBeUndefined(); // #b2431e is the same hue: not a second accent
  });

  it("a neutral kit gets no action color instead of an invented one", () => {
    const r = ok(kit("officine-brezzi"));
    expect(r.summary.roles.primary).toBeUndefined();
    expect(r.warnings.join(" ")).toMatch(/pulsanti monocromatici/);
    const { spec } = storeFrom(kit("officine-brezzi"));
    expect(spec.tokens.colors.primary).toBe(spec.tokens.colors.text);
  });

  it("does not depend on the order when roles are unambiguous, and supports dark grounds", () => {
    expect(inferPaletteRoles(["#1f3c96", "#15171d", "#f8faff"])).toMatchObject({ background: "#f8faff", text: "#15171d", primary: "#1f3c96" });
    const dark = inferPaletteRoles(["#0e1113", "#f2efe8", "#9aa0a6", "#e0b341", "#171b1e"]);
    expect(dark).toMatchObject({ background: "#0e1113", text: "#f2efe8", primary: "#e0b341", surface: "#171b1e" });
    expect(inferPaletteRoles([])).toEqual({});
    expect(inferPaletteRoles(["#c4532f"])).toEqual({ primary: "#c4532f", accent: undefined, background: undefined });
  });

  it.each(KITS)("tokens of %s use the brand's ground and ink and pass WCAG AA", (name) => {
    const { r, spec } = storeFrom(kit(name));
    const c = spec.tokens.colors;
    expect(c.background).toBe(r.summary.roles.background);
    expect(c.text).toBe(r.summary.roles.text);
    if (r.summary.roles.primary) expect(c.primary).toBe(r.summary.roles.primary);
    expect(contrast(c.text, c.background)).toBeGreaterThanOrEqual(7);
    expect(contrast(c.mutedText, c.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.onPrimary, c.primary)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.primary, c.background)).toBeGreaterThanOrEqual(3);
    expect(contrast(c.sale, c.background)).toBeGreaterThanOrEqual(4.5);
  });

  it("a dark-ground brand stays dark: readable ink, borders and buttons derived from it", () => {
    const k = kit("rotafissa");
    k.data.sourceInput.manual.colors = ["#0e1113", "#f2efe8", "#9aa0a6", "#e0b341"];
    delete k.data.color_roles; // this test is about inference from the palette alone
    const { spec } = storeFrom(reseal(k));
    const c = spec.tokens.colors;
    expect(c.background).toBe("#0e1113");
    expect(c.text).toBe("#f2efe8");
    expect(c.primary).toBe("#e0b341");
    expect(c.onPrimary).toBe("#111111");
    expect(contrast(c.mutedText, c.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.sale, c.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.border, c.background)).toBeGreaterThan(1.2);
  });
});

describe("brand kit: typography", () => {
  it("resolves brand families against the Shopify library and reports every substitution", () => {
    expect(resolveBrandFont("Archivo")).toMatchObject({ match: "exact", font: { family: "Archivo" } });
    expect(resolveBrandFont("'Instrument Serif'")).toMatchObject({ match: "exact", font: { shopify: "instrument_serif_n4" } });
    expect(resolveBrandFont("Anybody")).toMatchObject({ match: "substitute", font: { family: "Archivo" } });
    expect(resolveBrandFont("Piazzolla")).toMatchObject({ match: "substitute", font: { family: "Newsreader" } });
    expect(resolveBrandFont("Georgia")).toMatchObject({ match: "system", font: { shopify: "serif" } });
    expect(resolveBrandFont("Helvetica Neue")).toMatchObject({ match: "system", font: { shopify: "sans_serif_n4" } });
    expect(resolveBrandFont("Plex Mono")).toMatchObject({ match: "system", font: { shopify: "mono" } });
    expect(resolveBrandFont("Carattere Sconosciuto Slab")).toMatchObject({ match: "guess", font: { family: "Zilla Slab" } });
    expect(resolveBrandFont("")).toBeUndefined();
  });

  it("uses the kit's families for titles and text; a mono second family never becomes body text", () => {
    const brezzi = storeFrom(kit("officine-brezzi"));
    expect(brezzi.spec.tokens.typography.heading.family).toBe("Archivo");
    expect(brezzi.spec.tokens.typography.body.family).toBe("Archivo");
    const luc = storeFrom(kit("lucernaria"));
    expect(luc.spec.tokens.typography.heading.shopify).toBe("serif");
    expect(luc.spec.tokens.typography.body.shopify).toBe("sans_serif_n4");
    expect(googleFontsHref(luc.spec.tokens)).toBeNull(); // system stacks: nothing to download
    const rota = storeFrom(kit("rotafissa"));
    expect(rota.spec.creative.rationale.join("\n")).toMatch(/"Anybody" non disponibile nella libreria font di Shopify: usato Archivo/);
    expect(rota.r.warnings.join("\n")).toMatch(/"Anybody" non presente/);
  });

  it("never requests a weight the family does not have (one bad weight breaks the whole stylesheet)", () => {
    for (const f of Object.values(FONT_LIBRARY)) {
      for (const w of [300, 400, 500, 600, 700]) expect(f.weights).toContain(nearestWeight(f.family, w));
    }
    expect(nearestWeight("Instrument Serif", 700)).toBe(400);
    expect(nearestWeight("Lato", 600)).toBe(700);
    const { spec } = storeFrom(kit("rotafissa"));
    const t = structuredClone(spec.tokens);
    t.typography.heading = { ...t.typography.heading, family: "Instrument Serif", weight: 400 };
    t.typography.body = { ...t.typography.body, family: "Lato" };
    const href = googleFontsHref(t)!;
    expect(href).toContain("family=Instrument+Serif:wght@400&");
    expect(href).toContain("family=Lato:wght@400;700&");
  });

  it("fallback stacks match the category of the family", () => {
    expect(fontStack("Oswald")).toMatch(/sans-serif$/);
    expect(fontStack("Cormorant")).toMatch(/Georgia.*serif$/);
    expect(fontStack("System Mono")).toMatch(/monospace$/);
    for (const f of Object.values(FONT_LIBRARY)) expect(f.shopify).toMatch(/^[a-z0-9_]+$/);
  });
});

describe("brand kit: tone of voice and guidelines", () => {
  it("personality traits come from the kit; headings in bold are not traits", () => {
    expect(storeFrom(kit("rotafissa")).dna.toneOfVoice).toMatchObject({ value: ["pratica", "diretta", "ordinata"], prov: { kind: "verified", source: "design-engine:brand-kit:rotafissa" } });
    expect(ok(kit("quaderno-sila")).summary.personality).toEqual([]);
    expect(personalityKeywords("- **Preciso, non freddo**: testo\n- **Discreto**")).toEqual(["preciso", "discreto"]);
  });

  it.each(KITS)("internal guidelines of %s are never published as brand copy", (name) => {
    const { r, dna, spec } = storeFrom(kit(name));
    expect(r.kit.toneOfVoice?.length).toBeGreaterThan(20);
    expect(r.input.manual?.notes).toBeUndefined();
    expect(dna.copyFacts).toHaveLength(0);
    expect(dna.brandKit?.toneOfVoice).toBe(r.kit.toneOfVoice);
    const storefront = JSON.stringify({ pages: spec.pages, products: spec.products, collections: spec.collections, brand: spec.brand });
    for (const leak of ["Nessun superlativo", "Tone of voice", "Radar", "brief", "segnaposto visibili", "Brand dimostrativo"]) expect(storefront).not.toContain(leak);
  });

  it("flags a demo brand and the missing logo in the Brand DNA", () => {
    const { dna, spec } = storeFrom(kit("rotafissa"));
    expect(dna.brandKit).toMatchObject({ slug: "rotafissa", externalRef: "bench-protocol-rotafissa", demo: true });
    expect(dna.warnings.join("\n")).toMatch(/Brand dimostrativo/);
    expect(dna.warnings.join("\n")).toMatch(/Logo non caricato/);
    expect(spec.brand.logo).toBeUndefined();
  });
});

describe("brand kit → Shopify theme", () => {
  it.each(KITS)("the theme of %s carries the kit's colors and fonts in settings_data", (name) => {
    const { spec } = storeFrom(kit(name));
    const files = compileTheme(spec);
    const data = JSON.parse(files["config/settings_data.json"]).current;
    expect(data.color_background).toBe(spec.tokens.colors.background);
    expect(data.color_text).toBe(spec.tokens.colors.text);
    expect(data.color_primary).toBe(spec.tokens.colors.primary);
    expect(data.type_header_font).toBe(spec.tokens.typography.heading.shopify);
    expect(data.type_body_font).toBe(spec.tokens.typography.body.shopify);
  });
});

describe("brand kit: optional fields of newer kits (color_roles, fonts, logo, fingerprint)", () => {
  const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 40"><rect width="120" height="40" fill="#1f3c96"/></svg>`;
  const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
  const withLogo = (logo: Record<string, unknown>) => {
    const k = kit("rotafissa");
    k.data.logo = { source_path: "00-inputs/logo/rotafissa.svg", mime: "image/svg+xml", sha256: sha(Buffer.from(SVG)), bytes: SVG.length, svg: SVG, license: "proprietà del cliente, uso concesso", ...logo };
    return reseal(k);
  };

  it("the fixtures are sealed: declared fingerprint = recomputation, verified on import", () => {
    for (const name of KITS) {
      const k = kit(name);
      expect(k.data.fingerprint).toMatch(/^[0-9a-f]{64}$/);
      const r = ok(k);
      expect(r.kit.fingerprint).toBe(k.data.fingerprint);
      expect(r.kit.fingerprintVerified).toBe(true);
    }
  });

  it("refuses a kit whose content no longer matches its fingerprint, with a clear message", () => {
    const k = kit("rotafissa");
    k.data.sourceInput.manual.colors[0] = "#000000";
    const r = parseBrandKit(k);
    expect(r.ok).toBe(false);
    expect(r.ok ? "" : r.errors.join(" ")).toMatch(/impronta del kit non valida.*modificato dopo l'esportazione.*fsde export store-factory/);
    expect(parseBrandKit({ ...kit("rotafissa"), data: { ...kit("rotafissa").data, fingerprint: "0".repeat(64) } }).ok).toBe(false);
  });

  it("an old kit without the new fields stays valid: inferred roles, fingerprint of the whole data as before", () => {
    const k = kit("rotafissa");
    for (const f of ["color_roles", "fonts", "logo", "warnings", "fingerprint"]) delete k.data[f];
    const r = ok(k);
    expect(r.kit.fingerprint).toBe(brandKitFingerprint(k.data));
    expect(brandKitFingerprint(k.data)).toBe(brandKitFingerprint({ ...k.data, fingerprint: "ignorata" }));
    expect(r.kit.fingerprintVerified).toBeUndefined();
    expect(r.summary.roles).toEqual(inferPaletteRoles(k.data.sourceInput.manual.colors));
    expect(Object.values(r.summary.roleSource).every((s) => s === "inferred")).toBe(true);
  });

  it("color_roles win over inferred roles; inference only fills the roles the kit does not name", () => {
    const k = kit("rotafissa");
    expect(ok(k).summary.roleSource).toMatchObject({ background: "kit", text: "kit", muted: "kit", primary: "kit", accent: "kit", surface: "inferred" });
    // the kit swaps action and accent: the inference (first hue = action) must not override it
    k.data.color_roles = { ...k.data.color_roles, action: "#d8352c", accent: "#1f3c96" };
    const r = ok(reseal(k));
    expect(r.summary.roles).toMatchObject({ primary: "#d8352c", accent: "#1f3c96", background: "#f8faff", text: "#15171d" });
    expect(r.kit.rolesFromKit).toEqual(expect.arrayContaining(["primary", "accent"]));
    const { spec, dna } = storeFrom(k);
    expect(spec.tokens.colors.primary).toBe("#d8352c");
    expect(dna.paletteRoles?.prov.evidence).toMatch(/dichiarati dai token del brand kit/);
  });

  it("an action color equal to the ink means monochrome buttons: no action role, none inferred", () => {
    const k = kit("rotafissa");
    k.data.color_roles = { ground: "#f8faff", ink: "#15171d", action: "#15171d" };
    const r = ok(reseal(k));
    expect(r.summary.roles.primary).toBeUndefined();
    expect(r.summary.roles.text).toBe("#15171d");
    expect(r.warnings.join(" ")).toMatch(/pulsanti monocromatici/);
  });

  it("the substitution notice quotes the font licence stated by the kit", () => {
    const w = ok(kit("rotafissa")).warnings.join("\n");
    expect(w).toMatch(/"Anybody" non presente nella libreria font di Shopify: sostituito con Archivo.*licenza dichiarata nel kit: SIL Open Font License 1\.1.*https:\/\/github\.com\/Etcetera-Type-Co\/Anybody.*uso commerciale confermato/);
    expect(ok(kit("rotafissa")).summary.fonts.find((f) => f.requested === "Anybody")?.license).toMatch(/Open Font License/);
    // a family the kit does not describe keeps the generic advice
    const k = kit("rotafissa");
    k.data.fonts = [];
    expect(ok(reseal(k)).warnings.join("\n")).toMatch(/verificare la licenza: il kit non la indica/);
    // the Design Engine's own export warnings reach the operator
    expect(ok(kit("rotafissa")).warnings.join("\n")).toMatch(/Design Engine: logo non incluso: diritti non registrati/);
  });

  it("a kit logo is decoded and checked against its sha256; raster logos come as data URIs", () => {
    const r = ok(withLogo({}));
    expect(r.logo?.bytes.toString("utf8")).toBe(SVG);
    expect(r.summary.logoInKit).toBe(true);
    expect(r.warnings.join("\n")).toMatch(/Il kit contiene il logo .*solo con la dichiarazione dei diritti/);
    const bad = parseBrandKit(withLogo({ sha256: "f".repeat(64) }));
    expect(bad.ok ? "" : bad.errors.join(" ")).toMatch(/logo del kit alterato/);
    const png = Buffer.from("89504e470d0a1a0a", "hex");
    const raster = ok(withLogo({ mime: "image/png", svg: undefined, data_uri: `data:image/png;base64,${png.toString("base64")}`, sha256: sha(png) }));
    expect(raster.logo?.mime).toBe("image/png");
    expect(parseBrandKit(withLogo({ mime: "image/png", svg: undefined, data_uri: `data:image/webp;base64,${png.toString("base64")}`, sha256: sha(png) })).ok).toBe(false);
    expect(parseBrandKit(withLogo({ mime: "image/gif" })).ok).toBe(false);
  });
});
