"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useMemo, useState } from "react";

type Line = { key: string; handle: string; title: string; variant: string; price: number | null; currency: string; image: string; qty: number };

function cartKey(token: string) {
  return `fs-cart-${token}`;
}
function readCart(token: string): Line[] {
  try {
    return JSON.parse(localStorage.getItem(cartKey(token)) || "[]");
  } catch {
    return [];
  }
}
function writeCart(token: string, lines: Line[]) {
  localStorage.setItem(cartKey(token), JSON.stringify(lines));
  window.dispatchEvent(new Event("fs-cart"));
}
function money(n: number | null, cur: string, locale: string) {
  if (n == null) return "—";
  return new Intl.NumberFormat(locale, { style: "currency", currency: cur }).format(n);
}

export function CartCount({ token, label }: { token: string; label: string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const up = () => setN(readCart(token).reduce((a, l) => a + l.qty, 0));
    up();
    window.addEventListener("fs-cart", up);
    return () => window.removeEventListener("fs-cart", up);
  }, [token]);
  return (
    <a className="fs-icon-btn" href={`/p/${token}/cart`} aria-label={`${label} (${n})`} data-testid="cart-link">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M6 7h12l-1 13H7L6 7Z" /><path d="M9 7a3 3 0 0 1 6 0" /></svg>
      <span className="fs-icon-label">{label}</span> <span data-testid="cart-count">{n}</span>
    </a>
  );
}

export function MobileNav({ items, menuLabel }: { items: { title: string; href: string }[]; menuLabel: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="fs-icon-btn fs-burger" aria-expanded={open} aria-controls="fs-mobile-nav" onClick={() => setOpen(!open)} data-testid="burger">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18" /></svg>
        <span className="fs-sr-only">{menuLabel}</span>
      </button>
      <nav id="fs-mobile-nav" className="fs-mobile-nav" data-open={open} style={{ gridColumn: "1 / -1" }} aria-label={menuLabel}>
        {items.map((i) => (
          <a key={i.href + i.title} href={i.href}>{i.title}</a>
        ))}
      </nav>
    </>
  );
}

export interface PdpVariant { id: string; title: string; options: Record<string, string>; price: number | null; compareAt: number | null }

export function ProductForm(props: { token: string; handle: string; title: string; image: string; options: { name: string; values: string[] }[]; variants: PdpVariant[]; currency: string; locale: string; labels: Record<string, string>; sizeGuideHref?: string }) {
  const { options, variants } = props;
  const [sel, setSel] = useState<Record<string, string>>(() => Object.fromEntries(options.map((o) => [o.name, o.values[0]])));
  const [added, setAdded] = useState(false);
  const variant = useMemo(() => variants.find((v) => options.every((o) => v.options[o.name] === sel[o.name])) ?? variants[0], [variants, options, sel]);
  const add = () => {
    const lines = readCart(props.token);
    const key = `${props.handle}:${variant.id}`;
    const ex = lines.find((l) => l.key === key);
    if (ex) ex.qty++;
    else lines.push({ key, handle: props.handle, title: props.title, variant: variant.title, price: variant.price, currency: props.currency, image: props.image, qty: 1 });
    writeCart(props.token, lines);
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  };
  return (
    <div className="fs-product__form" style={{ display: "grid", gap: 18 }}>
      <div className="fs-price" data-testid="pdp-price">
        {variant.price == null ? <span className="fs-muted">{props.labels.priceOnRequest}</span> : <span className={variant.compareAt ? "fs-price--sale" : ""}>{money(variant.price, props.currency, props.locale)}</span>}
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
      {props.sizeGuideHref ? <a className="fs-link" href={props.sizeGuideHref}>{props.labels.sizeGuide}</a> : null}
      <button type="button" className="fs-btn fs-btn--block" onClick={add} data-testid="add-to-cart">{added ? "✓" : props.labels.addToCart}</button>
    </div>
  );
}

export function CartView({ token, locale, labels }: { token: string; locale: string; labels: Record<string, string> }) {
  const [lines, setLines] = useState<Line[] | null>(null);
  useEffect(() => setLines(readCart(token)), [token]);
  if (lines === null) return null;
  const update = (key: string, d: number) => {
    const next = lines.map((l) => (l.key === key ? { ...l, qty: l.qty + d } : l)).filter((l) => l.qty > 0);
    setLines(next);
    writeCart(token, next);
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
            <div className="fs-qty" aria-label={labels.quantity}>
              <button onClick={() => update(l.key, -1)} aria-label="-">−</button>
              <span>{l.qty}</span>
              <button onClick={() => update(l.key, 1)} aria-label="+">+</button>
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
