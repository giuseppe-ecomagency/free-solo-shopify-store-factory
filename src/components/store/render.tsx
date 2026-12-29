/* eslint-disable @next/next/no-img-element */
import { NO_FX } from "@/lib/components/fx";
import type { CSSProperties, ReactNode } from "react";
import type { Collection, Product, Section, StoreSpec } from "@/lib/schema/store";
import { fullCss, googleFontsHref } from "@/lib/components/css";
import { CartCount, CollectionFilters, FxController, MobileNav, MotionController, ProductForm, CartView, type DrawerItem } from "./client";

export interface Ctx {
  spec: StoreSpec;
  base: string; // /p/<token>
  token: string;
}

const L = (ctx: Ctx, k: string) => ctx.spec.translations[ctx.spec.locale]?.[k] ?? k;
/** small UI strings that are not in the i18n bundle (it / everything else in English) */
const tr = (ctx: Ctx, it: string, en: string) => (ctx.spec.locale === "it" ? it : en);
export const link = (ctx: Ctx, href: string) => (href.startsWith("http") ? href : `${ctx.base}${href === "/" ? "" : href}`);
const str = (v: unknown) => (v == null ? "" : String(v));
const pad = (n: number) => String(n).padStart(2, "0");
const isReal = (license: unknown) => str(license) !== "placeholder";

type Settings = Section["settings"];
/** motion host attributes (scroll reveal) for a section root */
const motion = (st: Settings) => (st.reveal && st.reveal !== "none" ? { "data-motion": str(st.reveal) } : {});
/** reveal item attributes with a stagger index */
const rv = (i = 0) => ({ "data-reveal": "", style: { "--i": i } as CSSProperties });

export function money(ctx: Ctx, amount: number, currency = ctx.spec.currency) {
  return new Intl.NumberFormat(ctx.spec.locale, { style: "currency", currency }).format(amount);
}

function Arrow({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M4 12h15M13 6l6 6-6 6" />
    </svg>
  );
}

