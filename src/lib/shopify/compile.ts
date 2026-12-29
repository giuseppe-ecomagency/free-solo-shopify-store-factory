/**
 * Shopify Theme Compiler: StoreSpec → Online Store 2.0 theme (Liquid + JSON templates + settings),
 * product CSV, metafield definitions, navigation plan and a ZIP ready for upload or Shopify CLI push.
 */
import JSZip from "jszip";
import type { Page, Section, StoreSpec } from "../schema/store";
import { BASE_CSS, BUTTON_CSS } from "../components/css";
import { FX_CSS, FX_JS, FX_LABELS, NO_FX } from "../components/fx";
import { SECTIONS, renderSchema, sectionDef, type SettingDef } from "./sections";
import { STRINGS } from "../i18n/strings";
import { cleanText } from "../security/sanitize";

export type ThemeFiles = Record<string, string>;

const EXTRA_STRINGS: Record<string, Record<string, string>> = {
  it: { "ui.menu": "Menu", "ui.soldOut": "Esaurito", "ui.description": "Descrizione", "ui.material": "Materiale", "ui.update": "Aggiorna", "ui.notFound": "Pagina non trovata", "ui.source": "fonte", "ui.collections": "Collezioni", "ui.close": "Chiudi", "ui.products": "prodotti" },
  en: { "ui.menu": "Menu", "ui.soldOut": "Sold out", "ui.description": "Description", "ui.material": "Material", "ui.update": "Update", "ui.notFound": "Page not found", "ui.source": "source", "ui.collections": "Collections", "ui.close": "Close", "ui.products": "products" },
};

function nest(flat: Record<string, string>) {
  const out: Record<string, Record<string, string>> = {};
  for (const [k, v] of Object.entries(flat)) {
    const [ns, key] = k.split(".");
    if (!ns || !key) continue;
    (out[ns] ??= {})[key] = v;
  }
  return out;
}

function toThemeValue(def: SettingDef, v: unknown): unknown {
  if (v === null || v === undefined || v === "") return undefined;
  switch (def.type) {
    case "image_picker":
      return undefined; // images are uploaded to Shopify Files in the production step; placeholders meanwhile
    case "checkbox":
      return Boolean(v);
    case "range": {
      const n = Math.round(Number(v) / (def.step ?? 1)) * (def.step ?? 1);
      return Math.min(def.max ?? n, Math.max(def.min ?? n, n));
    }
    case "product":
      return String(v);
    case "product_list":
      return String(v).split(",").map((s) => s.trim()).filter(Boolean).slice(0, def.limit ?? 50);
    case "collection":
      return String(v) === "__related__" ? undefined : String(v);
    case "url": {
      const s = String(v);
      if (s.startsWith("/#")) return undefined;
      return s.startsWith("/") || s.startsWith("http") ? s : undefined;
    }
    case "select":
      return def.options?.some((o) => o.value === String(v)) ? String(v) : undefined;
    case "textarea":
    case "text":
      return cleanText(String(v), def.type === "text" ? 250 : 3000);
    default:
      return v;
  }
}

function mapSettings(defs: SettingDef[], settings: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const d of defs) {
    const v = toThemeValue(d, settings[d.id]);
    if (v !== undefined) out[d.id] = v;
  }
  return out;
}

/** Converts a spec Section to a template section entry (only schema-declared settings). */
function sectionEntry(s: Section, spec: StoreSpec) {
  const def = sectionDef(s.type);
  if (!def) return undefined;
  const settings = { ...s.settings };
  if (s.type === "size-guide" && typeof settings.table === "string") {
    try {
      const t = JSON.parse(settings.table) as { headers: string[]; rows: string[][] };
      settings.table = [t.headers.join(";"), ...t.rows.map((r) => r.join(";"))].join("\n");
    } catch {
      /* keep as is */
    }
  }
  if (s.type === "main-product" && settings.show_size_guide) settings.size_guide_page = "/pages/size-guide";
  const entry: Record<string, unknown> = { type: s.type, settings: mapSettings(def.settings, settings) };
  if (def.blocks?.length) {
    const blocks: Record<string, unknown> = {};
    const order: string[] = [];
    for (const b of s.blocks.slice(0, def.maxBlocks ?? 50)) {
      const bd = def.blocks.find((x) => x.type === b.type);
      if (!bd) continue;
      blocks[b.id] = { type: b.type, settings: mapSettings(bd.settings, b.settings) };
      order.push(b.id);
    }
    entry.blocks = blocks;
    entry.block_order = order;
  }
  if (s.disabled) entry.disabled = true;
  void spec;
  return entry;
}

