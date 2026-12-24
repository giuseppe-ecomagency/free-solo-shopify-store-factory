"use client";
/* eslint-disable @next/next/no-img-element */
import { FX_JS } from "@/lib/components/fx";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

type Line = { key: string; handle: string; title: string; variant: string; price: number | null; currency: string; image: string; qty: number };

function cartKey(token: string) {
  return `fs-cart-${token}`;
}
function parseCart(raw: string | null): Line[] {
  try {
    return JSON.parse(raw || "[]");
  } catch {
    return [];
  }
}
function readCart(token: string): Line[] {
  return parseCart(localStorage.getItem(cartKey(token)));
}
function writeCart(token: string, lines: Line[]) {
  localStorage.setItem(cartKey(token), JSON.stringify(lines));
  window.dispatchEvent(new Event("fs-cart"));
}
function subscribeCart(cb: () => void) {
  window.addEventListener("fs-cart", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("fs-cart", cb);
    window.removeEventListener("storage", cb);
  };
}
/** raw localStorage string: a stable primitive snapshot for useSyncExternalStore (null on the server) */
function useCartRaw(token: string): string | null {
  return useSyncExternalStore(subscribeCart, () => localStorage.getItem(cartKey(token)) ?? "[]", () => null);
}
function money(n: number | null, cur: string, locale: string) {
  if (n == null) return "—";
  return new Intl.NumberFormat(locale, { style: "currency", currency: cur }).format(n);
}

export function CartCount({ token, label }: { token: string; label: string }) {
  const raw = useCartRaw(token);
  const n = raw == null ? 0 : parseCart(raw).reduce((a, l) => a + l.qty, 0);
  // remount the badge when the count changes: replays the CSS "bump" micro-interaction
  return (
    <a className="fs-icon-btn" href={`/p/${token}/cart`} aria-label={`${label} (${n})`} data-testid="cart-link">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M6 7h12l-1 13H7L6 7Z" /><path d="M9 7a3 3 0 0 1 6 0" /></svg>
      <span className="fs-icon-label">{label}</span> <span key={n} className="fs-cart-badge" data-bump={n > 0} data-testid="cart-count">{n}</span>
    </a>
  );
}

export interface DrawerItem { title: string; href: string; children?: { title: string; href: string }[] }

/** Full-screen navigation drawer (mobile, and desktop for the "minimal" navigation style). */
export function MobileNav({ items, menuLabel, closeLabel, brand, note }: { items: DrawerItem[]; menuLabel: string; closeLabel: string; brand: string; note?: string }) {
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const burgerRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setOpen(false);
    burgerRef.current?.focus();
  }, []);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return (
    <>
      <button ref={burgerRef} type="button" className="fs-icon-btn fs-burger" aria-expanded={open} aria-controls="fs-mobile-nav" onClick={() => setOpen(true)} data-testid="burger">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M3 7h18M3 12h18M3 17h12" /></svg>
        <span className="fs-burger__label" aria-hidden="true">{menuLabel}</span>
        <span className="fs-sr-only">{menuLabel}</span>
      </button>
      <div id="fs-mobile-nav" className="fs-drawer" role="dialog" aria-modal="true" aria-label={menuLabel} hidden={!open} data-open={open}>
        <div className="fs-container fs-drawer__top">
          <span className="fs-logo" style={{ textAlign: "left", margin: 0 }}>{brand}</span>
          <button ref={closeRef} type="button" className="fs-icon-btn" onClick={close} aria-label={closeLabel}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <nav className="fs-container fs-drawer__nav" aria-label={menuLabel}>
          {items.map((i) => (
            <div className="fs-drawer__group" key={i.href + i.title}>
              <a href={i.href} onClick={() => setOpen(false)}>{i.title}<span aria-hidden="true">→</span></a>
              {i.children?.length ? <div className="fs-drawer__sub">{i.children.map((c) => <a key={c.href} href={c.href} onClick={() => setOpen(false)}>{c.title}</a>)}</div> : null}
            </div>
          ))}
        </nav>
        {note ? <p className="fs-container fs-drawer__foot">{note}</p> : null}
      </div>
    </>
  );
}

/**
 * Scroll reveal (progressive enhancement). Content is visible by default; only once this runs are
 * below-the-fold elements hidden (html.fs-motion) and revealed by an IntersectionObserver.
 * Off under prefers-reduced-motion or without IntersectionObserver. CSS transforms/opacity only.
 */
export function MotionController() {
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-motion] [data-reveal]"));
    if (!els.length) return;
    const vh = window.innerHeight;
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.top < vh && r.bottom > 0) el.classList.add("is-in"); // already visible: never hide it
    }
    document.documentElement.classList.add("fs-motion");
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) {
          e.target.classList.add("is-in");
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.06 },
    );
    for (const el of els) if (!el.classList.contains("is-in")) io.observe(el);
    return () => io.disconnect();
  }, []);
  return null;
}

