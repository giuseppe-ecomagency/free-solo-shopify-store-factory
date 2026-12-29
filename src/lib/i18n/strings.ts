import type { Locale } from "../schema/store";

type Dict = Record<string, string>;

const it: Dict = {
  "nav.shipping": "Spedizioni e resi", "nav.landing": "In evidenza",
  "contact.title": "Contattaci", "contact.text": "Scrivici per domande su prodotti, ordini e collaborazioni.", "contact.name": "Nome", "contact.email": "Email", "contact.message": "Messaggio", "contact.send": "Invia", "contact.sent": "Grazie, ti risponderemo al più presto.", "contact.demo": "Nella demo il modulo è disattivato: nello store Shopify i messaggi arrivano all’email del negozio.",
  "info.title": "Spedizioni, resi e pagamenti", "info.q1": "Quanto costa la spedizione?", "info.a1": "Da completare con il brand: costi di spedizione e corrieri per ogni zona.", "info.q2": "In quanto tempo arriva l’ordine?", "info.a2": "Da completare con il brand: tempi di preparazione e consegna per zona.", "info.q3": "Posso restituire un prodotto?", "info.a3": "Da completare con il brand: giorni per il reso, condizioni e costi. Il diritto di recesso UE è di almeno 14 giorni.", "info.q4": "Quali pagamenti accettate?", "info.a4": "Da completare con il brand: i metodi attivati in Shopify Payments o con altri fornitori.",
  "legal.privacy": "Privacy", "legal.refund": "Politica di rimborso", "legal.shipping": "Spedizioni", "legal.terms": "Termini di servizio",
  "nav.home": "Home", "nav.shop": "Shop", "nav.collections": "Collezioni", "nav.about": "Chi siamo", "nav.contact": "Contatti", "nav.new": "Novità", "nav.lookbook": "Lookbook", "nav.sizeGuide": "Guida taglie", "nav.faq": "FAQ",
  "ui.search": "Cerca", "ui.searchPlaceholder": "Cerca prodotti…", "ui.cart": "Carrello", "ui.addToCart": "Aggiungi al carrello", "ui.checkout": "Procedi all'acquisto", "ui.checkoutDisabled": "Checkout disattivato: questo è un concept dimostrativo", "ui.emptyCart": "Il carrello è vuoto", "ui.subtotal": "Subtotale", "ui.viewAll": "Vedi tutto", "ui.size": "Taglia", "ui.color": "Colore", "ui.sizeGuide": "Guida alle taglie", "ui.priceOnRequest": "Prezzo su richiesta", "ui.availabilityUnknown": "Disponibilità da confermare", "ui.youMayAlsoLike": "Potrebbe piacerti anche", "ui.completeTheLook": "Completa il look", "ui.shopTheLook": "Shop the look", "ui.results": "risultati", "ui.noResults": "Nessun risultato", "ui.filters": "Filtri", "ui.sort": "Ordina", "ui.newsletterTitle": "Resta aggiornato", "ui.newsletterText": "Novità, anteprime e storie dal brand.", "ui.subscribe": "Iscriviti", "ui.demoProduct": "Prodotto illustrativo", "ui.example": "esempio da confermare", "ui.quantity": "Quantità", "ui.remove": "Rimuovi", "ui.continueShopping": "Continua lo shopping", "ui.ingredients": "Ingredienti", "ui.dimensions": "Dimensioni", "ui.requestQuote": "Richiedi preventivo", "ui.faqTitle": "Domande frequenti", "ui.reviewsTitle": "Dicono di noi",
  "usp.shipping": "Spedizione tracciata", "usp.returns": "Resi semplici", "usp.secure": "Pagamenti sicuri", "usp.support": "Assistenza dedicata", "usp.sizeHelp": "Consulenza taglie", "usp.concierge": "Servizio concierge", "usp.giftWrap": "Confezione regalo", "usp.certified": "Gioielli certificati", "usp.samples": "Campioncini in omaggio", "usp.crueltyCheck": "Formule trasparenti", "usp.freshShipping": "Spedizione refrigerata", "usp.origin": "Origine tracciabile", "usp.giftBox": "Box regalo", "usp.whiteGlove": "Consegna e montaggio", "usp.madeToOrder": "Su misura", "usp.consult": "Consulenza d'arredo", "usp.warranty": "Garanzia", "usp.handmade": "Fatto a mano", "usp.instant": "Download immediato", "usp.updates": "Aggiornamenti inclusi", "usp.b2bPricing": "Listini riservati", "usp.fastQuote": "Preventivi rapidi",
  "cta.shop": "Scopri lo shop", "cta.discover": "Scopri la collezione", "cta.explore": "Esplora", "cta.book": "Prenota una consulenza",
  "demo.banner": "Concept dimostrativo non ufficiale realizzato da Free Solo per {brand}. Non è il sito del brand: prodotti, prezzi e testi possono essere illustrativi. Nessun acquisto è possibile.",
  "faq.q1": "Quanto tempo richiede la spedizione?", "faq.a1": "Tempi e costi verranno definiti con il brand prima della pubblicazione.", "faq.q2": "Posso effettuare un reso?", "faq.a2": "Le condizioni di reso saranno quelle ufficiali del brand.", "faq.q3": "Come posso contattarvi?", "faq.a3": "I contatti ufficiali saranno inseriti nello store definitivo.",
};

