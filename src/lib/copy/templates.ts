/**
 * Sartorial Copy Engine — template library.
 *
 * Rules every template follows (checked by tests/unit/copy-*.test.ts):
 *  - no claim that is not carried by a fact slot: materials, places, processes, years, products are only
 *    ever mentioned through {slots} filled from the brand's own words;
 *  - Italian: no article/adjective that must agree with the brand name or with a product noun
 *    (products are used bare, in lists, with invariant prepositions: "in", "con", "da", "per");
 *  - claim-free templates talk about the act of choosing/using, never about quality, origin or service;
 *  - no stock phrases from lint.ts CLICHES.
 *
 * Slots: {brand} {Products}/{products} {PairedProducts}/{pairedProducts} {withMaterial} {Material}/{material}
 * {placeFrom} {placeIn} {PlaceThe}/{placeThe} {ProcessNoun}/{processNoun} {ProcessLabel}/{processLabel} {processAdv}
 * {Inspiration}/{inspiration} {inspirationPrep} {audience} {WorkshopOurs}/{workshopOurs} {workshopInOurs} {WorkshopFrom}
 * {since} {Since} {signature} {coll} — capitalised name = sentence-initial form.
 */
export type Family = "fashion" | "jewelry" | "beauty" | "food" | "home" | "craft" | "tech" | "play" | "general";
export type Tone = "luxury" | "value" | "playful" | "craft" | "technical" | "warm";

export interface Tpl {
  id: string;
  t: string;
  fam?: Family[];
  tone?: Tone[];
  notTone?: Tone[];
  /** fact ids (regex) that must be present in the context */
  needs?: RegExp;
}

export type Slot =
  | "headline" | "sub" | "announcement" | "eyebrow" | "storyHeading" | "storyLead" | "storyBody" | "storyClose"
  | "featuredHeading" | "featuredSub" | "categoriesHeading" | "lookbookHeading" | "lookbookText" | "newsletterHeading" | "newsletterText"
  | "faqHeading" | "faqText" | "cta" | "ctaSecondary" | "collection" | "collectionNew" | "collectionAll" | "collectionGift" | "emptyCart" | "newsletterNote" | "sizeGuideNote" | "searchPlaceholder";

type Lib = Partial<Record<Slot, Tpl[]>>;

const T = (id: string, t: string, o: Omit<Tpl, "id" | "t"> = {}): Tpl => ({ id, t, ...o });
const F = (...f: Family[]) => f;

