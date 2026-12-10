/**
 * Shared stylesheet of the component library. Used verbatim by the Preview Engine (inlined) and by
 * the Shopify theme (assets/base.css). Tokens are CSS custom properties: preview sets them from the
 * StoreSpec, the theme sets them from settings_data (font_picker / color settings) in theme.liquid.
 */
import type { DesignTokens } from "../schema/store";

export function tokenVars(t: DesignTokens): Record<string, string> {
  return {
    "--fs-bg": t.colors.background,
    "--fs-surface": t.colors.surface,
    "--fs-text": t.colors.text,
    "--fs-muted": t.colors.mutedText,
    "--fs-primary": t.colors.primary,
    "--fs-on-primary": t.colors.onPrimary,
    "--fs-accent": t.colors.accent,
    "--fs-border": t.colors.border,
    "--fs-sale": t.colors.sale,
    "--fs-font-heading": `"${t.typography.heading.family}", Georgia, serif`,
    "--fs-font-body": `"${t.typography.body.family}", system-ui, sans-serif`,
    "--fs-heading-weight": String(t.typography.heading.weight),
    "--fs-heading-transform": t.typography.heading.transform,
    "--fs-heading-tracking": `${t.typography.heading.tracking}em`,
    "--fs-scale": String(t.typography.scale),
    "--fs-base": `${t.typography.baseSize}px`,
    "--fs-radius": `${t.radius}px`,
    "--fs-space": String(t.spacing),
    "--fs-ratio": t.imageRatio === "portrait" ? "3 / 4" : t.imageRatio === "landscape" ? "4 / 3" : "1 / 1",
  };
}

export const BUTTON_CSS: Record<DesignTokens["buttonStyle"], string> = {
  solid: ".fs-btn{background:var(--fs-primary);color:var(--fs-on-primary);border:1px solid var(--fs-primary)}.fs-btn:hover{filter:brightness(1.08)}",
  outline: ".fs-btn{background:transparent;color:var(--fs-text);border:1px solid var(--fs-text)}.fs-btn:hover{background:var(--fs-text);color:var(--fs-bg)}",
  underline: ".fs-btn{background:transparent;color:var(--fs-text);border:0;border-bottom:2px solid var(--fs-primary);border-radius:0;padding-inline:0}",
};

