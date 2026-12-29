import { FX_CSS } from "./fx";
/**
 * Shared stylesheet of the component library. Used verbatim by the Preview Engine (inlined) and by
 * the Shopify theme (assets/base.css). Tokens are CSS custom properties: preview sets them from the
 * StoreSpec, the theme sets them from settings_data (font_picker / color settings) in theme.liquid.
 */
import type { DesignTokens } from "../schema/store";
import { FONT_LIBRARY, fontStack, nearestWeight } from "../creative/archetypes";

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
    "--fs-font-heading": fontStack(t.typography.heading.family),
    "--fs-font-body": fontStack(t.typography.body.family),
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
  solid: ".fs-btn{background:var(--fs-primary);color:var(--fs-on-primary);border:1px solid var(--fs-primary)}.fs-btn:hover{filter:brightness(1.1)}",
  outline: ".fs-btn{background:transparent;color:var(--fs-text);border:1px solid var(--fs-text)}.fs-btn:hover{background:var(--fs-text);color:var(--fs-bg)}",
  underline: ".fs-btn{background:transparent;color:var(--fs-text);border:0;border-bottom:2px solid var(--fs-primary);border-radius:0;padding-inline:0}.fs-btn:hover{border-color:var(--fs-text)}",
};

export const BASE_CSS = `
.fs-proposed{opacity:.72;font-size:.85em;font-style:italic}.fs-usp__note{text-align:center;margin:6px 0 0}
*,*::before,*::after{box-sizing:border-box}
.fs-root{background:var(--fs-bg);color:var(--fs-text);font-family:var(--fs-font-body);font-size:var(--fs-base);line-height:1.6;margin:0;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;min-height:100vh;overflow-x:clip}
.fs-root img{max-width:100%;display:block}
:where(.fs-root) a{color:inherit}
.fs-container{width:100%;max-width:1360px;margin-inline:auto;padding-inline:clamp(18px,4vw,56px)}
.fs-section{padding-block:calc(clamp(52px,7vw,116px) * var(--fs-space))}
.fs-h1,.fs-h2,.fs-h3,.fs-display{font-family:var(--fs-font-heading);font-weight:var(--fs-heading-weight);text-transform:var(--fs-heading-transform);letter-spacing:var(--fs-heading-tracking);line-height:1.08;margin:0 0 .5em;overflow-wrap:break-word;hyphens:auto;text-wrap:balance}
.fs-h1{font-size:clamp(calc(var(--fs-base) * var(--fs-scale) * var(--fs-scale) * 1.25),5.6vw,calc(var(--fs-base) * var(--fs-scale) * var(--fs-scale) * var(--fs-scale) * var(--fs-scale)))}
.fs-display{font-size:clamp(2.6rem,8.2vw,8.4rem);line-height:.95;letter-spacing:calc(var(--fs-heading-tracking) - .02em)}
.fs-h2{font-size:clamp(calc(var(--fs-base) * var(--fs-scale) * 1.2),3.3vw,calc(var(--fs-base) * var(--fs-scale) * var(--fs-scale) * var(--fs-scale)))}
.fs-h3{font-size:calc(var(--fs-base) * var(--fs-scale));line-height:1.2}
.fs-eyebrow{font-size:.74em;font-weight:600;letter-spacing:.18em;text-transform:uppercase;color:var(--fs-muted);margin:0 0 1.1em}
.fs-muted{color:var(--fs-muted)}
.fs-btn{display:inline-flex;align-items:center;justify-content:center;gap:.6em;min-height:48px;padding:.85em 1.9em;border-radius:var(--fs-radius);font:inherit;font-size:.92em;font-weight:600;letter-spacing:.06em;text-decoration:none;cursor:pointer;transition:background-color .25s ease,color .25s ease,border-color .25s ease,filter .25s ease,transform .15s ease}
.fs-btn:active{transform:scale(.98)}
.fs-btn svg{transition:transform .25s ease}.fs-btn:hover svg{transform:translateX(3px)}
.fs-btn[disabled]{opacity:.5;cursor:not-allowed}
.fs-btn--block{width:100%}
.fs-btn--ghost{background:transparent !important;color:inherit !important;border:1px solid currentColor !important;filter:none !important}
.fs-link{font-size:.82em;font-weight:600;letter-spacing:.12em;text-transform:uppercase;text-decoration:none;background:linear-gradient(currentColor,currentColor) 0 100%/100% 1px no-repeat;padding-bottom:3px;transition:background-size .3s ease;display:inline-flex;align-items:center;gap:.5em;min-height:44px}
.fs-link:hover{background-size:0 1px;background-position:100% 100%}
.fs-demo-banner{background:#111;color:#fff;font:13px/1.4 system-ui,sans-serif;padding:8px 16px;text-align:center}
.fs-demo-banner strong{color:#ffd166}
.fs-announcement{background:var(--fs-primary);color:var(--fs-on-primary);text-align:center;font-size:.78em;letter-spacing:.1em;text-transform:uppercase;padding:.7em 1em}
/* header + navigation */
.fs-header{position:sticky;top:0;z-index:40;background:var(--fs-bg);border-bottom:1px solid var(--fs-border)}
.fs-header__inner{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:16px;min-height:68px}
.fs-logo{font-family:var(--fs-font-heading);font-weight:var(--fs-heading-weight);text-transform:var(--fs-heading-transform);font-size:1.55em;line-height:1.1;text-decoration:none;letter-spacing:var(--fs-heading-tracking);text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:46vw;padding-block:6px;min-height:44px;display:flex;align-items:center;justify-content:center}
.fs-logo img{max-height:44px;width:auto;margin-inline:auto}
.fs-nav{display:flex;gap:26px;flex-wrap:wrap;align-self:stretch}
.fs-nav__item{position:relative;display:flex;align-items:center}
.fs-nav a{text-decoration:none;font-size:.86em;font-weight:500;letter-spacing:.06em;display:inline-flex;align-items:center;min-height:44px;padding:0;background:linear-gradient(currentColor,currentColor) 0 calc(100% - 10px)/0 1px no-repeat;transition:background-size .3s ease}
.fs-nav a:hover,.fs-nav a:focus-visible{background-size:100% 1px}
.fs-nav__sub{display:none;position:absolute;top:100%;left:-16px;background:var(--fs-bg);border:1px solid var(--fs-border);padding:12px 16px;min-width:220px;z-index:30;box-shadow:0 18px 40px rgba(0,0,0,.08)}
.fs-nav__item:hover>.fs-nav__sub,.fs-nav__item:focus-within>.fs-nav__sub{display:grid;gap:6px}
.fs-header--mega .fs-nav__item{position:static}
.fs-mega{left:0;right:0;top:100%;min-width:0;border-inline:0;padding:0}
.fs-nav__item:hover>.fs-mega,.fs-nav__item:focus-within>.fs-mega{display:block;animation:fs-drop .25s ease both}
.fs-mega__inner{display:grid;grid-template-columns:minmax(200px,1fr) 3fr;gap:clamp(24px,4vw,64px);padding-block:32px 40px}
.fs-mega__links{list-style:none;margin:0;padding:0;display:grid;gap:4px;align-content:start}
.fs-mega__links a{font-family:var(--fs-font-heading);font-size:1.35em;text-transform:var(--fs-heading-transform);letter-spacing:var(--fs-heading-tracking)}
.fs-mega__cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}
.fs-mega__card{display:grid;gap:10px;text-decoration:none;background:none !important}
.fs-mega__card span{font-size:.92em}
.fs-mega__media{aspect-ratio:4 / 3;overflow:hidden;border-radius:var(--fs-radius);background:var(--fs-surface)}
.fs-mega__media img{width:100%;height:100%;object-fit:cover;transition:transform .6s ease}
.fs-mega__card:hover img{transform:scale(1.04)}
@keyframes fs-drop{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
.fs-header__icons{display:flex;justify-content:flex-end;gap:6px;align-items:center}
.fs-icon-btn{background:none;border:0;color:inherit;cursor:pointer;display:inline-flex;align-items:center;gap:6px;font:inherit;font-size:.9em;min-width:44px;min-height:44px;justify-content:center;text-decoration:none;border-radius:999px;transition:background-color .2s ease}
.fs-icon-btn:hover{background:color-mix(in srgb,var(--fs-text) 7%,transparent)}
.fs-cart-badge{display:inline-grid;place-items:center;min-width:20px;height:20px;padding:0 5px;border-radius:999px;background:var(--fs-text);color:var(--fs-bg);font-size:.72em;font-weight:700}
.fs-cart-badge[data-bump="true"]{animation:fs-bump .4s ease}
@keyframes fs-bump{40%{transform:scale(1.35)}}
.fs-burger{display:none;justify-self:start}
.fs-header--minimal .fs-nav--desktop{display:none}
.fs-header--minimal .fs-burger{display:inline-flex}
.fs-header--minimal .fs-header__inner{grid-template-columns:1fr auto 1fr}
.fs-burger__label{font-size:.82em;letter-spacing:.12em;text-transform:uppercase}
.fs-mobile-nav{display:none}
.fs-drawer{position:fixed;inset:0;z-index:80;background:var(--fs-bg);color:var(--fs-text);display:flex;flex-direction:column;overflow-y:auto;overscroll-behavior:contain;animation:fs-fade .25s ease both}
.fs-drawer[hidden]{display:none}
.fs-drawer__top{display:flex;justify-content:space-between;align-items:center;min-height:68px;border-bottom:1px solid var(--fs-border)}
.fs-drawer__nav{display:grid;gap:2px;padding-block:20px 32px}
.fs-drawer__nav>a,.fs-drawer__group>a{font-family:var(--fs-font-heading);text-transform:var(--fs-heading-transform);letter-spacing:var(--fs-heading-tracking);font-size:clamp(1.7rem,7vw,2.6rem);line-height:1.15;text-decoration:none;padding:10px 0;display:flex;align-items:center;justify-content:space-between;min-height:52px}
.fs-drawer__sub{display:flex;flex-wrap:wrap;gap:8px;padding:2px 0 14px}
.fs-drawer__sub a{border:1px solid var(--fs-border);border-radius:999px;padding:10px 16px;text-decoration:none;font-size:.92em;min-height:44px;display:inline-flex;align-items:center}
.fs-drawer__foot{margin-top:auto;border-top:1px solid var(--fs-border);padding-block:18px;font-size:.85em;color:var(--fs-muted)}
@keyframes fs-fade{from{opacity:0}to{opacity:1}}
/* hero */
.fs-hero{position:relative;overflow:hidden}
.fs-hero__media{position:relative;width:100%;height:100%;overflow:hidden;background:var(--fs-surface)}
.fs-hero__media img{width:100%;height:100%;object-fit:cover}
.fs-hero__sub{font-size:clamp(1.02em,1.3vw,1.18em);max-width:52ch;margin:0 0 2em;color:inherit;opacity:.88}
.fs-hero__actions{display:flex;flex-wrap:wrap;gap:12px;align-items:center}
.fs-hero--full-bleed,.fs-hero--cinematic{min-height:min(calc(100svh - 110px),940px);display:grid;color:#fff;background:#111}
.fs-hero--full-bleed .fs-hero__media,.fs-hero--cinematic .fs-hero__media{position:absolute;inset:0}
.fs-hero--full-bleed .fs-hero__overlay{position:absolute;inset:0;background:#000}
.fs-hero__scrim{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.08) 0%,rgba(0,0,0,0) 35%,rgba(0,0,0,.62) 100%),linear-gradient(90deg,rgba(0,0,0,.35),rgba(0,0,0,0) 60%)}
.fs-hero--full-bleed .fs-hero__content,.fs-hero--cinematic .fs-hero__content{position:relative;align-self:end;padding-block:clamp(48px,9vw,132px);max-width:900px}
.fs-hero--cinematic .fs-eyebrow{color:rgba(255,255,255,.82)}
.fs-hero--cinematic .fs-btn,.fs-hero--full-bleed .fs-btn{background:#fff;color:#111;border-color:#fff}
.fs-hero--cinematic .fs-btn:hover{background:transparent;color:#fff}
.fs-kb .fs-hero__media img{animation:fs-kb 24s cubic-bezier(.25,.1,.25,1) both;transform-origin:60% 40%;will-change:transform}
@keyframes fs-kb{from{transform:scale(1.02)}to{transform:scale(1.14) translate3d(-1.5%,-1%,0)}}
.fs-hero--type-led{padding-block:calc(clamp(56px,9vw,140px) * var(--fs-space)) calc(clamp(40px,6vw,88px) * var(--fs-space))}
.fs-hero--type-led .fs-display{max-width:14ch;margin-bottom:.32em}
.fs-hero__row{display:grid;grid-template-columns:minmax(0,1.2fr) auto;gap:24px 64px;align-items:end;border-top:1px solid var(--fs-text);padding-top:28px}
.fs-hero__row .fs-hero__sub{margin:0}
.fs-hero__band{margin-top:clamp(32px,5vw,64px);aspect-ratio:21 / 8;border-radius:var(--fs-radius)}
.fs-hero--split .fs-hero__grid,.fs-hero--framed .fs-hero__grid{display:grid;grid-template-columns:1fr 1fr;gap:clamp(24px,5vw,88px);align-items:center;padding-block:calc(clamp(32px,5vw,76px) * var(--fs-space))}
.fs-hero--split .fs-hero__media{aspect-ratio:var(--fs-ratio);border-radius:var(--fs-radius);max-height:78vh}
.fs-hero--framed{background:var(--fs-surface)}
.fs-hero--framed .fs-hero__media{aspect-ratio:var(--fs-ratio);border-radius:calc(var(--fs-radius) * 2);max-height:78vh}
.fs-hero--split-asym .fs-hero__grid{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:clamp(24px,5vw,88px);align-items:end;padding-block:calc(clamp(28px,4vw,64px) * var(--fs-space))}
.fs-hero--split-asym .fs-hero__media{aspect-ratio:5 / 6;max-height:84vh;border-radius:var(--fs-radius)}
.fs-hero--split-asym .fs-hero__content{padding-bottom:clamp(8px,3vw,40px)}
.fs-hero--split-asym .fs-h1{font-size:clamp(2.4rem,5.4vw,5.6rem);line-height:1}
.fs-hero--editorial .fs-hero__content{text-align:center;max-width:980px;margin-inline:auto;padding-block:calc(clamp(52px,8vw,128px) * var(--fs-space)) clamp(28px,4vw,56px)}
.fs-hero--editorial .fs-hero__actions{justify-content:center}
.fs-hero--editorial .fs-hero__media{aspect-ratio:21 / 9}
.fs-hero--editorial .fs-hero__sub{margin-inline:auto}
.fs-hero--mosaic .fs-hero__grid{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,8fr);gap:clamp(24px,4vw,64px);align-items:center;padding-block:calc(clamp(28px,4vw,64px) * var(--fs-space))}
.fs-mosaic{display:grid;grid-template-columns:1.25fr 1fr;grid-template-rows:1fr 1fr;gap:clamp(8px,1.2vw,16px);height:min(78vh,760px)}
.fs-mosaic>.fs-hero__media{border-radius:var(--fs-radius)}
.fs-mosaic>.fs-hero__media:first-child{grid-row:1 / 3}
/* section heads */
.fs-section-head{display:flex;justify-content:space-between;align-items:end;gap:16px 32px;margin-bottom:clamp(24px,3.4vw,48px);flex-wrap:wrap}
.fs-section-head .fs-h2{margin:0}
/* product grid + cards */
.fs-grid{display:grid;grid-template-columns:repeat(var(--cols,4),minmax(0,1fr));gap:clamp(28px,3vw,48px) clamp(12px,1.6vw,24px)}
.fs-grid--feature{grid-template-columns:repeat(4,minmax(0,1fr))}
.fs-grid--feature>.fs-card--feature{grid-column:span 2;grid-row:span 2;display:flex;flex-direction:column}
.fs-grid--feature>.fs-card--feature .fs-card__media{flex:1;aspect-ratio:auto;min-height:320px}
.fs-grid--feature>.fs-card--feature .fs-card__title{font-size:1.15em}
.fs-grid--staggered{grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(28px,3vw,48px) clamp(16px,3vw,48px)}
.fs-grid--staggered>:nth-child(3n+2){transform:translateY(clamp(32px,6vw,96px))}
.fs-grid--staggered{padding-bottom:clamp(32px,6vw,96px)}
.fs-rail{display:grid;grid-auto-flow:column;grid-auto-columns:calc((100% - 3 * 20px) / 4.25);gap:20px;overflow-x:auto;scroll-snap-type:x mandatory;scroll-padding-inline:0;padding-bottom:16px;scrollbar-width:thin;overscroll-behavior-x:contain}
.fs-rail>*{scroll-snap-align:start;min-width:0}
.fs-card{text-decoration:none;display:block;position:relative;min-width:0}
.fs-card__media{aspect-ratio:var(--fs-ratio);background:var(--fs-surface);border-radius:var(--fs-radius);overflow:hidden;margin-bottom:14px;position:relative}
.fs-card__media img{width:100%;height:100%;object-fit:cover;transition:transform .7s cubic-bezier(.2,.7,.2,1),opacity .4s ease}
.fs-card__media .fs-card__alt{position:absolute;inset:0;opacity:0}
@media (hover:hover){.fs-card:hover .fs-card__media img{transform:scale(1.035)}.fs-card:hover .fs-card__alt{opacity:1}}
.fs-card__title{font-size:.95em;font-weight:500;margin:0 0 4px;line-height:1.35}
.fs-card__meta{display:flex;justify-content:space-between;gap:12px;align-items:baseline}
.fs-card__type{font-size:.74em;letter-spacing:.12em;text-transform:uppercase;color:var(--fs-muted);margin:0 0 4px}
.fs-badge{position:absolute;top:10px;left:10px;background:var(--fs-bg);color:var(--fs-text);font-size:.66em;font-weight:600;letter-spacing:.1em;text-transform:uppercase;padding:5px 9px;border-radius:var(--fs-radius);z-index:2}
.fs-price{font-size:.92em;font-variant-numeric:tabular-nums}
.fs-price s{color:var(--fs-muted);margin-left:6px}
.fs-price--sale{color:var(--fs-sale)}
/* collections */
.fs-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:clamp(12px,1.6vw,24px)}
.fs-tile{position:relative;display:block;aspect-ratio:4 / 5;overflow:hidden;border-radius:var(--fs-radius);text-decoration:none;color:#fff;background:var(--fs-surface)}
.fs-tile img{width:100%;height:100%;object-fit:cover;transition:transform .8s cubic-bezier(.2,.7,.2,1)}
.fs-tile:hover img{transform:scale(1.05)}
.fs-tile__label{position:absolute;inset:auto 0 0 0;padding:22px 20px 18px;background:linear-gradient(transparent,rgba(0,0,0,.66));font-family:var(--fs-font-heading);font-size:1.35em;text-transform:var(--fs-heading-transform);display:flex;justify-content:space-between;align-items:end;gap:8px}
.fs-index{list-style:none;margin:0;padding:0;border-top:1px solid var(--fs-text)}
.fs-index__row{display:grid;grid-template-columns:3.5em minmax(0,1fr) auto 44px;align-items:center;gap:16px;padding:clamp(16px,2.2vw,28px) 0;border-bottom:1px solid var(--fs-border);text-decoration:none;position:relative}
.fs-index__num{font-size:.8em;letter-spacing:.12em;color:var(--fs-muted);font-variant-numeric:tabular-nums}
.fs-index__title{font-family:var(--fs-font-heading);font-weight:var(--fs-heading-weight);text-transform:var(--fs-heading-transform);letter-spacing:var(--fs-heading-tracking);font-size:clamp(1.6rem,4.2vw,3.6rem);line-height:1.05;transition:transform .35s ease,color .35s ease}
.fs-index__count{font-size:.82em;color:var(--fs-muted)}
.fs-index__arrow{justify-self:end;transition:transform .35s ease}
.fs-index__thumb{position:absolute;right:120px;top:50%;width:clamp(120px,14vw,200px);aspect-ratio:4 / 5;transform:translateY(-50%) rotate(-3deg) scale(.92);opacity:0;pointer-events:none;transition:opacity .3s ease,transform .4s ease;border-radius:var(--fs-radius);overflow:hidden;z-index:2;box-shadow:0 20px 50px rgba(0,0,0,.18)}
.fs-index__thumb img{width:100%;height:100%;object-fit:cover}
@media (hover:hover){.fs-index__row:hover .fs-index__title{transform:translateX(12px);color:var(--fs-primary)}.fs-index__row:hover .fs-index__arrow{transform:translateX(6px)}.fs-index__row:hover .fs-index__thumb{opacity:1;transform:translateY(-50%) rotate(-3deg) scale(1)}}
.fs-immersive__grid{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,8fr);gap:clamp(24px,5vw,80px);align-items:start}
.fs-immersive__sticky{position:sticky;top:110px}
.fs-immersive__toc{list-style:none;margin:24px 0 0;padding:0;display:grid;gap:2px;counter-reset:fs-toc}
.fs-immersive__toc a{display:flex;gap:14px;align-items:baseline;text-decoration:none;padding:8px 0;min-height:44px;border-bottom:1px solid var(--fs-border)}
.fs-immersive__toc a span{font-size:.75em;color:var(--fs-muted);font-variant-numeric:tabular-nums}
.fs-immersive__panels{display:grid;gap:clamp(12px,2vw,24px)}
.fs-panel{position:relative;display:block;aspect-ratio:16 / 11;overflow:hidden;border-radius:var(--fs-radius);color:#fff;text-decoration:none;background:var(--fs-surface)}
.fs-panel img{width:100%;height:100%;object-fit:cover;transition:transform 1s cubic-bezier(.2,.7,.2,1)}
.fs-panel:hover img{transform:scale(1.04)}
.fs-panel__label{position:absolute;inset:auto 0 0 0;padding:clamp(18px,3vw,40px);background:linear-gradient(transparent,rgba(0,0,0,.6));display:grid;gap:4px}
.fs-panel__label strong{font-family:var(--fs-font-heading);font-weight:var(--fs-heading-weight);text-transform:var(--fs-heading-transform);font-size:clamp(1.6rem,3.4vw,3rem);line-height:1.05}
.fs-panel__label span{font-size:.82em;letter-spacing:.12em;text-transform:uppercase;opacity:.9}
/* image with text + story */
.fs-iwt{display:grid;grid-template-columns:1fr 1fr;gap:clamp(24px,6vw,104px);align-items:center}
.fs-iwt--right .fs-iwt__media{order:2}
.fs-iwt__media{aspect-ratio:var(--fs-ratio);overflow:hidden;border-radius:var(--fs-radius);max-height:80vh}
.fs-iwt__media img{width:100%;height:100%;object-fit:cover}
.fs-story{background:var(--fs-surface)}
.fs-story__grid{display:grid;grid-template-columns:5fr 7fr;gap:clamp(24px,6vw,104px);align-items:center}
.fs-story__media{aspect-ratio:4 / 5;overflow:hidden;border-radius:var(--fs-radius)}
.fs-story__media img{width:100%;height:100%;object-fit:cover}
.fs-story__text{font-size:clamp(1.05em,1.4vw,1.22em);line-height:1.7;max-width:58ch;white-space:pre-line}
/* pull quote */
.fs-pullquote{margin:0 auto;max-width:1080px;text-align:center}
.fs-pullquote blockquote{margin:0}
.fs-pullquote blockquote p{font-family:var(--fs-font-heading);font-weight:var(--fs-heading-weight);letter-spacing:var(--fs-heading-tracking);font-size:clamp(1.7rem,4vw,3.5rem);line-height:1.18;margin:0;text-wrap:balance}
.fs-pullquote blockquote p::before{content:"“";display:block;font-size:2.2em;line-height:.6;color:var(--fs-primary);margin-bottom:.15em}
.fs-pullquote figcaption{margin-top:28px;font-size:.8em;letter-spacing:.18em;text-transform:uppercase;color:var(--fs-muted)}
.fs-pullquote--band{background:var(--fs-primary);color:var(--fs-on-primary)}
/* chapters */
.fs-chapters__grid{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,8fr);gap:clamp(24px,5vw,96px);align-items:start}
.fs-chapters__head{position:sticky;top:110px}
.fs-chapters__list{list-style:none;margin:0;padding:0;border-top:1px solid var(--fs-border)}
.fs-chapters__list li{display:grid;grid-template-columns:4.5em minmax(0,1fr);gap:16px;padding:clamp(22px,3vw,40px) 0;border-bottom:1px solid var(--fs-border)}
.fs-chapters__num{font-family:var(--fs-font-heading);font-size:clamp(1.6rem,3vw,2.6rem);line-height:1;color:var(--fs-primary);font-variant-numeric:tabular-nums}
.fs-chapters__text{font-family:var(--fs-font-heading);font-size:clamp(1.25rem,2.2vw,1.9rem);line-height:1.3;margin:0}
.fs-alt{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:clamp(24px,5vw,96px);align-items:center}
.fs-alt+.fs-alt{margin-top:clamp(48px,8vw,128px)}
.fs-alt--flip{grid-template-columns:minmax(0,5fr) minmax(0,7fr)}
.fs-alt--flip .fs-alt__media{order:2}
.fs-alt__media{aspect-ratio:4 / 3;overflow:hidden;border-radius:var(--fs-radius);background:var(--fs-surface)}
.fs-alt__media img{width:100%;height:100%;object-fit:cover}
.fs-alt__body .fs-chapters__num{display:block;margin-bottom:18px}
/* lookbook */
.fs-looks{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:clamp(12px,2vw,28px)}
.fs-look{display:grid;gap:12px}
.fs-look__media{aspect-ratio:3 / 4;overflow:hidden;border-radius:var(--fs-radius)}
.fs-look__media img{width:100%;height:100%;object-fit:cover}
.fs-look__items{display:flex;flex-wrap:wrap;gap:6px}
.fs-chip{font-size:.78em;border:1px solid var(--fs-border);border-radius:999px;padding:4px 12px;text-decoration:none;min-height:32px;display:inline-flex;align-items:center;transition:border-color .2s ease}
.fs-chip:hover{border-color:var(--fs-text)}
.fs-hotspots{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,4fr);gap:clamp(24px,4vw,72px);align-items:start}
.fs-hotspots__figure{position:relative;margin:0}
.fs-hotspots__figure>img{width:100%;aspect-ratio:4 / 5;object-fit:cover;border-radius:var(--fs-radius)}
.fs-hotspot{position:absolute;transform:translate(-50%,-50%);width:44px;height:44px;display:grid;place-items:center;text-decoration:none;z-index:2}
.fs-hotspot__dot{width:30px;height:30px;border-radius:50%;background:#fff;color:#111;display:grid;place-items:center;font-size:.78em;font-weight:700;box-shadow:0 0 0 6px rgba(255,255,255,.35),0 6px 18px rgba(0,0,0,.25);transition:transform .25s ease,box-shadow .25s ease}
.fs-hotspot:hover .fs-hotspot__dot,.fs-hotspot:focus-visible .fs-hotspot__dot{transform:scale(1.12);box-shadow:0 0 0 9px rgba(255,255,255,.45),0 6px 18px rgba(0,0,0,.25)}
.fs-hotspot__card{position:absolute;left:calc(100% + 6px);top:50%;transform:translateY(-50%) translateX(-6px);width:220px;display:grid;grid-template-columns:56px 1fr;gap:10px;align-items:center;background:var(--fs-bg);color:var(--fs-text);padding:8px;border-radius:calc(var(--fs-radius) + 2px);box-shadow:0 18px 40px rgba(0,0,0,.18);opacity:0;pointer-events:none;transition:opacity .2s ease,transform .25s ease;font-size:.85em;line-height:1.3}
.fs-hotspot--left .fs-hotspot__card{left:auto;right:calc(100% + 6px);transform:translateY(-50%) translateX(6px)}
.fs-hotspot__card img{width:56px;aspect-ratio:var(--fs-ratio);object-fit:cover;border-radius:var(--fs-radius)}
.fs-hotspot:hover .fs-hotspot__card,.fs-hotspot:focus-visible .fs-hotspot__card{opacity:1;transform:translateY(-50%)}
.fs-hotspots__list{list-style:none;margin:0 0 20px;padding:0;border-top:1px solid var(--fs-border)}
.fs-hotspots__list a{display:grid;grid-template-columns:30px 64px minmax(0,1fr);gap:14px;align-items:center;padding:12px 0;border-bottom:1px solid var(--fs-border);text-decoration:none;min-height:44px}
.fs-hotspots__list img{width:64px;aspect-ratio:var(--fs-ratio);object-fit:cover;border-radius:var(--fs-radius)}
.fs-hotspots__n{width:26px;height:26px;border-radius:50%;border:1px solid currentColor;display:grid;place-items:center;font-size:.72em;font-weight:700}
.fs-stl{display:grid;grid-template-columns:minmax(0,6fr) minmax(0,5fr);gap:clamp(24px,5vw,88px);align-items:start}
.fs-stl__media{aspect-ratio:4 / 5;overflow:hidden;border-radius:var(--fs-radius);position:sticky;top:96px}
.fs-stl__media img{width:100%;height:100%;object-fit:cover}
.fs-stl__list{display:grid;gap:0;list-style:none;margin:0 0 28px;padding:0;border-top:1px solid var(--fs-border)}
.fs-stl__row{display:grid;grid-template-columns:28px 88px minmax(0,1fr) 24px;gap:16px;align-items:center;text-decoration:none;padding:14px 0;border-bottom:1px solid var(--fs-border);transition:background-color .2s ease}
.fs-stl__row:hover{background:color-mix(in srgb,var(--fs-surface) 60%,transparent)}
.fs-stl__row img{aspect-ratio:var(--fs-ratio);object-fit:cover;border-radius:var(--fs-radius);width:88px}
.fs-stl__num{font-size:.78em;color:var(--fs-muted);font-variant-numeric:tabular-nums}
/* usp, testimonials, newsletter, faq */
.fs-usp{border-block:1px solid var(--fs-border)}
.fs-usp__list{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:16px;padding-block:24px;text-align:center;font-size:.86em;letter-spacing:.05em;list-style:none;margin:0;padding-inline:0}
.fs-usp__list li::before{content:"✓";color:var(--fs-primary);margin-right:8px;font-weight:700}
.fs-quotes{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:24px}
.fs-quote{background:var(--fs-surface);padding:28px;border-radius:var(--fs-radius);margin:0}
.fs-quote cite{display:block;margin-top:12px;font-size:.85em;color:var(--fs-muted)}
.fs-newsletter{background:var(--fs-primary);color:var(--fs-on-primary);text-align:center}
.fs-newsletter .fs-container{max-width:760px}
.fs-newsletter form{display:flex;gap:8px;max-width:520px;margin:28px auto 0;flex-wrap:wrap;justify-content:center}
.fs-input{flex:1 1 220px;min-height:48px;padding:0 14px;border:1px solid var(--fs-border);border-radius:var(--fs-radius);background:var(--fs-bg);color:var(--fs-text);font:inherit;min-width:0}
.fs-newsletter .fs-btn{background:var(--fs-on-primary);color:var(--fs-primary);border-color:var(--fs-on-primary)}
.fs-faq details{border-bottom:1px solid var(--fs-border);padding:18px 0}
.fs-faq summary{cursor:pointer;font-weight:600;list-style:none;display:flex;justify-content:space-between;gap:16px;min-height:28px}
.fs-faq summary::after{content:"+"}
.fs-faq details[open] summary::after{content:"–"}
.fs-table-wrap{overflow-x:auto}
.fs-table{border-collapse:collapse;width:100%;min-width:420px}
.fs-table th,.fs-table td{border:1px solid var(--fs-border);padding:10px 12px;text-align:left}
.fs-table th{background:var(--fs-surface)}
/* footer */
.fs-footer{background:var(--fs-surface);padding-block:64px 28px;margin-top:0;font-size:.92em}
.fs-footer__grid{display:grid;grid-template-columns:2fr 1fr 1fr;gap:32px}
.fs-footer ul{list-style:none;padding:0;margin:0;display:grid;gap:4px}
.fs-footer li a{display:inline-flex;align-items:center;min-height:36px}
.fs-footer a{text-decoration:none}
.fs-footer__legal{border-top:1px solid var(--fs-border);margin-top:40px;padding-top:20px;color:var(--fs-muted);font-size:.85em}
/* collection page */
.fs-collection{display:grid;grid-template-columns:240px 1fr;gap:clamp(20px,3vw,48px)}
.fs-filters{display:grid;gap:18px;align-content:start;font-size:.92em}
.fs-filters fieldset{border:0;border-bottom:1px solid var(--fs-border);padding:0 0 14px;margin:0}
.fs-filters legend{font-weight:600;margin-bottom:8px;text-transform:capitalize}
.fs-filters label{display:flex;gap:8px;align-items:center;padding:3px 0;cursor:pointer;min-height:32px}
.fs-toolbar{display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;gap:12px;flex-wrap:wrap}
.fs-select{min-height:44px;padding:0 10px;border:1px solid var(--fs-border);border-radius:var(--fs-radius);background:var(--fs-bg);color:var(--fs-text);font:inherit}
/* product page */
.fs-product{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:clamp(24px,5vw,88px);align-items:start}
.fs-gallery{display:grid;gap:12px;min-width:0}
.fs-gallery--grid{grid-template-columns:1fr 1fr}
.fs-gallery--grid>:first-child{grid-column:1 / -1}
.fs-gallery.fs-gallery--carousel{grid-auto-flow:column;grid-auto-columns:100%;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none}
.fs-gallery.fs-gallery--carousel>*{scroll-snap-align:start}
.fs-gallery__item{aspect-ratio:var(--fs-ratio);overflow:hidden;border-radius:var(--fs-radius);background:var(--fs-surface);margin:0}
.fs-gallery__item img{width:100%;height:100%;object-fit:cover;transition:transform .8s cubic-bezier(.2,.7,.2,1)}
@media (hover:hover){.fs-gallery__item:hover img{transform:scale(1.04)}}
.fs-gallery__count{font-size:.8em;color:var(--fs-muted);letter-spacing:.1em;margin:4px 0 0}
.fs-product__info{position:sticky;top:96px;display:grid;gap:18px;align-content:start}
.fs-product__info .fs-h2{margin:0}
.fs-crumbs{font-size:.78em;letter-spacing:.1em;text-transform:uppercase;color:var(--fs-muted);display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.fs-crumbs a{text-decoration:none;display:inline-flex;align-items:center;min-height:44px}
.fs-option{display:grid;gap:8px}
.fs-option__values{display:flex;flex-wrap:wrap;gap:8px}
.fs-swatch{min-width:48px;min-height:44px;padding:0 14px;border:1px solid var(--fs-border);border-radius:var(--fs-radius);background:var(--fs-bg);color:var(--fs-text);cursor:pointer;font:inherit;transition:border-color .2s ease,box-shadow .2s ease}
.fs-swatch:hover{border-color:var(--fs-text)}
.fs-swatch[aria-pressed="true"],.fs-swatch:has(input:checked){border-color:var(--fs-text);box-shadow:inset 0 0 0 1px var(--fs-text)}
.fs-swatch input{position:absolute;opacity:0;pointer-events:none}
.fs-buy{display:grid;grid-template-columns:auto 1fr;gap:10px;align-items:stretch}
.fs-qty{display:inline-flex;align-items:center;border:1px solid var(--fs-border);border-radius:var(--fs-radius)}
.fs-qty button{background:none;border:0;min-width:44px;min-height:44px;cursor:pointer;color:inherit;font:inherit;font-size:1.1em;transition:background-color .2s ease}
.fs-qty button:hover{background:var(--fs-surface)}
.fs-qty span,.fs-qty output{min-width:32px;display:grid;place-items:center;font-variant-numeric:tabular-nums}
.fs-qty output[data-bump="true"]{animation:fs-bump .35s ease}
.fs-btn[data-state="added"]{background:var(--fs-text);border-color:var(--fs-text);color:var(--fs-bg)}
.fs-notice{background:var(--fs-surface);border-left:3px solid var(--fs-primary);padding:10px 14px;font-size:.88em}
.fs-accordion details{border-top:1px solid var(--fs-border);padding:14px 0}
.fs-accordion summary{cursor:pointer;font-weight:600;min-height:28px}
.fs-atc-bar{position:fixed;left:0;right:0;bottom:0;z-index:50;display:none;grid-template-columns:48px minmax(0,1fr) auto;gap:12px;align-items:center;padding:10px clamp(14px,4vw,24px) calc(10px + env(safe-area-inset-bottom));background:var(--fs-bg);border-top:1px solid var(--fs-border);box-shadow:0 -10px 30px rgba(0,0,0,.08);transform:translateY(110%);transition:transform .3s ease}
.fs-atc-bar[data-visible="true"]{transform:none}
.fs-atc-bar img{width:48px;height:48px;object-fit:cover;border-radius:var(--fs-radius)}
.fs-atc-bar__title{font-size:.86em;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fs-atc-bar .fs-btn{min-height:44px;padding:.6em 1.2em}
/* cart, search */
.fs-cart-line{display:grid;grid-template-columns:96px 1fr auto;gap:16px;align-items:center;border-bottom:1px solid var(--fs-border);padding:16px 0}
.fs-cart-line img{aspect-ratio:var(--fs-ratio);object-fit:cover;border-radius:var(--fs-radius)}
.fs-cart-summary{background:var(--fs-surface);padding:24px;border-radius:var(--fs-radius);display:grid;gap:14px;align-self:start}
.fs-cart{display:grid;grid-template-columns:1.6fr 1fr;gap:40px}
.fs-search-form{display:flex;gap:8px;max-width:640px;margin-bottom:28px;flex-wrap:wrap}
.fs-sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
/* skip link: off-screen until it receives keyboard focus (WCAG 2.4.1) */
.fs-skip{position:absolute;left:12px;top:-100px;z-index:1000;background:var(--fs-text);color:var(--fs-bg);padding:12px 18px;border-radius:var(--fs-radius);font-weight:600;text-decoration:none}
.fs-skip:focus{top:12px}
/* focus ring in the ink colour (always >= 7:1 on the ground) with a ground-coloured halo, so it stays
   visible on photos, on primary-coloured bands and on brands whose action colour is pale (WCAG 2.4.7, 2.4.11) */
:focus-visible{outline:2px solid var(--fs-text);outline-offset:2px;box-shadow:0 0 0 4px var(--fs-bg)}
main:focus{outline:none;box-shadow:none}
.fs-form-note{margin:10px 0 0;font-size:.9em;flex-basis:100%}
.fs-contact__form{display:grid;gap:16px;margin-top:24px}.fs-field{display:grid;gap:6px;font-size:.9em;font-weight:600}.fs-contact__form textarea{resize:vertical;min-height:120px}
/* scroll reveal: only when JS marked the page (html.fs-motion); content is visible without JS */
.fs-motion [data-motion] [data-reveal]{transition:opacity .4s ease,transform .4s cubic-bezier(.2,.7,.2,1);transition-delay:calc(min(var(--i,0),5) * 60ms)}
.fs-motion [data-motion="fade"] [data-reveal]:not(.is-in){opacity:0}
.fs-motion [data-motion="rise"] [data-reveal]:not(.is-in){opacity:0;transform:translate3d(0,20px,0)}
@media (max-width: 989px){
  .fs-nav--desktop{display:none}
  .fs-burger{display:inline-flex}
  .fs-header__inner{grid-template-columns:auto 1fr auto;min-height:60px;gap:8px}
  .fs-logo{text-align:left;font-size:1.3em}
  .fs-header--minimal .fs-header__inner{grid-template-columns:auto 1fr auto}
  .fs-burger__label{display:none}
  .fs-grid{--cols:2 !important}
  .fs-hero--split .fs-hero__grid,.fs-hero--framed .fs-hero__grid,.fs-hero--split-asym .fs-hero__grid,.fs-hero--mosaic .fs-hero__grid,.fs-iwt,.fs-story__grid,.fs-stl,.fs-product,.fs-cart,.fs-collection,.fs-immersive__grid,.fs-chapters__grid,.fs-alt,.fs-alt--flip,.fs-hotspots{grid-template-columns:minmax(0,1fr)}
  .fs-iwt--right .fs-iwt__media,.fs-alt--flip .fs-alt__media{order:0}
  .fs-hero--split .fs-hero__media,.fs-hero--framed .fs-hero__media{aspect-ratio:4 / 5;max-height:none}
  .fs-hero--split-asym .fs-hero__media{order:-1;aspect-ratio:4 / 5;max-height:none}
  .fs-hero--full-bleed,.fs-hero--cinematic{min-height:min(calc(100svh - 120px),720px)}
  .fs-hero__row{grid-template-columns:minmax(0,1fr)}
  .fs-hero__band{aspect-ratio:4 / 3}
  .fs-mosaic{height:auto;grid-template-columns:1fr 1fr;grid-template-rows:auto}
  .fs-mosaic>.fs-hero__media{aspect-ratio:3 / 4}
  .fs-mosaic>.fs-hero__media:first-child{grid-row:auto;grid-column:1 / -1;aspect-ratio:4 / 3}
  .fs-grid--feature{grid-template-columns:repeat(2,minmax(0,1fr))}
  .fs-grid--feature>.fs-card--feature{grid-column:1 / -1;grid-row:auto}
  .fs-grid--feature>.fs-card--feature .fs-card__media{aspect-ratio:var(--fs-ratio);min-height:0}
  .fs-grid--staggered{grid-template-columns:repeat(2,minmax(0,1fr));padding-bottom:40px}
  .fs-grid--staggered>:nth-child(3n+2){transform:none}
  .fs-grid--staggered>:nth-child(2n){transform:translateY(40px)}
  .fs-rail{grid-auto-columns:72%;gap:14px}
  .fs-immersive__sticky,.fs-chapters__head,.fs-stl__media{position:static}
  .fs-immersive__toc{display:none}
  .fs-immersive__panels{grid-auto-flow:column;grid-auto-columns:84%;grid-template-columns:none;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:12px;scrollbar-width:none}
  .fs-immersive__panels>*{scroll-snap-align:start}
  .fs-panel{aspect-ratio:4 / 5}
  .fs-index__row{grid-template-columns:2.4em minmax(0,1fr) 24px;gap:10px}
  .fs-index__count,.fs-index__thumb{display:none}
  .fs-chapters__list li{grid-template-columns:3em minmax(0,1fr)}
  .fs-hotspot__card{display:none}
  .fs-hotspots__figure>img{aspect-ratio:4 / 5}
  .fs-stl__row{grid-template-columns:22px 72px minmax(0,1fr) 20px;gap:12px}
  .fs-stl__row img{width:72px}
  .fs-mega{display:none !important}
  .fs-filters{grid-template-columns:repeat(auto-fit,minmax(140px,1fr))}
  .fs-footer__grid{grid-template-columns:1fr}
  .fs-product__info{position:static}
  .fs-gallery--grid{grid-template-columns:minmax(0,1fr)}
  .fs-gallery.fs-gallery--stacked{grid-auto-flow:column;grid-auto-columns:88%;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none}
  .fs-gallery.fs-gallery--stacked>*{scroll-snap-align:start}
  .fs-atc-bar{display:grid}
  .fs-has-atc{padding-bottom:84px}
  .fs-hero--editorial .fs-hero__media{aspect-ratio:4 / 3}
}
@media (max-width: 640px){
  /* category tiles: two per row instead of one very tall tile per screen */
  .fs-tiles{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
  .fs-tile__label{font-size:1em;padding:28px 12px 12px;overflow-wrap:anywhere}
  .fs-tile__label svg{flex:none;width:14px;height:14px}
}
@media (max-width: 480px){
  .fs-cart-line{grid-template-columns:72px 1fr;}
  .fs-cart-line>:last-child{grid-column:2}
  .fs-header__icons .fs-icon-label{display:none}
  .fs-section-head{align-items:start;flex-direction:column}
  .fs-btn{width:100%}
  .fs-hero__actions .fs-btn,.fs-hero__row .fs-btn{width:100%}
  .fs-buy .fs-btn{width:auto}
  .fs-atc-bar .fs-btn{width:auto}
  .fs-newsletter form .fs-btn{width:100%}
}
@media (prefers-reduced-motion: reduce){
  *{transition:none !important;animation:none !important;scroll-behavior:auto !important}
  .fs-motion [data-reveal]{opacity:1 !important;transform:none !important}
  .fs-grid--staggered>*{transition:none}
}
`;

