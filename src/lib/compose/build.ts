/**
 * Store composer: Brand DNA + signals + creative decisions → validated StoreSpec (USS).
 * Products: documented products first (verified, with source); otherwise illustrative demo products
 * (isDemo = true, price = null, clearly labelled). Nothing commercial is invented.
 */
import { USS_VERSION, StoreSpec, type BrandDNA, type Collection, type ImageAsset, type Locale, type Page, type Product, type Section } from "../schema/store";
import type { RawSignals, SourceInput } from "../input/types";
import { getIndustry, type IndustryProfile } from "../industry/registry";
import { buildLooks, FASHION_SUBSECTORS, SIZE_SYSTEMS, observedSizes } from "../fashion/engine";
import { decide, type CreativeDecision } from "../creative/director";
import { placeholderSvg } from "../creative/placeholder";
import { bundle, t } from "../i18n/strings";
import { cleanText, safeDisplayText, slugify } from "../security/sanitize";
import { mix } from "../brand/color";

const now = () => new Date().toISOString();

export interface ComposeOptions {
  projectId: string;
  version?: number;
  archetype?: string;
  maxProducts?: number;
}

function uniqueHandle(base: string, used: Set<string>) {
  let h = slugify(base);
  let i = 2;
  while (used.has(h)) h = `${slugify(base, 55)}-${i++}`;
  used.add(h);
  return h;
}

function ratioDims(r: "portrait" | "square" | "landscape") {
  return r === "portrait" ? { w: 600, h: 800 } : r === "landscape" ? { w: 800, h: 560 } : { w: 700, h: 700 };
}