function templateJson(page: Page, spec: StoreSpec) {
  const sections: Record<string, unknown> = {};
  const order: string[] = [];
  for (const s of page.sections) {
    if (s.type === "announcement-bar") continue; // lives in header group
    if (page.template === "page" && !sectionDef(s.type)?.templates?.includes("page") && sectionDef(s.type)?.templates) continue;
    const e = sectionEntry(s, spec);
    if (!e) continue;
    sections[s.id] = e;
    order.push(s.id);
  }
  if (page.template === "page" && !page.handle) {
    sections.main = { type: "main-page", settings: {} };
    order.unshift("main");
  }
  return JSON.stringify({ sections, order }, null, 2);
}

/** The theme editor offers four weights; the spec may carry any value between 300 and 900. */
const headingWeight = (t: StoreSpec["tokens"]) => [400, 500, 600, 700].reduce((a, b) => (Math.abs(b - t.typography.heading.weight) < Math.abs(a - t.typography.heading.weight) ? b : a));
const headingTracking = (t: StoreSpec["tokens"]) => Math.max(-40, Math.min(200, Math.round((t.typography.heading.tracking * 1000) / 5) * 5));

function settingsSchema(spec: StoreSpec) {
  const t = spec.tokens;
  return [
    { name: "theme_info", theme_name: "Free Solo Store Factory", theme_version: "1.0.0", theme_author: "Free Solo", theme_documentation_url: "https://help.shopify.com/manual/online-store/themes", theme_support_url: "https://help.shopify.com" },
    {
      name: "Colori",
      settings: [
        ["color_background", "Sfondo", t.colors.background], ["color_surface", "Superficie", t.colors.surface], ["color_text", "Testo", t.colors.text], ["color_muted", "Testo secondario", t.colors.mutedText],
        ["color_primary", "Primario", t.colors.primary], ["color_on_primary", "Testo su primario", t.colors.onPrimary], ["color_accent", "Accento", t.colors.accent], ["color_border", "Bordi", t.colors.border], ["color_sale", "Saldi", t.colors.sale],
      ].map(([id, label, def]) => ({ type: "color", id, label, default: def })),
    },
    {
      name: "Tipografia",
      settings: [
        { type: "font_picker", id: "type_header_font", label: "Font titoli", default: t.typography.heading.shopify },
        { type: "font_picker", id: "type_body_font", label: "Font testo", default: t.typography.body.shopify },
        { type: "select", id: "heading_weight", label: "Peso titoli", info: "Se il font scelto non ha questo peso, il tema usa quello del font.", default: String(headingWeight(t)), options: [{ value: "400", label: "Regular" }, { value: "500", label: "Medium" }, { value: "600", label: "Semibold" }, { value: "700", label: "Bold" }] },
        { type: "range", id: "heading_tracking", label: "Spaziatura lettere titoli (millesimi di em)", min: -40, max: 200, step: 5, default: headingTracking(t) },
        { type: "select", id: "heading_transform", label: "Maiuscole titoli", default: t.typography.heading.transform, options: [{ value: "none", label: "No" }, { value: "uppercase", label: "Sì" }] },
        { type: "range", id: "heading_scale", label: "Scala titoli (%)", min: 110, max: 160, step: 2, default: Math.round(t.typography.scale * 50) * 2 },
        { type: "range", id: "base_size", label: "Dimensione testo (px)", min: 14, max: 18, step: 1, default: t.typography.baseSize },
      ],
    },
    {
      name: "Layout",
      settings: [
        { type: "range", id: "radius", label: "Arrotondamento (px)", min: 0, max: 32, step: 1, default: t.radius },
        { type: "range", id: "spacing", label: "Spaziatura (%)", min: 75, max: 150, step: 5, default: Math.round(t.spacing * 20) * 5 },
        { type: "select", id: "button_style", label: "Stile pulsanti", default: t.buttonStyle, options: [{ value: "solid", label: "Pieno" }, { value: "outline", label: "Contorno" }, { value: "underline", label: "Sottolineato" }] },
        { type: "select", id: "image_ratio", label: "Formato immagini prodotto", default: t.imageRatio, options: [{ value: "portrait", label: "Verticale" }, { value: "square", label: "Quadrato" }, { value: "landscape", label: "Orizzontale" }] },
        { type: "range", id: "grid_columns", label: "Colonne griglia prodotti", min: 2, max: 5, step: 1, default: t.imageRatio === "landscape" ? 3 : 4 },
      ],
    },
    {
      name: "Effetti",
      settings: [
        { type: "select", id: "fx_light", label: "Effetti di luce", default: (t.fx ?? NO_FX).light, options: Object.entries(FX_LABELS.light).map(([value, label]) => ({ value, label })) },
        { type: "select", id: "fx_depth", label: "Profondità e 3D", default: (t.fx ?? NO_FX).depth, options: Object.entries(FX_LABELS.depth).map(([value, label]) => ({ value, label })) },
        { type: "paragraph", content: "Gli effetti si disattivano da soli per chi ha attivato \"riduci movimento\"; luce che segue il cursore e 3D solo su dispositivi con mouse." },
      ],
    },
  ];
}

