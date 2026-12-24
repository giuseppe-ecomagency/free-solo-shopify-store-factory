/**
 * Visual effects layer (light + depth), shared by the preview and the Shopify theme.
 * - light: "glow" (slow aurora in brand colours over the hero), "spotlight" (light that follows the
 *   pointer on the hero), "sheen" (light sweep over product images on hover). All of them add a light
 *   sweep on primary buttons.
 * - depth: "tilt" (3D tilt of product images and category tiles under the pointer, with a moving
 *   highlight), "parallax" (hero image moves slower than the page on scroll).
 * Progressive enhancement: CSS is gated by html/root `.fs-fx`, which the script adds only without
 * "reduce motion"; pointer effects only on devices with a fine pointer. Transforms/opacity only.
 */
import { z } from "zod";

export const FxLight = z.enum(["none", "glow", "spotlight", "sheen"]);
export const FxDepth = z.enum(["none", "tilt", "parallax"]);
export const Fx = z.object({ light: FxLight, depth: FxDepth });
export type Fx = z.infer<typeof Fx>;
export const NO_FX: Fx = { light: "none", depth: "none" };

/** default effects by visual archetype: tuned to the archetype's tone (luxury = soft, street/tech = bolder) */
const BY_ARCHETYPE: Record<string, Fx> = {
  "editorial-luxe": { light: "sheen", depth: "parallax" },
  "street-bold": { light: "spotlight", depth: "tilt" },
  "modern-minimal": { light: "sheen", depth: "tilt" },
  "soft-feminine": { light: "glow", depth: "parallax" },
  "warm-artisan": { light: "glow", depth: "parallax" },
  "fresh-organic": { light: "glow", depth: "tilt" },
  "tech-clean": { light: "spotlight", depth: "tilt" },
  "playful-color": { light: "glow", depth: "tilt" },
};
export function fxFor(archetype: string, motion: "still" | "subtle" | "expressive"): Fx {
  if (motion === "still") return NO_FX;
  const fx = BY_ARCHETYPE[archetype] ?? { light: "glow", depth: "tilt" };
  // subtle motion keeps the light but drops scroll-driven parallax
  return motion === "subtle" && fx.depth === "parallax" ? { ...fx, depth: "none" } : fx;
}

export const FX_LABELS = {
  light: { none: "Nessuno", glow: "Bagliore aurora", spotlight: "Luce che segue il cursore", sheen: "Riflesso di luce" },
  depth: { none: "Nessuno", tilt: "Inclinazione 3D", parallax: "Parallasse" },
} as const;