export function buildCatalog(dna: BrandDNA, input: SourceInput, signals: RawSignals | undefined, industry: IndustryProfile, decision: CreativeDecision, locale: Locale, maxProducts = 24) {
  const used = new Set<string>();
  const products: Product[] = [];
  const c = decision.tokens.colors;
  const dims = ratioDims(decision.tokens.imageRatio);
  // Hero/lifestyle/editorial images are shown wide (object-fit: cover): a portrait placeholder would be
  // cropped and lose its badge and label, so those roles get landscape proportions.
  const WIDE = { w: 1200, h: 700 };
  const ph = (seed: string, label: string, role: ImageAsset["role"] = "product"): ImageAsset => {
    const d = role === "hero" || role === "lifestyle" || role === "editorial" ? WIDE : dims;
    return {
    id: `ph-${slugify(seed, 40)}`,
    url: placeholderSvg({ seed, label, w: d.w, h: d.h, c1: mix(c.surface, c.primary, 0.18), c2: mix(c.background, c.accent, 0.3), ink: c.text, serif: /serif|Cormorant|Playfair|Lora|Garamond|Baskerville|Fraunces|Libre/i.test(decision.tokens.typography.heading.family) }),
    alt: `${label} — immagine segnaposto`,
    license: "placeholder",
    role,
    width: d.w,
    height: d.h,
    prov: { kind: "proposed", source: "factory:placeholder", confidence: 1 },
    };
  };
  const allowSourceImages = input.assetPolicy === "brand-owned-demo";
  const currency = dna.priceRange?.value.currency ?? (dna.country?.value && dna.country.value !== "IT" ? "EUR" : "EUR");

  const fsub = FASHION_SUBSECTORS.find((s) => s.id === dna.subsector?.value);
  // ---- manual products (verified)
  for (const mp of input.manual?.products ?? []) {
    if (products.length >= maxProducts) break;
    const handle = uniqueHandle(mp.title, used);
    const options: { name: string; values: string[] }[] = [];
    if (mp.sizes?.length) options.push({ name: t(locale, "ui.size"), values: mp.sizes });
    if (mp.colors?.length) options.push({ name: t(locale, "ui.color"), values: mp.colors });
    const combos = options.length === 0 ? [{}] : options.length === 1 ? options[0].values.map((v) => ({ [options[0].name]: v })) : options[0].values.flatMap((a) => options[1].values.map((b) => ({ [options[0].name]: a, [options[1].name]: b })));
    const price = mp.price != null ? { amount: mp.price, currency: mp.currency ?? currency } : null;
    products.push({
      id: `p-${handle}`,
      handle,
      title: cleanText(mp.title, 255),
      description: safeDisplayText(mp.description ?? "", 5000),
      productType: mp.category,
      tags: mp.category ? [mp.category] : [],
      options,
      variants: combos.slice(0, 100).map((o, i) => ({ id: `v-${handle}-${i}`, title: Object.values(o).join(" / ") || "Default", options: o, price, compareAtPrice: null, available: null })),
      images: (mp.imageUrls ?? []).filter(() => allowSourceImages).map((u, i) => ({ id: `img-${handle}-${i}`, url: u, alt: mp.title, license: "brand-owned-pending" as const, role: "product" as const, prov: { kind: "verified" as const, source: mp.sourceUrl ?? "manual", confidence: 0.8 } })),
      metafields: {},
      isDemo: false,
      prov: { kind: "verified", source: mp.sourceUrl ?? "manual", confidence: 0.95, evidence: "inserito dall'operatore", at: now() },
    });
  }
  // ---- extracted products (verified)
  for (const ep of signals?.products ?? []) {
    if (products.length >= maxProducts) break;
    const handle = uniqueHandle(ep.handle || ep.title, used);
    const cur = ep.currency ?? currency;
    products.push({
      id: `p-${handle}`,
      handle,
      title: ep.title,
      description: safeDisplayText(ep.description ?? "", 5000),
      vendor: ep.vendor,
      productType: ep.productType,
      tags: ep.tags ?? [],
      options: (ep.options ?? []).slice(0, 3),
      variants: ep.variants.slice(0, 100).map((v, i) => ({ id: `v-${handle}-${i}`, title: v.title, options: v.options, price: v.price != null ? { amount: v.price, currency: cur } : null, compareAtPrice: v.compareAt != null && v.price != null && v.compareAt > v.price ? { amount: v.compareAt, currency: cur } : null, available: v.available ?? null, sku: v.sku })),
      images: allowSourceImages ? ep.images.slice(0, 4).map((im, i) => ({ id: `img-${handle}-${i}`, url: im.url, alt: im.alt || ep.title, license: "brand-owned-pending" as const, role: "product" as const, prov: { kind: "verified" as const, source: ep.sourceUrl, confidence: 0.85 } })) : [],
      metafields: {},
      isDemo: false,
      prov: { kind: "verified", source: ep.sourceUrl, confidence: 0.9, evidence: ep.evidence, at: now() },
    });
  }
  const documented = products.length;
  // ---- illustrative demo products (never with prices)
  if (products.length < 8) {
    const cats = industry.demoCategories;
    const need = Math.max(8, Math.min(12, maxProducts)) - products.length;
    const brandSizes = observedSizes([...(signals?.products ?? []), ...(input.manual?.products ?? []).map((x) => ({ options: x.sizes?.length ? [{ name: "taglia", values: x.sizes }] : [] }))]);
    const sizes = brandSizes.sizes.length ? brandSizes.sizes : fsub ? SIZE_SYSTEMS[fsub.sizeSystem].sizes : industry.features.variantsSizeColor ? SIZE_SYSTEMS.alpha.sizes : [];
    for (let i = 0; i < need; i++) {
      const cat = cats[i % cats.length];
      const title = `${cat} — ${locale === "it" ? "modello" : "item"} ${Math.floor(i / cats.length) + 1}`;
      const handle = uniqueHandle(`demo-${title}`, used);
      const options = sizes.length > 1 ? [{ name: t(locale, "ui.size"), values: sizes }] : [];
      products.push({
        id: `p-${handle}`,
        handle,
        title,
        description: locale === "it" ? `Prodotto illustrativo per mostrare la scheda ${cat.toLowerCase()}: descrizione, materiali e dettagli verranno inseriti con il brand.` : `Illustrative product used to show the ${cat.toLowerCase()} page layout.`,
        productType: cat,
        tags: [cat, "demo"],
        options,
        variants: (options[0]?.values ?? ["Default"]).map((v, j) => ({ id: `v-${handle}-${j}`, title: v, options: options.length ? { [options[0].name]: v } : {}, price: null, compareAtPrice: null, available: null })),
        images: [],
        metafields: {},
        isDemo: true,
        prov: { kind: "proposed", source: "factory:demo-catalog", confidence: 1, evidence: "prodotto illustrativo, non del brand" },
      });
    }
  }
  // images: assign brand images (policy) else placeholders
  const brandPool = allowSourceImages ? dna.images.filter((i) => i.role !== "logo") : dna.images.filter((i) => i.license === "operator-uploaded");
  products.forEach((p, i) => {
    if (!p.images.length) {
      const fromPool = !p.isDemo ? undefined : brandPool[i % Math.max(1, brandPool.length)];
      p.images = fromPool && brandPool.length ? [fromPool] : [ph(p.handle, p.title)];
    }
  });

  // ---- collections by productType/category
  const groups = new Map<string, Product[]>();
  for (const p of products) {
    const k = p.productType || p.tags[0] || (locale === "it" ? "Prodotti" : "Products");
    groups.set(k, [...(groups.get(k) ?? []), p]);
  }
  const collections: Collection[] = [];
  const cused = new Set<string>(["all"]);
  collections.push({ id: "c-all", handle: "all", title: locale === "it" ? "Tutti i prodotti" : "All products", description: "", productIds: products.map((p) => p.id), kind: "category", prov: { kind: "proposed", source: "factory:compose", confidence: 1 }, image: products[0]?.images[0] });
  for (const [title, ps] of [...groups.entries()].slice(0, 8)) {
    const handle = uniqueHandle(title, cused);
    collections.push({ id: `c-${handle}`, handle, title: cleanText(title, 255), description: "", productIds: ps.map((p) => p.id), kind: "category", image: ps[0].images[0], prov: { kind: ps.every((p) => p.isDemo) ? "proposed" : "inferred", source: "rule:group-by-type", confidence: 0.7 } });
  }
  const newIn = products.slice(0, 8).map((p) => p.id);
  collections.push({ id: "c-new", handle: uniqueHandle(locale === "it" ? "novita" : "new-in", cused), title: t(locale, "nav.new"), description: "", productIds: newIn, kind: "new", image: products[0]?.images[0], prov: { kind: "proposed", source: "factory:compose", confidence: 1 } });
  return { products, collections, documented, ph };
}

