/* eslint-disable @next/next/no-img-element */
import type { ReactNode } from "react";
import type { Collection, Product, Section, StoreSpec } from "@/lib/schema/store";
import { fullCss, googleFontsHref } from "@/lib/components/css";
import { CartCount, CollectionFilters, MobileNav, ProductForm, CartView } from "./client";

export interface Ctx {
  spec: StoreSpec;
  base: string; // /p/<token>
  token: string;
}

const L = (ctx: Ctx, k: string) => ctx.spec.translations[ctx.spec.locale]?.[k] ?? k;
export const link = (ctx: Ctx, href: string) => (href.startsWith("http") ? href : `${ctx.base}${href === "/" ? "" : href}`);
const str = (v: unknown) => (v == null ? "" : String(v));

export function money(ctx: Ctx, amount: number, currency = ctx.spec.currency) {
  return new Intl.NumberFormat(ctx.spec.locale, { style: "currency", currency }).format(amount);
}

export function Price({ ctx, p }: { ctx: Ctx; p: Product }) {
  const prices = p.variants.map((v) => v.price?.amount).filter((x): x is number => x != null);
  if (!prices.length) return <span className="fs-price fs-muted">{L(ctx, "ui.priceOnRequest")}</span>;
  const min = Math.min(...prices);
  const v = p.variants.find((x) => x.price?.amount === min)!;
  return (
    <span className={`fs-price${v.compareAtPrice ? " fs-price--sale" : ""}`}>
      {prices.some((x) => x !== min) ? "da " : ""}
      {money(ctx, min, v.price!.currency)}
      {v.compareAtPrice ? <s>{money(ctx, v.compareAtPrice.amount, v.compareAtPrice.currency)}</s> : null}
    </span>
  );
}

export function ProductCard({ ctx, p, index = 0 }: { ctx: Ctx; p: Product; index?: number }) {
  const facets: Record<string, string[]> = {};
  for (const o of p.options) facets[o.name] = o.values;
  if (p.productType) facets["Categoria"] = [p.productType];
  const price = p.variants.map((v) => v.price?.amount).filter((x): x is number => x != null);
  return (
    <a className="fs-card" href={link(ctx, `/products/${p.handle}`)} data-fs-product data-fs-index={index} data-fs-title={p.title} data-fs-price={price.length ? Math.min(...price) : undefined} data-fs-facets={JSON.stringify(facets)} data-testid="product-card">
      <div className="fs-card__media">
        {p.isDemo ? <span className="fs-badge">{L(ctx, "ui.demoProduct")}</span> : null}
        <img src={p.images[0]?.url} alt={p.images[0]?.alt ?? p.title} loading="lazy" width={p.images[0]?.width} height={p.images[0]?.height} />
      </div>
      <h3 className="fs-card__title">{p.title}</h3>
      <Price ctx={ctx} p={p} />
    </a>
  );
}

function productsOf(ctx: Ctx, handle: string, limit: number, exclude?: string): Product[] {
  const { spec } = ctx;
  if (handle === "__related__") return spec.products.filter((p) => p.handle !== exclude).slice(0, limit);
  const c = spec.collections.find((x) => x.handle === handle) ?? spec.collections[0];
  return c.productIds.map((id) => spec.products.find((p) => p.id === id)).filter((p): p is Product => !!p && p.handle !== exclude).slice(0, limit);
}