function settingsData(spec: StoreSpec) {
  const t = spec.tokens;
  const current = {
    color_background: t.colors.background, color_surface: t.colors.surface, color_text: t.colors.text, color_muted: t.colors.mutedText, color_primary: t.colors.primary,
    color_on_primary: t.colors.onPrimary, color_accent: t.colors.accent, color_border: t.colors.border, color_sale: t.colors.sale,
    type_header_font: t.typography.heading.shopify, type_body_font: t.typography.body.shopify, heading_transform: t.typography.heading.transform,
    heading_weight: String(headingWeight(t)), heading_tracking: headingTracking(t),
    heading_scale: Math.round(t.typography.scale * 50) * 2, base_size: t.typography.baseSize, radius: t.radius, spacing: Math.round(t.spacing * 20) * 5,
    button_style: t.buttonStyle, image_ratio: t.imageRatio, grid_columns: t.imageRatio === "landscape" ? 3 : 4,
    fx_light: (t.fx ?? NO_FX).light, fx_depth: (t.fx ?? NO_FX).depth,
  };
  return { current, presets: { [spec.tokens.archetype]: current } };
}

const THEME_LIQUID = `<!doctype html>
<html lang="{{ request.locale.iso_code }}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <link rel="canonical" href="{{ canonical_url }}">
  <title>{{ page_title }}{% unless page_title contains shop.name %} &ndash; {{ shop.name }}{% endunless %}</title>
  {%- if page_description -%}<meta name="description" content="{{ page_description | escape }}">{%- endif -%}
  <meta name="theme-color" content="{{ settings.color_background }}">
  {% render 'meta-tags' %}
  <link rel="preconnect" href="https://fonts.shopifycdn.com" crossorigin>
  {%- liquid
    assign ratio = '1 / 1'
    if settings.image_ratio == 'portrait'
      assign ratio = '3 / 4'
    elsif settings.image_ratio == 'landscape'
      assign ratio = '4 / 3'
    endif
    assign header_font = settings.type_header_font | font_modify: 'weight', settings.heading_weight | default: settings.type_header_font
  -%}
  <style>
    {{ header_font | font_face: font_display: 'swap' }}
    {{ settings.type_body_font | font_face: font_display: 'swap' }}
    {{ settings.type_body_font | font_modify: 'weight', 'bold' | font_face: font_display: 'swap' }}
    .fs-root{
      --fs-bg: {{ settings.color_background }}; --fs-surface: {{ settings.color_surface }}; --fs-text: {{ settings.color_text }};
      --fs-muted: {{ settings.color_muted }}; --fs-primary: {{ settings.color_primary }}; --fs-on-primary: {{ settings.color_on_primary }};
      --fs-accent: {{ settings.color_accent }}; --fs-border: {{ settings.color_border }}; --fs-sale: {{ settings.color_sale }};
      --fs-font-heading: {{ settings.type_header_font.family }}, {{ settings.type_header_font.fallback_families }};
      --fs-font-body: {{ settings.type_body_font.family }}, {{ settings.type_body_font.fallback_families }};
      --fs-heading-weight: {{ header_font.weight }};
      --fs-heading-transform: {{ settings.heading_transform }};
      --fs-heading-tracking: {{ settings.heading_tracking | divided_by: 1000.0 }}em;
      --fs-scale: {{ settings.heading_scale | divided_by: 100.0 }};
      --fs-base: {{ settings.base_size }}px;
      --fs-radius: {{ settings.radius }}px;
      --fs-space: {{ settings.spacing | divided_by: 100.0 }};
      --fs-ratio: {{ ratio }};
    }
  </style>
  {{ 'base.css' | asset_url | stylesheet_tag }}
  {%- case settings.button_style -%}
    {%- when 'outline' -%}{{ 'buttons-outline.css' | asset_url | stylesheet_tag }}
    {%- when 'underline' -%}{{ 'buttons-underline.css' | asset_url | stylesheet_tag }}
    {%- else -%}{{ 'buttons-solid.css' | asset_url | stylesheet_tag }}
  {%- endcase -%}
  <script src="{{ 'theme.js' | asset_url }}" defer="defer"></script>
  {{ content_for_header }}
</head>
<body class="fs-root" data-fx-light="{{ settings.fx_light | default: 'none' }}" data-fx-depth="{{ settings.fx_depth | default: 'none' }}">
  <a class="fs-skip" href="#main">{{ 'ui.skip' | t }}</a>
  {% sections 'header-group' %}
  <main id="main" role="main" tabindex="-1">{{ content_for_layout }}</main>
  {% sections 'footer-group' %}
</body>
</html>
`;

