/**
 * Shopify section library (Online Store 2.0). Each definition is the Liquid twin of a preview
 * component in components/store/render.tsx and uses the same CSS classes (components/css.ts).
 * The schema here is the single source used to (1) emit {% schema %} and (2) map StoreSpec settings
 * into templates/*.json, so the merchant can edit everything from the theme editor.
 */

export interface SettingDef {
  id: string;
  type: "text" | "textarea" | "richtext" | "url" | "collection" | "product_list" | "image_picker" | "select" | "range" | "checkbox" | "link_list" | "number";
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
const IMG = (expr: string, ph: string, w = 1200, extra = "") => `{%- if ${expr} != blank -%}{{ ${expr} | image_url: width: ${w} | image_tag: loading: 'lazy', widths: '400, 800, ${w}'${extra} }}{%- else -%}${PH(ph)}{%- endif -%}`;

export const SECTIONS: SectionDef[] = [
  {
    type: "announcement-bar", name: "Barra annunci", groups: ["header"],
    settings: [{ id: "text", type: "text", label: "Testo" }],
    liquid: `{%- if section.settings.text != blank -%}<div class="fs-announcement">{{ section.settings.text | escape }}</div>{%- endif -%}`,
  },
  {
    type: "header", name: "Header", tag: "header", class: "fs-header", groups: ["header"],
    settings: [{ id: "menu", type: "link_list", label: "Menu", default: "main-menu" }, { id: "logo", type: "image_picker", label: "Logo" }],
    liquid: `<div class="fs-container fs-header__inner">
  <nav class="fs-nav fs-nav--desktop" aria-label="{{ 'ui.menu' | t }}">
    {%- for link in section.settings.menu.links -%}
      <div class="fs-nav__item"><a href="{{ link.url }}">{{ link.title | escape }}</a>
      {%- if link.links.size > 0 -%}<div class="fs-nav__sub">{%- for child in link.links -%}<a href="{{ child.url }}">{{ child.title | escape }}</a>{%- endfor -%}</div>{%- endif -%}</div>
    {%- endfor -%}
  </nav>
  <button class="fs-icon-btn fs-burger" aria-expanded="false" aria-controls="fs-mobile-nav" data-fs-burger>
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg><span class="fs-sr-only">{{ 'ui.menu' | t }}</span>
  </button>
  <a class="fs-logo" href="{{ routes.root_url }}">{%- if section.settings.logo != blank -%}{{ section.settings.logo | image_url: width: 300 | image_tag: alt: shop.name }}{%- else -%}{{ shop.name | escape }}{%- endif -%}</a>
  <div class="fs-header__icons">
    <a class="fs-icon-btn" href="{{ routes.search_url }}" aria-label="{{ 'ui.search' | t }}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg></a>
    <a class="fs-icon-btn" href="{{ routes.cart_url }}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6 7h12l-1 13H7L6 7Z"/><path d="M9 7a3 3 0 0 1 6 0"/></svg><span class="fs-icon-label">{{ 'ui.cart' | t }}</span> <span data-cart-count>{{ cart.item_count }}</span></a>
  </div>
  <nav id="fs-mobile-nav" class="fs-mobile-nav" data-open="false" style="grid-column:1 / -1">
    {%- for link in section.settings.menu.links -%}<a href="{{ link.url }}">{{ link.title | escape }}</a>{%- for child in link.links -%}<a href="{{ child.url }}">— {{ child.title | escape }}</a>{%- endfor -%}{%- endfor -%}
  </nav>
</div>`,
  },
  {
    type: "hero", name: "Hero", preset: true,
    settings: [
      heading, { id: "subheading", type: "textarea", label: "Sottotitolo" }, img,
      { id: "cta_label", type: "text", label: "Testo pulsante" }, { id: "cta_link", type: "url", label: "Link pulsante" },
      { id: "layout", type: "select", label: "Layout", default: "split", options: [{ value: "split", label: "Diviso" }, { value: "full-bleed", label: "A tutto schermo" }, { value: "editorial", label: "Editoriale" }, { value: "framed", label: "Incorniciato" }] },
      { id: "overlay", type: "range", label: "Opacità overlay", min: 0, max: 80, step: 5, default: 30 },
    ],
    liquid: `{%- assign layout = section.settings.layout -%}
{%- capture media -%}<div class="fs-hero__media">${IMG("section.settings.image", "hero-apparel-1", 2000, ", fetchpriority: 'high'")}{%- if layout == 'full-bleed' -%}<div class="fs-hero__overlay" style="opacity: {{ section.settings.overlay | divided_by: 100.0 }}"></div>{%- endif -%}</div>{%- endcapture -%}
{%- capture content -%}<div class="fs-hero__content"><h1 class="fs-h1">{{ section.settings.heading | escape }}</h1><p class="fs-hero__sub">{{ section.settings.subheading | escape }}</p>{%- if section.settings.cta_label != blank -%}<a class="fs-btn" href="{{ section.settings.cta_link | default: routes.all_products_collection_url }}">{{ section.settings.cta_label | escape }}</a>{%- endif -%}</div>{%- endcapture -%}
<div class="fs-hero fs-hero--{{ layout }}">
{%- case layout -%}
  {%- when 'full-bleed' -%}{{ media }}<div class="fs-container" style="display:grid">{{ content }}</div>
  {%- when 'editorial' -%}<div class="fs-container">{{ content }}</div><div class="fs-container">{{ media }}</div>
  {%- else -%}<div class="fs-container fs-hero__grid">{{ content }}{{ media }}</div>
{%- endcase -%}
</div>`,
  },
  {
    type: "featured-collection", name: "Collezione in evidenza", preset: true,
    settings: [heading, { id: "collection", type: "collection", label: "Collezione" }, { id: "limit", type: "range", label: "Prodotti", min: 2, max: 12, step: 1, default: 8 }, { id: "show_view_all", type: "checkbox", label: "Mostra 'Vedi tutto'", default: true }],
    liquid: `{%- assign col = section.settings.collection -%}
{%- if col == blank and product -%}{%- assign col = product.collections.first -%}{%- endif -%}
<div class="fs-section"><div class="fs-container">
  <div class="fs-section-head"><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2>{%- if section.settings.show_view_all and col != blank -%}<a class="fs-link" href="{{ col.url }}">{{ 'ui.viewAll' | t }}</a>{%- endif -%}</div>
  <div class="fs-grid" style="--cols: {{ settings.grid_columns }}">
  {%- if col != blank -%}
    {%- for p in col.products limit: section.settings.limit -%}{%- unless p.id == product.id -%}{% render 'product-card', product: p %}{%- endunless -%}{%- endfor -%}
  {%- else -%}
    {%- for i in (1..4) -%}<div class="fs-card"><div class="fs-card__media">{{ 'product-' | append: i | placeholder_svg_tag: 'fs-placeholder' }}</div></div>{%- endfor -%}
  {%- endif -%}
  </div>
</div></div>`,
  },
  {
    type: "category-tiles", name: "Categorie", preset: true, maxBlocks: 8,
    settings: [heading],
    blocks: [{ type: "tile", name: "Categoria", settings: [{ id: "title", type: "text", label: "Titolo" }, { id: "collection", type: "collection", label: "Collezione" }, img] }],
    liquid: `<div class="fs-section"><div class="fs-container"><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2><div class="fs-tiles">
{%- for block in section.blocks -%}{%- assign c = block.settings.collection -%}
<a class="fs-tile" href="{{ c.url | default: routes.collections_url }}" {{ block.shopify_attributes }}>{%- if block.settings.image != blank -%}{{ block.settings.image | image_url: width: 800 | image_tag: loading: 'lazy' }}{%- elsif c.featured_image != blank -%}{{ c.featured_image | image_url: width: 800 | image_tag: loading: 'lazy' }}{%- else -%}${PH("collection-1")}{%- endif -%}<span class="fs-tile__label">{{ block.settings.title | default: c.title | escape }}</span></a>
{%- endfor -%}</div></div></div>`,
  },
  {
    type: "collection-list", name: "Elenco collezioni", preset: true, maxBlocks: 12, templates: ["index", "list-collections"],
    settings: [heading],
    blocks: [{ type: "collection", name: "Collezione", settings: [{ id: "collection", type: "collection", label: "Collezione" }, { id: "title", type: "text", label: "Titolo" }, img] }],
    liquid: `<div class="fs-section"><div class="fs-container"><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2><div class="fs-tiles">
{%- for block in section.blocks -%}{%- assign c = block.settings.collection -%}
<a class="fs-tile" href="{{ c.url | default: routes.collections_url }}" {{ block.shopify_attributes }}>{%- if block.settings.image != blank -%}{{ block.settings.image | image_url: width: 800 | image_tag: loading: 'lazy' }}{%- elsif c.featured_image != blank -%}{{ c.featured_image | image_url: width: 800 | image_tag: loading: 'lazy' }}{%- else -%}${PH("collection-2")}{%- endif -%}<span class="fs-tile__label">{{ block.settings.title | default: c.title | escape }}</span></a>
{%- endfor -%}</div></div></div>`,
  },
  {
    type: "image-with-text", name: "Immagine con testo", preset: true,
    settings: [heading, { id: "text", type: "textarea", label: "Testo" }, img, { id: "cta_label", type: "text", label: "Testo pulsante" }, { id: "cta_link", type: "url", label: "Link" }, { id: "image_position", type: "select", label: "Posizione immagine", default: "left", options: [{ value: "left", label: "Sinistra" }, { value: "right", label: "Destra" }] }],
    liquid: `<div class="fs-section"><div class="fs-container fs-iwt{% if section.settings.image_position == 'right' %} fs-iwt--right{% endif %}">
<div class="fs-iwt__media">${IMG("section.settings.image", "lifestyle-1")}</div>
<div><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2><p>{{ section.settings.text | escape | newline_to_br }}</p>{%- if section.settings.cta_label != blank -%}<a class="fs-btn" href="{{ section.settings.cta_link }}">{{ section.settings.cta_label | escape }}</a>{%- endif -%}</div>
</div></div>`,
  },
  {
    type: "rich-text", name: "Testo", preset: true,
    settings: [heading, { id: "text", type: "textarea", label: "Testo" }],
    liquid: `<div class="fs-section"><div class="fs-container" style="max-width:820px;text-align:center"><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2><p>{{ section.settings.text | escape | newline_to_br }}</p></div></div>`,
  },
  {
    type: "editorial-story", name: "Storia editoriale", preset: true, templates: ["index", "page"],
    settings: [{ id: "eyebrow", type: "text", label: "Occhiello" }, heading, { id: "text", type: "textarea", label: "Testo" }, img],
    liquid: `<div class="fs-section fs-story"><div class="fs-container fs-story__grid">
<div class="fs-story__media">${IMG("section.settings.image", "lifestyle-2")}</div>
<div><p class="fs-eyebrow">{{ section.settings.eyebrow | escape }}</p><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2><p class="fs-story__text">{{ section.settings.text | escape | newline_to_br }}</p></div>
</div></div>`,
  },
  {
    type: "lookbook", name: "Lookbook", preset: true, maxBlocks: 6,
    settings: [heading, { id: "text", type: "text", label: "Testo" }],
    blocks: [{ type: "look", name: "Look", settings: [{ id: "title", type: "text", label: "Titolo" }, img, { id: "products", type: "product_list", label: "Prodotti", limit: 6 }] }],
    liquid: `<div class="fs-section" id="lookbook"><div class="fs-container"><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2><p class="fs-muted">{{ section.settings.text | escape }}</p><div class="fs-looks">
{%- for block in section.blocks -%}<div class="fs-look" {{ block.shopify_attributes }}><div class="fs-look__media">{%- if block.settings.image != blank -%}{{ block.settings.image | image_url: width: 900 | image_tag: loading: 'lazy' }}{%- elsif block.settings.products.first.featured_image != blank -%}{{ block.settings.products.first.featured_image | image_url: width: 900 | image_tag: loading: 'lazy' }}{%- else -%}${PH("lifestyle-1")}{%- endif -%}</div><strong>{{ block.settings.title | escape }}</strong><div class="fs-look__items">{%- for p in block.settings.products -%}<a class="fs-chip" href="{{ p.url }}">{{ p.title | escape }}</a>{%- endfor -%}</div></div>{%- endfor -%}
</div></div></div>`,
  },
  {
    type: "shop-the-look", name: "Shop the look", preset: true,
    settings: [heading, img, { id: "products", type: "product_list", label: "Prodotti", limit: 6 }],
    liquid: `<div class="fs-section"><div class="fs-container fs-stl"><div class="fs-stl__media">${IMG("section.settings.image", "lifestyle-2")}</div>
<div><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2><div class="fs-stl__list">{%- for p in section.settings.products -%}<a class="fs-stl__row" href="{{ p.url }}">{%- if p.featured_image != blank -%}{{ p.featured_image | image_url: width: 200 | image_tag: loading: 'lazy' }}{%- else -%}${PH("product-1")}{%- endif -%}<span><span style="display:block">{{ p.title | escape }}</span>{% render 'price', product: p %}</span></a>{%- endfor -%}</div></div></div></div>`,
  },
  {
    type: "usp-bar", name: "Punti di forza", preset: true, maxBlocks: 6, templates: ["index", "page", "product", "collection"],
    settings: [],
    blocks: [{ type: "usp", name: "Punto di forza", settings: [{ id: "text", type: "text", label: "Testo" }] }],
    liquid: `<div class="fs-usp"><div class="fs-container"><ul class="fs-usp__list">{%- for block in section.blocks -%}<li {{ block.shopify_attributes }}>{{ block.settings.text | escape }}</li>{%- endfor -%}</ul></div></div>`,
  },
  {
    type: "testimonials", name: "Recensioni verificate", preset: true, maxBlocks: 6,
    settings: [heading],
    blocks: [{ type: "testimonial", name: "Recensione", settings: [{ id: "quote", type: "textarea", label: "Testo (solo recensioni reali)" }, { id: "author", type: "text", label: "Autore" }, { id: "source_url", type: "url", label: "Link alla fonte" }] }],
    liquid: `{%- if section.blocks.size > 0 -%}<div class="fs-section"><div class="fs-container"><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2><div class="fs-quotes">{%- for block in section.blocks -%}<blockquote class="fs-quote" {{ block.shopify_attributes }}>“{{ block.settings.quote | escape }}”<cite>{{ block.settings.author | escape }}{%- if block.settings.source_url != blank -%} · <a href="{{ block.settings.source_url }}" rel="nofollow noopener" target="_blank">{{ 'ui.source' | t }}</a>{%- endif -%}</cite></blockquote>{%- endfor -%}</div></div></div>{%- endif -%}`,
  },
  {
    type: "newsletter", name: "Newsletter", preset: true,
    settings: [heading, { id: "text", type: "text", label: "Testo" }],
    liquid: `<div class="fs-section fs-newsletter"><div class="fs-container"><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2><p>{{ section.settings.text | escape }}</p>
{%- form 'customer', id: 'fs-newsletter' -%}<input type="hidden" name="contact[tags]" value="newsletter"><label class="fs-sr-only" for="fs-nl-email">Email</label><input id="fs-nl-email" class="fs-input" type="email" name="contact[email]" required autocomplete="email" placeholder="email"><button class="fs-btn" type="submit">{{ 'ui.subscribe' | t }}</button>{%- if form.posted_successfully? -%}<p role="status">✓</p>{%- endif -%}{%- endform -%}
</div></div>`,
  },
  {
    type: "faq", name: "FAQ", preset: true, maxBlocks: 20, templates: ["index", "page"],
    settings: [heading],
    blocks: [{ type: "question", name: "Domanda", settings: [{ id: "question", type: "text", label: "Domanda" }, { id: "answer", type: "textarea", label: "Risposta" }] }],
    liquid: `<div class="fs-section"><div class="fs-container fs-faq" style="max-width:860px"><h2 class="fs-h2">{{ section.settings.heading | escape }}</h2>{%- for block in section.blocks -%}<details {{ block.shopify_attributes }}><summary>{{ block.settings.question | escape }}</summary><p>{{ block.settings.answer | escape | newline_to_br }}</p></details>{%- endfor -%}</div></div>`,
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
<div class="fs-footer__legal"><p>&copy; {{ 'now' | date: '%Y' }} {{ shop.name | escape }}</p>{{ powered_by_link }}</div></div>`,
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
        {%- when 'price_range' -%}<label>Min <input class="fs-input" type="number" name="{{ filter.min_value.param_name }}" value="{{ filter.min_value.value | money_without_currency | replace: ',', '' }}"></label><label>Max <input class="fs-input" type="number" name="{{ filter.max_value.param_name }}" value="{{ filter.max_value.value | money_without_currency | replace: ',', '' }}"></label><button class="fs-btn" type="submit">OK</button>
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
      { id: "gallery", type: "select", label: "Galleria", default: "stacked", options: [{ value: "stacked", label: "Verticale" }, { value: "carousel", label: "Carosello" }] },
    ],
    liquid: `{%- assign current = product.selected_or_first_available_variant -%}
<div class="fs-section"><div class="fs-container fs-product" data-fs-product-root>
  <div class="fs-gallery fs-gallery--{{ section.settings.gallery }}">{%- for media in product.media -%}<div class="fs-gallery__item">{{ media | image_url: width: 1400 | image_tag: loading: 'lazy', widths: '500, 900, 1400' }}</div>{%- else -%}<div class="fs-gallery__item">${PH("product-1")}</div>{%- endfor -%}</div>
  <div class="fs-product__info">
    {%- if product.vendor != blank -%}<p class="fs-eyebrow">{{ product.vendor | escape }}</p>{%- endif -%}
    <h1 class="fs-h2">{{ product.title | escape }}</h1>
    <div data-fs-price>{% render 'price', product: product, variant: current %}</div>
    {%- form 'product', product, class: 'fs-product__form', data-fs-product-form: '' -%}
      {%- unless product.has_only_default_variant -%}
        {%- for option in product.options_with_values -%}
          <fieldset class="fs-option" style="border:0;padding:0;margin:0"><legend style="font-weight:600;margin-bottom:8px">{{ option.name | escape }}</legend><div class="fs-option__values">
          {%- for value in option.values -%}<label class="fs-swatch" style="position:relative;display:inline-flex;align-items:center"><input type="radio" name="option-{{ forloop.parentloop.index0 }}" value="{{ value | escape }}"{% if option.selected_value == value %} checked{% endif %} data-fs-option="{{ forloop.parentloop.index0 }}">{{ value | escape }}</label>{%- endfor -%}
          </div></fieldset>
        {%- endfor -%}
      {%- endunless -%}
      <input type="hidden" name="id" value="{{ current.id }}" data-fs-variant-id>
      {%- if section.settings.show_size_guide and section.settings.size_guide_page != blank -%}<a class="fs-link" href="{{ section.settings.size_guide_page }}">{{ 'ui.sizeGuide' | t }}</a>{%- endif -%}
      <button class="fs-btn fs-btn--block" type="submit" name="add"{% unless current.available %} disabled{% endunless %} data-fs-add>{%- if current.available -%}{{ 'ui.addToCart' | t }}{%- else -%}{{ 'ui.soldOut' | t }}{%- endif -%}</button>
    {%- endform -%}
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
    liquid: `<div class="fs-section"><div class="fs-container"><h1 class="fs-h2">{{ section.settings.heading | default: 'ui.collections' | escape }}</h1><div class="fs-tiles">{%- for c in collections -%}<a class="fs-tile" href="{{ c.url }}">{%- if c.featured_image != blank -%}{{ c.featured_image | image_url: width: 800 | image_tag: loading: 'lazy' }}{%- else -%}${PH("collection-3")}{%- endif -%}<span class="fs-tile__label">{{ c.title | escape }}</span></a>{%- endfor -%}</div></div></div>`,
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
