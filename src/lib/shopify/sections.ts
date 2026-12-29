/**
 * Shopify section library (Online Store 2.0). Each definition is the Liquid twin of a preview
 * component in components/store/render.tsx and uses the same CSS classes (components/css.ts).
 * The schema here is the single source used to (1) emit {% schema %} and (2) map StoreSpec settings
 * into templates/*.json, so the merchant can edit everything from the theme editor.
 */

export interface SettingDef {
  id: string;
  type: "text" | "textarea" | "richtext" | "url" | "collection" | "product" | "product_list" | "image_picker" | "select" | "range" | "checkbox" | "link_list" | "number";
  label: string;
  default?: string | number | boolean;
  options?: { value: string; label: string }[];
  min?: number;
  max?: number;
  step?: number;
  limit?: number;
}
export interface BlockDef {
  type: string;
  name: string;
  settings: SettingDef[];
  limit?: number;
}
export interface SectionDef {
  type: string;
  name: string;
  tag?: "section" | "div" | "aside" | "header" | "footer";
  class?: string;
  settings: SettingDef[];
  blocks?: BlockDef[];
  maxBlocks?: number;
  preset?: boolean;
  groups?: ("header" | "footer")[];
  templates?: string[];
  liquid: string;
}

const heading: SettingDef = { id: "heading", type: "text", label: "Titolo" };
const img: SettingDef = { id: "image", type: "image_picker", label: "Immagine" };

const PH = (name: string) => `{{ '${name}' | placeholder_svg_tag: 'fs-placeholder' }}`;
/** scroll-reveal setting shared by home sections (mirrors the preview's data-motion / data-reveal) */
const reveal: SettingDef = { id: "reveal", type: "select", label: "Animazione allo scroll", default: "fade", options: [{ value: "none", label: "Nessuna" }, { value: "fade", label: "Dissolvenza" }, { value: "rise", label: "Dal basso" }] };
const MOTION = `{% if section.settings.reveal != 'none' %} data-motion="{{ section.settings.reveal }}"{% endif %}`;
const RV = (i = "0") => ` data-reveal style="--i: ${i}"`;
const ARROW_PATH = `<path d="M4 12h15M13 6l6 6-6 6"/>`;
const ARROW = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">${ARROW_PATH}</svg>`;
const ARROW_SM = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">${ARROW_PATH}</svg>`;
const ARROW_LG = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">${ARROW_PATH}</svg>`;
const IMG = (expr: string, ph: string, w = 1200, extra = "") => `{%- if ${expr} != blank -%}{{ ${expr} | image_url: width: ${w} | image_tag: loading: 'lazy', widths: '400, 800, ${w}'${extra} }}{%- else -%}${PH(ph)}{%- endif -%}`;