export function fullCss(t: DesignTokens) {
  const vars = Object.entries(tokenVars(t)).map(([k, v]) => `${k}:${v}`).join(";");
  return `.fs-root{${vars}}${BASE_CSS}${FX_CSS}${BUTTON_CSS[t.buttonStyle]}`;
}

/**
 * Google Fonts stylesheet for the preview, or null when both families are system stacks. Only weights the
 * family really has are requested: one missing weight makes Google reject the whole stylesheet.
 */
export function googleFontsHref(t: DesignTokens): string | null {
  const h = t.typography.heading, b = t.typography.body;
  const want = new Map<string, Set<number>>();
  const add = (family: string, weights: number[]) => {
    if (FONT_LIBRARY[family]?.system) return;
    const set = want.get(family) ?? new Set<number>();
    for (const w of weights) set.add(nearestWeight(family, w));
    want.set(family, set);
  };
  add(h.family, [400, h.weight]);
  add(b.family, [400, 600, 700]);
  if (!want.size) return null;
  const parts = [...want].map(([f, ws]) => `family=${encodeURIComponent(f).replace(/%20/g, "+")}:wght@${[...ws].sort((x, y) => x - y).join(";")}`);
  return `https://fonts.googleapis.com/css2?${parts.join("&")}&display=swap`;
}