/* =================================================================== ITALIANO */
const it: Lib = {
  headline: [
    // ---- fact-led (any family)
    T("h.pm", "{PairedProducts} {withMaterial}"),
    T("h.pm.brand", "{PairedProducts} {withMaterial}, da {brand}", { notTone: ["luxury"] }),
    T("h.pp", "{Products} {placeFrom}"),
    T("h.place.secondo", "{PlaceThe}, secondo {brand}", { notTone: ["value", "technical"] }),
    T("h.mat.secondo", "{Material}, secondo {brand}", { fam: F("fashion", "jewelry", "home", "craft"), notTone: ["value"] }),
    T("h.proc.secondo", "{ProcessLabel}, secondo {brand}", { notTone: ["value", "playful"] }),
    T("h.proc.adv", "{brand}, {processAdv}", { tone: ["luxury", "craft", "warm"] }),
    T("h.insp.wear", "{Inspiration} da indossare", { fam: F("jewelry", "fashion") }),
    T("h.insp.mat", "{Inspiration}, in {material}", { fam: F("jewelry", "fashion", "home", "craft") }),
    T("h.aud", "{Products} {audience}"),
    T("h.aud.brand", "{brand}, {audience}", { tone: ["luxury", "warm", "craft"] }),
    T("h.since", "{brand}, {since}"),
    T("h.ws", "{WorkshopFrom} alla tua tavola", { fam: F("food") }),
    T("h.ws.home", "{WorkshopFrom} a casa tua", { fam: F("home", "craft", "fashion", "jewelry") }),
    T("h.food.place", "{brand}: {placeThe} da mettere in tavola", { fam: F("food") }),
    T("h.food.prod", "{Products}: la dispensa di {brand}", { fam: F("food") }),
    T("h.home.proc", "La casa {processAdv}, secondo {brand}", { fam: F("home"), needs: /proc:su-misura/ }),
    T("h.fashion.proc", "{brand}: capi {processAdv}", { fam: F("fashion"), needs: /proc:(edizione-limitata|su-misura|vintage|seconda-mano|fatto-mano|taglio-mano|cucito-mano)/ }),
    // ---- claim-free, by family
    T("h.fa.1", "Il guardaroba di {brand}, un capo alla volta", { fam: F("fashion"), notTone: ["luxury", "value"] }),
    T("h.fa.2", "{brand}: capi da scegliere con calma", { fam: F("fashion"), notTone: ["value", "playful"] }),
    T("h.fa.3", "{brand}, da vicino", { fam: F("fashion", "jewelry", "craft"), tone: ["luxury"] }),
    T("h.fa.4", "Filtra, confronta, scegli: {brand} in pochi passaggi", { fam: F("fashion", "general", "tech"), tone: ["value"] }),
    T("h.fa.5", "{brand}: vestiti per correre, saltare, crescere", { fam: F("fashion"), tone: ["playful"] }),
    T("h.fa.6", "{brand}: capi con una storia da continuare", { fam: F("fashion"), needs: /proc:(vintage|seconda-mano)/ }),
    T("h.je.1", "Un gioiello di {brand}, per te o da regalare", { fam: F("jewelry"), notTone: ["luxury"] }),
    T("h.je.2", "{brand}: luce da portare addosso", { fam: F("jewelry") }),
    T("h.je.3", "Gioielli da scegliere da vicino, da {brand}", { fam: F("jewelry"), notTone: ["luxury"] }),
    T("h.be.1", "La routine di {brand}, un gesto alla volta", { fam: F("beauty") }),
    T("h.be.2", "{brand}: leggi la formula, poi scegli", { fam: F("beauty"), tone: ["value", "technical", "warm"] }),
    T("h.be.3", "{brand}, sulla pelle", { fam: F("beauty"), tone: ["luxury"] }),
    T("h.fo.1", "La dispensa di {brand}, da aprire a casa tua", { fam: F("food") }),
    T("h.fo.2", "{brand}: da mettere in tavola, da regalare", { fam: F("food"), notTone: ["luxury"] }),
    T("h.fo.3", "{brand}, a tavola", { fam: F("food"), tone: ["luxury"] }),
    T("h.ho.1", "La casa, secondo {brand}", { fam: F("home") }),
    T("h.ho.2", "{brand}: misura la stanza, poi scegli", { fam: F("home"), notTone: ["luxury"] }),
    T("h.ho.3", "Stanze da vivere, pezzi da {brand}", { fam: F("home"), notTone: ["luxury", "technical"] }),
    T("h.cr.1", "Gli oggetti di {brand}, uno per uno", { fam: F("craft") }),
    T("h.cr.2", "{brand}: cose da usare, cose da regalare", { fam: F("craft", "general"), notTone: ["luxury"] }),
    T("h.te.1", "{brand}: specifiche chiare, scelta semplice", { fam: F("tech") }),
    T("h.te.2", "{brand}: confronta, poi scegli", { fam: F("tech", "general") }),
    T("h.pl.1", "{brand}: giochi da scartare insieme", { fam: F("play") }),
    T("h.pl.2", "Si gioca da {brand}", { fam: F("play"), tone: ["playful"] }),
    T("h.ge.1", "{brand}, da sfogliare con calma", { fam: F("general", "craft", "home") }),
    T("h.ge.2", "Il catalogo di {brand}, finalmente da sfogliare", { fam: F("general", "tech", "play"), notTone: ["luxury"] }),
  ],
  sub: [
    T("s.sig", "{signature}"),
    T("s.pm.adv", "{PairedProducts} {withMaterial}, {processAdv}."),
    T("s.proc.ws", "{ProcessNoun}, {workshopInOurs}. Il resto lo scegli tu, con calma."),
    T("s.fa.pm", "{PairedProducts} {withMaterial}: guarda i dettagli da vicino e scegli la taglia con la guida sempre a fianco.", { fam: F("fashion"), notTone: ["luxury"] }),
    T("s.fa.lux.pm", "{PairedProducts} {withMaterial}. Da guardare da vicino, da scegliere senza fretta.", { fam: F("fashion", "jewelry", "home", "craft"), tone: ["luxury", "craft", "warm"] }),
    T("s.fa.1", "Sfoglia le collezioni, componi un look, scegli la taglia: il guardaroba si costruisce un passo alla volta.", { fam: F("fashion"), notTone: ["luxury"] }),
    T("s.fa.2", "Da guardare da vicino. Da scegliere senza fretta.", { fam: F("fashion", "jewelry", "craft", "home"), tone: ["luxury"] }),
    T("s.fa.3", "Filtra per taglia e colore, confronta i capi e trova subito quello che cercavi.", { fam: F("fashion"), tone: ["value", "technical"] }),
    T("s.fa.4", "Capi da mettere sottosopra, da sporcare e da far girare tra fratelli: scegli quelli giusti per chi li indossa.", { fam: F("fashion"), tone: ["playful"] }),
    T("s.je.pm", "{PairedProducts} {withMaterial}: da indossare o da regalare, scegliendo con calma.", { fam: F("jewelry") }),
    T("s.je.insp", "Pezzi ispirati {inspirationPrep}, da guardare uno alla volta prima di scegliere il tuo.", { fam: F("jewelry", "fashion", "craft") }),
    T("s.je.1", "Gioielli da indossare o da regalare: scegli il pezzo, la misura e il momento giusto per darlo.", { fam: F("jewelry") }),
    T("s.je.2", "Un gioiello si sceglie da vicino. Qui puoi farlo con calma.", { fam: F("jewelry"), tone: ["luxury", "warm"] }),
    T("s.be.aud", "{Products} {audience}: scegli i passaggi della tua routine, uno alla volta.", { fam: F("beauty") }),
    T("s.be.1", "Scegli i passaggi della tua routine uno alla volta, partendo da ciò che senti sulla pelle.", { fam: F("beauty") }),
    T("s.be.2", "Un gesto dopo l'altro: costruisci la routine partendo da come senti la tua pelle.", { fam: F("beauty"), tone: ["luxury", "warm"] }),
    T("s.fo.pp", "{Products} {placeFrom}. Da mettere in dispensa, da portare in tavola, da regalare.", { fam: F("food") }),
    T("s.fo.p", "{Products}: da mettere in dispensa, da portare in tavola o da regalare a chi sai tu.", { fam: F("food") }),
    T("s.fo.1", "Da mettere in dispensa, portare in tavola o regalare a chi sai tu: scegli con calma.", { fam: F("food") }),
    T("s.ho.pm", "{PairedProducts} {withMaterial}. Misura lo spazio, immagina la stanza, poi scegli.", { fam: F("home") }),
    T("s.ho.adv", "Arredi {processAdv}: misura lo spazio, immagina la stanza, poi scegli il pezzo che manca.", { fam: F("home"), needs: /proc:su-misura/ }),
    T("s.ho.1", "Misura lo spazio, immagina la stanza, poi scegli il pezzo che manca.", { fam: F("home") }),
    T("s.cr.1", "Oggetti da usare ogni giorno e da regalare a chi sa riconoscerli.", { fam: F("craft") }),
    T("s.cr.pm", "{PairedProducts} {withMaterial}: oggetti da usare ogni giorno e da regalare a chi sa riconoscerli.", { fam: F("craft", "home") }),
    T("s.te.1", "Confronta le caratteristiche e scegli con tutte le informazioni davanti.", { fam: F("tech") }),
    T("s.pl.1", "Da scartare, da condividere, da ricordare: scegli il prossimo gioco pensando a chi lo aprirà.", { fam: F("play") }),
    T("s.ge.1", "Sfoglia il catalogo, confronta con calma e scegli quello che fa per te.", { fam: F("general", "tech", "craft", "play") }),
    T("s.ge.p", "{Products}: sfoglia il catalogo, confronta con calma e scegli quello che fa per te.", { fam: F("general", "tech", "craft", "play") }),
  ],
  announcement: [
    T("a.pm", "{PairedProducts} {withMaterial}"),
    T("a.pm.adv", "{PairedProducts} {withMaterial}, {processAdv}"),
    T("a.pp", "{Products} {placeFrom}"),
    T("a.aud", "{Products} {audience}"),
    T("a.proc.ws", "{ProcessNoun}, {workshopInOurs}"),
    T("a.since", "{brand}, {since}"),
    T("a.fa", "La guida alle taglie è a un clic da ogni capo", { fam: F("fashion") }),
    T("a.je", "Gioielli da indossare o da regalare", { fam: F("jewelry") }),
    T("a.be", "Costruisci la tua routine, un passaggio alla volta", { fam: F("beauty") }),
    T("a.fo", "Dispensa e idee regalo, nello stesso carrello", { fam: F("food") }),
    T("a.ho", "Arredi da scegliere con il metro in mano", { fam: F("home") }),
    T("a.cr", "Oggetti da usare, oggetti da regalare", { fam: F("craft") }),
    T("a.te", "Specifiche in chiaro, confronto facile", { fam: F("tech") }),
    T("a.pl", "Giochi da scartare insieme", { fam: F("play") }),
    T("a.ge", "Il catalogo di {brand}, da sfogliare online", { fam: F("general") }),
    T("a.fa2", "Componi il look, poi scegli la taglia", { fam: F("fashion") }),
    T("a.je2", "Un pezzo per te, uno da regalare", { fam: F("jewelry") }),
    T("a.be2", "Parti dalla pelle, poi scegli la formula", { fam: F("beauty") }),
    T("a.fo2", "Dalla dispensa alla tavola, senza fretta", { fam: F("food") }),
    T("a.ho2", "Misura, immagina, scegli", { fam: F("home") }),
    T("a.cr2", "Da usare ogni giorno, da regalare", { fam: F("craft") }),
    T("a.te2", "Confronta i modelli prima di scegliere", { fam: F("tech") }),
    T("a.pl2", "Da scartare insieme", { fam: F("play") }),
    T("a.ge2", "Sfoglia, confronta, scegli con calma", { fam: F("general") }),
  ],
  eyebrow: [
    T("e.proc", "{ProcessLabel}"),
    T("e.mat", "{Material}", { fam: F("fashion", "jewelry", "home", "craft") }),
    T("e.place", "{PlaceThe}"),
    T("e.since", "{Since}"),
    T("e.ws", "{WorkshopOurs}"),
    T("e.brand", "Dietro {brand}"),
    T("e.how", "Come lavoriamo", { tone: ["craft"] }),
    T("e.fa", "Il guardaroba", { fam: F("fashion") }),
    T("e.fo", "In dispensa", { fam: F("food") }),
    T("e.be", "La routine", { fam: F("beauty") }),
    T("e.ho", "La casa", { fam: F("home") }),
    T("e.je", "In vetrina", { fam: F("jewelry") }),
    T("e.te", "Da sapere", { fam: F("tech") }),
    T("e.pl", "Si gioca", { fam: F("play") }),
    T("e.ge", "Il catalogo", { fam: F("general") }),
    T("e.cr", "Gli oggetti", { fam: F("craft") }),
  ],
  storyHeading: [
    T("sh.brand", "{brand}, da vicino"),
    T("sh.who", "Chi c'è dietro {brand}", { notTone: ["luxury"] }),
    T("sh.ws", "{WorkshopFrom} a te"),
    T("sh.fa.proc", "Come nasce un capo di {brand}", { fam: F("fashion"), needs: /proc:/ }),
    T("sh.fo.place", "{PlaceThe}, in dispensa", { fam: F("food") }),
    T("sh.je.insp", "{Inspiration}, in {material}", { fam: F("jewelry", "fashion", "craft") }),
    T("sh.be.aud", "Una routine {audience}", { fam: F("beauty") }),
    T("sh.ho", "{brand} e la casa", { fam: F("home") }),
    T("sh.what", "Cosa trovi da {brand}"),
    T("sh.place", "{brand} e {placeThe}", { needs: /place:/ }),
    T("sh.mat", "{Material}, prima di tutto", { fam: F("fashion", "jewelry", "home", "craft"), tone: ["luxury", "craft"] }),
  ],
  // story lead (paragraph 1) when no fact sentence can be composed
  storyLead: [
    T("sl.fa", "{brand} è un guardaroba da sfogliare: capi da scegliere uno per uno, da abbinare tra loro e da portare nei giorni di tutti i giorni.", { fam: F("fashion") }),
    T("sl.je", "Da {brand} i gioielli si guardano da vicino, uno alla volta, come davanti a una vetrina.", { fam: F("jewelry") }),
    T("sl.be", "Da {brand} la cura della pelle parte dalle basi: capire di cosa ha bisogno e scegliere di conseguenza.", { fam: F("beauty") }),
    T("sl.fo", "Da {brand} la spesa somiglia a una sosta al banco: si guarda, si sceglie, si porta a casa qualcosa da aprire con calma.", { fam: F("food") }),
    T("sl.ho", "Da {brand} la casa si arreda un pezzo alla volta, partendo da come la vivi.", { fam: F("home") }),
    T("sl.cr", "Da {brand} gli oggetti si scelgono uno per uno, come sul banco di un laboratorio.", { fam: F("craft") }),
    T("sl.te", "Da {brand} si sceglie confrontando: prima le caratteristiche, poi l'uso che ne farai, poi tutto il resto.", { fam: F("tech") }),
    T("sl.pl", "Da {brand} si sceglie pensando a chi giocherà: l'età, i gusti, la voglia di scoprire qualcosa di nuovo.", { fam: F("play") }),
    T("sl.ge", "Da {brand} il catalogo si sfoglia come una vetrina: con calma, un prodotto alla volta.", { fam: F("general") }),
  ],
  storyBody: [
    T("sb.fa", "Un capo si sceglie guardandolo da vicino: il tessuto, la caduta, il modo in cui si abbina a quello che hai già nell'armadio.", { fam: F("fashion"), notTone: ["playful"] }),
    T("sb.fa.lux", "Nessuna fretta. Un capo si sceglie guardandolo da vicino e immaginandolo addosso, nei giorni in cui conta.", { fam: F("fashion"), tone: ["luxury"] }),
    T("sb.fa.pl", "I più piccoli crescono in fretta e giocano ancora più in fretta: scegli capi comodi da infilare e da cambiare.", { fam: F("fashion"), tone: ["playful"] }),
    T("sb.je", "Un gioiello si sceglie per sé o per qualcuno, per un giorno preciso o per tutti i giorni. Qui puoi guardare ogni pezzo con calma, prima di decidere.", { fam: F("jewelry") }),
    T("sb.be", "La pelle cambia, e la routine con lei. Scegli i passaggi che ti servono davvero e aggiungi il resto solo quando ne senti il bisogno.", { fam: F("beauty") }),
    T("sb.fo", "Certe cose si comprano per la dispensa, altre per una tavola da apparecchiare, altre ancora per qualcuno da ringraziare. Qui puoi scegliere con calma per tutte e tre.", { fam: F("food") }),
    T("sb.ho", "Un pezzo d'arredo si sceglie con il metro in mano e la stanza in mente: le misure, la luce, il posto in cui andrà.", { fam: F("home") }),
    T("sb.cr", "Ogni oggetto ha un uso e un posto: a tavola, sulla scrivania, tra le mani di qualcuno a cui vuoi fare un regalo.", { fam: F("craft") }),
    T("sb.te", "Prima di scegliere conviene confrontare: dimensioni, compatibilità, uso di tutti i giorni. Qui puoi farlo con calma, pezzo per pezzo.", { fam: F("tech") }),
    T("sb.pl", "Un gioco si sceglie pensando a chi lo aprirà: l'età, la curiosità, il tempo da passare insieme.", { fam: F("play") }),
    T("sb.ge", "Sfoglia, confronta, torna indietro se serve: qui il catalogo è ordinato perché tu possa scegliere senza fretta.", { fam: F("general") }),
  ],
  storyClose: [
    T("sc.warm", "Comincia da ciò che ti incuriosisce di più.", { tone: ["warm", "craft"] }),
    T("sc.lux", "Da qui, la collezione.", { tone: ["luxury"] }),
    T("sc.val", "Filtra per quello che ti serve e vai dritto al punto.", { tone: ["value", "technical"] }),
    T("sc.pl", "Pronti? Si comincia.", { tone: ["playful"] }),
    T("sc.craft", "Ogni pezzo merita uno sguardo in più.", { tone: ["craft"] }),
  ],
  featuredHeading: [
    T("fh.pm", "{PairedProducts} {withMaterial}"),
    T("fh.p", "{Products}", { notTone: ["luxury"] }),
    T("fh.fa", "Scelti per cominciare", { fam: F("fashion", "jewelry", "general", "craft") }),
    T("fh.fa.lux", "La collezione", { fam: F("fashion", "jewelry"), tone: ["luxury"] }),
    T("fh.be", "Per iniziare la routine", { fam: F("beauty") }),
    T("fh.fo", "Dalla dispensa", { fam: F("food") }),
    T("fh.ho", "Pezzi da cui partire", { fam: F("home") }),
    T("fh.te", "Da confrontare", { fam: F("tech") }),
    T("fh.pl", "I giochi da scartare", { fam: F("play") }),
  ],
  featuredSub: [
    T("fs.1", "Una prima selezione da {brand}, da sfogliare con calma."),
    T("fs.2", "Da qui si comincia: apri la scheda, guarda da vicino, scegli.", { notTone: ["luxury"] }),
    T("fs.lux", "Da guardare uno alla volta, senza fretta.", { tone: ["luxury"] }),
  ],
  categoriesHeading: [
    T("ch.1", "Scegli da dove partire"),
    T("ch.fo", "Cosa cerchi oggi?", { fam: F("food", "general", "play") }),
    T("ch.fa", "Per categoria", { tone: ["luxury", "technical", "value"] }),
  ],
  lookbookHeading: [
    T("lh.1", "Come si porta", { fam: F("fashion", "jewelry") }),
    T("lh.2", "Idee di abbinamento", { fam: F("fashion", "jewelry") }),
  ],
  lookbookText: [
    T("lt.1", "Abbinamenti costruiti con i capi della collezione: spunti da cui partire, da adattare al tuo modo di vestire.", { fam: F("fashion") }),
    T("lt.2", "Combinazioni pensate con i pezzi della collezione, da portare insieme o da scomporre.", { fam: F("jewelry", "fashion") }),
  ],
  newsletterHeading: [
    T("nh.1", "Le novità di {brand}, nella tua casella"),
    T("nh.2", "Restiamo in contatto"),
    T("nh.lux", "Lettere da {brand}", { tone: ["luxury", "craft"] }),
  ],
  newsletterText: [
    T("nt.1", "Lascia la tua email: ti scriveremo quando ci sono novità da {brand}."),
    T("nt.2", "Nuovi arrivi e storie da {brand}, raccontati via email quando c'è qualcosa da dire."),
  ],
  faqHeading: [T("fq.1", "Prima di ordinare"), T("fq.2", "Domande frequenti")],
  faqText: [
    T("ft.1", "Le risposte alle domande più comuni su ordini, consegne e resi. Tempi e condizioni sono quelli ufficiali di {brand}."),
    T("ft.2", "Ordini, consegne, resi: qui trovi le risposte. Tempi e condizioni restano quelli ufficiali di {brand}."),
  ],
  cta: [
    T("c.fa", "Vedi la collezione", { fam: F("fashion", "jewelry") }),
    T("c.fa2", "Sfoglia i capi", { fam: F("fashion"), notTone: ["luxury"] }),
    T("c.je", "Vedi i gioielli", { fam: F("jewelry") }),
    T("c.be", "Costruisci la routine", { fam: F("beauty") }),
    T("c.fo", "Vai alla dispensa", { fam: F("food") }),
    T("c.ho", "Esplora gli arredi", { fam: F("home") }),
    T("c.cr", "Vedi gli oggetti", { fam: F("craft") }),
    T("c.te", "Confronta i prodotti", { fam: F("tech") }),
    T("c.pl", "Vai ai giochi", { fam: F("play") }),
    T("c.ge", "Sfoglia il catalogo", { fam: F("general", "craft", "tech", "play", "beauty", "food", "home") }),
    T("c.val", "Vai ai prodotti", { tone: ["value"] }),
  ],
  ctaSecondary: [T("cs.1", "La storia di {brand}"), T("cs.2", "Leggi la storia")],
  collection: [
    T("co.pm", "{Coll} {withMaterial}{placeFromSp}: da guardare da vicino e scegliere con calma."),
    T("co.pp", "{Coll} {placeFrom}: da mettere in dispensa, in tavola o in una confezione da regalare.", { fam: F("food") }),
    T("co.1", "{Coll} da {brand}: sfoglia, confronta e scegli con calma."),
    T("co.2", "{Coll}: una selezione da guardare da vicino, pezzo per pezzo.", { notTone: ["value"] }),
    T("co.3", "{Coll}: filtra, confronta e trova in fretta quello che cerchi.", { tone: ["value", "technical"] }),
  ],
  collectionNew: [T("cn.1", "Le novità di {brand}, in un'unica pagina."), T("cn.2", "Gli ultimi arrivi da {brand}: dai un'occhiata prima di tutto il resto.", { notTone: ["luxury"] })],
  collectionAll: [T("cl.1", "Il catalogo di {brand} al completo: usa i filtri per arrivare dritto a quello che cerchi."), T("cl.2", "Tutto {brand} in un'unica pagina, da filtrare e ordinare come preferisci.")],
  collectionGift: [T("cg.1", "Idee da regalare, pronte da scegliere."), T("cg.2", "Per chi vuoi ringraziare, festeggiare o sorprendere: scegli con calma.")],
  emptyCart: [
    T("ec.fa", "Il carrello è ancora vuoto: il primo capo lo scegli tu.", { fam: F("fashion") }),
    T("ec.je", "Il carrello è vuoto: torna alla collezione e prenditi il tempo che serve.", { fam: F("jewelry") }),
    T("ec.be", "Il carrello è vuoto: parti dal primo passaggio della tua routine.", { fam: F("beauty") }),
    T("ec.fo", "Il carrello è vuoto: la dispensa aspetta.", { fam: F("food") }),
    T("ec.ho", "Il carrello è vuoto: da quale stanza cominciamo?", { fam: F("home") }),
    T("ec.te", "Il carrello è vuoto: confronta i prodotti e scegli con calma.", { fam: F("tech") }),
    T("ec.pl", "Il carrello è vuoto… per ora!", { fam: F("play") }),
    T("ec.ge", "Il carrello è vuoto: dai un'occhiata al catalogo.", { fam: F("general", "craft") }),
  ],
  newsletterNote: [T("nn.1", "Puoi cancellarti quando vuoi, con un clic in fondo a ogni email.")],
  sizeGuideNote: [
    T("sg.fa", "Tra due taglie? Misura un capo che ti sta bene e confronta i valori con la tabella.", { fam: F("fashion") }),
    T("sg.je", "Per gli anelli: misura il diametro interno di un anello che porti già e confrontalo con la tabella.", { fam: F("jewelry") }),
  ],
  searchPlaceholder: [T("sp.p", "Cerca tra {products}…"), T("sp.1", "Cerca da {brand}…")],
};