export const SECTIONS: SectionDef[] = [
  {
    type: "announcement-bar", name: "Barra annunci", groups: ["header"],
    settings: [{ id: "text", type: "text", label: "Testo" }],
    liquid: `{%- if section.settings.text != blank -%}<div class="fs-announcement">{{ section.settings.text | escape }}</div>{%- endif -%}`,
  },
  {
    type: "header", name: "Header", tag: "header", class: "fs-header", groups: ["header"],
    settings: [
      { id: "menu", type: "link_list", label: "Menu", default: "main-menu" }, { id: "logo", type: "image_picker", label: "Logo" },
      { id: "nav_style", type: "select", label: "Stile navigazione", default: "classic", options: [{ value: "classic", label: "Classica" }, { value: "mega", label: "Mega-menu con immagini" }, { value: "minimal", label: "Minimale (menu a tutto schermo)" }] },
    ],
    liquid: `{%- assign nav_style = section.settings.nav_style | default: 'classic' -%}
<div class="fs-header--{{ nav_style }}" data-nav="{{ nav_style }}"><div class="fs-container fs-header__inner">
  <nav class="fs-nav fs-nav--desktop" aria-label="{{ 'ui.menu' | t }}">
    {%- for link in section.settings.menu.links -%}
      <div class="fs-nav__item"><a href="{{ link.url }}">{{ link.title | escape }}</a>
      {%- if link.links.size > 0 -%}
        {%- if nav_style == 'mega' -%}
          <div class="fs-nav__sub fs-mega"><div class="fs-container fs-mega__inner"><ul class="fs-mega__links">{%- for child in link.links -%}<li><a href="{{ child.url }}">{{ child.title | escape }}</a></li>{%- endfor -%}</ul><div class="fs-mega__cards">
          {%- assign shown = 0 -%}
          {%- for child in link.links -%}{%- if child.type == 'collection_link' and child.object.featured_image != blank and shown < 3 -%}{%- assign shown = shown | plus: 1 -%}<a class="fs-mega__card" href="{{ child.url }}"><span class="fs-mega__media">{{ child.object.featured_image | image_url: width: 600 | image_tag: loading: 'lazy', alt: '' }}</span><span>{{ child.title | escape }} · {{ child.object.products_count }} {{ 'ui.products' | t }}</span></a>{%- endif -%}{%- endfor -%}
          </div></div></div>
        {%- else -%}
          <div class="fs-nav__sub">{%- for child in link.links -%}<a href="{{ child.url }}">{{ child.title | escape }}</a>{%- endfor -%}</div>
        {%- endif -%}
      {%- endif -%}</div>
    {%- endfor -%}
  </nav>
  <button type="button" class="fs-icon-btn fs-burger" aria-expanded="false" aria-controls="fs-mobile-nav" data-fs-burger>
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 7h18M3 12h18M3 17h12"/></svg><span class="fs-burger__label" aria-hidden="true">{{ 'ui.menu' | t }}</span><span class="fs-sr-only">{{ 'ui.menu' | t }}</span>
  </button>
  <a class="fs-logo" href="{{ routes.root_url }}">{%- if section.settings.logo != blank -%}{{ section.settings.logo | image_url: width: 300 | image_tag: alt: shop.name }}{%- else -%}{{ shop.name | escape }}{%- endif -%}</a>
  <div class="fs-header__icons">
    <a class="fs-icon-btn" href="{{ routes.search_url }}" aria-label="{{ 'ui.search' | t }}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg></a>
    <a class="fs-icon-btn" href="{{ routes.cart_url }}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6 7h12l-1 13H7L6 7Z"/><path d="M9 7a3 3 0 0 1 6 0"/></svg><span class="fs-icon-label">{{ 'ui.cart' | t }}</span> <span class="fs-cart-badge" data-cart-count>{{ cart.item_count }}</span></a>
  </div>
  <div id="fs-mobile-nav" class="fs-drawer" role="dialog" aria-modal="true" aria-label="{{ 'ui.menu' | t }}" hidden>
    <div class="fs-container fs-drawer__top"><span class="fs-logo" style="text-align:left;margin:0">{{ shop.name | escape }}</span><button type="button" class="fs-icon-btn" data-fs-drawer-close aria-label="{{ 'ui.close' | t }}"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
    <nav class="fs-container fs-drawer__nav" aria-label="{{ 'ui.menu' | t }}">
      {%- for link in section.settings.menu.links -%}<div class="fs-drawer__group"><a href="{{ link.url }}">{{ link.title | escape }}<span aria-hidden="true">→</span></a>{%- if link.links.size > 0 -%}<div class="fs-drawer__sub">{%- for child in link.links -%}<a href="{{ child.url }}">{{ child.title | escape }}</a>{%- endfor -%}</div>{%- endif -%}</div>{%- endfor -%}
    </nav>
  </div>
</div></div>`,
  },
  {
    type: "hero", name: "Hero", preset: true,
    settings: [
      { id: "eyebrow", type: "text", label: "Occhiello" }, heading, { id: "subheading", type: "textarea", label: "Sottotitolo" }, img,
      { id: "image_2", type: "image_picker", label: "Immagine 2 (mosaico)" }, { id: "image_3", type: "image_picker", label: "Immagine 3 (mosaico)" },
      { id: "cta_label", type: "text", label: "Testo pulsante" }, { id: "cta_link", type: "url", label: "Link pulsante" },
      { id: "layout", type: "select", label: "Layout", default: "split", options: [{ value: "cinematic", label: "Cinematografico (a tutto schermo)" }, { value: "type-led", label: "Tipografico" }, { value: "editorial", label: "Editoriale" }, { value: "split", label: "Diviso" }, { value: "split-asym", label: "Diviso asimmetrico" }, { value: "framed", label: "Incorniciato" }, { value: "mosaic", label: "Mosaico" }, { value: "full-bleed", label: "A tutto schermo (classico)" }] },
      { id: "overlay", type: "range", label: "Opacità overlay", min: 0, max: 80, step: 5, default: 30 },
      { id: "kenburns", type: "checkbox", label: "Zoom lento (ken-burns)", default: false },
      reveal,
    ],
    liquid: `{%- assign layout = section.settings.layout -%}
{%- capture main_img -%}{%- if section.settings.image != blank -%}{{ section.settings.image | image_url: width: 2000 | image_tag: loading: 'eager', fetchpriority: 'high', widths: '600, 1000, 1500, 2000', sizes: '100vw' }}{%- else -%}${PH("hero-apparel-1")}{%- endif -%}{%- endcapture -%}
{%- capture media -%}<div class="fs-hero__media">{{ main_img }}</div>{%- endcapture -%}
{%- capture cta -%}{%- if section.settings.cta_label != blank -%}<div class="fs-hero__actions"><a class="fs-btn" href="{{ section.settings.cta_link | default: routes.all_products_collection_url }}">{{ section.settings.cta_label | escape }}${ARROW}</a></div>{%- endif -%}{%- endcapture -%}
{%- capture eyebrow -%}{%- if section.settings.eyebrow != blank -%}<p class="fs-eyebrow">{{ section.settings.eyebrow | escape }}</p>{%- endif -%}{%- endcapture -%}
{%- capture content -%}<div class="fs-hero__content">{{ eyebrow }}<h1 class="{% if layout == 'cinematic' %}fs-display{% else %}fs-h1{% endif %}">{{ section.settings.heading | escape }}</h1><p class="fs-hero__sub">{{ section.settings.subheading | escape }}</p>{{ cta }}</div>{%- endcapture -%}
<div class="fs-hero fs-hero--{{ layout }}{% if layout == 'cinematic' and section.settings.kenburns %} fs-kb{% endif %}" data-layout="{{ layout }}"${MOTION}>
{%- case layout -%}
  {%- when 'cinematic' -%}{{ media }}<div class="fs-hero__scrim" style="opacity: {{ section.settings.overlay | divided_by: 100.0 | plus: 0.5 | at_most: 1 }}"></div><div class="fs-container" style="display:grid">{{ content }}</div>
  {%- when 'full-bleed' -%}{{ media }}<div class="fs-hero__overlay" style="opacity: {{ section.settings.overlay | divided_by: 100.0 }}"></div><div class="fs-container" style="display:grid">{{ content }}</div>
  {%- when 'type-led' -%}<div class="fs-container">{{ eyebrow }}<h1 class="fs-display">{{ section.settings.heading | escape }}</h1><div class="fs-hero__row"><p class="fs-hero__sub">{{ section.settings.subheading | escape }}</p>{{ cta }}</div>{%- if section.settings.image != blank -%}<div class="fs-hero__media fs-hero__band">{{ section.settings.image | image_url: width: 2000 | image_tag: loading: 'lazy', widths: '600, 1000, 1500, 2000' }}</div>{%- endif -%}</div>
  {%- when 'editorial' -%}<div class="fs-container">{{ content }}</div><div class="fs-container">{{ media }}</div>
  {%- when 'mosaic' -%}<div class="fs-container fs-hero__grid">{{ content }}<div class="fs-mosaic">{{ media }}{%- if section.settings.image_2 != blank -%}<div class="fs-hero__media">{{ section.settings.image_2 | image_url: width: 1000 | image_tag: loading: 'lazy', widths: '400, 700, 1000' }}</div>{%- endif -%}{%- if section.settings.image_3 != blank -%}<div class="fs-hero__media">{{ section.settings.image_3 | image_url: width: 1000 | image_tag: loading: 'lazy', widths: '400, 700, 1000' }}</div>{%- endif -%}</div></div>
  {%- else -%}<div class="fs-container fs-hero__grid">{{ content }}{{ media }}</div>
{%- endcase -%}
</div>`,
  },
  {
    type: "featured-collection", name: "Collezione in evidenza", preset: true,
    settings: [
      heading, { id: "collection", type: "collection", label: "Collezione" }, { id: "limit", type: "range", label: "Prodotti", min: 2, max: 12, step: 1, default: 8 }, { id: "show_view_all", type: "checkbox", label: "Mostra 'Vedi tutto'", default: true },
      { id: "grid_style", type: "select", label: "Stile griglia", default: "uniform", options: [{ value: "uniform", label: "Regolare" }, { value: "feature", label: "1 grande + 4 piccoli" }, { value: "staggered", label: "Sfalsata" }, { value: "carousel", label: "Scorrimento orizzontale" }] },
      reveal,
    ],
    liquid: `{%- assign col = section.settings.collection -%}
{%- if col == blank and product -%}{%- assign col = product.collections.first -%}{%- endif -%}
{%- assign style = section.settings.grid_style | default: 'uniform' -%}
<div class="fs-section" data-grid="{{ style }}"${MOTION}><div class="fs-container">
  <div class="fs-section-head"${RV()}><div><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2></div>{%- if section.settings.show_view_all and col != blank -%}<a class="fs-link" href="{{ col.url }}">{{ 'ui.viewAll' | t }}${ARROW_SM}</a>{%- endif -%}</div>
  <div class="{% if style == 'carousel' %}fs-rail fs-gallery--carousel{% else %}fs-grid fs-grid--{{ style }}{% endif %}"{% if style == 'uniform' %} style="--cols: {{ settings.grid_columns }}"{% endif %}>
  {%- if col != blank -%}
    {%- for p in col.products limit: section.settings.limit -%}{%- unless p.id == product.id -%}
      {%- assign feature = false -%}{%- if style == 'feature' and forloop.first -%}{%- assign feature = true -%}{%- endif -%}
      {% render 'product-card', product: p, index: forloop.index0, feature: feature, reveal: true %}
    {%- endunless -%}{%- endfor -%}
  {%- else -%}
    {%- for i in (1..4) -%}<div class="fs-card"><div class="fs-card__media">{{ 'product-' | append: i | placeholder_svg_tag: 'fs-placeholder' }}</div></div>{%- endfor -%}
  {%- endif -%}
  </div>
</div></div>`,
  },
  {
    type: "category-tiles", name: "Categorie", preset: true, maxBlocks: 8,
    settings: [heading, { id: "style", type: "select", label: "Presentazione", default: "tiles", options: [{ value: "tiles", label: "Riquadri immagine" }, { value: "index", label: "Indice tipografico" }] }, reveal],
    blocks: [{ type: "tile", name: "Categoria", settings: [{ id: "title", type: "text", label: "Titolo" }, { id: "collection", type: "collection", label: "Collezione" }, img] }],
    liquid: `<div class="fs-section" data-style="{{ section.settings.style }}"${MOTION}><div class="fs-container">
{%- if section.settings.style == 'index' -%}
<div class="fs-section-head"${RV()}><div><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2></div><a class="fs-link" href="{{ routes.all_products_collection_url }}">{{ 'ui.viewAll' | t }}${ARROW_SM}</a></div>
<ol class="fs-index">
{%- for block in section.blocks -%}{%- assign c = block.settings.collection -%}
<li {{ block.shopify_attributes }} data-reveal style="--i: {{ forloop.index0 }}"><a class="fs-index__row" href="{{ c.url | default: routes.collections_url }}"><span class="fs-index__num">{{ forloop.index | prepend: '0' | slice: -2, 2 }}</span><span class="fs-index__title">{{ block.settings.title | default: c.title | escape }}</span><span class="fs-index__count">{%- if c != blank -%}{{ c.products_count }} {{ 'ui.products' | t }}{%- endif -%}</span><span class="fs-index__arrow">${ARROW_LG}</span>{%- if block.settings.image != blank -%}<span class="fs-index__thumb">{{ block.settings.image | image_url: width: 400 | image_tag: loading: 'lazy', alt: '' }}</span>{%- elsif c.featured_image != blank -%}<span class="fs-index__thumb">{{ c.featured_image | image_url: width: 400 | image_tag: loading: 'lazy', alt: '' }}</span>{%- endif -%}</a></li>
{%- endfor -%}
</ol>
{%- else -%}
<div class="fs-section-head"${RV()}><div><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2></div></div><div class="fs-tiles">
{%- for block in section.blocks -%}{%- assign c = block.settings.collection -%}
<a class="fs-tile" href="{{ c.url | default: routes.collections_url }}" {{ block.shopify_attributes }} data-reveal style="--i: {{ forloop.index0 }}">{%- if block.settings.image != blank -%}{{ block.settings.image | image_url: width: 800 | image_tag: loading: 'lazy' }}{%- elsif c.featured_image != blank -%}{{ c.featured_image | image_url: width: 800 | image_tag: loading: 'lazy' }}{%- else -%}${PH("collection-1")}{%- endif -%}<span class="fs-tile__label">{{ block.settings.title | default: c.title | escape }}${ARROW}</span></a>
{%- endfor -%}</div>
{%- endif -%}
</div></div>`,
  },
  {
    type: "immersive-collection", name: "Collezioni immersive", preset: true, maxBlocks: 6, templates: ["index", "page"],
    settings: [heading, reveal],
    blocks: [{ type: "panel", name: "Pannello", settings: [{ id: "title", type: "text", label: "Titolo" }, { id: "collection", type: "collection", label: "Collezione" }, img, { id: "text", type: "text", label: "Didascalia" }] }],
    liquid: `<div class="fs-section fs-immersive"${MOTION}><div class="fs-container fs-immersive__grid">
<div class="fs-immersive__aside"><div class="fs-immersive__sticky"${RV()}><p class="fs-eyebrow">{{ section.blocks.size }} {{ 'ui.collections' | t }}</p><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2>
<ol class="fs-immersive__toc">{%- for block in section.blocks -%}{%- assign c = block.settings.collection -%}<li><a href="{{ c.url | default: routes.collections_url }}"><span>{{ forloop.index | prepend: '0' | slice: -2, 2 }}</span>{{ block.settings.title | default: c.title | escape }}</a></li>{%- endfor -%}</ol></div></div>
<div class="fs-immersive__panels fs-gallery--carousel">
{%- for block in section.blocks -%}{%- assign c = block.settings.collection -%}
<a class="fs-panel" href="{{ c.url | default: routes.collections_url }}" {{ block.shopify_attributes }} data-reveal style="--i: {{ forloop.index0 }}">{%- if block.settings.image != blank -%}{{ block.settings.image | image_url: width: 1600 | image_tag: loading: 'lazy', widths: '600, 1000, 1600', alt: '' }}{%- elsif c.featured_image != blank -%}{{ c.featured_image | image_url: width: 1600 | image_tag: loading: 'lazy', widths: '600, 1000, 1600', alt: '' }}{%- else -%}${PH("collection-2")}{%- endif -%}<span class="fs-panel__label"><span>{{ forloop.index | prepend: '0' | slice: -2, 2 }}{%- if block.settings.text != blank -%} · {{ block.settings.text | escape }}{%- endif -%}</span><strong>{{ block.settings.title | default: c.title | escape }}</strong></span></a>
{%- endfor -%}
</div></div></div>`,
  },
  {
    type: "pull-quote", name: "Citazione del brand", preset: true, templates: ["index", "page", "product", "collection"],
    settings: [{ id: "eyebrow", type: "text", label: "Occhiello" }, { id: "quote", type: "textarea", label: "Citazione (solo parole del brand)" }, { id: "attribution", type: "text", label: "Attribuzione" }, reveal],
    liquid: `{%- if section.settings.quote != blank -%}<div class="fs-section"${MOTION}><div class="fs-container"><figure class="fs-pullquote"${RV()}>{%- if section.settings.eyebrow != blank -%}<p class="fs-eyebrow">{{ section.settings.eyebrow | escape }}</p>{%- endif -%}<blockquote><p>{{ section.settings.quote | escape }}</p></blockquote>{%- if section.settings.attribution != blank -%}<figcaption>— {{ section.settings.attribution | escape }}</figcaption>{%- endif -%}</figure></div></div>{%- endif -%}`,
  },
  {
    type: "editorial-chapters", name: "Capitoli editoriali", preset: true, maxBlocks: 6, templates: ["index", "page"],
    settings: [heading, { id: "style", type: "select", label: "Stile", default: "numbered", options: [{ value: "numbered", label: "Elenco numerato" }, { value: "alternating", label: "Immagine e testo alternati" }] }, reveal],
    blocks: [{ type: "chapter", name: "Capitolo", settings: [{ id: "title", type: "textarea", label: "Titolo / frase" }, { id: "text", type: "textarea", label: "Testo" }, img, { id: "link", type: "url", label: "Link" }, { id: "link_label", type: "text", label: "Testo link" }] }],
    liquid: `{%- if section.blocks.size > 0 -%}
{%- if section.settings.style == 'alternating' -%}
<div class="fs-section fs-chapters" data-style="alternating"${MOTION}><div class="fs-container">
<div class="fs-section-head"${RV()}><div><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2></div></div>
{%- for block in section.blocks -%}
{%- assign flip = forloop.index0 | modulo: 2 -%}<article class="fs-alt{% if flip == 1 %} fs-alt--flip{% endif %}" {{ block.shopify_attributes }}>
<div class="fs-alt__media"${RV()}>${IMG("block.settings.image", "lifestyle-1", 1600)}</div>
<div class="fs-alt__body"${RV("1")}><span class="fs-chapters__num">{{ forloop.index | prepend: '0' | slice: -2, 2 }}</span><h3 class="fs-h2">{{ block.settings.title | escape }}</h3>{%- if block.settings.text != blank -%}<p class="fs-story__text">{{ block.settings.text | escape }}</p>{%- endif -%}{%- if block.settings.link != blank -%}<a class="fs-link" href="{{ block.settings.link }}">{%- if block.settings.link_label != blank -%}{{ block.settings.link_label | escape }}{%- else -%}{{ 'ui.viewAll' | t }}{%- endif -%}${ARROW_SM}</a>{%- endif -%}</div>
</article>
{%- endfor -%}
</div></div>
{%- else -%}
<div class="fs-section fs-chapters" data-style="numbered"${MOTION}><div class="fs-container fs-chapters__grid">
<div class="fs-chapters__head"${RV()}><p class="fs-eyebrow">{{ shop.name | escape }}</p><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2></div>
<ol class="fs-chapters__list">{%- for block in section.blocks -%}<li {{ block.shopify_attributes }} data-reveal style="--i: {{ forloop.index0 }}"><span class="fs-chapters__num">{{ forloop.index | prepend: '0' | slice: -2, 2 }}</span><div><p class="fs-chapters__text">{{ block.settings.title | escape }}</p>{%- if block.settings.text != blank -%}<p class="fs-muted">{{ block.settings.text | escape }}</p>{%- endif -%}{%- if block.settings.link != blank -%}<a class="fs-link" href="{{ block.settings.link }}">{{ block.settings.link_label | escape }}</a>{%- endif -%}</div></li>{%- endfor -%}</ol>
</div></div>
{%- endif -%}
{%- endif -%}`,
  },
  {
    type: "lookbook-hotspots", name: "Lookbook interattivo", preset: true, maxBlocks: 6, templates: ["index", "page", "collection"],
    settings: [heading, { id: "text", type: "text", label: "Testo" }, img, { id: "note", type: "text", label: "Nota" }, reveal],
    blocks: [{ type: "hotspot", name: "Punto prodotto", settings: [{ id: "product", type: "product", label: "Prodotto" }, { id: "x", type: "range", label: "Posizione orizzontale (%)", min: 0, max: 100, step: 1, default: 50 }, { id: "y", type: "range", label: "Posizione verticale (%)", min: 0, max: 100, step: 1, default: 50 }] }],
    liquid: `<div class="fs-section" id="lookbook"${MOTION}><div class="fs-container">
<div class="fs-section-head"${RV()}><div><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2></div></div>
<div class="fs-hotspots">
<figure class="fs-hotspots__figure"${RV()}>
{%- if section.settings.image != blank -%}{{ section.settings.image | image_url: width: 1600 | image_tag: loading: 'lazy', widths: '600, 1000, 1600' }}{%- elsif section.blocks.first.settings.product.featured_image != blank -%}{{ section.blocks.first.settings.product.featured_image | image_url: width: 1600 | image_tag: loading: 'lazy', widths: '600, 1000, 1600' }}{%- else -%}${PH("lifestyle-2")}{%- endif -%}
{%- for block in section.blocks -%}{%- assign p = block.settings.product -%}{%- if p != blank -%}
<a class="fs-hotspot{% if block.settings.x > 58 %} fs-hotspot--left{% endif %}" style="left: {{ block.settings.x }}%; top: {{ block.settings.y }}%" href="{{ p.url }}" aria-label="{{ forloop.index }}. {{ p.title | escape }}" {{ block.shopify_attributes }}><span class="fs-hotspot__dot" aria-hidden="true">{{ forloop.index }}</span><span class="fs-hotspot__card" aria-hidden="true">{%- if p.featured_image != blank -%}{{ p.featured_image | image_url: width: 160 | image_tag: loading: 'lazy', alt: '' }}{%- endif -%}<span><span style="display:block;font-weight:600">{{ p.title | escape }}</span>{% render 'price', product: p %}</span></span></a>
{%- endif -%}{%- endfor -%}
</figure>
<div${RV("1")}>{%- if section.settings.text != blank -%}<p class="fs-story__text" style="margin-top:0">{{ section.settings.text | escape }}</p>{%- endif -%}
<ol class="fs-hotspots__list">{%- for block in section.blocks -%}{%- assign p = block.settings.product -%}{%- if p != blank -%}<li><a href="{{ p.url }}"><span class="fs-hotspots__n" aria-hidden="true">{{ forloop.index }}</span>{%- if p.featured_image != blank -%}{{ p.featured_image | image_url: width: 160 | image_tag: loading: 'lazy', alt: '' }}{%- else -%}${PH("product-1")}{%- endif -%}<span><span style="display:block">{{ p.title | escape }}</span>{% render 'price', product: p %}</span></a></li>{%- endif -%}{%- endfor -%}</ol>
{%- if section.settings.note != blank -%}<p class="fs-proposed">{{ section.settings.note | escape }}</p>{%- endif -%}</div>
</div></div></div>`,
  },
  {
    type: "collection-list", name: "Elenco collezioni", preset: true, maxBlocks: 12, templates: ["index", "list-collections"],
    settings: [heading, reveal],
    blocks: [{ type: "collection", name: "Collezione", settings: [{ id: "collection", type: "collection", label: "Collezione" }, { id: "title", type: "text", label: "Titolo" }, img] }],
    liquid: `<div class="fs-section"${MOTION}><div class="fs-container"><div class="fs-section-head"${RV()}><div><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2></div></div><div class="fs-tiles">
{%- for block in section.blocks -%}{%- assign c = block.settings.collection -%}
<a class="fs-tile" href="{{ c.url | default: routes.collections_url }}" {{ block.shopify_attributes }} data-reveal style="--i: {{ forloop.index0 }}">{%- if block.settings.image != blank -%}{{ block.settings.image | image_url: width: 800 | image_tag: loading: 'lazy' }}{%- elsif c.featured_image != blank -%}{{ c.featured_image | image_url: width: 800 | image_tag: loading: 'lazy' }}{%- else -%}${PH("collection-2")}{%- endif -%}<span class="fs-tile__label">{{ block.settings.title | default: c.title | escape }}</span></a>
{%- endfor -%}</div></div></div>`,
  },
  {
    type: "image-with-text", name: "Immagine con testo", preset: true,
    settings: [heading, { id: "text", type: "textarea", label: "Testo" }, img, { id: "cta_label", type: "text", label: "Testo pulsante" }, { id: "cta_link", type: "url", label: "Link" }, { id: "image_position", type: "select", label: "Posizione immagine", default: "left", options: [{ value: "left", label: "Sinistra" }, { value: "right", label: "Destra" }] }, reveal],
    liquid: `<div class="fs-section"${MOTION}><div class="fs-container fs-iwt{% if section.settings.image_position == 'right' %} fs-iwt--right{% endif %}">
<div class="fs-iwt__media"${RV()}>${IMG("section.settings.image", "lifestyle-1")}</div>
<div${RV("1")}><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2><p class="fs-story__text">{{ section.settings.text | escape | newline_to_br }}</p>{%- if section.settings.cta_label != blank -%}<a class="fs-btn" href="{{ section.settings.cta_link }}">{{ section.settings.cta_label | escape }}${ARROW}</a>{%- endif -%}</div>
</div></div>`,
  },
  {
    type: "rich-text", name: "Testo", preset: true,
    settings: [heading, { id: "text", type: "textarea", label: "Testo" }],
    liquid: `<div class="fs-section"><div class="fs-container" style="max-width:820px;text-align:center"><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2><p>{{ section.settings.text | escape | newline_to_br }}</p></div></div>`,
  },
  {
    type: "editorial-story", name: "Storia editoriale", preset: true, templates: ["index", "page"],
    settings: [{ id: "eyebrow", type: "text", label: "Occhiello" }, heading, { id: "text", type: "textarea", label: "Testo" }, img, reveal],
    liquid: `<div class="fs-section fs-story"${MOTION}><div class="fs-container fs-story__grid">
<div class="fs-story__media"${RV()}>${IMG("section.settings.image", "lifestyle-2")}</div>
<div${RV("1")}><p class="fs-eyebrow">{{ section.settings.eyebrow | escape }}</p><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2><p class="fs-story__text">{{ section.settings.text | escape | newline_to_br }}</p></div>
</div></div>`,
  },
  {
    type: "lookbook", name: "Lookbook", preset: true, maxBlocks: 6,
    settings: [heading, { id: "text", type: "text", label: "Testo" }, reveal],
    blocks: [{ type: "look", name: "Look", settings: [{ id: "title", type: "text", label: "Titolo" }, img, { id: "products", type: "product_list", label: "Prodotti", limit: 6 }] }],
    liquid: `<div class="fs-section" id="lookbook"${MOTION}><div class="fs-container"><div class="fs-section-head"${RV()}><div><p class="fs-eyebrow">{{ section.settings.text | escape }}</p><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2></div></div><div class="fs-looks">
{%- for block in section.blocks -%}<div class="fs-look" {{ block.shopify_attributes }} data-reveal style="--i: {{ forloop.index0 }}"><div class="fs-look__media">{%- if block.settings.image != blank -%}{{ block.settings.image | image_url: width: 900 | image_tag: loading: 'lazy' }}{%- elsif block.settings.products.first.featured_image != blank -%}{{ block.settings.products.first.featured_image | image_url: width: 900 | image_tag: loading: 'lazy' }}{%- else -%}${PH("lifestyle-1")}{%- endif -%}</div><strong>{{ block.settings.title | escape }}</strong><div class="fs-look__items">{%- for p in block.settings.products -%}<a class="fs-chip" href="{{ p.url }}">{{ p.title | escape }}</a>{%- endfor -%}</div></div>{%- endfor -%}
</div></div></div>`,
  },
  {
    type: "shop-the-look", name: "Shop the look", preset: true,
    settings: [heading, img, { id: "products", type: "product_list", label: "Prodotti", limit: 6 }, reveal],
    liquid: `<div class="fs-section"${MOTION}><div class="fs-container fs-stl"><div class="fs-stl__media"${RV()}>${IMG("section.settings.image", "lifestyle-2")}</div>
<div${RV("1")}><p class="fs-eyebrow">{{ section.settings.products.size }} {{ 'ui.products' | t }}</p><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2><ol class="fs-stl__list">{%- for p in section.settings.products -%}<li><a class="fs-stl__row" href="{{ p.url }}"><span class="fs-stl__num">{{ forloop.index | prepend: '0' | slice: -2, 2 }}</span>{%- if p.featured_image != blank -%}{{ p.featured_image | image_url: width: 200 | image_tag: loading: 'lazy', alt: '' }}{%- else -%}${PH("product-1")}{%- endif -%}<span><span style="display:block">{{ p.title | escape }}</span>{% render 'price', product: p %}</span>${ARROW}</a></li>{%- endfor -%}</ol></div></div></div>`,
  },
  {
    type: "usp-bar", name: "Punti di forza", preset: true, maxBlocks: 6, templates: ["index", "page", "product", "collection"],
    settings: [],
    blocks: [{ type: "usp", name: "Punto di forza", settings: [{ id: "text", type: "text", label: "Testo" }] }],
    liquid: `<div class="fs-usp"><div class="fs-container"><ul class="fs-usp__list">{%- for block in section.blocks -%}<li {{ block.shopify_attributes }}>{{ block.settings.text | escape }}</li>{%- endfor -%}</ul></div></div>`,
  },
  {
    type: "testimonials", name: "Recensioni verificate", preset: true, maxBlocks: 6,
    settings: [heading, reveal],
    blocks: [{ type: "testimonial", name: "Recensione", settings: [{ id: "quote", type: "textarea", label: "Testo (solo recensioni reali)" }, { id: "author", type: "text", label: "Autore" }, { id: "source_url", type: "url", label: "Link alla fonte" }] }],
    liquid: `{%- if section.blocks.size > 0 -%}<div class="fs-section"${MOTION}><div class="fs-container"><div class="fs-section-head"${RV()}><div><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2></div></div><div class="fs-quotes">{%- for block in section.blocks -%}<blockquote class="fs-quote" {{ block.shopify_attributes }} data-reveal style="--i: {{ forloop.index0 }}">“{{ block.settings.quote | escape }}”<cite>{{ block.settings.author | escape }}{%- if block.settings.source_url != blank -%} · <a href="{{ block.settings.source_url }}" rel="nofollow noopener" target="_blank">{{ 'ui.source' | t }}</a>{%- endif -%}</cite></blockquote>{%- endfor -%}</div></div></div>{%- endif -%}`,
  },
  {
    type: "newsletter", name: "Newsletter", preset: true,
    settings: [heading, { id: "text", type: "text", label: "Testo" }, reveal],
    liquid: `<div class="fs-section fs-newsletter"${MOTION}><div class="fs-container"${RV()}><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2><p>{{ section.settings.text | escape }}</p>
{%- form 'customer', id: 'fs-newsletter' -%}<input type="hidden" name="contact[tags]" value="newsletter"><label class="fs-sr-only" for="fs-nl-email">{{ 'ui.email' | t }}</label><input id="fs-nl-email" class="fs-input" type="email" name="contact[email]" required autocomplete="email" placeholder="{{ 'ui.emailPlaceholder' | t }}"{% if form.errors %} aria-invalid="true" aria-describedby="fs-nl-error"{% endif %}><button class="fs-btn" type="submit">{{ 'ui.subscribe' | t }}</button>{%- if form.posted_successfully? -%}<p class="fs-form-note" role="status">{{ 'ui.subscribed' | t }}</p>{%- endif -%}{%- if form.errors -%}<div class="fs-form-note" id="fs-nl-error" role="alert">{{ form.errors | default_errors }}</div>{%- endif -%}{%- endform -%}
</div></div>`,
  },
  {
    type: "faq", name: "FAQ", preset: true, maxBlocks: 20, templates: ["index", "page"],
    settings: [heading, reveal],
    blocks: [{ type: "question", name: "Domanda", settings: [{ id: "question", type: "text", label: "Domanda" }, { id: "answer", type: "textarea", label: "Risposta" }] }],
    liquid: `<div class="fs-section"${MOTION}><div class="fs-container fs-faq" style="max-width:860px"><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2>{%- for block in section.blocks -%}<details {{ block.shopify_attributes }} data-reveal style="--i: {{ forloop.index0 }}"><summary>{{ block.settings.question | escape }}</summary><p>{{ block.settings.answer | escape | newline_to_br }}</p></details>{%- endfor -%}</div></div>`,
  },
  {
    type: "contact-form", name: "Modulo contatti", templates: ["page"], preset: true,
    settings: [heading, { id: "text", type: "text", label: "Testo" }],
    liquid: `<div class="fs-section"><div class="fs-container fs-contact" style="max-width:720px"><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2><p>{{ section.settings.text | escape }}</p>
{%- form 'contact', id: 'fs-contact', class: 'fs-contact__form' -%}
{%- if form.posted_successfully? -%}<p class="fs-form-note" role="status">{{ 'contact.sent' | t }}</p>{%- endif -%}
{%- if form.errors -%}<div class="fs-form-note" role="alert" id="fs-contact-error">{{ form.errors | default_errors }}</div>{%- endif -%}
<label class="fs-field" for="fs-c-name">{{ 'contact.name' | t }}</label><input class="fs-input" id="fs-c-name" name="contact[name]" autocomplete="name" value="{{ form.name }}">
<label class="fs-field" for="fs-c-email">{{ 'contact.email' | t }}</label><input class="fs-input" id="fs-c-email" type="email" name="contact[email]" required autocomplete="email" value="{{ form.email }}"{% if form.errors %} aria-invalid="true" aria-describedby="fs-contact-error"{% endif %}>
<label class="fs-field" for="fs-c-body">{{ 'contact.message' | t }}</label><textarea class="fs-input" id="fs-c-body" name="contact[body]" rows="5" required>{{ form.body }}</textarea>
<button class="fs-btn" type="submit">{{ 'contact.send' | t }}</button>
{%- endform -%}</div></div>`,
  },
  {
    type: "size-guide", name: "Guida taglie", templates: ["page"], preset: true,
    settings: [heading, { id: "table", type: "textarea", label: "Tabella (righe separate da a capo, celle da ;)" }, { id: "note", type: "text", label: "Nota" }],
    liquid: `<div class="fs-section"><div class="fs-container" style="max-width:900px"><h1 class="fs-h2">{{ section.settings.heading | escape }}</h1><div class="fs-table-wrap"><table class="fs-table">
{%- assign rows = section.settings.table | newline_to_br | split: '<br />' -%}
{%- for row in rows -%}{%- assign cells = row | strip | split: ';' -%}<tr>{%- for cell in cells -%}{%- if forloop.parentloop.first -%}<th>{{ cell | strip | escape }}</th>{%- else -%}<td>{{ cell | strip | escape }}</td>{%- endif -%}{%- endfor -%}</tr>{%- endfor -%}
</table></div><p class="fs-notice" style="margin-top:16px">{{ section.settings.note | escape }}</p></div></div>`,
  },
  {
    type: "footer", name: "Footer", tag: "footer", class: "fs-footer", groups: ["footer"],
    settings: [{ id: "menu", type: "link_list", label: "Menu", default: "footer" }, { id: "tagline", type: "text", label: "Payoff" }],
    liquid: `<div class="fs-container"><div class="fs-footer__grid"><div><div class="fs-logo" style="text-align:left">{{ shop.name | escape }}</div><p class="fs-muted">{{ section.settings.tagline | escape }}</p></div>
<ul>{%- for link in section.settings.menu.links -%}<li><a href="{{ link.url }}">{{ link.title | escape }}</a></li>{%- endfor -%}</ul>
<ul><li><a href="{{ routes.search_url }}">{{ 'ui.search' | t }}</a></li><li><a href="{{ routes.cart_url }}">{{ 'ui.cart' | t }}</a></li></ul></div>
<div class="fs-footer__legal"><p>&copy; {{ 'now' | date: '%Y' }} {{ shop.name | escape }}</p><ul class="fs-footer__policies">{%- for policy in shop.policies -%}<li><a href="{{ policy.url }}">{{ policy.title | escape }}</a></li>{%- endfor -%}</ul>{{ powered_by_link }}</div></div>`,
  },
  {
    type: "main-collection", name: "Collezione (prodotti)", templates: ["collection"],
    settings: [{ id: "columns", type: "range", label: "Colonne", min: 2, max: 5, step: 1, default: 4 }, { id: "per_page", type: "range", label: "Prodotti per pagina", min: 8, max: 48, step: 4, default: 24 }, { id: "show_sort", type: "checkbox", label: "Ordinamento", default: true }],
    liquid: `<div class="fs-section"><div class="fs-container">
<h1 class="fs-h2">{{ collection.title | escape }}</h1>
{%- paginate collection.products by section.settings.per_page -%}
<p class="fs-muted">{{ collection.products_count }} {{ 'ui.results' | t }}</p>
<div class="fs-collection">
  <form class="fs-filters" method="get" aria-label="{{ 'ui.filters' | t }}">
    {%- if section.settings.show_sort -%}<label style="display:grid;gap:6px"><span style="font-weight:600">{{ 'ui.sort' | t }}</span><select class="fs-select" name="sort_by" onchange="this.form.submit()">{%- for option in collection.sort_options -%}<option value="{{ option.value }}"{% if option.value == collection.sort_by %} selected{% endif %}>{{ option.name | escape }}</option>{%- endfor -%}</select></label>{%- endif -%}
    {%- for filter in collection.filters -%}
      <fieldset><legend>{{ filter.label | escape }}</legend>
      {%- case filter.type -%}
        {%- when 'list' or 'boolean' -%}{%- for value in filter.values -%}<label><input type="checkbox" name="{{ value.param_name }}" value="{{ value.value }}"{% if value.active %} checked{% endif %} onchange="this.form.submit()"> {{ value.label | escape }} ({{ value.count }})</label>{%- endfor -%}
        {%- when 'price_range' -%}<label>{{ 'ui.min' | t }} <input class="fs-input" type="number" name="{{ filter.min_value.param_name }}" value="{{ filter.min_value.value | money_without_currency | replace: ',', '' }}"></label><label>{{ 'ui.max' | t }} <input class="fs-input" type="number" name="{{ filter.max_value.param_name }}" value="{{ filter.max_value.value | money_without_currency | replace: ',', '' }}"></label><button class="fs-btn" type="submit">{{ 'ui.apply' | t }}</button>
      {%- endcase -%}
      </fieldset>
    {%- endfor -%}
  </form>
  <div><div class="fs-grid" style="--cols: {{ section.settings.columns | minus: 1 }}">{%- for p in collection.products -%}{% render 'product-card', product: p %}{%- else -%}<p>{{ 'ui.noResults' | t }}</p>{%- endfor -%}</div>
  {%- if paginate.pages > 1 -%}<nav style="margin-top:32px">{{ paginate | default_pagination }}</nav>{%- endif -%}</div>
</div>
{%- endpaginate -%}
</div></div>`,
  },
  {
    type: "main-product", name: "Prodotto", templates: ["product"],
    settings: [
      { id: "show_size_guide", type: "checkbox", label: "Link guida taglie", default: false },
      { id: "size_guide_page", type: "url", label: "Pagina guida taglie" },
      { id: "show_ingredients", type: "checkbox", label: "Mostra ingredienti (metafield custom.ingredients)", default: false },
      { id: "show_dimensions", type: "checkbox", label: "Mostra dimensioni (metafield custom.dimensions)", default: false },
      { id: "show_quote", type: "checkbox", label: "Pulsante richiedi preventivo", default: false },
      { id: "gallery", type: "select", label: "Galleria", default: "stacked", options: [{ value: "stacked", label: "Verticale (info sticky)" }, { value: "grid", label: "Griglia (info sticky)" }, { value: "carousel", label: "Carosello" }] },
    ],
    liquid: `{%- assign current = product.selected_or_first_available_variant -%}
{%- assign form_id = 'fs-product-form-' | append: section.id -%}
<script type="application/ld+json">{{ product | structured_data }}</script>
<div class="fs-section fs-has-atc"><div class="fs-container fs-product fs-product--{{ section.settings.gallery }}" data-fs-product-root data-fs-section-id="{{ section.id }}">
  <div class="fs-gallery fs-gallery--{{ section.settings.gallery }}">{%- for media in product.media -%}<figure class="fs-gallery__item">{%- if forloop.first -%}{{ media | image_url: width: 1400 | image_tag: loading: 'eager', fetchpriority: 'high', widths: '500, 900, 1400' }}{%- else -%}{{ media | image_url: width: 1400 | image_tag: loading: 'lazy', widths: '500, 900, 1400' }}{%- endif -%}</figure>{%- else -%}<div class="fs-gallery__item">${PH("product-1")}</div>{%- endfor -%}</div>
  <div class="fs-product__info">
    <nav class="fs-crumbs" aria-label="{{ 'ui.breadcrumb' | t }}"><a href="{{ routes.root_url }}">{{ 'ui.home' | t }}</a><span aria-hidden="true">/</span>{%- if collection != blank -%}<a href="{{ collection.url }}">{{ collection.title | escape }}</a>{%- else -%}<a href="{{ routes.all_products_collection_url }}">{{ 'nav.shop' | t }}</a>{%- endif -%}</nav>
    {%- if product.vendor != blank -%}<p class="fs-eyebrow">{{ product.vendor | escape }}</p>{%- endif -%}
    <h1 class="fs-h2">{{ product.title | escape }}</h1>
    <div data-fs-price>{% render 'price', product: product, variant: current %}</div>
    {%- form 'product', product, id: form_id, class: 'fs-product__form', data-fs-product-form: '' -%}
      {%- unless product.has_only_default_variant -%}
        {%- for option in product.options_with_values -%}
          <fieldset class="fs-option" style="border:0;padding:0;margin:0"><legend style="font-weight:600;margin-bottom:8px">{{ option.name | escape }}</legend><div class="fs-option__values">
          {%- for value in option.values -%}<label class="fs-swatch" style="position:relative;display:inline-flex;align-items:center"><input type="radio" name="option-{{ forloop.parentloop.index0 }}" value="{{ value | escape }}"{% if option.selected_value == value %} checked{% endif %} data-fs-option="{{ forloop.parentloop.index0 }}">{{ value | escape }}</label>{%- endfor -%}
          </div></fieldset>
        {%- endfor -%}
      {%- endunless -%}
      <input type="hidden" name="id" value="{{ current.id }}" data-fs-variant-id>
      {%- if section.settings.show_size_guide and section.settings.size_guide_page != blank -%}<a class="fs-link" href="{{ section.settings.size_guide_page }}">{{ 'ui.sizeGuide' | t }}</a>{%- endif -%}
      <div class="fs-buy">
        <div class="fs-qty" role="group" aria-label="{{ 'ui.quantity' | t }}"><button type="button" data-fs-qty="-1" aria-label="{{ 'ui.decrease' | t }}">−</button><input type="number" name="quantity" value="1" min="1" max="99" aria-label="{{ 'ui.quantity' | t }}"><button type="button" data-fs-qty="1" aria-label="{{ 'ui.increase' | t }}">+</button></div>
        <button class="fs-btn fs-btn--block" type="submit" name="add"{% unless current.available %} disabled{% endunless %} data-fs-add data-label-add="{{ 'ui.addToCart' | t | escape }}" data-label-sold="{{ 'ui.soldOut' | t | escape }}">{%- if current.available -%}{{ 'ui.addToCart' | t }}{%- else -%}{{ 'ui.soldOut' | t }}{%- endif -%}</button>
      </div>
    {%- endform -%}
    <div class="fs-atc-bar" data-fs-atc-bar aria-hidden="true">{%- if product.featured_image != blank -%}{{ product.featured_image | image_url: width: 120 | image_tag: loading: 'lazy', alt: '' }}{%- else -%}<span></span>{%- endif -%}<div style="min-width:0"><div class="fs-atc-bar__title">{{ product.title | escape }}</div>{% render 'price', product: product, variant: current %}</div><button class="fs-btn" type="submit" form="{{ form_id }}" name="add" tabindex="-1"{% unless current.available %} disabled{% endunless %}>{{ 'ui.addToCart' | t }}</button></div>
    <script type="application/json" data-fs-variants>{{ product.variants | json }}</script>
    {%- if section.settings.show_quote -%}<a class="fs-btn" style="background:transparent;color:var(--fs-text);border:1px solid var(--fs-text)" href="{{ routes.root_url }}pages/contact">{{ 'ui.requestQuote' | t }}</a>{%- endif -%}
    <div class="fs-accordion">
      {%- if product.description != blank -%}<details open><summary>{{ 'ui.description' | t }}</summary><div>{{ product.description }}</div></details>{%- endif -%}
      {%- if section.settings.show_ingredients and product.metafields.custom.ingredients != blank -%}<details><summary>{{ 'ui.ingredients' | t }}</summary><p>{{ product.metafields.custom.ingredients | metafield_text }}</p></details>{%- endif -%}
      {%- if section.settings.show_dimensions and product.metafields.custom.dimensions != blank -%}<details><summary>{{ 'ui.dimensions' | t }}</summary><p>{{ product.metafields.custom.dimensions | metafield_text }}</p></details>{%- endif -%}
      {%- if product.metafields.custom.material != blank -%}<details><summary>{{ 'ui.material' | t }}</summary><p>{{ product.metafields.custom.material | metafield_text }}</p></details>{%- endif -%}
    </div>
  </div>
</div></div>`,
  },
  {
    type: "main-search", name: "Risultati ricerca", templates: ["search"],
    settings: [],
    liquid: `<div class="fs-section"><div class="fs-container"><h1 class="fs-h2">{{ 'ui.search' | t }}</h1>
<form class="fs-search-form" action="{{ routes.search_url }}" method="get" role="search"><label class="fs-sr-only" for="q">{{ 'ui.search' | t }}</label><input id="q" class="fs-input" type="search" name="q" value="{{ search.terms | escape }}" placeholder="{{ 'ui.searchPlaceholder' | t }}"><input type="hidden" name="type" value="product"><button class="fs-btn" type="submit">{{ 'ui.search' | t }}</button></form>
{%- if search.performed -%}<p class="fs-muted">{{ search.results_count }} {{ 'ui.results' | t }}</p>
{%- paginate search.results by 24 -%}<div class="fs-grid" style="--cols: 4">{%- for item in search.results -%}{%- if item.object_type == 'product' -%}{% render 'product-card', product: item %}{%- endif -%}{%- else -%}<p>{{ 'ui.noResults' | t }}</p>{%- endfor -%}</div>{%- endpaginate -%}
{%- endif -%}</div></div>`,
  },
  {
    type: "main-cart", name: "Carrello", templates: ["cart"],
    settings: [],
    liquid: `<div class="fs-section"><div class="fs-container"><h1 class="fs-h2">{{ 'ui.cart' | t }}</h1>
{%- if cart.item_count > 0 -%}
<form action="{{ routes.cart_url }}" method="post" class="fs-cart">
  <div>{%- for item in cart.items -%}<div class="fs-cart-line">{%- if item.image != blank -%}{{ item.image | image_url: width: 200 | image_tag }}{%- else -%}${PH("product-1")}{%- endif -%}<div><a href="{{ item.url }}">{{ item.product.title | escape }}</a>{%- unless item.product.has_only_default_variant -%}<div class="fs-muted" style="font-size:.88em">{{ item.variant.title | escape }}</div>{%- endunless -%}<div class="fs-price">{{ item.final_line_price | money }}</div></div><label class="fs-qty"><span class="fs-sr-only">{{ 'ui.quantity' | t }}</span><input class="fs-input" style="max-width:80px" type="number" min="0" name="updates[]" value="{{ item.quantity }}"></label></div>{%- endfor -%}</div>
  <aside class="fs-cart-summary"><div style="display:flex;justify-content:space-between"><span>{{ 'ui.subtotal' | t }}</span><strong>{{ cart.total_price | money_with_currency }}</strong></div><button class="fs-btn" style="background:transparent;color:var(--fs-text);border:1px solid var(--fs-border)" type="submit" name="update">{{ 'ui.update' | t }}</button><button class="fs-btn fs-btn--block" type="submit" name="checkout">{{ 'ui.checkout' | t }}</button></aside>
</form>
{%- else -%}<p>{{ 'ui.emptyCart' | t }} — <a href="{{ routes.all_products_collection_url }}">{{ 'ui.continueShopping' | t }}</a></p>{%- endif -%}
</div></div>`,
  },
  {
    type: "main-page", name: "Pagina", templates: ["page"],
    settings: [],
    liquid: `<div class="fs-section"><div class="fs-container" style="max-width:860px"><h1 class="fs-h2">{{ page.title | escape }}</h1><div>{{ page.content }}</div></div></div>`,
  },
  {
    type: "main-404", name: "404", templates: ["404"],
    settings: [],
    liquid: `<div class="fs-section"><div class="fs-container" style="text-align:center"><h1 class="fs-h1">404</h1><p>{{ 'ui.notFound' | t }}</p><a class="fs-btn" href="{{ routes.all_products_collection_url }}">{{ 'ui.continueShopping' | t }}</a></div></div>`,
  },
  {
    type: "main-list-collections", name: "Elenco collezioni (tutte)", templates: ["list-collections"],
    settings: [heading],
    liquid: `<div class="fs-section"><div class="fs-container"><h1 class="fs-h2">{%- if section.settings.heading != blank -%}{{ section.settings.heading | escape }}{%- else -%}{{ 'ui.collections' | t }}{%- endif -%}</h1><div class="fs-tiles">{%- for c in collections -%}<a class="fs-tile" href="{{ c.url }}">{%- if c.featured_image != blank -%}{{ c.featured_image | image_url: width: 800 | image_tag: loading: 'lazy' }}{%- else -%}${PH("collection-3")}{%- endif -%}<span class="fs-tile__label">{{ c.title | escape }}</span></a>{%- endfor -%}</div></div></div>`,
  },
  {
    type: "main-blog", name: "Blog", templates: ["blog"],
    settings: [],
    liquid: `<div class="fs-section"><div class="fs-container"><h1 class="fs-h2">{{ blog.title | escape }}</h1>{%- paginate blog.articles by 12 -%}<div class="fs-grid" style="--cols: 3">{%- for article in blog.articles -%}<a class="fs-card" href="{{ article.url }}"><div class="fs-card__media">{%- if article.image != blank -%}{{ article.image | image_url: width: 600 | image_tag: loading: 'lazy' }}{%- else -%}${PH("lifestyle-1")}{%- endif -%}</div><h2 class="fs-card__title">{{ article.title | escape }}</h2></a>{%- endfor -%}</div>{%- endpaginate -%}</div></div>`,
  },
  {
    type: "main-article", name: "Articolo", templates: ["article"],
    settings: [],
    liquid: `<div class="fs-section"><div class="fs-container" style="max-width:820px"><h1 class="fs-h2">{{ article.title | escape }}</h1><p class="fs-muted">{{ article.published_at | date: format: 'date' }}</p><div>{{ article.content }}</div></div></div>`,
  },
];