const en: Dict = {
  "nav.shipping": "Shipping & returns", "nav.landing": "Featured",
  "contact.title": "Contact us", "contact.text": "Write to us about products, orders and collaborations.", "contact.name": "Name", "contact.email": "Email", "contact.message": "Message", "contact.send": "Send", "contact.sent": "Thanks, we will get back to you soon.", "contact.demo": "The form is disabled in the demo: in the Shopify store messages go to the store email.",
  "info.title": "Shipping, returns and payments", "info.q1": "How much is shipping?", "info.a1": "To be completed with the brand: shipping rates and carriers for each area.", "info.q2": "How long does delivery take?", "info.a2": "To be completed with the brand: handling and delivery times by area.", "info.q3": "Can I return a product?", "info.a3": "To be completed with the brand: return window, conditions and costs. The EU withdrawal right is at least 14 days.", "info.q4": "Which payments do you accept?", "info.a4": "To be completed with the brand: methods enabled in Shopify Payments or other providers.",
  "legal.privacy": "Privacy", "legal.refund": "Refund policy", "legal.shipping": "Shipping", "legal.terms": "Terms of service",
  "nav.home": "Home", "nav.shop": "Shop", "nav.collections": "Collections", "nav.about": "About", "nav.contact": "Contact", "nav.new": "New in", "nav.lookbook": "Lookbook", "nav.sizeGuide": "Size guide", "nav.faq": "FAQ",
  "ui.search": "Search", "ui.searchPlaceholder": "Search products…", "ui.cart": "Cart", "ui.addToCart": "Add to cart", "ui.checkout": "Checkout", "ui.checkoutDisabled": "Checkout disabled: this is a demo concept", "ui.emptyCart": "Your cart is empty", "ui.subtotal": "Subtotal", "ui.viewAll": "View all", "ui.size": "Size", "ui.color": "Color", "ui.sizeGuide": "Size guide", "ui.priceOnRequest": "Price on request", "ui.availabilityUnknown": "Availability to be confirmed", "ui.youMayAlsoLike": "You may also like", "ui.completeTheLook": "Complete the look", "ui.shopTheLook": "Shop the look", "ui.results": "results", "ui.noResults": "No results", "ui.filters": "Filters", "ui.sort": "Sort", "ui.newsletterTitle": "Stay in the loop", "ui.newsletterText": "New arrivals, previews and stories.", "ui.subscribe": "Subscribe", "ui.demoProduct": "Illustrative product", "ui.example": "example, to be confirmed", "ui.quantity": "Quantity", "ui.remove": "Remove", "ui.continueShopping": "Continue shopping", "ui.ingredients": "Ingredients", "ui.dimensions": "Dimensions", "ui.requestQuote": "Request a quote", "ui.faqTitle": "FAQ", "ui.reviewsTitle": "What people say",
  "usp.shipping": "Tracked shipping", "usp.returns": "Easy returns", "usp.secure": "Secure payments", "usp.support": "Dedicated support", "usp.sizeHelp": "Size advice", "usp.concierge": "Concierge service", "usp.giftWrap": "Gift wrapping", "usp.certified": "Certified jewellery", "usp.samples": "Free samples", "usp.crueltyCheck": "Transparent formulas", "usp.freshShipping": "Chilled shipping", "usp.origin": "Traceable origin", "usp.giftBox": "Gift boxes", "usp.whiteGlove": "Delivery & assembly", "usp.madeToOrder": "Made to order", "usp.consult": "Interior advice", "usp.warranty": "Warranty", "usp.handmade": "Handmade", "usp.instant": "Instant download", "usp.updates": "Free updates", "usp.b2bPricing": "Trade pricing", "usp.fastQuote": "Fast quotes",
  "cta.shop": "Shop now", "cta.discover": "Discover the collection", "cta.explore": "Explore", "cta.book": "Book a consultation",
  "demo.banner": "Unofficial demo concept created by Free Solo for {brand}. This is not the brand's website: products, prices and copy may be illustrative. No purchase is possible.",
  "faq.q1": "How long does shipping take?", "faq.a1": "Shipping times and costs will be defined with the brand before launch.", "faq.q2": "Can I return an item?", "faq.a2": "Return conditions will follow the brand's official policy.", "faq.q3": "How can I contact you?", "faq.a3": "Official contacts will be added to the final store.",
};