/* =================================================================== ENGLISH */
const en: Lib = {
  headline: [
    T("h.pm", "{PairedProducts} {withMaterial}"),
    T("h.pm.brand", "{PairedProducts} {withMaterial}, by {brand}", { notTone: ["luxury"] }),
    T("h.pp", "{Products} {placeFrom}"),
    T("h.place.secondo", "{PlaceName}, the {brand} way", { notTone: ["value", "technical"] }),
    T("h.mat.secondo", "{Material}, the {brand} way", { fam: F("fashion", "jewelry", "home", "craft"), notTone: ["value"] }),
    T("h.proc.adv", "{brand}, {processAdv}", { tone: ["luxury", "craft", "warm"] }),
    T("h.insp.wear", "{Inspiration}, to wear", { fam: F("jewelry", "fashion") }),
    T("h.aud", "{Products} {audience}"),
    T("h.since", "{brand}, {since}"),
    T("h.fa.1", "The {brand} wardrobe, one piece at a time", { fam: F("fashion"), notTone: ["luxury", "value"] }),
    T("h.fa.2", "{brand}: clothes worth choosing slowly", { fam: F("fashion"), notTone: ["value", "playful"] }),
    T("h.fa.3", "{brand}, up close", { fam: F("fashion", "jewelry", "craft"), tone: ["luxury"] }),
    T("h.fa.4", "Filter, compare, choose: {brand} made simple", { fam: F("fashion", "general", "tech"), tone: ["value"] }),
    T("h.je.1", "A {brand} piece, for you or to give", { fam: F("jewelry"), notTone: ["luxury"] }),
    T("h.je.2", "{brand}: light you can wear", { fam: F("jewelry") }),
    T("h.be.1", "The {brand} routine, one step at a time", { fam: F("beauty") }),
    T("h.be.2", "{brand}: read the formula, then choose", { fam: F("beauty"), tone: ["value", "technical", "warm"] }),
    T("h.fo.1", "The {brand} pantry, opened at home", { fam: F("food") }),
    T("h.fo.2", "{brand}: for the table, for giving", { fam: F("food"), notTone: ["luxury"] }),
    T("h.ho.1", "Home, the {brand} way", { fam: F("home") }),
    T("h.ho.2", "{brand}: measure the room, then choose", { fam: F("home"), notTone: ["luxury"] }),
    T("h.cr.1", "{brand}: things to use, things to give", { fam: F("craft", "general") }),
    T("h.te.1", "{brand}: clear specs, easy choices", { fam: F("tech") }),
    T("h.pl.1", "{brand}: toys to unwrap together", { fam: F("play") }),
    T("h.ge.1", "{brand}, to browse at your own pace", { fam: F("general", "craft", "home", "tech", "play") }),
  ],
  sub: [
    T("s.sig", "{signature}"),
    T("s.pm.adv", "{PairedProducts} {withMaterial}, {processAdv}."),
    T("s.lux.pm", "{PairedProducts} {withMaterial}. To look at closely, to choose without hurry.", { fam: F("fashion", "jewelry", "home", "craft") }),
    T("s.fa.1", "Browse the collections, build a look, pick your size: a wardrobe comes together one step at a time.", { fam: F("fashion") }),
    T("s.fa.2", "Filter by size and colour, compare pieces and find what you came for.", { fam: F("fashion"), tone: ["value", "technical"] }),
    T("s.je.1", "Jewellery to wear or to give: choose the piece, the size and the right moment to hand it over.", { fam: F("jewelry") }),
    T("s.be.aud", "{Products} {audience}: build your routine one step at a time.", { fam: F("beauty") }),
    T("s.be.1", "Build your routine one step at a time, starting from how your skin feels.", { fam: F("beauty") }),
    T("s.fo.pp", "{Products} {placeFrom}. For the pantry, for the table, for giving.", { fam: F("food") }),
    T("s.fo.1", "For the pantry, for the table or for someone you want to thank: take your time choosing.", { fam: F("food") }),
    T("s.ho.1", "Measure the space, picture the room, then choose the piece that is missing.", { fam: F("home") }),
    T("s.cr.1", "Things to use every day and to give to people who notice.", { fam: F("craft") }),
    T("s.te.1", "Compare features and choose with all the information in front of you.", { fam: F("tech") }),
    T("s.pl.1", "To unwrap, to share, to remember: choose the next game thinking of who will open it.", { fam: F("play") }),
    T("s.ge.1", "Browse the catalogue, compare at your own pace and choose what works for you.", { fam: F("general", "craft", "tech", "play") }),
  ],
  announcement: [
    T("a.pm", "{PairedProducts} {withMaterial}"),
    T("a.pp", "{Products} {placeFrom}"),
    T("a.aud", "{Products} {audience}"),
    T("a.since", "{brand}, {since}"),
    T("a.fa", "A size guide is one click away from every piece", { fam: F("fashion") }),
    T("a.je", "Jewellery to wear or to give", { fam: F("jewelry") }),
    T("a.be", "Build your routine, one step at a time", { fam: F("beauty") }),
    T("a.fo", "Pantry and gift ideas, in the same basket", { fam: F("food") }),
    T("a.ho", "Furniture to choose with a tape measure in hand", { fam: F("home") }),
    T("a.ge", "The {brand} catalogue, now to browse online", { fam: F("general", "craft", "tech", "play") }),
  ],
  eyebrow: [T("e.proc", "{ProcessLabel}"), T("e.place", "{PlaceName}"), T("e.fa", "The wardrobe", { fam: F("fashion") }), T("e.cr", "The objects", { fam: F("craft") }), T("e.ge", "The catalogue", { fam: F("general", "tech", "play", "jewelry", "beauty", "food", "home") }), T("e.since", "{Since}"), T("e.brand", "Behind {brand}"), T("e.mat", "{Material}", { fam: F("fashion", "jewelry", "home", "craft") })],
  storyHeading: [T("sh.brand", "{brand}, up close"), T("sh.who", "Who is behind {brand}", { notTone: ["luxury"] }), T("sh.what", "What you will find at {brand}"), T("sh.insp", "{Inspiration}, in {material}", { fam: F("jewelry", "fashion", "craft") })],
  storyLead: [
    T("sl.fa", "{brand} is a wardrobe to browse: pieces to choose one by one, to pair together and to wear on ordinary days.", { fam: F("fashion") }),
    T("sl.je", "At {brand} jewellery is looked at closely, one piece at a time, as if through a shop window.", { fam: F("jewelry") }),
    T("sl.be", "At {brand} skincare starts from the basics: understanding what your skin needs and choosing accordingly.", { fam: F("beauty") }),
    T("sl.fo", "Shopping at {brand} feels like a stop at the counter: you look, you choose, you take home something to open slowly.", { fam: F("food") }),
    T("sl.ho", "At {brand} a home is furnished one piece at a time, starting from how you live in it.", { fam: F("home") }),
    T("sl.ge", "At {brand} the catalogue reads like a shop window: slowly, one product at a time.", { fam: F("general", "craft", "tech", "play") }),
  ],
  storyBody: [
    T("sb.fa", "A piece of clothing is chosen up close: the fabric, the fall, the way it works with what is already in your wardrobe.", { fam: F("fashion") }),
    T("sb.je", "Jewellery is chosen for yourself or for someone else, for one day or for every day. Here you can look at each piece calmly before deciding.", { fam: F("jewelry") }),
    T("sb.be", "Skin changes, and so does a routine. Choose the steps you really need and add the rest only when you feel like it.", { fam: F("beauty") }),
    T("sb.fo", "Some things are bought for the pantry, others for a table to set, others for someone to thank. Here you can choose calmly for all three.", { fam: F("food") }),
    T("sb.ho", "Furniture is chosen with a tape measure in hand and the room in mind: the size, the light, the spot where it will go.", { fam: F("home") }),
    T("sb.ge", "Browse, compare, go back if you need to: the catalogue is laid out so you can choose without hurry.", { fam: F("general", "craft", "tech", "play") }),
  ],
  storyClose: [T("sc.warm", "Start with whatever catches your eye.", { notTone: ["luxury", "value"] }), T("sc.lux", "From here, the collection.", { tone: ["luxury"] }), T("sc.val", "Filter for what you need and go straight to it.", { tone: ["value", "technical"] })],
  featuredHeading: [T("fh.pm", "{PairedProducts} {withMaterial}"), T("fh.p", "{Products}", { notTone: ["luxury"] }), T("fh.1", "Where to start"), T("fh.lux", "The collection", { tone: ["luxury"] })],
  featuredSub: [T("fs.1", "A first selection from {brand}, to browse at your own pace.")],
  categoriesHeading: [T("ch.1", "Choose where to start"), T("ch.2", "Shop by category", { tone: ["value", "technical", "luxury"] })],
  lookbookHeading: [T("lh.1", "How to wear it", { fam: F("fashion", "jewelry") })],
  lookbookText: [T("lt.1", "Pairings built from pieces in the collection: starting points to adapt to the way you dress.", { fam: F("fashion", "jewelry") })],
  newsletterHeading: [T("nh.1", "{brand} news, in your inbox"), T("nh.2", "Let's keep in touch")],
  newsletterText: [T("nt.1", "Leave your email and we will write when there is something new at {brand}.")],
  faqHeading: [T("fq.1", "Before you order"), T("fq.2", "Frequently asked questions")],
  faqText: [T("ft.1", "Answers to common questions about orders, delivery and returns. Times and terms are {brand}'s official ones.")],
  cta: [
    T("c.fa", "See the collection", { fam: F("fashion", "jewelry") }), T("c.je", "See the jewellery", { fam: F("jewelry") }), T("c.be", "Build your routine", { fam: F("beauty") }),
    T("c.fo", "Visit the pantry", { fam: F("food") }), T("c.ho", "Explore the furniture", { fam: F("home") }), T("c.ge", "Browse the catalogue"), T("c.val", "Shop the products", { tone: ["value"] }),
  ],
  ctaSecondary: [T("cs.1", "The {brand} story"), T("cs.2", "Read the story")],
  collection: [
    T("co.pm", "{Coll} {withMaterial}{placeFromSp}: to look at closely and choose calmly."),
    T("co.1", "{Coll} from {brand}: browse, compare and choose at your own pace."),
    T("co.3", "{Coll}: filter, compare and quickly find what you are looking for.", { tone: ["value", "technical"] }),
  ],
  collectionNew: [T("cn.1", "What's new at {brand}, on a single page.")],
  collectionAll: [T("cl.1", "The full {brand} catalogue: use the filters to go straight to what you need.")],
  collectionGift: [T("cg.1", "Gift ideas, ready to choose.")],
  emptyCart: [
    T("ec.fa", "Your cart is still empty: the first piece is your call.", { fam: F("fashion") }), T("ec.be", "Your cart is empty: start with the first step of your routine.", { fam: F("beauty") }),
    T("ec.fo", "Your cart is empty: the pantry is waiting.", { fam: F("food") }), T("ec.ho", "Your cart is empty: which room shall we start with?", { fam: F("home") }),
    T("ec.ge", "Your cart is empty: take a look at the catalogue.", { fam: F("general", "craft", "tech", "play", "jewelry") }),
  ],
  newsletterNote: [T("nn.1", "You can unsubscribe at any time, with one click at the bottom of every email.")],
  sizeGuideNote: [
    T("sg.fa", "Between two sizes? Measure a piece that fits you well and compare it with the chart.", { fam: F("fashion") }),
    T("sg.je", "For rings: measure the inner diameter of a ring you already wear and compare it with the chart.", { fam: F("jewelry") }),
  ],
  searchPlaceholder: [T("sp.p", "Search {products}…"), T("sp.1", "Search {brand}…")],
};