export function sectionDef(type: string) {
  return SECTIONS.find((s) => s.type === type);
}

export function renderSchema(def: SectionDef) {
  const enabledOn = def.groups ? { groups: def.groups } : def.templates ? { templates: def.templates } : undefined;
  const schema: Record<string, unknown> = {
    name: def.name,
    tag: def.tag ?? "section",
    class: def.class ?? `fs-s-${def.type}`,
    settings: def.settings.map(settingJson),
  };
  if (def.blocks) {
    schema.blocks = def.blocks.map((b) => ({ type: b.type, name: b.name, ...(b.limit ? { limit: b.limit } : {}), settings: b.settings.map(settingJson) }));
    if (def.maxBlocks) schema.max_blocks = def.maxBlocks;
  }
  if (enabledOn) schema.enabled_on = enabledOn;
  if (def.preset) schema.presets = [{ name: def.name }];
  return `${def.liquid}\n\n{% schema %}\n${JSON.stringify(schema, null, 2)}\n{% endschema %}\n`;
}

function settingJson(s: SettingDef) {
  const o: Record<string, unknown> = { type: s.type, id: s.id, label: s.label };
  if (s.default !== undefined) o.default = s.default;
  if (s.options) o.options = s.options;
  if (s.type === "range") Object.assign(o, { min: s.min, max: s.max, step: s.step });
  if (s.limit) o.limit = s.limit;
  return o;
}