export function SectionView({ ctx, s, product }: { ctx: Ctx; s: Section; product?: Product }): ReactNode {
  if (s.disabled) return null;
  const st = s.settings;
  const H = ({ children }: { children: ReactNode }) => <h2 className="fs-h2">{children}</h2>;
  switch (s.type) {
    case "announcement-bar":
      return st.text ? <div className="fs-announcement" data-section={s.type}>{str(st.text)}{st.proposed ? <span className="fs-proposed"> · {L(ctx, "ui.example")}</span> : null}</div> : null;
    case "hero": {
      const layout = str(st.layout) || "split";
      const media = (
        <div className="fs-hero__media">
          <img src={str(st.image)} alt={str(st.image_alt)} fetchPriority="high" />
          {layout === "full-bleed" ? <div className="fs-hero__overlay" style={{ opacity: Number(st.overlay ?? 30) / 100 }} /> : null}
        </div>
      );
      const content = (
        <div className="fs-hero__content">
          <h1 className="fs-h1">{str(st.heading)}</h1>
          <p className="fs-hero__sub">{str(st.subheading)}</p>
          {st.cta_label ? <a className="fs-btn" href={link(ctx, str(st.cta_link) || "/collections/all")}>{str(st.cta_label)}</a> : null}
        </div>
      );
      if (layout === "full-bleed") return <section className="fs-hero fs-hero--full-bleed" data-section={s.type}>{media}<div className="fs-container" style={{ display: "grid" }}>{content}</div></section>;
      if (layout === "editorial") return <section className="fs-hero fs-hero--editorial" data-section={s.type}><div className="fs-container">{content}</div><div className="fs-container">{media}</div></section>;
      return <section className={`fs-hero fs-hero--${layout}`} data-section={s.type}><div className="fs-container fs-hero__grid">{content}{media}</div></section>;
    }
    case "featured-collection": {
      const ps = productsOf(ctx, str(st.collection), Number(st.limit ?? 8), product?.handle);
      if (!ps.length) return null;
      return (
        <section className="fs-section" data-section={s.type}>
          <div className="fs-container">
            <div className="fs-section-head"><H>{str(st.heading)}</H>{st.show_view_all ? <a className="fs-link" href={link(ctx, `/collections/${str(st.collection)}`)}>{L(ctx, "ui.viewAll")}</a> : null}</div>
            <div className="fs-grid" style={{ ["--cols" as string]: ctx.spec.tokens.imageRatio === "landscape" ? 3 : 4 }}>{ps.map((p, i) => <ProductCard key={p.id} ctx={ctx} p={p} index={i} />)}</div>
          </div>
        </section>
      );
    }
    case "category-tiles":
    case "collection-list":
      return (
        <section className="fs-section" data-section={s.type}>
          <div className="fs-container">
            <H>{str(st.heading)}</H>
            <div className="fs-tiles">
              {s.blocks.map((b) => (
                <a key={b.id} className="fs-tile" href={link(ctx, `/collections/${str(b.settings.collection)}`)}>
                  <img src={str(b.settings.image)} alt="" loading="lazy" />
                  <span className="fs-tile__label">{str(b.settings.title)}</span>
                </a>
              ))}
            </div>
          </div>
        </section>
      );
    case "image-with-text":
      return (
        <section className="fs-section" data-section={s.type}>
          <div className={`fs-container fs-iwt${st.image_position === "right" ? " fs-iwt--right" : ""}`}>
            <div className="fs-iwt__media"><img src={str(st.image)} alt="" loading="lazy" /></div>
            <div><H>{str(st.heading)}</H><p>{str(st.text)}</p>{st.cta_label ? <a className="fs-btn" href={link(ctx, str(st.cta_link))}>{str(st.cta_label)}</a> : null}</div>
          </div>
        </section>
      );
    case "rich-text":
      return <section className="fs-section" data-section={s.type}><div className="fs-container" style={{ maxWidth: 820, textAlign: "center" }}><H>{str(st.heading)}</H><p>{str(st.text)}</p></div></section>;
    case "editorial-story":
      return (
        <section className="fs-section fs-story" data-section={s.type}>
          <div className="fs-container fs-story__grid">
            <div className="fs-story__media"><img src={str(st.image)} alt="" loading="lazy" /></div>
            <div><p className="fs-eyebrow">{str(st.eyebrow)}</p><H>{str(st.heading)}</H><p className="fs-story__text">{str(st.text)}</p></div>
          </div>
        </section>
      );
    case "lookbook":
      return (
        <section className="fs-section" id="lookbook" data-section={s.type}>
          <div className="fs-container">
            <H>{str(st.heading)}</H>
            <p className="fs-muted" style={{ marginTop: -8, marginBottom: 24 }}>{str(st.text)}</p>
            <div className="fs-looks">
              {s.blocks.map((b) => (
                <div className="fs-look" key={b.id}>
                  <div className="fs-look__media"><img src={str(b.settings.image)} alt={str(b.settings.title)} loading="lazy" /></div>
                  <strong>{str(b.settings.title)}</strong>
                  <div className="fs-look__items">
                    {str(b.settings.products).split(",").filter(Boolean).map((h) => {
                      const p = ctx.spec.products.find((x) => x.handle === h);
                      return p ? <a className="fs-chip" key={h} href={link(ctx, `/products/${h}`)}>{p.title}</a> : null;
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      );
    case "shop-the-look": {
      const ps = str(st.products).split(",").map((h) => ctx.spec.products.find((p) => p.handle === h)).filter((p): p is Product => !!p);
      return (
        <section className="fs-section" data-section={s.type}>
          <div className="fs-container fs-stl">
            <div className="fs-stl__media"><img src={str(st.image)} alt="" loading="lazy" /></div>
            <div><H>{str(st.heading)}</H><div className="fs-stl__list">{ps.map((p) => <a className="fs-stl__row" key={p.id} href={link(ctx, `/products/${p.handle}`)}><img src={p.images[0]?.url} alt="" /><span><span style={{ display: "block" }}>{p.title}</span><Price ctx={ctx} p={p} /></span></a>)}</div></div>
          </div>
        </section>
      );
    }
    case "usp-bar":
      return <section className="fs-usp" data-section={s.type}><div className="fs-container"><ul className="fs-usp__list">{s.blocks.map((b) => <li key={b.id}>{str(b.settings.text)}</li>)}</ul>{st.proposed ? <p className="fs-proposed fs-usp__note">{L(ctx, "ui.example")}</p> : null}</div></section>;
    case "testimonials":
      if (!s.blocks.length) return null;
      return (
        <section className="fs-section" data-section={s.type}>
          <div className="fs-container">
            <H>{str(st.heading)}</H>
            <div className="fs-quotes">{s.blocks.map((b) => <blockquote className="fs-quote" key={b.id}>“{str(b.settings.quote)}”<cite>{str(b.settings.author)} · <a href={str(b.settings.source_url)} rel="nofollow noopener" target="_blank">fonte</a></cite></blockquote>)}</div>
          </div>
        </section>
      );
    case "newsletter":
      return (
        <section className="fs-section fs-newsletter" data-section={s.type}>
          <div className="fs-container"><H>{str(st.heading)}</H><p>{str(st.text)}</p>
            <form action="#" onSubmit={undefined}><label className="fs-sr-only" htmlFor={`nl-${s.id}`}>Email</label><input id={`nl-${s.id}`} className="fs-input" type="email" placeholder="email@esempio.it" disabled aria-disabled="true" /><button className="fs-btn" type="button" disabled>{L(ctx, "ui.subscribe")}</button></form>
          </div>
        </section>
      );
    case "faq":
      return <section className="fs-section" data-section={s.type}><div className="fs-container fs-faq" style={{ maxWidth: 860 }}><H>{str(st.heading)}</H>{s.blocks.map((b) => <details key={b.id}><summary>{str(b.settings.question)}</summary><p>{str(b.settings.answer)}</p></details>)}</div></section>;
    case "size-guide": {
      const table = JSON.parse(str(st.table) || '{"headers":[],"rows":[]}') as { headers: string[]; rows: string[][] };
      return (
        <section className="fs-section" data-section={s.type}>
          <div className="fs-container" style={{ maxWidth: 900 }}>
            <h1 className="fs-h2">{str(st.heading)}</h1>
            <div className="fs-table-wrap"><table className="fs-table"><thead><tr>{table.headers.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{table.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table></div>
            <p className="fs-notice" style={{ marginTop: 16 }}>{str(st.note)}</p>
          </div>
        </section>
      );
    }
    default:
      return null;
  }
}

export function Shell({ ctx, children }: { ctx: Ctx; children: ReactNode }) {
  const { spec } = ctx;
  const nav = spec.navigation.main;
  const flatNav = nav.flatMap((n) => [{ title: n.title, href: link(ctx, n.href) }, ...(n.children ?? []).map((c) => ({ title: `— ${c.title}`, href: link(ctx, c.href) }))]);
  const announcement = spec.pages[0].sections.find((s) => s.type === "announcement-bar" && !s.disabled);
  return (
    <div className="fs-root" lang={spec.locale}>
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      <link rel="stylesheet" href={googleFontsHref(spec.tokens)} />
      <style dangerouslySetInnerHTML={{ __html: fullCss(spec.tokens) }} />
      <div className="fs-demo-banner" role="note" data-testid="demo-banner"><strong>DEMO</strong> · {spec.disclaimers[0]}</div>
      {announcement ? <SectionView ctx={ctx} s={announcement} /> : null}
      <header className="fs-header">
        <div className="fs-container fs-header__inner">
          <nav className="fs-nav fs-nav--desktop" aria-label="Menu">
            {nav.map((n) => (
              <div className="fs-nav__item" key={n.title}>
                <a href={link(ctx, n.href)}>{n.title}</a>
                {n.children?.length ? <div className="fs-nav__sub">{n.children.map((c) => <a key={c.href} href={link(ctx, c.href)}>{c.title}</a>)}</div> : null}
              </div>
            ))}
          </nav>
          <MobileNav items={flatNav} menuLabel="Menu" />
          <a className="fs-logo" href={ctx.base} data-testid="logo">{spec.brand.logo ? <img src={spec.brand.logo.url} alt={spec.brand.name} /> : spec.brand.name}</a>
          <div className="fs-header__icons">
            <a className="fs-icon-btn" href={link(ctx, "/search")} aria-label={L(ctx, "ui.search")}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
            </a>
            <CartCount token={ctx.token} label={L(ctx, "ui.cart")} />
          </div>
        </div>
      </header>
      <main id="main">{children}</main>
      <footer className="fs-footer">
        <div className="fs-container">
          <div className="fs-footer__grid">
            <div><div className="fs-logo" style={{ textAlign: "left" }}>{spec.brand.name}</div>{spec.brand.tagline ? <p className="fs-muted">{spec.brand.tagline}</p> : null}</div>
            <ul>{spec.navigation.footer.map((n) => <li key={n.href}><a href={link(ctx, n.href)}>{n.title}</a></li>)}</ul>
            <ul>{spec.navigation.main.slice(0, 3).map((n) => <li key={n.href}><a href={link(ctx, n.href)}>{n.title}</a></li>)}</ul>
          </div>
          <div className="fs-footer__legal">{spec.disclaimers.map((d) => <p key={d} style={{ margin: "4px 0" }}>{d}</p>)}<p style={{ margin: "4px 0" }}>Concept generato da Free Solo Store Factory · v{spec.version}</p></div>
        </div>
      </footer>
    </div>
  );
}

export function HomePage({ ctx }: { ctx: Ctx }) {
  const page = ctx.spec.pages.find((p) => p.template === "index")!;
  return <>{page.sections.filter((s) => s.type !== "announcement-bar").map((s) => <SectionView key={s.id} ctx={ctx} s={s} />)}</>;
}

export function facetsFor(products: Product[]) {
  const map = new Map<string, Set<string>>();
  for (const p of products) {
    for (const o of p.options) for (const v of o.values) map.set(o.name, (map.get(o.name) ?? new Set()).add(v));
    if (p.productType) map.set("Categoria", (map.get("Categoria") ?? new Set()).add(p.productType));
  }
  return [...map.entries()].map(([name, set]) => ({ name, values: [...set] }));
}

export function CollectionPage({ ctx, c }: { ctx: Ctx; c: Collection }) {
  const products = c.productIds.map((id) => ctx.spec.products.find((p) => p.id === id)).filter((p): p is Product => !!p);
  const labels = { filters: L(ctx, "ui.filters"), sort: L(ctx, "ui.sort") };
  return (
    <section className="fs-section">
      <div className="fs-container">
        <h1 className="fs-h2">{c.title}</h1>
        <p className="fs-muted"><span data-fs-count>{products.length}</span> {L(ctx, "ui.results")}</p>
        <div className="fs-collection">
          <CollectionFilters facets={facetsFor(products)} labels={labels} />
          <div className="fs-grid" style={{ ["--cols" as string]: ctx.spec.tokens.imageRatio === "landscape" ? 2 : 3 }}>{products.map((p, i) => <ProductCard key={p.id} ctx={ctx} p={p} index={i} />)}</div>
        </div>
      </div>
    </section>
  );
}

export function ProductPage({ ctx, p }: { ctx: Ctx; p: Product }) {
  const page = ctx.spec.pages.find((x) => x.template === "product")!;
  const main = page.sections.find((s) => s.type === "main-product")!;
  const st = main.settings;
  const labels = { priceOnRequest: L(ctx, "ui.priceOnRequest"), addToCart: L(ctx, "ui.addToCart"), sizeGuide: L(ctx, "ui.sizeGuide") };
  const hasSizeGuide = st.show_size_guide && ctx.spec.pages.some((x) => x.handle === "size-guide") && p.options.some((o) => o.name === L(ctx, "ui.size"));
  return (
    <>
      <section className="fs-section">
        <div className="fs-container fs-product">
          <div className={`fs-gallery fs-gallery--${str(st.gallery) || "stacked"}`}>{p.images.map((im) => <div className="fs-gallery__item" key={im.id}><img src={im.url} alt={im.alt} /></div>)}</div>
          <div className="fs-product__info">
            {p.vendor ? <p className="fs-eyebrow">{p.vendor}</p> : null}
            <h1 className="fs-h2" data-testid="pdp-title">{p.title}</h1>
            {p.isDemo ? <p className="fs-notice">{L(ctx, "ui.demoProduct")}: {p.description}</p> : null}
            <ProductForm token={ctx.token} handle={p.handle} title={p.title} image={p.images[0]?.url ?? ""} options={p.options} variants={p.variants.map((v) => ({ id: v.id, title: v.title, options: v.options, price: v.price?.amount ?? null, compareAt: v.compareAtPrice?.amount ?? null }))} currency={p.variants[0].price?.currency ?? ctx.spec.currency} locale={ctx.spec.locale} labels={labels} sizeGuideHref={hasSizeGuide ? link(ctx, "/pages/size-guide") : undefined} />
            {st.show_quote ? <a className="fs-btn" style={{ background: "transparent", color: "var(--fs-text)", border: "1px solid var(--fs-text)" }} href={link(ctx, "/pages/about")}>{L(ctx, "ui.requestQuote")}</a> : null}
            <div className="fs-accordion">
              {!p.isDemo && p.description ? <details open><summary>{L(ctx, "nav.about") === "Chi siamo" ? "Descrizione" : "Description"}</summary><p>{p.description}</p></details> : null}
              {st.show_ingredients ? <details><summary>{L(ctx, "ui.ingredients")}</summary><p className="fs-muted">{p.metafields["custom.ingredients"] ?? "—"}</p></details> : null}
              {st.show_dimensions ? <details><summary>{L(ctx, "ui.dimensions")}</summary><p className="fs-muted">{p.metafields["custom.dimensions"] ?? "—"}</p></details> : null}
            </div>
          </div>
        </div>
      </section>
      {page.sections.filter((s) => s.type !== "main-product").map((s) => <SectionView key={s.id} ctx={ctx} s={s} product={p} />)}
    </>
  );
}

export function SearchPage({ ctx, q }: { ctx: Ctx; q: string }) {
  const term = q.trim().toLowerCase();
  const results = term ? ctx.spec.products.filter((p) => `${p.title} ${p.productType ?? ""} ${p.tags.join(" ")} ${p.description}`.toLowerCase().includes(term)) : [];
  return (
    <section className="fs-section">
      <div className="fs-container">
        <h1 className="fs-h2">{L(ctx, "ui.search")}</h1>
        <form className="fs-search-form" action={link(ctx, "/search")} role="search">
          <label className="fs-sr-only" htmlFor="q">{L(ctx, "ui.search")}</label>
          <input id="q" name="q" className="fs-input" defaultValue={q} placeholder={L(ctx, "ui.searchPlaceholder")} data-testid="search-input" />
          <button className="fs-btn" type="submit">{L(ctx, "ui.search")}</button>
        </form>
        {term ? <p className="fs-muted" data-testid="search-count">{results.length} {L(ctx, "ui.results")}</p> : null}
        {term && !results.length ? <p>{L(ctx, "ui.noResults")}</p> : null}
        <div className="fs-grid" style={{ ["--cols" as string]: 4 }}>{results.map((p, i) => <ProductCard key={p.id} ctx={ctx} p={p} index={i} />)}</div>
      </div>
    </section>
  );
}

export function CartPage({ ctx }: { ctx: Ctx }) {
  const keys = ["emptyCart", "continueShopping", "subtotal", "checkout", "checkoutDisabled", "priceOnRequest", "quantity"];
  return (
    <section className="fs-section">
      <div className="fs-container">
        <h1 className="fs-h2">{L(ctx, "ui.cart")}</h1>
        <CartView token={ctx.token} locale={ctx.spec.locale} labels={Object.fromEntries(keys.map((k) => [k, L(ctx, `ui.${k}`)]))} />
      </div>
    </section>
  );
}

export function GenericPage({ ctx, handle }: { ctx: Ctx; handle: string }) {
  const page = ctx.spec.pages.find((p) => p.template === "page" && p.handle === handle);
  if (!page) return null;
  return <>{page.sections.map((s) => <SectionView key={s.id} ctx={ctx} s={s} />)}</>;
}

export function ListCollectionsPage({ ctx }: { ctx: Ctx }) {
  const page = ctx.spec.pages.find((p) => p.template === "list-collections");
  return <>{page?.sections.map((s) => <SectionView key={s.id} ctx={ctx} s={s} />)}</>;
}