function H2({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <h2 className={`fs-h2 ${className}`.trim()}>{children}</h2>;
}

function SectionHead({ eyebrow, heading, action }: { eyebrow?: string; heading: string; action?: ReactNode }) {
  return (
    <div className="fs-section-head" {...rv(0)}>
      <div>
        {eyebrow ? <p className="fs-eyebrow">{eyebrow}</p> : null}
        <H2>{heading}</H2>
      </div>
      {action}
    </div>
  );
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

export function ProductCard({ ctx, p, index = 0, feature = false, reveal = false }: { ctx: Ctx; p: Product; index?: number; feature?: boolean; reveal?: boolean }) {
  const facets: Record<string, string[]> = {};
  for (const o of p.options) facets[o.name] = o.values;
  if (p.productType) facets["Categoria"] = [p.productType];
  const price = p.variants.map((v) => v.price?.amount).filter((x): x is number => x != null);
  const [a, b] = p.images;
  return (
    <a className={`fs-card${feature ? " fs-card--feature" : ""}`} href={link(ctx, `/products/${p.handle}`)} data-fs-product data-fs-index={index} data-fs-title={p.title} data-fs-price={price.length ? Math.min(...price) : undefined} data-fs-facets={JSON.stringify(facets)} data-testid="product-card" {...(reveal ? rv(index) : {})}>
      <div className="fs-card__media">
        {p.isDemo ? <span className="fs-badge">{L(ctx, "ui.demoProduct")}</span> : null}
        <img src={a?.url} alt={a?.alt ?? p.title} loading="lazy" width={a?.width} height={a?.height} />
        {b ? <img className="fs-card__alt" src={b.url} alt="" loading="lazy" width={b.width} height={b.height} /> : null}
      </div>
      {p.productType ? <p className="fs-card__type">{p.productType}</p> : null}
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
const byHandle = (ctx: Ctx, h: string) => ctx.spec.products.find((p) => p.handle === h);

/* ------------------------------------------------------------------ sections */

function Hero({ ctx, s }: { ctx: Ctx; s: Section }) {
  const st = s.settings;
  const layout = str(st.layout) || "split";
  const img = (src: string, alt: string, first = false) => (src ? <img src={src} alt={alt} fetchPriority={first ? "high" : undefined} loading={first ? "eager" : "lazy"} /> : null);
  const media = <div className="fs-hero__media">{img(str(st.image), str(st.image_alt), true)}</div>;
  const cta = st.cta_label ? (
    <div className="fs-hero__actions">
      <a className="fs-btn" href={link(ctx, str(st.cta_link) || "/collections/all")}>{str(st.cta_label)}<Arrow /></a>
    </div>
  ) : null;
  const eyebrow = st.eyebrow ? <p className="fs-eyebrow">{str(st.eyebrow)}</p> : null;
  const content = (display = false) => (
    <div className="fs-hero__content">
      {eyebrow}
      <h1 className={display ? "fs-display" : "fs-h1"}>{str(st.heading)}</h1>
      <p className="fs-hero__sub">{str(st.subheading)}</p>
      {cta}
    </div>
  );
  const attrs = { "data-section": s.type, "data-layout": layout, ...motion(st) };
  switch (layout) {
    case "cinematic":
    case "full-bleed":
      return (
        <section className={`fs-hero fs-hero--${layout}${st.kenburns ? " fs-kb" : ""}`} {...attrs}>
          {media}
          {layout === "full-bleed" ? <div className="fs-hero__overlay" style={{ opacity: Number(st.overlay ?? 30) / 100 }} /> : <div className="fs-hero__scrim" style={{ opacity: Math.min(1, 0.5 + Number(st.overlay ?? 45) / 100) }} />}
          <div className="fs-container" style={{ display: "grid" }}>{content(layout === "cinematic")}</div>
        </section>
      );
    case "type-led":
      return (
        <section className="fs-hero fs-hero--type-led" {...attrs}>
          <div className="fs-container">
            {eyebrow}
            <h1 className="fs-display">{str(st.heading)}</h1>
            <div className="fs-hero__row">
              <p className="fs-hero__sub">{str(st.subheading)}</p>
              {cta}
            </div>
            {/* the image band is shown only for a real image: a placeholder would weaken a type-led opening */}
            {isReal(st.image_license) && st.image ? <div className="fs-hero__media fs-hero__band">{img(str(st.image), str(st.image_alt))}</div> : null}
          </div>
        </section>
      );
    case "editorial":
      return <section className="fs-hero fs-hero--editorial" {...attrs}><div className="fs-container">{content()}</div><div className="fs-container">{media}</div></section>;
    case "mosaic":
      return (
        <section className="fs-hero fs-hero--mosaic" {...attrs}>
          <div className="fs-container fs-hero__grid">
            {content()}
            <div className="fs-mosaic">
              {media}
              {[st.image_2, st.image_3].filter(Boolean).map((u, i) => <div className="fs-hero__media" key={i}>{img(str(u), "")}</div>)}
            </div>
          </div>
        </section>
      );
    default:
      return <section className={`fs-hero fs-hero--${layout}`} {...attrs}><div className="fs-container fs-hero__grid">{content()}{media}</div></section>;
  }
}

function FeaturedCollection({ ctx, s, product }: { ctx: Ctx; s: Section; product?: Product }) {
  const st = s.settings;
  const style = str(st.grid_style) || "uniform";
  const ps = productsOf(ctx, str(st.collection), Number(st.limit ?? 8), product?.handle);
  if (!ps.length) return null;
  const action = st.show_view_all ? <a className="fs-link" href={link(ctx, `/collections/${str(st.collection)}`)}>{L(ctx, "ui.viewAll")}<Arrow size={14} /></a> : null;
  const cols = ctx.spec.tokens.imageRatio === "landscape" ? 3 : 4;
  return (
    <section className="fs-section" data-section={s.type} data-grid={style} {...motion(st)}>
      <div className="fs-container">
        <SectionHead heading={str(st.heading)} action={action} />
        {style === "carousel" ? (
          <div className="fs-rail fs-gallery--carousel">{ps.map((p, i) => <ProductCard key={p.id} ctx={ctx} p={p} index={i} reveal />)}</div>
        ) : (
          <div className={`fs-grid fs-grid--${style}`} style={{ ["--cols" as string]: style === "uniform" ? cols : undefined }}>
            {ps.map((p, i) => <ProductCard key={p.id} ctx={ctx} p={p} index={i} feature={style === "feature" && i === 0} reveal />)}
          </div>
        )}
      </div>
    </section>
  );
}

function Tiles({ ctx, s }: { ctx: Ctx; s: Section }) {
  const st = s.settings;
  if (st.style === "index") {
    return (
      <section className="fs-section" data-section={s.type} data-style="index" {...motion(st)}>
        <div className="fs-container">
          <SectionHead heading={str(st.heading)} action={<a className="fs-link" href={link(ctx, "/collections/all")}>{L(ctx, "ui.viewAll")}<Arrow size={14} /></a>} />
          <ol className="fs-index">
            {s.blocks.map((b, i) => (
              <li key={b.id} {...rv(i)}>
                <a className="fs-index__row" href={link(ctx, `/collections/${str(b.settings.collection)}`)}>
                  <span className="fs-index__num">{pad(i + 1)}</span>
                  <span className="fs-index__title">{str(b.settings.title)}</span>
                  <span className="fs-index__count">{b.settings.count != null ? `${str(b.settings.count)} ${tr(ctx, "prodotti", "products")}` : ""}</span>
                  <span className="fs-index__arrow"><Arrow size={22} /></span>
                  {b.settings.image ? <span className="fs-index__thumb"><img src={str(b.settings.image)} alt="" loading="lazy" /></span> : null}
                </a>
              </li>
            ))}
          </ol>
        </div>
      </section>
    );
  }
  return (
    <section className="fs-section" data-section={s.type} {...motion(st)}>
      <div className="fs-container">
        <SectionHead heading={str(st.heading)} />
        <div className="fs-tiles">
          {s.blocks.map((b, i) => (
            <a key={b.id} className="fs-tile" href={link(ctx, `/collections/${str(b.settings.collection)}`)} {...rv(i)}>
              <img src={str(b.settings.image)} alt="" loading="lazy" />
              <span className="fs-tile__label">{str(b.settings.title)}<Arrow size={18} /></span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

function Immersive({ ctx, s }: { ctx: Ctx; s: Section }) {
  const st = s.settings;
  return (
    <section className="fs-section fs-immersive" data-section={s.type} {...motion(st)}>
      <div className="fs-container fs-immersive__grid">
        <div className="fs-immersive__aside">
          <div className="fs-immersive__sticky" {...rv(0)}>
            <p className="fs-eyebrow">{s.blocks.length} {tr(ctx, "collezioni", "collections")}</p>
            <H2>{str(st.heading)}</H2>
            <ol className="fs-immersive__toc">
              {s.blocks.map((b, i) => <li key={b.id}><a href={link(ctx, `/collections/${str(b.settings.collection)}`)}><span>{pad(i + 1)}</span>{str(b.settings.title)}</a></li>)}
            </ol>
          </div>
        </div>
        <div className="fs-immersive__panels fs-gallery--carousel">
          {s.blocks.map((b, i) => (
            <a key={b.id} className="fs-panel" href={link(ctx, `/collections/${str(b.settings.collection)}`)} {...rv(i)}>
              <img src={str(b.settings.image)} alt="" loading="lazy" />
              <span className="fs-panel__label"><span>{pad(i + 1)}{b.settings.text ? ` · ${str(b.settings.text)}` : ""}</span><strong>{str(b.settings.title)}</strong></span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

function PullQuote({ s }: { s: Section }) {
  const st = s.settings;
  if (!st.quote) return null;
  return (
    <section className="fs-section" data-section={s.type} {...motion(st)}>
      <div className="fs-container">
        <figure className="fs-pullquote" {...rv(0)}>
          {st.eyebrow ? <p className="fs-eyebrow">{str(st.eyebrow)}</p> : null}
          <blockquote><p>{str(st.quote)}</p></blockquote>
          {st.attribution ? <figcaption>— {str(st.attribution)}</figcaption> : null}
        </figure>
      </div>
    </section>
  );
}

function Chapters({ ctx, s }: { ctx: Ctx; s: Section }) {
  const st = s.settings;
  if (!s.blocks.length) return null;
  if (st.style === "alternating") {
    return (
      <section className="fs-section fs-chapters" data-section={s.type} data-style="alternating" {...motion(st)}>
        <div className="fs-container">
          <SectionHead heading={str(st.heading)} />
          {s.blocks.map((b, i) => (
            <article className={`fs-alt${i % 2 ? " fs-alt--flip" : ""}`} key={b.id}>
              <div className="fs-alt__media" {...rv(0)}>{b.settings.image ? <img src={str(b.settings.image)} alt="" loading="lazy" /> : null}</div>
              <div className="fs-alt__body" {...rv(1)}>
                <span className="fs-chapters__num">{pad(i + 1)}</span>
                <h3 className="fs-h2">{str(b.settings.title)}</h3>
                {b.settings.text ? <p className="fs-story__text">{str(b.settings.text)}</p> : null}
                {b.settings.link ? <a className="fs-link" href={link(ctx, str(b.settings.link))}>{str(b.settings.link_label) || L(ctx, "ui.viewAll")}<Arrow size={14} /></a> : null}
              </div>
            </article>
          ))}
        </div>
      </section>
    );
  }
  return (
    <section className="fs-section fs-chapters" data-section={s.type} data-style="numbered" {...motion(st)}>
      <div className="fs-container fs-chapters__grid">
        <div className="fs-chapters__head" {...rv(0)}><p className="fs-eyebrow">{ctx.spec.brand.name}</p><H2>{str(st.heading)}</H2></div>
        <ol className="fs-chapters__list">
          {s.blocks.map((b, i) => (
            <li key={b.id} {...rv(i)}>
              <span className="fs-chapters__num">{pad(i + 1)}</span>
              <div>
                <p className="fs-chapters__text">{str(b.settings.title)}</p>
                {b.settings.text ? <p className="fs-muted">{str(b.settings.text)}</p> : null}
                {b.settings.link ? <a className="fs-link" href={link(ctx, str(b.settings.link))}>{str(b.settings.link_label) || L(ctx, "ui.viewAll")}</a> : null}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Lookbook({ ctx, s }: { ctx: Ctx; s: Section }) {
  const st = s.settings;
  return (
    <section className="fs-section" id="lookbook" data-section={s.type} {...motion(st)}>
      <div className="fs-container">
        <SectionHead eyebrow={str(st.text)} heading={str(st.heading)} />
        <div className="fs-looks">
          {s.blocks.map((b, i) => (
            <div className="fs-look" key={b.id} {...rv(i)}>
              <div className="fs-look__media"><img src={str(b.settings.image)} alt={str(b.settings.title)} loading="lazy" /></div>
              <strong>{str(b.settings.title)}</strong>
              <div className="fs-look__items">
                {str(b.settings.products).split(",").filter(Boolean).map((h) => {
                  const p = byHandle(ctx, h);
                  return p ? <a className="fs-chip" key={h} href={link(ctx, `/products/${h}`)}>{p.title}</a> : null;
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function LookbookHotspots({ ctx, s }: { ctx: Ctx; s: Section }) {
  const st = s.settings;
  const spots = s.blocks.map((b) => ({ b, p: byHandle(ctx, str(b.settings.product)) })).filter((x): x is { b: (typeof s.blocks)[number]; p: Product } => !!x.p);
  if (!spots.length) return null;
  return (
    <section className="fs-section" id="lookbook" data-section={s.type} {...motion(st)}>
      <div className="fs-container">
        <SectionHead heading={str(st.heading)} />
        <div className="fs-hotspots">
          <figure className="fs-hotspots__figure" {...rv(0)}>
            <img src={str(st.image) || spots[0].p.images[0]?.url} alt={str(st.image_alt)} loading="lazy" />
            {spots.map(({ b, p }, i) => {
              const x = Number(b.settings.x ?? 50), y = Number(b.settings.y ?? 50);
              return (
                <a key={b.id} className={`fs-hotspot${x > 58 ? " fs-hotspot--left" : ""}`} style={{ left: `${x}%`, top: `${y}%` }} href={link(ctx, `/products/${p.handle}`)} aria-label={`${i + 1}. ${p.title}`}>
                  <span className="fs-hotspot__dot" aria-hidden="true">{i + 1}</span>
                  <span className="fs-hotspot__card" aria-hidden="true">
                    <img src={p.images[0]?.url} alt="" loading="lazy" />
                    <span><span style={{ display: "block", fontWeight: 600 }}>{p.title}</span><Price ctx={ctx} p={p} /></span>
                  </span>
                </a>
              );
            })}
          </figure>
          <div {...rv(1)}>
            {st.text ? <p className="fs-story__text" style={{ marginTop: 0 }}>{str(st.text)}</p> : null}
            <ol className="fs-hotspots__list">
              {spots.map(({ b, p }, i) => (
                <li key={b.id}>
                  <a href={link(ctx, `/products/${p.handle}`)}>
                    <span className="fs-hotspots__n" aria-hidden="true">{i + 1}</span>
                    <img src={p.images[0]?.url} alt="" loading="lazy" />
                    <span><span style={{ display: "block" }}>{p.title}</span><Price ctx={ctx} p={p} /></span>
                  </a>
                </li>
              ))}
            </ol>
            {st.note ? <p className="fs-proposed">{str(st.note)}</p> : null}
          </div>
        </div>
      </div>
    </section>
  );
}

function ShopTheLook({ ctx, s }: { ctx: Ctx; s: Section }) {
  const st = s.settings;
  const ps = str(st.products).split(",").map((h) => byHandle(ctx, h)).filter((p): p is Product => !!p);
  if (!ps.length) return null;
  return (
    <section className="fs-section" data-section={s.type} {...motion(st)}>
      <div className="fs-container fs-stl">
        <div className="fs-stl__media" {...rv(0)}><img src={str(st.image)} alt="" loading="lazy" /></div>
        <div {...rv(1)}>
          <p className="fs-eyebrow">{ps.length} {tr(ctx, "prodotti nel look", "pieces in the look")}</p>
          <H2>{str(st.heading)}</H2>
          <ol className="fs-stl__list">
            {ps.map((p, i) => (
              <li key={p.id}>
                <a className="fs-stl__row" href={link(ctx, `/products/${p.handle}`)}>
                  <span className="fs-stl__num">{pad(i + 1)}</span>
                  <img src={p.images[0]?.url} alt="" loading="lazy" />
                  <span><span style={{ display: "block" }}>{p.title}</span><Price ctx={ctx} p={p} /></span>
                  <Arrow />
                </a>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

function SizeGuide({ s }: { s: Section }) {
  const st = s.settings;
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

export function SectionView({ ctx, s, product }: { ctx: Ctx; s: Section; product?: Product }): ReactNode {
  if (s.disabled) return null;
  const st = s.settings;
  switch (s.type) {
    case "announcement-bar":
      return st.text ? <div className="fs-announcement" data-section={s.type}>{str(st.text)}{st.proposed ? <span className="fs-proposed"> · {L(ctx, "ui.example")}</span> : null}</div> : null;
    case "hero":
      return <Hero ctx={ctx} s={s} />;
    case "featured-collection":
      return <FeaturedCollection ctx={ctx} s={s} product={product} />;
    case "category-tiles":
    case "collection-list":
      return <Tiles ctx={ctx} s={s} />;
    case "immersive-collection":
      return <Immersive ctx={ctx} s={s} />;
    case "image-with-text":
      return (
        <section className="fs-section" data-section={s.type} {...motion(st)}>
          <div className={`fs-container fs-iwt${st.image_position === "right" ? " fs-iwt--right" : ""}`}>
            <div className="fs-iwt__media" {...rv(0)}><img src={str(st.image)} alt="" loading="lazy" /></div>
            <div {...rv(1)}><H2>{str(st.heading)}</H2><p className="fs-story__text">{str(st.text)}</p>{st.cta_label ? <a className="fs-btn" href={link(ctx, str(st.cta_link))}>{str(st.cta_label)}<Arrow /></a> : null}</div>
          </div>
        </section>
      );
    case "rich-text":
      return <section className="fs-section" data-section={s.type}><div className="fs-container" style={{ maxWidth: 820, textAlign: "center" }}><H2>{str(st.heading)}</H2><p>{str(st.text)}</p></div></section>;
    case "editorial-story":
      return (
        <section className="fs-section fs-story" data-section={s.type} {...motion(st)}>
          <div className="fs-container fs-story__grid">
            <div className="fs-story__media" {...rv(0)}><img src={str(st.image)} alt="" loading="lazy" /></div>
            <div {...rv(1)}><p className="fs-eyebrow">{str(st.eyebrow)}</p><H2>{str(st.heading)}</H2><p className="fs-story__text">{str(st.text)}</p></div>
          </div>
        </section>
      );
    case "pull-quote":
      return <PullQuote s={s} />;
    case "editorial-chapters":
      return <Chapters ctx={ctx} s={s} />;
    case "lookbook":
      return <Lookbook ctx={ctx} s={s} />;
    case "lookbook-hotspots":
      return <LookbookHotspots ctx={ctx} s={s} />;
    case "shop-the-look":
      return <ShopTheLook ctx={ctx} s={s} />;
    case "usp-bar":
      return <section className="fs-usp" data-section={s.type}><div className="fs-container"><ul className="fs-usp__list">{s.blocks.map((b) => <li key={b.id}>{str(b.settings.text)}</li>)}</ul>{st.proposed ? <p className="fs-proposed fs-usp__note">{L(ctx, "ui.example")}</p> : null}</div></section>;
    case "testimonials":
      if (!s.blocks.length) return null;
      return (
        <section className="fs-section" data-section={s.type} {...motion(st)}>
          <div className="fs-container">
            <SectionHead heading={str(st.heading)} />
            <div className="fs-quotes">{s.blocks.map((b, i) => <blockquote className="fs-quote" key={b.id} {...rv(i)}>“{str(b.settings.quote)}”<cite>{str(b.settings.author)} · <a href={str(b.settings.source_url)} rel="nofollow noopener" target="_blank">fonte</a></cite></blockquote>)}</div>
          </div>
        </section>
      );
    case "newsletter":
      return (
        <section className="fs-section fs-newsletter" data-section={s.type} {...motion(st)}>
          <div className="fs-container" {...rv(0)}><H2>{str(st.heading)}</H2><p>{str(st.text)}</p>
            <form action="#"><label className="fs-sr-only" htmlFor={`nl-${s.id}`}>Email</label><input id={`nl-${s.id}`} className="fs-input" type="email" placeholder="email@esempio.it" disabled aria-disabled="true" /><button className="fs-btn" type="button" disabled>{L(ctx, "ui.subscribe")}</button></form>
          </div>
        </section>
      );
    case "faq":
      return <section className="fs-section" data-section={s.type} {...motion(st)}><div className="fs-container fs-faq" style={{ maxWidth: 860 }}><H2>{str(st.heading)}</H2>{s.blocks.map((b, i) => <details key={b.id} {...rv(i)}><summary>{str(b.settings.question)}</summary><p>{str(b.settings.answer)}</p></details>)}{st.proposed ? <p className="fs-proposed">{L(ctx, "ui.example")}</p> : null}</div></section>;
    case "size-guide":
      return <SizeGuide s={s} />;
    case "contact-form":
      return (
        <section className="fs-section" data-section={s.type}>
          <div className="fs-container fs-contact" style={{ maxWidth: 720 }}>
            <H2>{str(st.heading)}</H2>
            <p>{str(st.text)}</p>
            <form className="fs-contact__form" action="#" aria-describedby={`cf-note-${s.id}`}>
              <label className="fs-field">{L(ctx, "contact.name")}<input className="fs-input" name="name" autoComplete="name" disabled /></label>
              <label className="fs-field">{L(ctx, "contact.email")}<input className="fs-input" type="email" name="email" autoComplete="email" disabled /></label>
              <label className="fs-field">{L(ctx, "contact.message")}<textarea className="fs-input" name="body" rows={5} disabled /></label>
              <button className="fs-btn" type="button" disabled>{L(ctx, "contact.send")}</button>
              <p className="fs-proposed" id={`cf-note-${s.id}`}>{L(ctx, "contact.demo")}</p>
            </form>
          </div>
        </section>
      );
    default:
      return null;
  }
}

/* ------------------------------------------------------------------ shell + navigation */

function Mega({ ctx, items }: { ctx: Ctx; items: { title: string; href: string }[] }) {
  const cards = items
    .map((c) => ({ c, col: ctx.spec.collections.find((x) => c.href === `/collections/${x.handle}`) }))
    .filter((x): x is { c: { title: string; href: string }; col: Collection } => !!x.col?.image)
    .slice(0, 3);
  return (
    <div className="fs-nav__sub fs-mega">
      <div className="fs-container fs-mega__inner">
        <ul className="fs-mega__links">{items.map((c) => <li key={c.href}><a href={link(ctx, c.href)}>{c.title}</a></li>)}</ul>
        <div className="fs-mega__cards">
          {cards.map(({ c, col }) => (
            <a key={c.href} className="fs-mega__card" href={link(ctx, c.href)}>
              <span className="fs-mega__media"><img src={col.image!.url} alt="" loading="lazy" /></span>
              <span>{c.title} · {col.productIds.length} {tr(ctx, "prodotti", "products")}</span>
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Shell({ ctx, children }: { ctx: Ctx; children?: ReactNode }) {
  const { spec } = ctx;
  const nav = spec.navigation.main;
  const index = spec.pages.find((p) => p.template === "index") ?? spec.pages[0];
  const annSection = index.sections.find((s) => s.type === "announcement-bar");
  const announcement = annSection && !annSection.disabled ? annSection : undefined;
  const navStyle = str(annSection?.settings.nav_style) || "classic";
  const drawer: DrawerItem[] = nav.map((n) => ({ title: n.title, href: link(ctx, n.href), children: (n.children ?? []).map((c) => ({ title: c.title, href: link(ctx, c.href) })) }));
  const fontsHref = googleFontsHref(spec.tokens);
  return (
    <div className="fs-root" lang={spec.locale} data-fx-light={(spec.tokens.fx ?? NO_FX).light} data-fx-depth={(spec.tokens.fx ?? NO_FX).depth}>
      {fontsHref ? <><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" /><link rel="stylesheet" href={fontsHref} /></> : null}
      <style dangerouslySetInnerHTML={{ __html: fullCss(spec.tokens) }} />
      <a className="fs-skip" href="#main">{tr(ctx, "Vai al contenuto", "Skip to content")}</a>
      <div className="fs-demo-banner" role="note" data-testid="demo-banner"><strong>DEMO</strong> · {spec.disclaimers[0]}</div>
      {announcement ? <SectionView ctx={ctx} s={announcement} /> : null}
      <header className={`fs-header fs-header--${navStyle}`} data-nav={navStyle}>
        <div className="fs-container fs-header__inner">
          <nav className="fs-nav fs-nav--desktop" aria-label="Menu">
            {nav.map((n) => (
              <div className="fs-nav__item" key={n.title}>
                <a href={link(ctx, n.href)}>{n.title}</a>
                {n.children?.length ? (navStyle === "mega" ? <Mega ctx={ctx} items={n.children} /> : <div className="fs-nav__sub">{n.children.map((c) => <a key={c.href} href={link(ctx, c.href)}>{c.title}</a>)}</div>) : null}
              </div>
            ))}
          </nav>
          <MobileNav items={drawer} menuLabel="Menu" closeLabel={tr(ctx, "Chiudi", "Close")} brand={spec.brand.name} note={spec.disclaimers[0]} />
          <a className="fs-logo" href={ctx.base} data-testid="logo">{spec.brand.logo ? <img src={spec.brand.logo.url} alt={spec.brand.name} /> : spec.brand.name}</a>
          <div className="fs-header__icons">
            <a className="fs-icon-btn" href={link(ctx, "/search")} aria-label={L(ctx, "ui.search")}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
            </a>
            <CartCount token={ctx.token} label={L(ctx, "ui.cart")} />
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1}>{children}</main>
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
      <MotionController />
      <FxController />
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
  const gallery = str(st.gallery) || "stacked";
  const labels = { priceOnRequest: L(ctx, "ui.priceOnRequest"), addToCart: L(ctx, "ui.addToCart"), sizeGuide: L(ctx, "ui.sizeGuide"), quantity: L(ctx, "ui.quantity"), added: tr(ctx, "Aggiunto al carrello", "Added to cart") };
  const hasSizeGuide = st.show_size_guide && ctx.spec.pages.some((x) => x.handle === "size-guide") && p.options.some((o) => o.name === L(ctx, "ui.size"));
  const typeCol = p.productType ? ctx.spec.collections.find((c) => c.kind === "category" && c.title === p.productType) : undefined;
  return (
    <div className="fs-has-atc">
      <section className="fs-section" data-section="main-product">
        <div className={`fs-container fs-product fs-product--${gallery}`}>
          <div className={`fs-gallery fs-gallery--${gallery}`}>
            {p.images.map((im, i) => <figure className="fs-gallery__item" key={im.id}><img src={im.url} alt={im.alt} loading={i ? "lazy" : "eager"} fetchPriority={i ? undefined : "high"} /></figure>)}
          </div>
          <div className="fs-product__info">
            <nav className="fs-crumbs" aria-label="Breadcrumb"><a href={ctx.base}>Home</a><span aria-hidden="true">/</span>{typeCol ? <a href={link(ctx, `/collections/${typeCol.handle}`)}>{typeCol.title}</a> : <a href={link(ctx, "/collections/all")}>{L(ctx, "nav.shop")}</a>}</nav>
            {p.vendor ? <p className="fs-eyebrow" style={{ margin: 0 }}>{p.vendor}</p> : null}
            <h1 className="fs-h2" data-testid="pdp-title">{p.title}</h1>
            {p.isDemo ? <p className="fs-notice">{L(ctx, "ui.demoProduct")}: {p.description}</p> : null}
            <ProductForm token={ctx.token} handle={p.handle} title={p.title} image={p.images[0]?.url ?? ""} options={p.options} variants={p.variants.map((v) => ({ id: v.id, title: v.title, options: v.options, price: v.price?.amount ?? null, compareAt: v.compareAtPrice?.amount ?? null }))} currency={p.variants[0].price?.currency ?? ctx.spec.currency} locale={ctx.spec.locale} labels={labels} sizeGuideHref={hasSizeGuide ? link(ctx, "/pages/size-guide") : undefined} />
            {st.show_quote ? <a className="fs-btn fs-btn--ghost" href={link(ctx, "/pages/about")}>{L(ctx, "ui.requestQuote")}</a> : null}
            <div className="fs-accordion">
              {!p.isDemo && p.description ? <details open><summary>{L(ctx, "nav.about") === "Chi siamo" ? "Descrizione" : "Description"}</summary><p>{p.description}</p></details> : null}
              {st.show_ingredients ? <details><summary>{L(ctx, "ui.ingredients")}</summary><p className="fs-muted">{p.metafields["custom.ingredients"] ?? "—"}</p></details> : null}
              {st.show_dimensions ? <details><summary>{L(ctx, "ui.dimensions")}</summary><p className="fs-muted">{p.metafields["custom.dimensions"] ?? "—"}</p></details> : null}
            </div>
          </div>
        </div>
      </section>
      {page.sections.filter((s) => s.type !== "main-product").map((s) => <SectionView key={s.id} ctx={ctx} s={s} product={p} />)}
    </div>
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