/* ====================================================== FR / DE / ES (claim-free core) */
const mini = (o: { h: string[]; s: string[]; eb: string; sh: string; sl: string; sb: string; ann: string; fh: string; fs: string; ch: string; nh: string; nt: string; fq: string; ft: string; cta: string; cs: string; co: string; cn: string; cl: string; ec: string; nn: string; sp: string }): Lib => ({
  headline: o.h.map((t, i) => T(`h.${i}`, t)),
  sub: o.s.map((t, i) => T(`s.${i}`, t)),
  eyebrow: [T("e.1", o.eb)], storyHeading: [T("sh.1", o.sh)], storyLead: [T("sl.1", o.sl)], storyBody: [T("sb.1", o.sb)], storyClose: [], announcement: [T("a.1", o.ann)],
  featuredHeading: [T("fh.1", o.fh)], featuredSub: [T("fs.1", o.fs)], categoriesHeading: [T("ch.1", o.ch)], newsletterHeading: [T("nh.1", o.nh)], newsletterText: [T("nt.1", o.nt)],
  faqHeading: [T("fq.1", o.fq)], faqText: [T("ft.1", o.ft)], cta: [T("c.1", o.cta)], ctaSecondary: [T("cs.1", o.cs)], collection: [T("co.1", o.co)], collectionNew: [T("cn.1", o.cn)], collectionAll: [T("cl.1", o.cl)], collectionGift: [T("cg.1", o.co)],
  emptyCart: [T("ec.1", o.ec)], newsletterNote: [T("nn.1", o.nn)], searchPlaceholder: [T("sp.1", o.sp)],
});
const fr = mini({
  h: ["{brand}, à feuilleter sans se presser", "{brand}, de près", "Choisir chez {brand}, en toute tranquillité"], s: ["Parcourez le catalogue, comparez à votre rythme et choisissez ce qui vous ressemble.", "À regarder de près. À choisir sans hâte."],
  eb: "Derrière {brand}", sh: "{brand}, de près", sl: "Chez {brand}, le catalogue se parcourt comme une vitrine : calmement, un produit à la fois.", sb: "Parcourez, comparez, revenez en arrière si besoin : tout est rangé pour que vous puissiez choisir sans vous presser.",
  ann: "Le catalogue {brand}, à parcourir en ligne", fh: "Pour commencer", fs: "Une première sélection de {brand}, à parcourir à votre rythme.", ch: "Par où commencer ?", nh: "Restons en contact", nt: "Laissez votre e-mail : nous vous écrirons quand il y aura du nouveau chez {brand}.",
  fq: "Avant de commander", ft: "Les réponses aux questions sur les commandes, la livraison et les retours. Délais et conditions restent ceux de {brand}.", cta: "Voir le catalogue", cs: "L'histoire de {brand}", co: "{Coll} chez {brand} : parcourez, comparez, choisissez.", cn: "Les nouveautés de {brand}, sur une seule page.", cl: "Tout le catalogue {brand} : utilisez les filtres pour aller droit au but.", ec: "Votre panier est vide : jetez un œil au catalogue.", nn: "Désinscription possible à tout moment, en un clic.", sp: "Rechercher chez {brand}…",
});
const de = mini({
  h: ["{brand}, in Ruhe entdecken", "{brand}, aus der Nähe", "Bei {brand} in Ruhe auswählen"], s: ["Stöbern Sie im Katalog, vergleichen Sie in Ruhe und wählen Sie, was zu Ihnen passt.", "Aus der Nähe betrachten. Ohne Eile wählen."],
  eb: "Hinter {brand}", sh: "{brand}, aus der Nähe", sl: "Bei {brand} blättert man im Katalog wie vor einem Schaufenster: in Ruhe, ein Produkt nach dem anderen.", sb: "Stöbern, vergleichen, zurückgehen, wenn nötig: alles ist so geordnet, dass Sie ohne Eile wählen können.",
  ann: "Der {brand}-Katalog, jetzt online zum Stöbern", fh: "Zum Einstieg", fs: "Eine erste Auswahl von {brand}, in Ruhe zu entdecken.", ch: "Wo möchten Sie beginnen?", nh: "Bleiben wir in Kontakt", nt: "Hinterlassen Sie Ihre E-Mail: Wir schreiben Ihnen, wenn es bei {brand} Neues gibt.",
  fq: "Vor der Bestellung", ft: "Antworten zu Bestellung, Lieferung und Rückgabe. Fristen und Bedingungen sind die offiziellen von {brand}.", cta: "Zum Katalog", cs: "Die Geschichte von {brand}", co: "{Coll} bei {brand}: stöbern, vergleichen, wählen.", cn: "Neuheiten von {brand} auf einer Seite.", cl: "Der ganze {brand}-Katalog: Mit den Filtern direkt zum Ziel.", ec: "Ihr Warenkorb ist leer: Werfen Sie einen Blick in den Katalog.", nn: "Abmeldung jederzeit mit einem Klick möglich.", sp: "Bei {brand} suchen…",
});
const es = mini({
  h: ["{brand}, para elegir con calma", "{brand}, de cerca", "Elegir en {brand}, sin prisas"], s: ["Recorre el catálogo, compara a tu ritmo y elige lo que va contigo.", "Para mirar de cerca. Para elegir sin prisa."],
  eb: "Detrás de {brand}", sh: "{brand}, de cerca", sl: "En {brand} el catálogo se recorre como un escaparate: con calma, un producto cada vez.", sb: "Recorre, compara, vuelve atrás si hace falta: todo está ordenado para que elijas sin prisa.",
  ann: "El catálogo de {brand}, para recorrer en línea", fh: "Para empezar", fs: "Una primera selección de {brand}, para recorrer a tu ritmo.", ch: "¿Por dónde empezamos?", nh: "Sigamos en contacto", nt: "Déjanos tu email: te escribiremos cuando haya novedades en {brand}.",
  fq: "Antes de pedir", ft: "Respuestas sobre pedidos, envíos y devoluciones. Plazos y condiciones son los oficiales de {brand}.", cta: "Ver el catálogo", cs: "La historia de {brand}", co: "{Coll} de {brand}: recorre, compara y elige.", cn: "Las novedades de {brand}, en una sola página.", cl: "Todo el catálogo de {brand}: usa los filtros para ir directo a lo que buscas.", ec: "Tu carrito está vacío: echa un vistazo al catálogo.", nn: "Puedes darte de baja cuando quieras, con un clic.", sp: "Buscar en {brand}…",
});