/** Social sharing metadata and product structured data: only what the store itself documents. */
const META_TAGS = `{%- liquid
  assign og_title = page_title | default: shop.name
  assign og_type = 'website'
  assign og_description = page_description | default: shop.description | default: shop.name
  if request.page_type == 'product'
    assign og_type = 'product'
  elsif request.page_type == 'article'
    assign og_type = 'article'
  endif
-%}
{%- if request.page_type == 'index' -%}<script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":{{ shop.name | json }},"url":{{ request.origin | append: routes.root_url | json }}}</script>{%- endif -%}
<meta property="og:site_name" content="{{ shop.name | escape }}">
<meta property="og:url" content="{{ canonical_url }}">
<meta property="og:title" content="{{ og_title | escape }}">
<meta property="og:type" content="{{ og_type }}">
<meta property="og:description" content="{{ og_description | escape }}">
{%- if page_image -%}
  <meta property="og:image" content="https:{{ page_image | image_url: width: 1200 }}">
  <meta property="og:image:width" content="{{ page_image.width }}">
  <meta property="og:image:height" content="{{ page_image.height }}">
  <meta name="twitter:card" content="summary_large_image">
{%- else -%}
  <meta name="twitter:card" content="summary">
{%- endif -%}
{%- if request.page_type == 'product' and product -%}
  <meta property="og:price:amount" content="{{ product.price | money_without_currency | strip_html }}">
  <meta property="og:price:currency" content="{{ cart.currency.iso_code }}">
  <script type="application/ld+json">{{ product | structured_data }}</script>
{%- endif -%}
`;