let sid = 0;
const S = (type: Section["type"], settings: Section["settings"] = {}, blocks: Section["blocks"] = [], disabled = false): Section => ({ id: `${type.replace(/-/g, "_")}_${++sid}`, type, settings, blocks, disabled });
const B = (type: string, settings: Record<string, string | number | boolean | null>, i: number) => ({ id: `${type}_${i}`, type, settings });

export function buildPages(dna: BrandDNA, industry: IndustryProfile, decision: CreativeDecision, locale: Locale, products: Product[], collections: Collection[], ph: (seed: string, label: string, role?: ImageAsset["role"]) => ImageAsset): Page[] {
  sid = 0;
  const L = (k: string) => t(locale, k);
  const heroImg = dna.images.find((i) => i.role === "hero") ?? dna.images[0] ?? ph(`${dna.name.value}-hero`, dna.name.value, "hero");
  const catCollections = collections.filter((c) => c.kind === "category" && c.handle !== "all");
  const featured = catCollections[0] ?? collections[0];
  const second = catCollections[1] ?? collections.find((c) => c.kind === "new") ?? collections[0];
  const looks = buildLooks(products, 3);
  const fsub = FASHION_SUBSECTORS.find((s) => s.id === dna.subsector?.value);
  const brandSizes = observedSizes(products.filter((p) => !p.isDemo));
  const baseSys = SIZE_SYSTEMS[brandSizes.system ?? fsub?.sizeSystem ?? "alpha"];
  // rows limited to the sizes the brand really sells when known; measurements stay "indicative"
  const sizeSys = brandSizes.sizes.length
    ? { ...baseSys, table: { ...baseSys.table, rows: baseSys.table.rows.filter((r) => brandSizes.sizes.includes(r[0].toUpperCase())).length ? baseSys.table.rows.filter((r) => brandSizes.sizes.includes(r[0].toUpperCase())) : brandSizes.sizes.map((x) => [x, ...baseSys.table.headers.slice(1).map(() => "—")]) } }
    : baseSys;
  const sizeNote = brandSizes.sizes.length
    ? locale === "it" ? `Taglie in vendita rilevate dal catalogo del brand: ${brandSizes.sizes.join(", ")}. Misure indicative standard: da sostituire con quelle ufficiali.` : `Sizes found in the brand's catalogue: ${brandSizes.sizes.join(", ")}. Indicative standard measurements: replace with official ones.`
    : locale === "it" ? "Tabella indicativa standard: da sostituire con le misure ufficiali del brand." : "Standard indicative chart: replace with the brand's official measurements.";

  const home: Section[] = [];
  for (const type of industry.homeSections) {
    switch (type) {
      case "announcement-bar":
        home.push(S("announcement-bar", { text: decision.copy.announcement, proposed: true })); // service claim not verified: marked in preview
        break;
      case "hero":
        home.push(S("hero", { heading: decision.copy.headline, subheading: decision.copy.sub, cta_label: L(decision.copy.ctaKey), cta_link: `/collections/${featured.handle}`, image: heroImg.url, image_alt: heroImg.alt, image_license: heroImg.license, layout: decision.archetype.heroLayout, overlay: decision.archetype.heroLayout === "full-bleed" ? 35 : 0 }));
        break;
      case "featured-collection": {
        const col = home.some((s) => s.type === "featured-collection") ? second : featured;
        home.push(S("featured-collection", { heading: col.title, collection: col.handle, limit: 8, show_view_all: true }));
        break;
      }
      case "category-tiles":
        home.push(S("category-tiles", { heading: L("nav.collections") }, catCollections.slice(0, 4).map((c, i) => B("tile", { title: c.title, collection: c.handle, image: c.image?.url ?? null }, i))));
        break;
      case "collection-list":
        home.push(S("collection-list", { heading: L("nav.collections") }, catCollections.slice(0, 3).map((c, i) => B("collection", { collection: c.handle, title: c.title, image: c.image?.url ?? null }, i))));
        break;
      case "image-with-text": {
        // with an editorial story on the same page, highlight a collection instead of repeating the story
        const withStory = industry.homeSections.includes("editorial-story");
        const col = withStory ? (catCollections[1] ?? catCollections[0] ?? featured) : undefined;
        home.push(S("image-with-text", col
          ? { heading: col.title, text: decision.copy.sub, image: (col.image ?? ph(`${dna.name.value}-iwt`, col.title, "lifestyle")).url, cta_label: L("ui.viewAll"), cta_link: `/collections/${col.handle}`, image_position: "right" }
          : { heading: decision.copy.story.heading, text: decision.copy.story.text, image: (dna.images[1] ?? ph(`${dna.name.value}-iwt`, decision.copy.story.heading, "lifestyle")).url, cta_label: L("nav.about"), cta_link: "/pages/about", image_position: "left" }));
        break;
      }
      case "editorial-story":
        home.push(S("editorial-story", { eyebrow: decision.copy.story.eyebrow, heading: decision.copy.story.heading, text: decision.copy.story.text, image: (dna.images[2] ?? ph(`${dna.name.value}-story`, decision.copy.story.eyebrow, "editorial")).url }));
        break;
      case "lookbook":
        home.push(S("lookbook", { heading: L("nav.lookbook"), text: locale === "it" ? "Idee di stile pronte da indossare." : "Ready-to-wear style ideas." }, looks.map((ids, i) => B("look", { title: `Look ${i + 1}`, image: (products.find((p) => p.id === ids[0])?.images[0] ?? ph(`look-${i}`, `Look ${i + 1}`, "editorial")).url, products: ids.map((id) => products.find((p) => p.id === id)!.handle).join(",") }, i))));
        break;
      case "shop-the-look":
        if (looks[0]) home.push(S("shop-the-look", { heading: L("ui.shopTheLook"), image: ph(`${dna.name.value}-stl`, L("ui.shopTheLook"), "editorial").url, products: looks[0].map((id) => products.find((p) => p.id === id)!.handle).join(",") }));
        break;
      case "usp-bar":
        home.push(S("usp-bar", { proposed: true }, industry.usps.map((u, i) => B("usp", { text: L(u) }, i))));
        break;
      case "testimonials":
        // only verified reviews; disabled otherwise (never invented)
        home.push(S("testimonials", { heading: L("ui.reviewsTitle") }, dna.reviews.slice(0, 6).map((r, i) => B("testimonial", { quote: r.text, author: r.author ?? "", source_url: r.sourceUrl, rating: r.rating ?? null }, i)), dna.reviews.length === 0));
        break;
      case "faq":
        home.push(S("faq", { heading: L("ui.faqTitle") }, [1, 2, 3].map((n, i) => B("question", { question: L(`faq.q${n}`), answer: L(`faq.a${n}`) }, i))));
        break;
      case "newsletter":
        home.push(S("newsletter", { heading: L("ui.newsletterTitle"), text: L("ui.newsletterText") }));
        break;
      default:
        break;
    }
  }
  const pages: Page[] = [
    { template: "index", title: dna.name.value, sections: home },
    { template: "collection", title: L("nav.collections"), sections: [S("main-collection", { filters: industry.filters.join(","), show_sort: true, columns: industry.imageRatio === "landscape" ? 3 : 4 })] },
    {
      template: "product",
      title: "Product",
      sections: [
        S("main-product", { show_size_guide: !!industry.features.sizeGuide, show_ingredients: !!industry.features.ingredients, show_dimensions: !!industry.features.dimensions, show_quote: !!industry.features.b2bQuote, gallery: industry.imageRatio === "portrait" ? "stacked" : "carousel" }),
        ...(industry.features.shopTheLook ? [S("featured-collection", { heading: L("ui.completeTheLook"), collection: "__related__", limit: 4, show_view_all: false })] : []),
        S("featured-collection", { heading: L("ui.youMayAlsoLike"), collection: "__related__", limit: 4, show_view_all: false }),
      ],
    },
    { template: "search", title: L("ui.search"), sections: [S("main-search", {})] },
    { template: "cart", title: L("ui.cart"), sections: [S("main-cart", {})] },
    { template: "list-collections", title: L("nav.collections"), sections: [S("collection-list", { heading: L("nav.collections") }, catCollections.map((c, i) => B("collection", { collection: c.handle, title: c.title, image: c.image?.url ?? null }, i)))] },
    { template: "page", handle: "about", title: L("nav.about"), sections: [S("editorial-story", { eyebrow: decision.copy.story.eyebrow, heading: decision.copy.story.heading, text: decision.copy.story.text, image: ph(`${dna.name.value}-about`, L("nav.about"), "editorial").url }), S("usp-bar", { proposed: true }, industry.usps.map((u, i) => B("usp", { text: L(u) }, i)))] },
  ];
  if (industry.features.sizeGuide) {
    pages.push({ template: "page", handle: "size-guide", title: L("ui.sizeGuide"), sections: [S("size-guide", { heading: `${L("ui.sizeGuide")} — ${sizeSys.label}`, table: JSON.stringify(sizeSys.table), note: sizeNote })] });
  }
  return pages;
}