export const LIBRARY: Record<"it" | "en" | "fr" | "de" | "es", Lib> = { it, en, fr, de, es };

/** Slot limits (characters): [ideal min, ideal max, hard max]. */
export const LIMITS: Record<Slot, [number, number, number]> = {
  headline: [14, 52, 72], sub: [40, 130, 170], announcement: [18, 70, 90], eyebrow: [6, 26, 34], storyHeading: [10, 48, 70],
  storyLead: [60, 260, 340], storyBody: [60, 220, 320], storyClose: [10, 70, 100], featuredHeading: [8, 40, 60], featuredSub: [20, 90, 140],
  categoriesHeading: [8, 32, 48], lookbookHeading: [8, 30, 48], lookbookText: [30, 120, 170], newsletterHeading: [10, 40, 56], newsletterText: [30, 110, 160],
  faqHeading: [8, 30, 40], faqText: [30, 130, 170], cta: [8, 22, 28], ctaSecondary: [8, 24, 32], collection: [30, 130, 200], collectionNew: [20, 100, 160],
  collectionAll: [20, 110, 170], collectionGift: [20, 100, 160], emptyCart: [20, 80, 120], newsletterNote: [20, 90, 130], sizeGuideNote: [30, 110, 150], searchPlaceholder: [8, 40, 56],
};