const THEME_JS = `(()=>{
  const d=document;
  /* full-screen navigation drawer */
  const b=d.querySelector('[data-fs-burger]');const n=d.getElementById('fs-mobile-nav');
  if(b&&n){
    const close=()=>{n.hidden=true;b.setAttribute('aria-expanded','false');d.body.style.overflow='';b.focus();};
    b.addEventListener('click',()=>{n.hidden=false;b.setAttribute('aria-expanded','true');d.body.style.overflow='hidden';const c=n.querySelector('[data-fs-drawer-close]');if(c)c.focus();});
    n.querySelectorAll('[data-fs-drawer-close]').forEach((c)=>c.addEventListener('click',close));
    d.addEventListener('keydown',(e)=>{if(e.key==='Escape'&&!n.hidden)close();});
  }
  /* scroll reveal: content stays visible without JS, with reduced motion or without IntersectionObserver */
  const els=[...d.querySelectorAll('[data-motion] [data-reveal]')];
  if(els.length&&'IntersectionObserver' in window&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    const vh=innerHeight;els.forEach((el)=>{const r=el.getBoundingClientRect();if(r.top<vh&&r.bottom>0)el.classList.add('is-in');});
    d.documentElement.classList.add('fs-motion');
    const io=new IntersectionObserver((es)=>es.forEach((e)=>{if(e.isIntersecting){e.target.classList.add('is-in');io.unobserve(e.target);}}),{rootMargin:'0px 0px -6% 0px',threshold:0.06});
    els.forEach((el)=>{if(!el.classList.contains('is-in'))io.observe(el);});
  }
  /* product form: variants, quantity stepper, sticky add-to-cart bar on mobile */
  d.querySelectorAll('[data-fs-product-root]').forEach((root)=>{
    const add=root.querySelector('[data-fs-add]');
    root.querySelectorAll('[data-fs-qty]').forEach((q)=>q.addEventListener('click',()=>{const i=q.parentElement.querySelector('input');i.value=Math.min(99,Math.max(1,(parseInt(i.value,10)||1)+parseInt(q.dataset.fsQty,10)));}));
    const bar=root.querySelector('[data-fs-atc-bar]');
    if(bar&&add&&'IntersectionObserver' in window){new IntersectionObserver(([e])=>{bar.dataset.visible=String(!e.isIntersecting&&e.boundingClientRect.top<0);}).observe(add);}
    const data=root.querySelector('[data-fs-variants]');if(!data)return;const variants=JSON.parse(data.textContent);
    const idInput=root.querySelector('[data-fs-variant-id]');
    root.querySelectorAll('[data-fs-option]').forEach((r)=>r.addEventListener('change',()=>{
      const sel=[...root.querySelectorAll('[data-fs-option]:checked')].map((x)=>x.value);
      const v=variants.find((x)=>x.options.every((o,i)=>o===sel[i]));
      if(!v){add.disabled=true;if(add.dataset.labelSold)add.textContent=add.dataset.labelSold;return;}
      idInput.value=v.id;add.disabled=!v.available;
      if(add.dataset.labelAdd)add.textContent=v.available?add.dataset.labelAdd:add.dataset.labelSold;
      const u=new URL(location.href);u.searchParams.set('variant',v.id);history.replaceState({},'',u);
      /* price of the selected variant: rendered by Shopify (money format, compare-at, unit price), never computed here */
      const sid=root.dataset.fsSectionId;const price=root.querySelector('[data-fs-price]');
      if(sid&&price){const req=String(v.id);root.dataset.fsVariantReq=req;fetch(location.pathname+'?variant='+v.id+'&section_id='+encodeURIComponent(sid)).then((r)=>r.ok?r.text():'').then((html)=>{if(!html||root.dataset.fsVariantReq!==req)return;const fresh=new DOMParser().parseFromString(html,'text/html').querySelector('[data-fs-price]');if(fresh)price.innerHTML=fresh.innerHTML;}).catch(()=>{});}
    }));
  });
})();
(function(root){${FX_JS}})(document.body);`;

const PRODUCT_CARD = `{%- comment -%} Product card shared by grids. Params: product, index, feature, reveal. {%- endcomment -%}
<a class="fs-card{% if feature %} fs-card--feature{% endif %}" href="{{ product.url }}"{% if reveal %} data-reveal style="--i: {{ index | default: 0 }}"{% endif %}>
  <div class="fs-card__media">
    {%- if product.compare_at_price > product.price -%}<span class="fs-badge">{{ 'ui.sale' | t }}</span>{%- endif -%}
    {%- if product.featured_image != blank -%}{{ product.featured_image | image_url: width: 800 | image_tag: loading: 'lazy', widths: '300, 500, 800', alt: product.title }}{%- else -%}{{ 'product-1' | placeholder_svg_tag: 'fs-placeholder' }}{%- endif -%}
    {%- if product.images.size > 1 -%}{{ product.images[1] | image_url: width: 800 | image_tag: loading: 'lazy', widths: '300, 500, 800', alt: '', class: 'fs-card__alt' }}{%- endif -%}
  </div>
  {%- if product.type != blank -%}<p class="fs-card__type">{{ product.type | escape }}</p>{%- endif -%}
  <h3 class="fs-card__title">{{ product.title | escape }}</h3>
  {% render 'price', product: product %}
</a>
`;