export const BASE_CSS = `
.fs-proposed{opacity:.7;font-size:.85em;font-style:italic}.fs-usp__note{text-align:center;margin:6px 0 0}
*,*::before,*::after{box-sizing:border-box}
.fs-root{background:var(--fs-bg);color:var(--fs-text);font-family:var(--fs-font-body);font-size:var(--fs-base);line-height:1.6;margin:0;-webkit-font-smoothing:antialiased;min-height:100vh;overflow-x:hidden}
.fs-root img{max-width:100%;display:block}
:where(.fs-root) a{color:inherit}
.fs-container{width:100%;max-width:1320px;margin-inline:auto;padding-inline:clamp(16px,4vw,48px)}
.fs-section{padding-block:calc(clamp(40px,6vw,88px) * var(--fs-space))}
.fs-h1,.fs-h2,.fs-h3{font-family:var(--fs-font-heading);font-weight:var(--fs-heading-weight);text-transform:var(--fs-heading-transform);letter-spacing:var(--fs-heading-tracking);line-height:1.1;margin:0 0 .5em;overflow-wrap:anywhere}
.fs-h1{font-size:clamp(calc(var(--fs-base) * var(--fs-scale) * var(--fs-scale) * 1.2),6vw,calc(var(--fs-base) * var(--fs-scale) * var(--fs-scale) * var(--fs-scale) * var(--fs-scale)))}
.fs-h2{font-size:clamp(calc(var(--fs-base) * var(--fs-scale) * 1.15),3.4vw,calc(var(--fs-base) * var(--fs-scale) * var(--fs-scale) * var(--fs-scale)))}
.fs-h3{font-size:calc(var(--fs-base) * var(--fs-scale))}
.fs-eyebrow{font-size:.78em;letter-spacing:.14em;text-transform:uppercase;color:var(--fs-muted);margin:0 0 1em}
.fs-muted{color:var(--fs-muted)}
.fs-btn{display:inline-flex;align-items:center;justify-content:center;gap:.5em;min-height:48px;padding:.8em 1.8em;border-radius:var(--fs-radius);font:inherit;font-weight:600;letter-spacing:.04em;text-decoration:none;cursor:pointer;transition:all .2s ease}
.fs-btn[disabled]{opacity:.5;cursor:not-allowed}
.fs-btn--block{width:100%}
.fs-demo-banner{background:#111;color:#fff;font:13px/1.4 system-ui,sans-serif;padding:8px 16px;text-align:center}
.fs-demo-banner strong{color:#ffd166}
.fs-announcement{background:var(--fs-primary);color:var(--fs-on-primary);text-align:center;font-size:.82em;letter-spacing:.06em;padding:.6em 1em}
.fs-header{position:sticky;top:0;z-index:20;background:var(--fs-bg);border-bottom:1px solid var(--fs-border)}
.fs-header__inner{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:16px;min-height:72px}
.fs-logo{font-family:var(--fs-font-heading);font-weight:var(--fs-heading-weight);text-transform:var(--fs-heading-transform);font-size:1.5em;text-decoration:none;letter-spacing:var(--fs-heading-tracking);text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:46vw}
.fs-logo img{max-height:44px;width:auto;margin-inline:auto}
.fs-nav{display:flex;gap:22px;flex-wrap:wrap}
.fs-nav a{text-decoration:none;font-size:.92em;letter-spacing:.03em;padding:6px 0;border-bottom:1px solid transparent}
.fs-nav a:hover{border-color:currentColor}
.fs-nav__item{position:relative}
.fs-nav__sub{display:none;position:absolute;top:100%;left:-12px;background:var(--fs-bg);border:1px solid var(--fs-border);padding:10px 14px;min-width:200px;z-index:30}
.fs-nav__item:hover .fs-nav__sub,.fs-nav__item:focus-within .fs-nav__sub{display:grid;gap:6px}
.fs-header__icons{display:flex;justify-content:flex-end;gap:14px;align-items:center}
.fs-icon-btn{background:none;border:0;color:inherit;cursor:pointer;display:inline-flex;align-items:center;gap:6px;font:inherit;min-width:44px;min-height:44px;justify-content:center;text-decoration:none}
.fs-burger{display:none}
.fs-mobile-nav{display:none}
.fs-hero{position:relative;overflow:hidden}
.fs-hero__media{position:relative;width:100%;height:100%}
.fs-hero__media img{width:100%;height:100%;object-fit:cover}
.fs-hero--full-bleed{min-height:min(88vh,820px);display:grid;color:#fff}
.fs-hero--full-bleed .fs-hero__media{position:absolute;inset:0}
.fs-hero--full-bleed .fs-hero__overlay{position:absolute;inset:0;background:#000}
.fs-hero--full-bleed .fs-hero__content{position:relative;align-self:end;padding-block:clamp(40px,8vw,120px);max-width:780px}
.fs-hero--full-bleed .fs-btn{background:#fff;color:#111;border-color:#fff}
.fs-hero--split .fs-hero__grid,.fs-hero--framed .fs-hero__grid{display:grid;grid-template-columns:1fr 1fr;gap:clamp(24px,5vw,80px);align-items:center;padding-block:calc(clamp(32px,5vw,72px) * var(--fs-space))}
.fs-hero--split .fs-hero__media{aspect-ratio:var(--fs-ratio);border-radius:var(--fs-radius);overflow:hidden}
.fs-hero--framed{background:var(--fs-surface)}
.fs-hero--framed .fs-hero__media{aspect-ratio:var(--fs-ratio);border-radius:calc(var(--fs-radius) * 2);overflow:hidden}
.fs-hero--editorial .fs-hero__content{text-align:center;max-width:860px;margin-inline:auto;padding-block:calc(clamp(48px,8vw,120px) * var(--fs-space)) clamp(28px,4vw,56px)}
.fs-hero--editorial .fs-hero__media{aspect-ratio:21 / 9;overflow:hidden}
.fs-hero__sub{font-size:1.12em;max-width:56ch;margin:0 0 1.8em}
.fs-hero--editorial .fs-hero__sub{margin-inline:auto}
.fs-section-head{display:flex;justify-content:space-between;align-items:end;gap:16px;margin-bottom:clamp(20px,3vw,36px)}
.fs-link{font-size:.9em;letter-spacing:.06em;text-transform:uppercase;text-underline-offset:4px}
.fs-grid{display:grid;grid-template-columns:repeat(var(--cols,4),minmax(0,1fr));gap:clamp(12px,2vw,28px)}
.fs-card{text-decoration:none;display:block;position:relative}
.fs-card__media{aspect-ratio:var(--fs-ratio);background:var(--fs-surface);border-radius:var(--fs-radius);overflow:hidden;margin-bottom:12px;position:relative}
.fs-card__media img{width:100%;height:100%;object-fit:cover;transition:transform .5s ease}
.fs-card:hover .fs-card__media img{transform:scale(1.04)}
.fs-card__title{font-size:.95em;margin:0 0 4px;line-height:1.35}
.fs-badge{position:absolute;top:10px;left:10px;background:var(--fs-bg);color:var(--fs-text);font-size:.68em;letter-spacing:.08em;text-transform:uppercase;padding:4px 8px;border-radius:var(--fs-radius);z-index:2}
.fs-price{font-size:.92em}
.fs-price s{color:var(--fs-muted);margin-left:6px}
.fs-price--sale{color:var(--fs-sale)}
.fs-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:clamp(12px,2vw,24px)}
.fs-tile{position:relative;display:block;aspect-ratio:4 / 5;overflow:hidden;border-radius:var(--fs-radius);text-decoration:none;color:#fff}
.fs-tile img{width:100%;height:100%;object-fit:cover}
.fs-tile__label{position:absolute;inset:auto 0 0 0;padding:18px;background:linear-gradient(transparent,rgba(0,0,0,.62));font-family:var(--fs-font-heading);font-size:1.3em;text-transform:var(--fs-heading-transform)}
.fs-iwt{display:grid;grid-template-columns:1fr 1fr;gap:clamp(24px,6vw,96px);align-items:center}
.fs-iwt--right .fs-iwt__media{order:2}
.fs-iwt__media{aspect-ratio:var(--fs-ratio);overflow:hidden;border-radius:var(--fs-radius)}
.fs-iwt__media img{width:100%;height:100%;object-fit:cover}
.fs-story{background:var(--fs-surface)}
.fs-story__grid{display:grid;grid-template-columns:5fr 7fr;gap:clamp(24px,6vw,96px);align-items:center}
.fs-story__media{aspect-ratio:4 / 5;overflow:hidden}
.fs-story__media img{width:100%;height:100%;object-fit:cover}
.fs-story__text{font-size:1.1em;max-width:60ch}
.fs-looks{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:clamp(12px,2vw,24px)}
.fs-look{display:grid;gap:10px}
.fs-look__media{aspect-ratio:3 / 4;overflow:hidden;border-radius:var(--fs-radius)}
.fs-look__media img{width:100%;height:100%;object-fit:cover}
.fs-look__items{display:flex;flex-wrap:wrap;gap:6px}
.fs-chip{font-size:.78em;border:1px solid var(--fs-border);border-radius:999px;padding:4px 10px;text-decoration:none}
.fs-stl{display:grid;grid-template-columns:1.2fr 1fr;gap:clamp(24px,4vw,64px);align-items:start}
.fs-stl__media{aspect-ratio:4 / 5;overflow:hidden;border-radius:var(--fs-radius)}
.fs-stl__media img{width:100%;height:100%;object-fit:cover}
.fs-stl__list{display:grid;gap:16px}
.fs-stl__row{display:grid;grid-template-columns:88px 1fr;gap:14px;align-items:center;text-decoration:none}
.fs-stl__row img{aspect-ratio:var(--fs-ratio);object-fit:cover;border-radius:var(--fs-radius)}
.fs-usp{border-block:1px solid var(--fs-border)}
.fs-usp__list{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:16px;padding-block:22px;text-align:center;font-size:.9em;letter-spacing:.03em;list-style:none;margin:0;padding-inline:0}
.fs-usp__list li::before{content:"✓";color:var(--fs-primary);margin-right:8px;font-weight:700}
.fs-quotes{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:24px}
.fs-quote{background:var(--fs-surface);padding:24px;border-radius:var(--fs-radius);margin:0}
.fs-quote cite{display:block;margin-top:12px;font-size:.85em;color:var(--fs-muted)}
.fs-newsletter{background:var(--fs-primary);color:var(--fs-on-primary);text-align:center}
.fs-newsletter form{display:flex;gap:8px;max-width:480px;margin:24px auto 0;flex-wrap:wrap;justify-content:center}
.fs-input{flex:1 1 220px;min-height:48px;padding:0 14px;border:1px solid var(--fs-border);border-radius:var(--fs-radius);background:var(--fs-bg);color:var(--fs-text);font:inherit}
.fs-newsletter .fs-btn{background:var(--fs-on-primary);color:var(--fs-primary);border-color:var(--fs-on-primary)}
.fs-faq details{border-bottom:1px solid var(--fs-border);padding:16px 0}
.fs-faq summary{cursor:pointer;font-weight:600;list-style:none;display:flex;justify-content:space-between}
.fs-faq summary::after{content:"+"}
.fs-faq details[open] summary::after{content:"–"}
.fs-table-wrap{overflow-x:auto}
.fs-table{border-collapse:collapse;width:100%;min-width:420px}
.fs-table th,.fs-table td{border:1px solid var(--fs-border);padding:10px 12px;text-align:left}
.fs-table th{background:var(--fs-surface)}
.fs-footer{background:var(--fs-surface);padding-block:56px 28px;margin-top:0;font-size:.92em}
.fs-footer__grid{display:grid;grid-template-columns:2fr 1fr 1fr;gap:32px}
.fs-footer ul{list-style:none;padding:0;margin:0;display:grid;gap:8px}
.fs-footer a{text-decoration:none}
.fs-footer__legal{border-top:1px solid var(--fs-border);margin-top:40px;padding-top:20px;color:var(--fs-muted);font-size:.85em}
.fs-collection{display:grid;grid-template-columns:240px 1fr;gap:clamp(20px,3vw,48px)}
.fs-filters{display:grid;gap:18px;align-content:start;font-size:.92em}
.fs-filters fieldset{border:0;border-bottom:1px solid var(--fs-border);padding:0 0 14px;margin:0}
.fs-filters legend{font-weight:600;margin-bottom:8px;text-transform:capitalize}
.fs-filters label{display:flex;gap:8px;align-items:center;padding:3px 0;cursor:pointer}
.fs-toolbar{display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;gap:12px;flex-wrap:wrap}
.fs-select{min-height:44px;padding:0 10px;border:1px solid var(--fs-border);border-radius:var(--fs-radius);background:var(--fs-bg);color:var(--fs-text);font:inherit}
.fs-product{display:grid;grid-template-columns:1.25fr 1fr;gap:clamp(24px,5vw,72px);align-items:start}
.fs-gallery{display:grid;gap:12px}
.fs-gallery--carousel{grid-auto-flow:column;grid-auto-columns:100%;overflow-x:auto;scroll-snap-type:x mandatory}
.fs-gallery--carousel>*{scroll-snap-align:start}
.fs-gallery__item{aspect-ratio:var(--fs-ratio);overflow:hidden;border-radius:var(--fs-radius);background:var(--fs-surface)}
.fs-gallery__item img{width:100%;height:100%;object-fit:cover}
.fs-product__info{position:sticky;top:96px;display:grid;gap:18px}
.fs-option{display:grid;gap:8px}
.fs-option__values{display:flex;flex-wrap:wrap;gap:8px}
.fs-swatch{min-width:48px;min-height:44px;padding:0 14px;border:1px solid var(--fs-border);border-radius:var(--fs-radius);background:var(--fs-bg);color:var(--fs-text);cursor:pointer;font:inherit}
.fs-swatch[aria-pressed="true"],.fs-swatch:has(input:checked){border-color:var(--fs-text);box-shadow:inset 0 0 0 1px var(--fs-text)}
.fs-swatch input{position:absolute;opacity:0;pointer-events:none}
.fs-notice{background:var(--fs-surface);border-left:3px solid var(--fs-primary);padding:10px 14px;font-size:.88em}
.fs-accordion details{border-top:1px solid var(--fs-border);padding:14px 0}
.fs-accordion summary{cursor:pointer;font-weight:600}
.fs-cart-line{display:grid;grid-template-columns:96px 1fr auto;gap:16px;align-items:center;border-bottom:1px solid var(--fs-border);padding:16px 0}
.fs-cart-line img{aspect-ratio:var(--fs-ratio);object-fit:cover;border-radius:var(--fs-radius)}
.fs-qty{display:inline-flex;border:1px solid var(--fs-border);border-radius:var(--fs-radius)}
.fs-qty button{background:none;border:0;min-width:40px;min-height:40px;cursor:pointer;color:inherit;font:inherit}
.fs-qty span{min-width:32px;display:grid;place-items:center}
.fs-cart-summary{background:var(--fs-surface);padding:24px;border-radius:var(--fs-radius);display:grid;gap:14px;align-self:start}
.fs-cart{display:grid;grid-template-columns:1.6fr 1fr;gap:40px}
.fs-search-form{display:flex;gap:8px;max-width:640px;margin-bottom:28px}
.fs-sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
:focus-visible{outline:2px solid var(--fs-primary);outline-offset:2px}
@media (max-width: 989px){
  .fs-nav--desktop{display:none}
  .fs-burger{display:inline-flex}
  .fs-header__inner{grid-template-columns:auto 1fr auto}
  .fs-logo{text-align:left}
  .fs-mobile-nav[data-open="true"]{display:grid;gap:4px;padding:12px clamp(16px,4vw,48px) 20px;border-top:1px solid var(--fs-border)}
  .fs-mobile-nav a{padding:10px 0;text-decoration:none;border-bottom:1px solid var(--fs-border)}
  .fs-grid{--cols:2 !important}
  .fs-hero--split .fs-hero__grid,.fs-hero--framed .fs-hero__grid,.fs-iwt,.fs-story__grid,.fs-stl,.fs-product,.fs-cart,.fs-collection{grid-template-columns:1fr}
  .fs-iwt--right .fs-iwt__media{order:0}
  .fs-filters{grid-template-columns:repeat(auto-fit,minmax(140px,1fr))}
  .fs-footer__grid{grid-template-columns:1fr}
  .fs-product__info{position:static}
  .fs-hero--editorial .fs-hero__media{aspect-ratio:4 / 3}
}
@media (max-width: 480px){
  .fs-cart-line{grid-template-columns:72px 1fr;}
  .fs-cart-line>:last-child{grid-column:2}
  .fs-header__icons .fs-icon-label{display:none}
}
@media (prefers-reduced-motion: reduce){*{transition:none !important;scroll-behavior:auto !important}}
`;

export function fullCss(t: DesignTokens) {
  const vars = Object.entries(tokenVars(t)).map(([k, v]) => `${k}:${v}`).join(";");
  return `.fs-root{${vars}}${BASE_CSS}${BUTTON_CSS[t.buttonStyle]}`;
}

export function googleFontsHref(t: DesignTokens) {
  const fam = (f: string, w: number[]) => `family=${encodeURIComponent(f).replace(/%20/g, "+")}:wght@${w.join(";")}`;
  const h = t.typography.heading, b = t.typography.body;
  const parts = h.family === b.family ? [fam(h.family, [400, 600, 700])] : [fam(h.family, [...new Set([400, h.weight, 700])].sort()), fam(b.family, [400, 600, 700])];
  return `https://fonts.googleapis.com/css2?${parts.join("&")}&display=swap`;
}