export const FX_CSS = `
/* ---------- effects layer: light + depth (only with .fs-fx, i.e. JS on and motion allowed) ---------- */
.fs-fx:not([data-fx-light="none"]) .fs-btn{position:relative;overflow:hidden;isolation:isolate}
.fs-fx:not([data-fx-light="none"]) .fs-btn::after{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;background:linear-gradient(110deg,transparent 25%,rgba(255,255,255,.38) 50%,transparent 75%);transform:translateX(-130%);transition:transform .75s cubic-bezier(.2,.7,.2,1)}
.fs-fx:not([data-fx-light="none"]) .fs-btn:hover::after{transform:translateX(130%)}
.fs-fx[data-fx-light="glow"] .fs-hero::after{content:"";position:absolute;inset:-15%;pointer-events:none;background:radial-gradient(42% 52% at 18% 30%,color-mix(in srgb,var(--fs-accent) 20%,transparent),transparent 72%),radial-gradient(38% 48% at 82% 70%,color-mix(in srgb,var(--fs-primary) 16%,transparent),transparent 72%);animation:fs-aurora 16s ease-in-out infinite alternate}
@keyframes fs-aurora{to{transform:translate3d(5%,-4%,0) rotate(7deg) scale(1.08)}}
.fs-fx[data-fx-light="spotlight"] .fs-hero::after{content:"";position:absolute;inset:0;pointer-events:none;background:radial-gradient(560px circle at var(--fs-mx,72%) var(--fs-my,28%),color-mix(in srgb,var(--fs-accent) 22%,transparent),transparent 65%);transition:opacity .4s}
.fs-fx[data-fx-light="sheen"] .fs-card__media::after,.fs-fx[data-fx-light="sheen"] .fs-tile::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(115deg,transparent 35%,rgba(255,255,255,.28) 50%,transparent 65%);transform:translateX(-120%);transition:transform .9s cubic-bezier(.2,.7,.2,1)}
.fs-fx[data-fx-light="sheen"] .fs-card:hover .fs-card__media::after,.fs-fx[data-fx-light="sheen"] .fs-tile:hover::after{transform:translateX(120%)}
.fs-fx[data-fx-depth="tilt"] .fs-card__media,.fs-fx[data-fx-depth="tilt"] .fs-tile img{transform:perspective(900px) rotateX(var(--fs-rx,0deg)) rotateY(var(--fs-ry,0deg));transition:transform .35s cubic-bezier(.2,.7,.2,1),box-shadow .35s ease;will-change:transform}
.fs-fx[data-fx-depth="tilt"] .fs-tile img{transform:perspective(900px) rotateX(var(--fs-rx,0deg)) rotateY(var(--fs-ry,0deg)) scale(1.04)}
.fs-fx[data-fx-depth="tilt"] .fs-card:hover .fs-card__media{box-shadow:0 18px 40px -18px rgba(0,0,0,.35)}
.fs-fx[data-fx-depth="tilt"] .fs-card__media::before{content:"";position:absolute;inset:0;z-index:1;pointer-events:none;opacity:0;transition:opacity .3s;background:radial-gradient(260px circle at var(--fs-gx,50%) var(--fs-gy,50%),rgba(255,255,255,.22),transparent 60%)}
.fs-fx[data-fx-depth="tilt"] .fs-card:hover .fs-card__media::before{opacity:1}
.fs-fx[data-fx-depth="parallax"] .fs-hero:not(.fs-kb) img{transform:translate3d(0,var(--fs-py,0px),0) scale(1.12);will-change:transform}
@media (prefers-reduced-motion: reduce){.fs-fx .fs-hero::after{animation:none}.fs-fx .fs-card__media,.fs-fx .fs-tile img,.fs-fx .fs-hero img{transform:none !important}}
`;

/** body of `function(root)`: plain ES5-ish JS, used verbatim in the theme's theme.js and by the preview */
export const FX_JS = `
if(!root||!window.matchMedia)return;
var L=root.getAttribute('data-fx-light')||'none',D=root.getAttribute('data-fx-depth')||'none';
if((L==='none'&&D==='none')||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
root.classList.add('fs-fx');
var fine=matchMedia('(hover: hover) and (pointer: fine)').matches;
if(L==='spotlight'&&fine){root.querySelectorAll('.fs-hero').forEach(function(h){h.addEventListener('pointermove',function(e){var r=h.getBoundingClientRect();h.style.setProperty('--fs-mx',(e.clientX-r.left).toFixed(0)+'px');h.style.setProperty('--fs-my',(e.clientY-r.top).toFixed(0)+'px');});});}
if(D==='tilt'&&fine){root.querySelectorAll('.fs-card__media,.fs-tile').forEach(function(el){var t=el.classList.contains('fs-tile')?el.querySelector('img'):el;if(!t)return;el.addEventListener('pointermove',function(e){var r=el.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;t.style.setProperty('--fs-ry',(x*9).toFixed(2)+'deg');t.style.setProperty('--fs-rx',(-y*9).toFixed(2)+'deg');t.style.setProperty('--fs-gx',((x+.5)*100).toFixed(1)+'%');t.style.setProperty('--fs-gy',((y+.5)*100).toFixed(1)+'%');});el.addEventListener('pointerleave',function(){t.style.removeProperty('--fs-rx');t.style.removeProperty('--fs-ry');});});}
if(D==='parallax'){var hs=[].slice.call(root.querySelectorAll('.fs-hero:not(.fs-kb)'));if(hs.length){var q=0,u=function(){q=0;hs.forEach(function(h){var r=h.getBoundingClientRect();if(r.bottom<0||r.top>innerHeight)return;h.style.setProperty('--fs-py',(-r.top*0.18).toFixed(1)+'px');});};addEventListener('scroll',function(){if(!q)q=requestAnimationFrame(u);},{passive:true});u();}}
`;