const PRICE = `{%- liquid
  if variant == blank
    assign variant = product.selected_or_first_available_variant
  endif
-%}
<span class="fs-price{% if variant.compare_at_price > variant.price %} fs-price--sale{% endif %}">
  {%- if product.price_varies and variant == product.selected_or_first_available_variant -%}{{ 'ui.from' | t }} {{ product.price_min | money }}{%- else -%}{{ variant.price | money }}{%- endif -%}
  {%- if variant.compare_at_price > variant.price -%}<s>{{ variant.compare_at_price | money }}</s>{%- endif -%}
</span>
`;

export function compileTheme(spec: StoreSpec): ThemeFiles {
  const files: ThemeFiles = {};
  files["layout/theme.liquid"] = THEME_LIQUID;
  files["snippets/meta-tags.liquid"] = META_TAGS;
  files["assets/base.css"] = BASE_CSS + FX_CSS + "\n.fs-placeholder{width:100%;height:100%;background:var(--fs-surface);fill:var(--fs-muted)}\n";
  for (const [k, css] of Object.entries(BUTTON_CSS)) files[`assets/buttons-${k}.css`] = css;
  files["assets/theme.js"] = THEME_JS;
  files["snippets/product-card.liquid"] = PRODUCT_CARD;
  files["snippets/price.liquid"] = PRICE;
  for (const def of SECTIONS) files[`sections/${def.type}.liquid`] = renderSchema(def);

  // header / footer groups
  const home = spec.pages.find((p) => p.template === "index")!;
  const ann = home.sections.find((s) => s.type === "announcement-bar");
  files["sections/header-group.json"] = JSON.stringify({ type: "header", name: "Header", sections: { announcement: { type: "announcement-bar", settings: { text: String(ann?.settings.text ?? "") } }, header: { type: "header", settings: { menu: "main-menu", nav_style: String(ann?.settings.nav_style ?? "classic") } } }, order: ["announcement", "header"] }, null, 2);
  files["sections/footer-group.json"] = JSON.stringify({ type: "footer", name: "Footer", sections: { footer: { type: "footer", settings: { menu: "footer", tagline: spec.brand.tagline ?? "" } } }, order: ["footer"] }, null, 2);

  // templates
  for (const page of spec.pages) {
    const name = page.template === "page" && page.handle ? `templates/page.${page.handle}.json` : `templates/${page.template}.json`;
    files[name] = templateJson(page, spec);
  }
  if (!files["templates/page.json"]) files["templates/page.json"] = JSON.stringify({ sections: { main: { type: "main-page", settings: {} } }, order: ["main"] }, null, 2);
  files["templates/404.json"] = JSON.stringify({ sections: { main: { type: "main-404", settings: {} } }, order: ["main"] }, null, 2);
  files["templates/blog.json"] = JSON.stringify({ sections: { main: { type: "main-blog", settings: {} } }, order: ["main"] }, null, 2);
  files["templates/article.json"] = JSON.stringify({ sections: { main: { type: "main-article", settings: {} } }, order: ["main"] }, null, 2);
  files["templates/list-collections.json"] = JSON.stringify({ sections: { main: { type: "main-list-collections", settings: {} } }, order: ["main"] }, null, 2);
  files["templates/gift_card.liquid"] = `{%- layout none -%}<!doctype html><html lang="{{ request.locale.iso_code }}"><head><meta charset="utf-8"><title>{{ 'ui.giftCard' | t }}</title>{{ content_for_header }}</head><body><h1>{{ gift_card.balance | money }}</h1><p>{{ gift_card.code | format_code }}</p></body></html>`;

  // config
  files["config/settings_schema.json"] = JSON.stringify(settingsSchema(spec), null, 2);
  files["config/settings_data.json"] = JSON.stringify(settingsData(spec), null, 2);

  // locales: default + others
  const extraKeys = { "ui.sale": "Sale", "ui.from": "da", "ui.skip": "Vai al contenuto", "ui.giftCard": "Gift card", "ui.home": "Home", "ui.breadcrumb": "Percorso", "ui.min": "Min", "ui.max": "Max", "ui.apply": "Applica", "ui.email": "Email", "ui.emailPlaceholder": "nome@esempio.it", "ui.subscribed": "Iscrizione ricevuta. Grazie.", "ui.decrease": "Diminuisci quantità", "ui.increase": "Aumenta quantità" };
  const extraKeysEn = { "ui.from": "from", "ui.skip": "Skip to content", "ui.breadcrumb": "Breadcrumb", "ui.apply": "Apply", "ui.emailPlaceholder": "name@example.com", "ui.subscribed": "Subscription received. Thank you.", "ui.decrease": "Decrease quantity", "ui.increase": "Increase quantity" };
  for (const l of spec.locales) {
    const flat = { ...STRINGS.it, ...extraKeys, ...EXTRA_STRINGS.it, ...(l !== "it" ? { ...STRINGS.en, ...EXTRA_STRINGS.en, ...extraKeysEn } : {}), ...STRINGS[l], ...(spec.translations[l] ?? {}) };
    const isDefault = l === spec.locale;
    files[`locales/${l}${isDefault ? ".default" : ""}.json`] = JSON.stringify(nest(flat), null, 2);
  }
  return files;
}

