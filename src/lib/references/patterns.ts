/**
 * Visual Reference Engine — curated pattern library.
 *
 * ORIGINAL, ABSTRACT design patterns written for this factory (hierarchy, type pairing logic, layout,
 * navigation, storytelling, visual merchandising, UX). They describe recurring solutions of good
 * e-commerce design per industry / subsector / positioning. No brand names, trademarks, copy, code or
 * assets of any third party are included or referenced: they are inspiration, never templates to copy.
 */
import type { StyleSignals } from "../social/feed";

type Positioning = "value" | "mid" | "premium" | "luxury";

export interface DesignPattern {
  id: string;
  label: string;
  industries: string[]; // industry ids (industry/registry.ts); "*" = any
  subsectors?: string[];
  positioning?: Positioning[];
  /** affinity with photographic evidence */
  affinity?: { subject?: ("product" | "person" | "scene" | "detail")[]; dark?: boolean; bright?: boolean; colorful?: boolean };
  hints: Pick<StyleSignals, "heroStyle" | "gridStyle" | "density" | "motion" | "storytelling">;
  hierarchy: string;
  typography: string;
  layout: string;
  navigation: string;
  storytelling: string;
  merchandising: string;
  ux: string;
}

export const PATTERNS: DesignPattern[] = [
  {
    id: "luxury-type-led", label: "Luxury: hero tipografico e silenzio visivo", industries: ["fashion", "luxury", "leather-accessories", "jewelry"], positioning: ["luxury"], affinity: { subject: ["product", "person"], bright: true },
    hints: { heroStyle: "type-led", gridStyle: "editorial", density: "airy", motion: "still", storytelling: "story-first" },
    hierarchy: "Un solo messaggio per schermata; il nome del brand domina, il prodotto arriva al secondo scroll.",
    typography: "Serif ad alto contrasto per i titoli, sans geometrica sottile per il testo; nomi prodotto in maiuscoletto con tracking ampio.",
    layout: "Ampio spazio bianco (margini ≥ 8% della larghezza), griglia editoriale a 2 colonne alternata a immagini a tutta pagina.",
    navigation: "Menu minimo (≤ 5 voci) con sottomenu testuali; ricerca e carrello come icone discrete.",
    storytelling: "Capitoli brevi su origine, materia e mano; nessuna urgenza commerciale.",
    merchandising: "Poche referenze per collezione, ordinate per storia e non per prezzo; prezzi in piccolo, mai barrati.",
    ux: "Una sola CTA per schermata, in stile outline; transizioni lente o assenti.",
  },
  {
    id: "fashion-editorial-lookbook", label: "Moda: lookbook editoriale", industries: ["fashion", "footwear"], positioning: ["premium", "mid"], affinity: { subject: ["person", "scene"] },
    hints: { heroStyle: "editorial", gridStyle: "asymmetric", density: "balanced", motion: "subtle", storytelling: "lookbook-first" },
    hierarchy: "Immagine di campagna prima del catalogo; il prodotto si scopre dentro il look.",
    typography: "Titoli grandi e brevi, body sans neutro; didascalie di styling in corpo piccolo.",
    layout: "Griglia asimmetrica che alterna verticali grandi e coppie di dettagli; ritmo 1-2-1.",
    navigation: "Menu per categoria + voce 'Lookbook' di primo livello; filtri taglia/colore sempre visibili nel catalogo.",
    storytelling: "Look completi con 'acquista il look' e note di styling.",
    merchandising: "Collezioni stagionali e capsule in evidenza; card prodotto con seconda immagine indossata al passaggio.",
    ux: "Guida taglie vicino al selettore; quick view nei look.",
  },
  {
    id: "streetwear-drop", label: "Streetwear: drop ad alta energia", industries: ["fashion", "footwear", "sports"], subsectors: ["streetwear", "sportswear", "fast-fashion"], positioning: ["value", "mid"], affinity: { colorful: true, subject: ["person", "scene"] },
    hints: { heroStyle: "cinematic", gridStyle: "uniform", density: "dense", motion: "expressive", storytelling: "product-first" },
    hierarchy: "Il drop corrente e la sua data dominano; prodotti subito sotto la piega.",
    typography: "Display condensato maiuscolo per i titoli, sans robusta per il resto; numeri grandi per countdown e taglie.",
    layout: "Griglia densa a 4 colonne su desktop, 2 su mobile; banner a tutta larghezza tra le sezioni.",
    navigation: "Voci 'Nuovi arrivi' e 'Drop' per prime; header sticky con carrello sempre visibile.",
    storytelling: "Community e uscite: la storia è il calendario dei drop.",
    merchandising: "Badge 'nuovo'/'ultimi pezzi' solo se documentati; ordinamento per novità.",
    ux: "Aggiunta al carrello dalla griglia; selettore taglia a pulsanti.",
  },
  {
    id: "minimal-product-grid", label: "Minimal: prodotto protagonista", industries: ["*"], positioning: ["mid", "premium"], affinity: { subject: ["product"], bright: true },
    hints: { heroStyle: "split", gridStyle: "uniform", density: "balanced", motion: "subtle", storytelling: "product-first" },
    hierarchy: "Proposta di valore in una riga, poi categorie e best seller.",
    typography: "Una sola famiglia sans in due pesi; scala tipografica contenuta (≈1.25).",
    layout: "Hero diviso testo/immagine; griglia uniforme a 3-4 colonne con packshot su fondo coerente.",
    navigation: "Mega menu per categorie solo se > 12 categorie; breadcrumb nelle pagine profonde.",
    storytelling: "Breve blocco 'perché noi' con 3 vantaggi verificabili.",
    merchandising: "Packshot omogenei (stesso fondo e proporzione) per confronto immediato.",
    ux: "Filtri essenziali, ordinamento visibile, CTA piena ad alto contrasto.",
  },
  {
    id: "artisan-craft-story", label: "Artigianato: il processo come racconto", industries: ["artisan", "food", "furniture", "stationery", "leather-accessories", "jewelry"], affinity: { subject: ["detail", "person", "scene"] },
    hints: { heroStyle: "split", gridStyle: "editorial", density: "balanced", motion: "subtle", storytelling: "craft-first" },
    hierarchy: "Mani, materia e luogo prima del catalogo; il prodotto è la conclusione del racconto.",
    typography: "Serif calda per i titoli, sans umanista per il testo; citazioni del maker in corsivo.",
    layout: "Sequenze immagine-testo alternate (dettaglio materia / gesto / risultato); griglia a 3 colonne per i prodotti.",
    navigation: "Voci 'Laboratorio' o 'Il processo' accanto al catalogo.",
    storytelling: "Passi del processo numerati, con tempi e materiali dichiarati dal brand.",
    merchandising: "Pezzi unici e piccoli lotti evidenziati solo se dichiarati; varianti di finitura con campioni materici.",
    ux: "Personalizzazione e note d'ordine visibili; tempi di produzione nella scheda.",
  },
  {
    id: "food-sensory", label: "Food: sensoriale e territoriale", industries: ["food"], affinity: { subject: ["detail", "scene", "product"], colorful: true },
    hints: { heroStyle: "cinematic", gridStyle: "uniform", density: "balanced", motion: "subtle", storytelling: "story-first" },
    hierarchy: "Gusto e territorio nell'hero, poi categorie per occasione d'uso.",
    typography: "Serif o slab amichevole per i titoli, sans leggibile per ingredienti e formati.",
    layout: "Hero a tutta larghezza con foto ravvicinata; griglia a 3 colonne con formati e pesi in vista.",
    navigation: "Categorie per prodotto e per occasione (regali, dispensa); pagina 'Territorio'.",
    storytelling: "Produttori, stagionalità e ricette come contenuto di supporto.",
    merchandising: "Box e confezioni regalo come bundle; abbinamenti suggeriti.",
    ux: "Ingredienti/allergeni in schede espandibili; abbonamento solo per prodotti di consumo.",
  },
  {
    id: "beauty-clean-ritual", label: "Beauty: rituale pulito", industries: ["beauty", "skincare"], affinity: { subject: ["product", "detail"], bright: true },
    hints: { heroStyle: "editorial", gridStyle: "uniform", density: "airy", motion: "subtle", storytelling: "product-first" },
    hierarchy: "Beneficio principale in evidenza, poi routine per esigenza.",
    typography: "Sans morbida o serif leggera; molto interlinea; etichette ingredienti in maiuscoletto.",
    layout: "Fondi chiari e tinte pastello dal brand; texture di prodotto ravvicinate come separatori.",
    navigation: "Acquisto per esigenza (pelle, capelli) e per categoria.",
    storytelling: "Rituale in 3 passi con i prodotti del brand.",
    merchandising: "Kit/routine come bundle; formati da viaggio accanto ai pieni.",
    ux: "INCI completo in scheda; filtri per esigenza; campioni solo se offerti.",
  },
  {
    id: "home-immersive-rooms", label: "Casa e arredo: ambienti immersivi", industries: ["furniture", "gardening"], affinity: { subject: ["scene"] },
    hints: { heroStyle: "cinematic", gridStyle: "immersive", density: "airy", motion: "subtle", storytelling: "lookbook-first" },
    hierarchy: "Ambiente completo prima del singolo pezzo; acquisto per stanza.",
    typography: "Sans geometrica pulita con titoli ampi; misure in tabelle chiare.",
    layout: "Immagini ambientate a tutta larghezza con punti cliccabili; griglia a 2-3 colonne con formato orizzontale.",
    navigation: "Per stanza e per categoria; ispirazioni come voce di primo livello.",
    storytelling: "Progetti e ambienti, materiali e finiture.",
    merchandising: "Shop the room; varianti di finitura con campioni.",
    ux: "Dimensioni e tempi di consegna in evidenza; CTA preventivo per pezzi su misura.",
  },
  {
    id: "jewelry-detail-macro", label: "Gioielli: macro e luce", industries: ["jewelry", "luxury"], affinity: { subject: ["detail", "product", "person"] },
    hints: { heroStyle: "editorial", gridStyle: "editorial", density: "airy", motion: "still", storytelling: "craft-first" },
    hierarchy: "Dettaglio macro del pezzo, poi indossato; materiali e titolo del metallo in chiaro.",
    typography: "Serif sottile per i titoli, sans piccola con tracking; prezzi discreti.",
    layout: "Griglia a 2 colonne con alternanza macro/indossato; molto spazio intorno al prodotto.",
    navigation: "Per tipologia (anelli, collane…) e per materiale.",
    storytelling: "Lavorazione e materia: incastonatura, finitura, provenienza dichiarata.",
    merchandising: "Collezioni piccole; abbinamenti (set) suggeriti.",
    ux: "Guida misure anello; incisione/personalizzazione se offerta.",
  },
  {
    id: "tech-spec-clarity", label: "Tecnologia: chiarezza e confronto", industries: ["electronics", "automotive", "digital"], affinity: { subject: ["product"], bright: true },
    hints: { heroStyle: "split", gridStyle: "uniform", density: "balanced", motion: "subtle", storytelling: "product-first" },
    hierarchy: "Prodotto + beneficio + specifica chiave; poi confronto tra modelli.",
    typography: "Sans tecnica con numeri tabulari; scala contenuta; titoli brevi.",
    layout: "Hero diviso; schede specifiche in tabelle; griglia uniforme a 4 colonne.",
    navigation: "Per categoria e per compatibilità; ricerca prominente.",
    storytelling: "Problema → soluzione → specifiche verificabili.",
    merchandising: "Accessori compatibili come cross-sell; bundle.",
    ux: "Confronto, FAQ tecniche, garanzia solo se documentata.",
  },
  {
    id: "playful-mosaic", label: "Giocoso: mosaico colorato", industries: ["toys", "pet", "stationery", "food"], positioning: ["value", "mid"], affinity: { colorful: true, subject: ["scene", "person"] },
    hints: { heroStyle: "mosaic", gridStyle: "asymmetric", density: "balanced", motion: "expressive", storytelling: "lookbook-first" },
    hierarchy: "Colore e personaggi per primi; categorie grandi e riconoscibili.",
    typography: "Sans arrotondata pesante per i titoli; corpo ampio e leggibile.",
    layout: "Mosaico di tessere di dimensioni diverse; angoli morbidi; fondi colorati dal brand.",
    navigation: "Per età/animale/occasione con icone.",
    storytelling: "Momenti d'uso e community (foto autorizzate).",
    merchandising: "Idee regalo e fasce di prezzo come collezioni.",
    ux: "CTA grandi, filtri semplici, micro-animazioni brevi e disattivabili.",
  },
  {
    id: "organic-fresh", label: "Naturale: fresco e trasparente", industries: ["food", "skincare", "gardening", "pet"], affinity: { bright: true, subject: ["product", "scene", "detail"] },
    hints: { heroStyle: "split", gridStyle: "uniform", density: "airy", motion: "subtle", storytelling: "story-first" },
    hierarchy: "Origine e trasparenza in primo piano; certificazioni solo se dichiarate.",
    typography: "Sans umanista arrotondata; titoli in peso medio.",
    layout: "Fondi chiari con verdi/terre del brand; molto respiro; immagini con luce naturale.",
    navigation: "Per categoria e per esigenza; pagina sostenibilità.",
    storytelling: "Filiera, ingredienti e persone, con fonti.",
    merchandising: "Formati famiglia e ricariche; abbonamenti per consumo.",
    ux: "Ingredienti e origine sempre a un clic; nessuna claim non documentata.",
  },
  {
    id: "vintage-archive", label: "Vintage e second hand: archivio curato", industries: ["fashion", "furniture", "books"], subsectors: ["vintage", "second-hand"], affinity: { subject: ["product", "detail"] },
    hints: { heroStyle: "mosaic", gridStyle: "asymmetric", density: "balanced", motion: "still", storytelling: "story-first" },
    hierarchy: "Novità dell'archivio e pezzi unici; condizioni e misure sempre visibili.",
    typography: "Serif con carattere o mono per le schede d'archivio; etichette in stile catalogo.",
    layout: "Griglia asimmetrica con schede-reperto; foto di dettaglio delle condizioni.",
    navigation: "Per epoca, categoria e taglia reale.",
    storytelling: "La storia del pezzo e della selezione.",
    merchandising: "Pezzo unico = una sola quantità; 'appena arrivati' come collezione.",
    ux: "Misure reali e condizioni in tabella; avviso disponibilità unica.",
  },
  {
    id: "ceremony-emotional", label: "Cerimonia: emozionale e consulenziale", industries: ["fashion", "jewelry"], subsectors: ["ceremony"], positioning: ["premium", "luxury"], affinity: { subject: ["person"], bright: true },
    hints: { heroStyle: "editorial", gridStyle: "editorial", density: "airy", motion: "subtle", storytelling: "lookbook-first" },
    hierarchy: "Emozione e appuntamento in atelier prima dell'acquisto online.",
    typography: "Serif romantica per i titoli; sans leggera per il testo.",
    layout: "Grandi verticali indossati; griglia a 2 colonne; molto bianco caldo.",
    navigation: "Collezioni, atelier/appuntamento, guida.",
    storytelling: "Momenti e consulenza; testimonianze solo se reali e con fonte.",
    merchandising: "Collezioni per stile; accessori abbinati.",
    ux: "CTA 'prenota appuntamento' affiancata all'acquisto.",
  },
  {
    id: "b2b-catalog-efficiency", label: "B2B: catalogo efficiente", industries: ["b2b", "automotive"], affinity: { subject: ["product"] },
    hints: { heroStyle: "split", gridStyle: "uniform", density: "dense", motion: "still", storytelling: "product-first" },
    hierarchy: "Ricerca e categorie prima di tutto; vantaggi per rivenditori.",
    typography: "Sans neutra, numeri tabulari, gerarchia netta.",
    layout: "Liste dense con codici e formati; griglia uniforme a 4-5 colonne.",
    navigation: "Mega menu per categoria, ricerca per codice.",
    storytelling: "Affidabilità e servizio, con dati verificabili.",
    merchandising: "Ordini rapidi per codice, listini su richiesta.",
    ux: "CTA 'richiedi preventivo', download schede tecniche.",
  },
  {
    id: "cinematic-mood", label: "Cinematico: atmosfera scura", industries: ["*"], affinity: { dark: true, subject: ["person", "scene"] },
    hints: { heroStyle: "cinematic", gridStyle: "immersive", density: "balanced", motion: "subtle", storytelling: "lookbook-first" },
    hierarchy: "Immagine a tutto schermo con titolo breve sovrapposto; il catalogo arriva con ritmo lento.",
    typography: "Titoli chiari su fondo scuro, peso medio, tracking leggermente ampio.",
    layout: "Sezioni a tutta altezza alternate a griglie su fondo scuro o neutro profondo.",
    navigation: "Header trasparente sull'hero, poi solido; menu essenziale.",
    storytelling: "Sequenze di immagini come scene di un racconto.",
    merchandising: "Prodotti presentati in scena prima che in griglia.",
    ux: "Contrasto testo verificato (≥ 4.5:1); niente autoplay audio.",
  },
  {
    id: "bright-airy-editorial", label: "Luminoso: editoriale arioso", industries: ["*"], affinity: { bright: true, subject: ["product", "detail"] },
    hints: { heroStyle: "editorial", gridStyle: "editorial", density: "airy", motion: "still", storytelling: "product-first" },
    hierarchy: "Prodotto isolato e molto spazio; un titolo, una riga, una CTA.",
    typography: "Contrasto di scala forte tra titolo e testo; pochi pesi.",
    layout: "Griglia editoriale con alternanza 1 grande + 2 piccoli; margini generosi.",
    navigation: "Menu breve, ricerca visibile.",
    storytelling: "Dettagli di prodotto come capitoli.",
    merchandising: "Packshot su fondo chiaro coerente, una seconda immagine di dettaglio.",
    ux: "Card pulite, prezzo e nome in evidenza, aggiunta rapida.",
  },
  {
    id: "community-social-proof", label: "Community: social-first", industries: ["*"], positioning: ["value", "mid"], affinity: { subject: ["person", "scene"], colorful: true },
    hints: { heroStyle: "mosaic", gridStyle: "asymmetric", density: "dense", motion: "expressive", storytelling: "lookbook-first" },
    hierarchy: "Contenuti della community (autorizzati) vicino ai prodotti; formati verticali.",
    typography: "Sans espressiva, titoli brevi in stile post.",
    layout: "Formati verticali 4:5, mosaico di contenuti, caroselli orizzontali su mobile.",
    navigation: "Bottom-friendly su mobile; collezioni brevi.",
    storytelling: "Persone reali e momenti d'uso.",
    merchandising: "Prodotti taggati nei contenuti; best seller documentati.",
    ux: "Ottimizzato per traffico da social: caricamento rapido, CTA sticky su mobile.",
  },
];

/** Takeaways (≤ 8, ≤ 200 chars) derived from a pattern, for `styleSignals.references`. */
export function patternTakeaways(p: DesignPattern): string[] {
  return [p.hierarchy, p.typography, p.layout, p.navigation, p.storytelling, p.merchandising, p.ux].map((t) => (t.length > 200 ? t.slice(0, 199) + "…" : t)).slice(0, 8);
}