const fr: Dict = { ...en,
  "nav.shop": "Boutique", "nav.collections": "Collections", "nav.about": "À propos", "nav.contact": "Contact", "nav.new": "Nouveautés", "nav.sizeGuide": "Guide des tailles",
  "ui.search": "Rechercher", "ui.searchPlaceholder": "Rechercher des produits…", "ui.cart": "Panier", "ui.addToCart": "Ajouter au panier", "ui.checkout": "Commander", "ui.checkoutDisabled": "Paiement désactivé : concept de démonstration", "ui.emptyCart": "Votre panier est vide", "ui.subtotal": "Sous-total", "ui.viewAll": "Tout voir", "ui.size": "Taille", "ui.color": "Couleur", "ui.sizeGuide": "Guide des tailles", "ui.priceOnRequest": "Prix sur demande", "ui.youMayAlsoLike": "Vous aimerez aussi", "ui.completeTheLook": "Compléter le look", "ui.newsletterTitle": "Restez informé", "ui.subscribe": "S'inscrire", "ui.demoProduct": "Produit illustratif", "ui.example": "exemple à confirmer",
  "cta.shop": "Découvrir la boutique", "cta.discover": "Découvrir la collection", "cta.explore": "Explorer",
  "demo.banner": "Concept de démonstration non officiel réalisé par Free Solo pour {brand}. Ce n'est pas le site de la marque. Aucun achat n'est possible.",
};
const de: Dict = { ...en,
  "nav.shop": "Shop", "nav.collections": "Kollektionen", "nav.about": "Über uns", "nav.contact": "Kontakt", "nav.new": "Neuheiten", "nav.sizeGuide": "Größentabelle",
  "ui.search": "Suche", "ui.searchPlaceholder": "Produkte suchen…", "ui.cart": "Warenkorb", "ui.addToCart": "In den Warenkorb", "ui.checkout": "Zur Kasse", "ui.checkoutDisabled": "Kasse deaktiviert: Demo-Konzept", "ui.emptyCart": "Ihr Warenkorb ist leer", "ui.subtotal": "Zwischensumme", "ui.viewAll": "Alle ansehen", "ui.size": "Größe", "ui.color": "Farbe", "ui.sizeGuide": "Größentabelle", "ui.priceOnRequest": "Preis auf Anfrage", "ui.youMayAlsoLike": "Das könnte Ihnen gefallen", "ui.completeTheLook": "Look vervollständigen", "ui.newsletterTitle": "Bleiben Sie informiert", "ui.subscribe": "Anmelden", "ui.demoProduct": "Beispielprodukt", "ui.example": "Beispiel, zu bestätigen",
  "cta.shop": "Jetzt shoppen", "cta.discover": "Kollektion entdecken", "cta.explore": "Entdecken",
  "demo.banner": "Inoffizielles Demo-Konzept von Free Solo für {brand}. Dies ist nicht die Website der Marke. Kein Kauf möglich.",
};
const es: Dict = { ...en,
  "nav.shop": "Tienda", "nav.collections": "Colecciones", "nav.about": "Nosotros", "nav.contact": "Contacto", "nav.new": "Novedades", "nav.sizeGuide": "Guía de tallas",
  "ui.search": "Buscar", "ui.searchPlaceholder": "Buscar productos…", "ui.cart": "Carrito", "ui.addToCart": "Añadir al carrito", "ui.checkout": "Finalizar compra", "ui.checkoutDisabled": "Pago desactivado: concepto de demostración", "ui.emptyCart": "Tu carrito está vacío", "ui.subtotal": "Subtotal", "ui.viewAll": "Ver todo", "ui.size": "Talla", "ui.color": "Color", "ui.sizeGuide": "Guía de tallas", "ui.priceOnRequest": "Precio a consultar", "ui.youMayAlsoLike": "También te puede gustar", "ui.completeTheLook": "Completa el look", "ui.newsletterTitle": "Mantente al día", "ui.subscribe": "Suscribirse", "ui.demoProduct": "Producto ilustrativo", "ui.example": "ejemplo por confirmar",
  "cta.shop": "Comprar ahora", "cta.discover": "Descubrir la colección", "cta.explore": "Explorar",
  "demo.banner": "Concepto de demostración no oficial creado por Free Solo para {brand}. No es la web de la marca. No es posible comprar.",
};