/* ------------------------------------------------------- catalog export */

function csvCell(v: unknown) {
  const s = v == null ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export interface CsvOptions {
  includeDemo?: boolean;
  includeImages?: boolean; // only http(s) images with license brand-owned-pending/licensed/operator-uploaded (public URL)
}

/** Shopify product CSV (classic columns, accepted by Admin > Products > Import). */
export function productCsv(spec: StoreSpec, opts: CsvOptions = {}): { csv: string; warnings: string[] } {
  const warnings: string[] = [];
  const mfCols = spec.shopify.metafields.map((m) => ({ col: `${m.name} (product.metafields.${m.namespace}.${m.key})`, key: `${m.namespace}.${m.key}` }));
  const header = ["Handle", "Title", "Body (HTML)", "Vendor", "Type", "Tags", "Published", "Option1 Name", "Option1 Value", "Option2 Name", "Option2 Value", "Option3 Name", "Option3 Value", "Variant SKU", "Variant Inventory Policy", "Variant Fulfillment Service", "Variant Price", "Variant Compare At Price", "Variant Requires Shipping", "Variant Taxable", "Image Src", "Image Position", "Image Alt Text", "Status", ...mfCols.map((m) => m.col)];
  const rows: string[][] = [header];
  const collectionByProduct = new Map<string, string[]>();
  for (const c of spec.collections) if (c.kind === "category" && c.handle !== "all") for (const pid of c.productIds) collectionByProduct.set(pid, [...(collectionByProduct.get(pid) ?? []), c.title]);
  for (const p of spec.products) {
    if (p.isDemo && !opts.includeDemo) continue;
    const imgs = opts.includeImages ? p.images.filter((i) => /^https?:\/\//.test(i.url) && i.license !== "placeholder") : [];
    const noPrice = p.variants.some((v) => v.price == null);
    if (noPrice) warnings.push(`${p.title}: prezzo non documentato → esportato come bozza (draft), da completare.`);
    const status = p.isDemo || noPrice ? "draft" : "active";
    const opts3 = p.options.slice(0, 3);
    const n = Math.max(p.variants.length, imgs.length);
    for (let i = 0; i < n; i++) {
      const v = p.variants[i];
      const im = imgs[i];
      const first = i === 0;
      const row = [
        p.handle,
        first ? p.title : "",
        first ? (p.description ? `<p>${p.description.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p>` : "") : "",
        first ? p.vendor ?? spec.brand.name : "",
        first ? p.productType ?? "" : "",
        first ? [...p.tags, ...(collectionByProduct.get(p.id) ?? [])].filter((t, j, a) => a.indexOf(t) === j).join(", ") : "",
        first ? (status === "active" ? "TRUE" : "FALSE") : "",
        ...[0, 1, 2].flatMap((k) => (opts3[k] ? [first ? opts3[k].name : "", v ? v.options[opts3[k].name] ?? "" : ""] : [first && k === 0 && !opts3.length ? "Title" : "", v && k === 0 && !opts3.length ? "Default Title" : ""])),
        v?.sku ?? "",
        v ? "deny" : "",
        v ? "manual" : "",
        v ? (v.price?.amount ?? 0).toFixed(2) : "",
        v?.compareAtPrice ? v.compareAtPrice.amount.toFixed(2) : "",
        v ? (spec.features.digitalDelivery ? "FALSE" : "TRUE") : "",
        v ? "TRUE" : "",
        im?.url ?? "",
        im ? String(i + 1) : "",
        im?.alt ?? "",
        first ? status : "",
        ...mfCols.map((m) => (first ? p.metafields[m.key] ?? "" : "")),
      ];
      rows.push(row);
    }
  }
  return { csv: "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\n") + "\n", warnings };
}

/** Plan of store-level objects to create in the production step (via Admin API, after approval). */
export function storeSetupPlan(spec: StoreSpec) {
  return {
    menus: [
      { handle: "main-menu", title: "Main menu", items: spec.navigation.main.map((n) => ({ title: n.title, url: n.href, items: (n.children ?? []).map((c) => ({ title: c.title, url: c.href })) })) },
      { handle: "footer", title: "Footer", items: spec.navigation.footer.map((n) => ({ title: n.title, url: n.href })) },
    ],
    collections: spec.collections.filter((c) => c.handle !== "all").map((c) => ({ handle: c.handle, title: c.title, rule: c.kind === "new" ? { column: "TAG", relation: "EQUALS", condition: "new" } : { column: "TAG", relation: "EQUALS", condition: c.title } })),
    pages: spec.pages.filter((p) => p.template === "page" && p.handle).map((p) => ({ handle: p.handle, title: p.title, templateSuffix: p.handle })),
    metafieldDefinitions: spec.shopify.metafields.map((m) => ({ ownerType: "PRODUCT", namespace: m.namespace, key: m.key, name: m.name, type: m.type, pin: true })),
    locales: spec.locales,
    notes: ["Le immagini del concept non vengono caricate automaticamente: caricare su Shopify Files le immagini autorizzate e assegnarle nell'editor.", "I prodotti senza prezzo documentato sono importati come bozza."],
  };
}

export async function buildExportZip(spec: StoreSpec, opts: CsvOptions = {}): Promise<{ zip: Buffer; themeZip: Buffer; warnings: string[] }> {
  const files = compileTheme(spec);
  const theme = new JSZip();
  for (const [p, c] of Object.entries(files)) theme.file(p, c);
  const themeZip = await theme.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  const { csv, warnings } = productCsv(spec, opts);
  const bundle = new JSZip();
  bundle.file(`theme-${spec.projectId.slice(0, 8)}-v${spec.version}.zip`, themeZip);
  bundle.file("products.csv", csv);
  bundle.file("store-setup-plan.json", JSON.stringify(storeSetupPlan(spec), null, 2));
  bundle.file("store-spec.json", JSON.stringify(spec, null, 2));
  bundle.file("LEGGIMI.txt", [
    `Esportazione Shopify — ${spec.brand.name} (spec v${spec.version})`,
    "",
    "1. Tema: Admin Shopify > Negozio online > Temi > Aggiungi tema > Carica file zip (theme-*.zip). Oppure: shopify theme push --unpublished --path <cartella>",
    "2. Prodotti: Admin > Prodotti > Importa > products.csv (prodotti senza prezzo documentato arrivano in bozza).",
    "3. Menu, collezioni, pagine e metafield: vedere store-setup-plan.json (creazione automatica solo dopo approvazione).",
    "4. Immagini: caricare solo immagini autorizzate; nel tema sono previsti segnaposto finché non vengono assegnate.",
    "",
    ...warnings.map((w) => `ATTENZIONE: ${w}`),
  ].join("\n"));
  return { zip: await bundle.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }), themeZip, warnings };
}