export function composeStore(dna: BrandDNA, input: SourceInput, signals: RawSignals | undefined, opts: ComposeOptions): StoreSpec {
  const industry = getIndustry(dna.industry.value);
  const locale = dna.language.value;
  const decision = decide(dna, locale, opts.archetype);
  const { products, collections, documented, ph } = buildCatalog(dna, input, signals, industry, decision, locale, opts.maxProducts);
  const pages = buildPages(dna, industry, decision, locale, products, collections, ph);
  const locales = [locale, ...(input.extraLocales ?? [])].filter((l, i, a) => a.indexOf(l) === i) as Locale[];
  const L = (k: string) => t(locale, k);
  const cats = collections.filter((c) => c.kind === "category" && c.handle !== "all").slice(0, 5);
  const fsub = FASHION_SUBSECTORS.find((s) => s.id === dna.subsector?.value);
  const disclaimers = [t(locale, "demo.banner", { brand: dna.name.value })];
  if (documented === 0) disclaimers.push(locale === "it" ? "Nessun prodotto documentato: il catalogo mostrato è illustrativo e senza prezzi." : "No documented products: the catalog is illustrative and has no prices.");
  if (products.some((p) => p.images.some((i) => i.license === "brand-owned-pending"))) disclaimers.push(locale === "it" ? "Le immagini del brand sono usate solo a scopo dimostrativo, in attesa di autorizzazione." : "Brand images are used for demo purposes only, pending authorization.");

  const spec = {
    ussVersion: USS_VERSION,
    projectId: opts.projectId,
    version: opts.version ?? 1,
    brandDnaVersion: dna.version,
    brand: { name: dna.name.value, logo: dna.logo, tagline: dna.tagline?.value },
    industry: { id: industry.id, subsector: dna.subsector?.value, label: fsub ? `${industry.label} · ${fsub.label}` : industry.label },
    locale,
    locales,
    currency: dna.priceRange?.value.currency ?? "EUR",
    tokens: decision.tokens,
    navigation: {
      main: [
        { title: L("nav.new"), href: `/collections/${collections.find((c) => c.kind === "new")!.handle}` },
        { title: L("nav.shop"), href: "/collections/all", children: cats.map((c) => ({ title: c.title, href: `/collections/${c.handle}` })) },
        ...(industry.features.lookbook ? [{ title: L("nav.lookbook"), href: "/#lookbook" }] : []),
        ...(industry.features.sizeGuide ? [{ title: L("nav.sizeGuide"), href: "/pages/size-guide" }] : []),
        { title: L("nav.about"), href: "/pages/about" },
      ],
      footer: [
        { title: L("nav.shop"), href: "/collections/all" },
        { title: L("nav.about"), href: "/pages/about" },
        { title: L("ui.search"), href: "/search" },
      ],
    },
    products,
    collections,
    pages,
    features: {
      variantsSizeColor: !!industry.features.variantsSizeColor,
      sizeGuide: !!industry.features.sizeGuide,
      lookbook: !!industry.features.lookbook,
      shopTheLook: !!industry.features.shopTheLook,
      advancedFilters: industry.filters,
      crossSell: !!industry.features.crossSell,
      upsell: !!industry.features.upsell,
      quickView: !!industry.features.quickView,
      wishlist: !!industry.features.wishlist,
      subscriptions: !!industry.features.subscriptions,
      b2bQuote: !!industry.features.b2bQuote,
      digitalDelivery: !!industry.features.digitalDelivery,
      ageGate: dna.subsector?.value === "wine",
      ingredients: !!industry.features.ingredients,
      dimensions: !!industry.features.dimensions,
      personalization: !!industry.features.personalization,
    },
    translations: Object.fromEntries(locales.map((l) => [l, bundle(l)])),
    shopify: { themeName: `FS ${dna.name.value}`.slice(0, 50), metafields: industry.metafields },
    creative: { rationale: decision.rationale, cro: decision.cro },
    disclaimers,
    generatedAt: now(),
  };
  return StoreSpec.parse(spec);
}