/** light + depth effects: runs the same script the Shopify theme ships (see lib/components/fx.ts) */
export function FxController() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".fs-root");
    // eslint-disable-next-line @typescript-eslint/no-implied-eval -- trusted constant shared with the theme
    new Function("root", FX_JS)(root);
  }, []);
  return null;
}

export interface PdpVariant { id: string; title: string; options: Record<string, string>; price: number | null; compareAt: number | null }

export function ProductForm(props: { token: string; handle: string; title: string; image: string; options: { name: string; values: string[] }[]; variants: PdpVariant[]; currency: string; locale: string; labels: Record<string, string>; sizeGuideHref?: string }) {
  const { options, variants, labels } = props;
  const [sel, setSel] = useState<Record<string, string>>(() => Object.fromEntries(options.map((o) => [o.name, o.values[0]])));
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const [barVisible, setBarVisible] = useState(false);
  const mainBtn = useRef<HTMLButtonElement>(null);
  const variant = useMemo(() => variants.find((v) => options.every((o) => v.options[o.name] === sel[o.name])) ?? variants[0], [variants, options, sel]);
  useEffect(() => {
    const el = mainBtn.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    // sticky add-to-cart bar (mobile) appears once the main button has scrolled out of view
    const io = new IntersectionObserver(([e]) => setBarVisible(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const add = () => {
    const lines = readCart(props.token);
    const key = `${props.handle}:${variant.id}`;
    const ex = lines.find((l) => l.key === key);
    if (ex) ex.qty += qty;
    else lines.push({ key, handle: props.handle, title: props.title, variant: variant.title, price: variant.price, currency: props.currency, image: props.image, qty });
    writeCart(props.token, lines);
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  };
  const priceEl = variant.price == null ? <span className="fs-muted">{labels.priceOnRequest}</span> : <span className={variant.compareAt ? "fs-price--sale" : ""}>{money(variant.price, props.currency, props.locale)}</span>;
  return (
    <div className="fs-product__form" style={{ display: "grid", gap: 18 }}>
      <div className="fs-price" data-testid="pdp-price" style={{ fontSize: "1.1em" }}>
        {priceEl}
        {variant.compareAt ? <s>{money(variant.compareAt, props.currency, props.locale)}</s> : null}
      </div>
      {options.map((o) => (
        <fieldset key={o.name} className="fs-option" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ fontWeight: 600, marginBottom: 8 }}>{o.name}: <span className="fs-muted">{sel[o.name]}</span></legend>
          <div className="fs-option__values">
            {o.values.map((v) => (
              <button type="button" key={v} className="fs-swatch" aria-pressed={sel[o.name] === v} onClick={() => setSel({ ...sel, [o.name]: v })}>{v}</button>
            ))}
          </div>
        </fieldset>
      ))}
      {props.sizeGuideHref ? <a className="fs-link" href={props.sizeGuideHref}>{labels.sizeGuide}</a> : null}
      <div className="fs-buy">
        <div className="fs-qty" role="group" aria-label={labels.quantity}>
          <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="-" disabled={qty <= 1}>−</button>
          <output key={qty} aria-live="polite" data-bump={qty > 1}>{qty}</output>
          <button type="button" onClick={() => setQty((q) => Math.min(99, q + 1))} aria-label="+">+</button>
        </div>
        <button ref={mainBtn} type="button" className="fs-btn fs-btn--block" onClick={add} data-testid="add-to-cart" data-state={added ? "added" : undefined}>{added ? `✓ ${labels.added ?? ""}`.trim() : labels.addToCart}</button>
      </div>
      <p className="fs-sr-only" role="status">{added ? labels.added : ""}</p>
      {/* visual duplicate for thumbs on mobile: hidden from assistive tech, the main button stays the accessible control */}
      <div className="fs-atc-bar" data-visible={barVisible} aria-hidden="true">
        {props.image ? <img src={props.image} alt="" /> : <span />}
        <div style={{ minWidth: 0 }}><div className="fs-atc-bar__title">{props.title}</div><div className="fs-price">{priceEl}</div></div>
        <button type="button" className="fs-btn" tabIndex={-1} onClick={add} data-state={added ? "added" : undefined}>{added ? "✓" : labels.addToCart}</button>
      </div>
    </div>
  );
}

export function CartView({ token, locale, labels }: { token: string; locale: string; labels: Record<string, string> }) {
  const raw = useCartRaw(token);
  const lines = useMemo(() => (raw == null ? null : parseCart(raw)), [raw]);
  if (lines === null) return null;
  const update = (key: string, d: number) => {
    writeCart(token, lines.map((l) => (l.key === key ? { ...l, qty: l.qty + d } : l)).filter((l) => l.qty > 0));
  };
  if (!lines.length) return <p data-testid="cart-empty">{labels.emptyCart} — <a href={`/p/${token}`}>{labels.continueShopping}</a></p>;
  const cur = lines[0].currency;
  const priced = lines.every((l) => l.price != null);
  const subtotal = lines.reduce((a, l) => a + (l.price ?? 0) * l.qty, 0);
  return (
    <div className="fs-cart">
      <div>
        {lines.map((l) => (
          <div className="fs-cart-line" key={l.key} data-testid="cart-line">
            <img src={l.image} alt="" />
            <div>
              <a href={`/p/${token}/products/${l.handle}`}>{l.title}</a>
              <div className="fs-muted" style={{ fontSize: ".88em" }}>{l.variant}</div>
              <div className="fs-price">{l.price == null ? labels.priceOnRequest : money(l.price * l.qty, l.currency, locale)}</div>
            </div>
            <div className="fs-qty" role="group" aria-label={labels.quantity}>
              <button type="button" onClick={() => update(l.key, -1)} aria-label="-">−</button>
              <output key={l.qty} aria-live="polite" data-bump="true">{l.qty}</output>
              <button type="button" onClick={() => update(l.key, 1)} aria-label="+">+</button>
            </div>
          </div>
        ))}
      </div>
      <aside className="fs-cart-summary">
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span>{labels.subtotal}</span>
          <strong data-testid="cart-subtotal">{priced ? money(subtotal, cur, locale) : "—"}</strong>
        </div>
        <button className="fs-btn fs-btn--block" disabled aria-disabled="true" title={labels.checkoutDisabled}>{labels.checkout}</button>
        <p className="fs-notice" role="note">{labels.checkoutDisabled}</p>
      </aside>
    </div>
  );
}

export function CollectionFilters({ facets, labels }: { facets: { name: string; values: string[] }[]; labels: Record<string, string> }) {
  // Progressive enhancement: filters products client-side by data-attributes.
  const [active, setActive] = useState<Record<string, string[]>>({});
  const [sort, setSort] = useState("featured");
  useEffect(() => {
    const cards = Array.from(document.querySelectorAll<HTMLElement>("[data-fs-product]"));
    let shown = 0;
    for (const c of cards) {
      const data = JSON.parse(c.dataset.fsFacets || "{}") as Record<string, string[]>;
      const ok = Object.entries(active).every(([k, vals]) => !vals.length || vals.some((v) => data[k]?.includes(v)));
      c.style.display = ok ? "" : "none";
      if (ok) shown++;
    }
    const grid = cards[0]?.parentElement;
    if (grid) {
      const sorted = [...cards].sort((a, b) => {
        const pa = Number(a.dataset.fsPrice ?? 1e12), pb = Number(b.dataset.fsPrice ?? 1e12);
        if (sort === "price-asc") return pa - pb;
        if (sort === "price-desc") return (pb === 1e12 ? -1 : pb) - (pa === 1e12 ? -1 : pa);
        if (sort === "title") return (a.dataset.fsTitle || "").localeCompare(b.dataset.fsTitle || "");
        return Number(a.dataset.fsIndex) - Number(b.dataset.fsIndex);
      });
      sorted.forEach((c) => grid.appendChild(c));
    }
    const counter = document.querySelector("[data-fs-count]");
    if (counter) counter.textContent = String(shown);
  }, [active, sort]);
  return (
    <aside className="fs-filters" aria-label={labels.filters}>
      <label style={{ display: "grid", gap: 6 }}>
        <span style={{ fontWeight: 600 }}>{labels.sort}</span>
        <select className="fs-select" value={sort} onChange={(e) => setSort(e.target.value)} data-testid="sort">
          <option value="featured">—</option>
          <option value="price-asc">€ ↑</option>
          <option value="price-desc">€ ↓</option>
          <option value="title">A–Z</option>
        </select>
      </label>
      {facets.filter((f) => f.values.length > 1).map((f) => (
        <fieldset key={f.name}>
          <legend>{f.name}</legend>
          {f.values.slice(0, 14).map((v) => (
            <label key={v}>
              <input type="checkbox" checked={active[f.name]?.includes(v) ?? false} onChange={(e) => setActive({ ...active, [f.name]: e.target.checked ? [...(active[f.name] ?? []), v] : (active[f.name] ?? []).filter((x) => x !== v) })} />
              {v}
            </label>
          ))}
        </fieldset>
      ))}
    </aside>
  );
}