export const STRINGS: Record<Locale, Dict> = { it, en, fr, de, es };

export function t(locale: Locale, key: string, vars: Record<string, string> = {}): string {
  const s = STRINGS[locale]?.[key] ?? STRINGS.en[key] ?? STRINGS.it[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
}

export function bundle(locale: Locale): Dict {
  return { ...STRINGS.it, ...STRINGS.en, ...STRINGS[locale] };
}

/** @deprecated Legacy hero pools, no longer used by the Creative Director: copy comes from src/lib/copy/engine.ts (Sartorial Copy Engine). */
export const HERO_COPY: Record<Locale, Record<string, { h: string[]; s: string[] }>> = {
  it: {
    fashion: { h: ["La nuova stagione di {brand}", "Vesti il tuo stile, firmato {brand}", "{brand}: capi scelti per durare"], s: ["Nuovi arrivi, outfit pronti e una guida taglie per scegliere senza dubbi.", "Collezioni curate e outfit pronti da scoprire."] },
    luxury: { h: ["{brand}", "L'arte del dettaglio", "Atelier {brand}"], s: ["Una collezione che racconta materia, misura e tempo."] },
    jewelry: { h: ["Gioielli che raccontano chi sei", "{brand}: luce da indossare", "Pezzi da custodire"], s: ["Creazioni selezionate da scoprire e regalare."] },
    beauty: { h: ["La tua routine, firmata {brand}", "Bellezza consapevole"], s: ["Formule raccontate con trasparenza e consigli per ogni esigenza."] },
    skincare: { h: ["Pelle sana, routine semplice", "{brand}: skincare essenziale"], s: ["Trova la routine giusta per la tua pelle in pochi passaggi."] },
    food: { h: ["Il gusto autentico di {brand}", "Dalla nostra bottega alla tua tavola", "Sapori veri, da portare a casa"], s: ["Specialità selezionate e idee regalo dalla nostra bottega."] },
    furniture: { h: ["Spazi che ti somigliano", "{brand}: design per vivere la casa"], s: ["Arredi e complementi per ogni stanza della casa."] },
    default: { h: ["Benvenuti da {brand}", "{brand}, ora anche online", "Scopri il mondo {brand}"], s: ["Una selezione dei nostri prodotti, pensata per acquistare in modo semplice."] },
  },
  en: {
    fashion: { h: ["The new season by {brand}", "{brand}: pieces made to last"], s: ["New arrivals, ready-to-wear outfits and a size guide to shop with confidence."] },
    luxury: { h: ["{brand}", "The art of detail"], s: ["A collection about material, proportion and time."] },
    jewelry: { h: ["Jewellery that tells your story", "{brand}: light to wear"], s: ["Curated pieces to discover and to give."] },
    beauty: { h: ["Your routine, by {brand}"], s: ["Transparent formulas and advice for every need."] },
    skincare: { h: ["Healthy skin, simple routine"], s: ["Find the right routine for your skin in a few steps."] },
    food: { h: ["The authentic taste of {brand}", "From our shop to your table"], s: ["Selected specialities and gift ideas from our shop."] },
    furniture: { h: ["Spaces that feel like you"], s: ["Furniture and accessories for every room."] },
    default: { h: ["Welcome to {brand}", "Discover {brand}"], s: ["A selection of our products, made easy to shop."] },
  },
  fr: { default: { h: ["Bienvenue chez {brand}", "Découvrez {brand}"], s: ["Une sélection de nos produits, simple à acheter."] }, fashion: { h: ["La nouvelle saison {brand}"], s: ["Nouveautés, looks prêts à porter et guide des tailles."] } },
  de: { default: { h: ["Willkommen bei {brand}", "Entdecken Sie {brand}"], s: ["Eine Auswahl unserer Produkte, einfach einzukaufen."] }, fashion: { h: ["Die neue Saison von {brand}"], s: ["Neuheiten, Outfits und eine Größentabelle."] } },
  es: { default: { h: ["Bienvenido a {brand}", "Descubre {brand}"], s: ["Una selección de nuestros productos, fácil de comprar."] }, fashion: { h: ["La nueva temporada de {brand}"], s: ["Novedades, looks y guía de tallas."] } },
};
