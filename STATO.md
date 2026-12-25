# Stato del progetto — 10 dicembre 2026 (aggiornato dopo il nucleo commerciale: Social DNA, reference, layout, copy, QA a 6 dimensioni)

Repository: https://github.com/giuseppe-ecomagency/free-solo-shopify-store-factory (**pubblico**: non salvare segreti, dati personali o file `.env`) · App: https://free-solo-store-factory.vercel.app (Vercel, regione fra1) · Database: Supabase `free-solo-store-factory` (eu-central-1).

Legenda: **Implementato** (codice presente) · **Testato** (test automatici superati) · **Deployato** · **Dati reali** (provato con un'attività reale autorizzata) · **Simulato** · **Bloccato** · **Non implementato**.
Ultimo controllo completo il 10/12 sera: 218 test unitari, 20 E2E Playwright, ESLint 0 errori, Theme Check 0 problemi, build OK, CI verde, deploy Vercel del commit `695d731`.

**Nessuna funzione è ancora stata provata su un'attività reale**: tutte le prove usano brand inventati (dichiarati come tali). Serve materiale autorizzato dall'utente.

| Area | Implementato | Testato | Deployato | Dati reali | Note |
|---|---|---|---|---|---|
| **Interfaccia dashboard** (design system chiaro/scuro, sidebar comprimibile, icone Lucide, KPI e grafici, griglia/lista con screenshot QA reali, editor con anteprima live desktop/tablet/mobile, coda e worker, galleria QA, pipeline CRM, ricerca/filtri/ordinamento, skeleton, stati vuoti, toast) | ✅ | ✅ E2E + screenshot Playwright di ogni pagina (1440 px chiaro/scuro, 390 px senza scorrimento orizzontale) | ✅ | — | **causa degli stili mancanti in produzione**: Turbopack non passava i CSS a Tailwind, quindi le classi di utilità non venivano generate (CSS di 1,3 kB); corretto in `next.config.ts`, ora 55 kB con tutte le utilità |
| Segnaposto immagini delle anteprime | ✅ dicitura "IMMAGINE SEGNAPOSTO" centrata, visibile con qualsiasi ritaglio; proporzioni orizzontali per hero e immagini editoriali | ✅ unit (SVG valido, sotto i 2000 caratteri) + screenshot | ✅ | — | restano segnaposto finché il brand non fornisce foto con diritti |
| Input manuale (nome, testi, colori, prodotti, social, immagini con diritti dichiarati) | ✅ | ✅ unit + E2E | ✅ | ❌ | |
| Input sito web (HTML, JSON-LD, CSS, font, products.json Shopify) | ✅ | ✅ su fixture offline | ✅ | ❌ | non provato su un sito reale |
| Instagram / Facebook / TikTok / Google Business | solo fallback manuale | — | — | — | nessuno scraping: servono API ufficiali e permessi |
| **Archivio immagini dedicato** (Supabase Storage, bucket privato `assets`) | ✅ | ✅ unit + **online**: 7 immagini (screenshot QA e mockup) salvate dal worker nel bucket, servite dall'app con ETag e risposta 304 | ✅ | ❌ | screenshot a pagina intera ora salvati a larghezza piena (prima la versione mobile risultava larga solo 248 px) |
| **Deduplica, compressione, cache asset** | ✅ SHA-256 (stessa immagine = un solo file), WebP q80 max 2000 px, cache in memoria 48 MB, ETag + `immutable` + 304 | ✅ unit (dedup, resize, migrazione) | ✅ | ❌ | migrazione delle immagini già salvate nel DB: pulsante in Impostazioni |
| Brand DNA versionato con provenienza (verificato/dedotto/proposto) | ✅ | ✅ | ✅ | ❌ | |
| Analisi multimodale deterministica (palette, luminosità, orientamento e sfondo delle foto prodotto) | ✅ | ✅ unit | ✅ | ❌ | packshot su fondo chiaro/scuro o ambientati → stile e formato immagini |
| Analisi multimodale con AI (stile, mood, fotografia, segni distintivi) | ✅ | ✅ unit con trasporto simulato | ✅ | ❌ | **nessun fornitore AI attivo** (vedi Gemini sotto); le deduzioni AI sono marcate "dedotto" |
| Attributi prodotto dichiarati dal brand (materiali, origine, certificazioni: tessuti, metalli, DOP/IGP, bio, vegan…) | ✅ | ✅ unit | ✅ | ❌ | solo testo letterale del brand, con citazione e fonte |
| Fashion Engine (15 sotto-settori, taglie reali dal catalogo, guida taglie, lookbook, shop the look) | ✅ | ✅ unit + E2E | ✅ | ❌ | taglie rilevate dal catalogo del brand; misure della tabella sempre "indicative" |
| Altri settori (21 profili: beauty, gioielli, food, arredamento…) | ✅ | ✅ E2E 5 settori | ✅ | ❌ | |
| AI Creative Director (8 stili, contrasto WCAG, CRO) | ✅ | ✅ | ✅ | ❌ | |
| **Anteprime differenti e coerenti col brand** | ✅ punteggio di coerenza (nome, logo, colori, font, lingua, settore, prodotti, hero) + somiglianza con le altre anteprime (colori, tipografia, stile, struttura, testi) | ✅ unit (3 brand diversi: somiglianza 33-39%, limite 82%) | ✅ | ❌ | eseguito in ogni QA; oltre l'82% l'anteprima **non supera il QA** e viene rigenerata con uno stile creativo diverso (max 2 volte); verificato online: le 2 anteprime di prova (stessi dati) risultano simili al 92% e sono state segnalate |
| **Social DNA Engine** (analisi di ogni immagine: palette, luce, contrasto, composizione, spazio negativo, soggetto; coerenza del feed; testi: tono, temi, storytelling, materiali/luoghi/processi; frasi reali del brand salvate con la fonte) | ✅ | ✅ unit (39 test, immagini sintetiche) | ✅ | ❌ | nessuna deduzione presentata come fatto: tono/target/posizionamento sono "dedotti" con motivazione |
| **Instagram tramite API ufficiale** (Graph `business_discovery`, nessuno scraping) | ✅ | ✅ solo con risposte registrate | ✅ | ❌ | **bloccato**: servono `INSTAGRAM_GRAPH_TOKEN` e `INSTAGRAM_BUSINESS_ID` (account Meta business) |
| **Visual Reference Engine** (18 schemi originali per settore + analisi di URL di reference: rispetta robots.txt, conserva solo caratteristiche astratte) | ✅ | ✅ unit (verifica che non vengano salvati HTML, testi o URL di immagini) | ✅ | ❌ | |
| **Grammatica di layout** (struttura della home diversa per brand: 6 hero, griglie uniformi/feature/sfalsate/carosello, collezioni immersive, lookbook con hotspot, shop the look, citazione, capitoli, menu mega/minimale, info prodotto fissa, barra acquisto mobile, animazioni di comparsa che rispettano "riduci movimento") | ✅ anteprima + equivalente Liquid | ✅ unit + Theme Check + screenshot 1440/390 di 5 brand (5 strutture diverse, 4 hero diversi) | ✅ | ❌ | hero cinematografico/mosaico e lookbook solo con foto reali |
| **Sartorial Copy Engine** (fatti estratti dai testi del brand, modelli per famiglia e tono, scarto di cliché e affermazioni non dimostrate, provenienza per ogni testo) | ✅ | ✅ unit (50 test su 24 brand inventati) | ✅ | ❌ | rifinitura AI opzionale, controllata e annullata se inventa qualcosa; senza fornitore AI resta deterministico |
| **QA in 6 dimensioni** (funzionale, visiva, coerenza brand, copy, commerciale, compatibilità Shopify) + **"Pronta per l'invio al cliente"** | ✅ | ✅ unit (34 test) + E2E | ✅ | ❌ | richiede: zero blocchi, zero immagini segnaposto o senza autorizzazione, **revisione visiva umana** della versione esatta; i punteggi estetici sono indicatori, non garanzie |
| Anteprima navigabile (home, collezioni, prodotto, ricerca, carrello demo) | ✅ | ✅ E2E desktop + mobile | ✅ | ❌ | |
| Link privati, revoca, rotazione, scadenza 90 gg, noindex | ✅ | ✅ unit + E2E + online | ✅ | — | |
| Editor completo (colori, font, sezioni, testi, versioni) | ✅ | ✅ E2E | ✅ | — | |
| **Modifiche rapide per sezione** (salva solo questa, su/giù, nascondi/mostra, ripristina dalla versione precedente) | ✅ | ✅ unit (anche blocco prompt injection e avviso prezzi/sconti) | ✅ | — | ogni modifica = nuova versione; il link pubblico si aggiorna subito |
| Coda persistente (dedup, idempotenza, priorità, retry, timeout, pausa, limite giornaliero) | ✅ | ✅ unit + E2E | ✅ Supabase | ❌ | priorità modificabile per batch; QA e materiali ereditano la priorità del batch |
| **Worker QA** (GitHub Actions, browser) | ✅ | ✅ locale + **online**: esecuzione manuale #14 del 10/12 (1 min 26 s) ha elaborato i 2 job QA in coda (punteggio 90, 6 screenshot reali desktop/mobile) e i 2 job materiali di vendita; esecuzione pianificata successiva registrata alle 17:03 UTC | ✅ | ❌ | dal 10/12 ogni esecuzione controlla prima la coda: se è vuota si ferma in pochi secondi (risparmio minuti GitHub) |
| Visual QA (statico + browser: screenshot, overflow, a11y, performance, link) | ✅ | ✅ E2E | parziale (su Vercel solo statico) | ❌ | |
| Sales Asset Engine (osservazioni, messaggio, proposta, mockup, approvazione) | ✅ | ✅ unit + E2E | ✅ | ❌ | nessun invio automatico |
| **Client Radar**: import CSV/radar.db, CSV di consegna, **API push/handoff** `/api/radar` | ✅ | ✅ unit (validazione, dedup, priorità da punteggio, token); online: API disattivata finché manca il token (503) | ✅ | ❌ | API attiva solo con `RADAR_API_TOKEN` (≥ 32 caratteri) |
| AI Provider Router (gratuiti → fallback → deterministico; quote; circuit breaker; anonimizzazione) | ✅ | ✅ unit con trasporto simulato (429, risposte inventate, quote, budget 0) | ✅ | ❌ | nessun fornitore reale configurato |
| **Gemini piano gratuito** | ✅ supportato (`GEMINI_API_KEY`) | ✅ unit | — | — | **bloccato dai termini Google**: il piano gratuito non è consentito per servizi offerti nello SEE/UK/CH (operatore in Italia). Il router lo esclude se `OPERATOR_REGION=EEA` |
| Shopify Theme Compiler (Liquid, JSON, schema, locales, CSV, ZIP) | ✅ | ✅ Theme Check 0 problemi | ✅ | ❌ | non ancora caricato su uno store |
| **Confronto visivo anteprima ↔ Shopify** (`npm run shopify:compare`) | ✅ screenshot desktop/mobile, differenze pixel, zone critiche, immagine affiancata | ✅ unit + prova online dello strumento (anteprima contro sé stessa: 0% differenze) | — | ❌ | **bloccato**: serve uno store di sviluppo Shopify con il tema caricato |
| Produzione Shopify (approvazione umana + push non pubblicato) | ✅ | ✅ unit | — | ❌ | **bloccato**: store di sviluppo/trasferimento + Shopify CLI autenticata |
| Sicurezza sessioni | ✅ segreto ≥ 32 caratteri, firma HMAC, durata 8 h, "Esci da tutti i dispositivi", blocco login (5 errori/IP o 30 globali → 15 min), header CSP/Referrer/Permissions | ✅ unit + online (header, redirect, 401, 503) | ✅ | — | i vecchi cookie di sessione non valgono più |
| Supabase (schema, RLS, claim_jobs, bucket) | ✅ | ✅ RLS su tutte le tabelle, bucket privato con limiti di tipo e dimensione | ✅ | — | piano gratuito: pausa dopo 1 settimana senza attività |
| CI (GitHub Actions) | ✅ | ✅ verde su GitHub | — | — | |
| Invio messaggi | non previsto | — | — | — | resta al Client Radar/Outreach |

## Aggiornamento 24 dicembre 2026 — Neon, link d'installazione, prova completa

| Voce | Stato |
|---|---|
| Database: Supabase → **Neon Postgres** (progetto `free-solo-store-factory`, EU, piano gratuito 0 €) | Implementato · Testato (integrazione 5/5, E2E 20/20 su Neon) · Deployed |
| Immagini: salvate compresse nel database (tabella `blobs`) | Implementato · Testato |
| Cloudflare R2 | **Bloccato**: R2 va attivato dalla dashboard Cloudflare (richiede metodo di pagamento). Non necessario finché il database resta sotto 1 GB |
| Supabase `mfsgctgtutvrhgvrhvbd` | In pausa, non eliminato |
| Worker GitHub: usa `DATABASE_URL` | Implementato · **Bloccato** finché i secret GitHub (`DATABASE_URL`, `CLOUDFLARE_AI_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, variabile `AI_FREE_TIER_ACK`) non sono inseriti dall'utente |
| Link d'installazione tema (30 min, solo dopo approvazione della versione) `/api/theme/<token>/theme.zip` e file singoli | Implementato · Testato (unit + produzione: 200 con link valido, 404 senza) · Deployed |
| Testi ripetuti nelle anteprime (Copywriting QA 68 → 84/100 "Superato") | Corretto · Testato |
| Prova completa su Neon (brand di prova "Sartoria Brina"): inserimento → generazione → anteprima desktop/mobile → modifica (v2) → QA → export ZIP | Testato (dati di prova dichiarati) |
| Installazione su Shopify | **Non completata**: lo store di prova Shopify (PreviewStore) non scarica file da URL esterni (themeCreate: "Src is empty"; themeFilesUpsert da URL: nessun file scritto). Serve uno store di sviluppo autorizzato: caricare il ZIP da Negozio online → Temi → Aggiungi tema → Carica file zip |
| **Effetti di luce e 3D per brand** (bagliore aurora, luce che segue il cursore, riflesso; inclinazione 3D, parallasse; scelti dallo stile del brand, modificabili nell'editor e nel tema Shopify, spenti con "riduci movimento") | Implementato · Testato (unit + browser: 3D attivo, spento con riduci movimento) · Theme Check 0 |
| Lettura automatica di Instagram/Facebook/TikTok | **Non implementato per scelta**: vietata dalle condizioni delle piattaforme. Instagram solo via API ufficiale (codice pronto, serve token Meta). Sito web: lettura automatica presente |
| Commercialmente pronto | No: mancano brand reali autorizzati, foto autorizzate e un tema caricato su uno store reale di sviluppo |

## Aggiornamento 24 dicembre 2026 (sera) — percorso verso la consegna, errori leggibili, contatore giornaliero

Ramo `commerce-radar/upgrade-2026-12-24` (PR verso `main`, **non unita, non deployata**). Verifiche solo in locale: GitHub Actions è bloccata per fatturazione.

| Voce | Stato |
|---|---|
| **Percorso verso la consegna** nella pagina del progetto: 7 passi (anteprima, link, QA con browser, requisiti automatici, revisione umana, materiali di vendita, approvazione per lo store), contatore "N di 7" e **un solo pulsante** per il prossimo passo. Non è un nuovo controllo: riassume quelli esistenti, legato alla versione corrente (`src/lib/qa/path.ts`) | Implementato · Testato (12 unit + E2E: "2 di 7" dopo la generazione, "3 di 7" dopo il QA) · Non deployato |
| **Errori leggibili** al posto della pagina d'errore generica: modulo "Genera store" (fonte mancante, sito non valido), rigenerazione fallita, importazione lead (file mancante, CSV troppo grande), impostazioni (email, pesi) | Implementato · Testato (E2E sul modulo; importazione lead e impostazioni solo a vista) · Non deployato |
| **Contatore delle generazioni di oggi**: una sola query `COUNT` invece di caricare ogni job completato a ogni giro del worker (`count(…, since)` nei tre driver) | Implementato · Testato (unit su SQLite; `npm run bench:daily-count`: con 1.000 job completati 79 ms → 1,2 ms, con 5.000 437 ms → 1,5 ms) · Driver Postgres e Supabase **non eseguiti** (serve `DATABASE_URL`) |
| Correzione di conteggio: oltre 5.000 generazioni completate il vecchio contatore si fermava a 5.000 (limite di lettura) | Corretto · Verificato dal benchmark (8.000 job: prima 5.000, ora 8.000) |
| Difetti visivi a 768 px: riquadri numerici di "Produzione in serie" e "Controllo qualità" con testo sopra le icone; pulsante "Importa" dei lead fuori schermo; percorso del link condivisibile ridotto a 2 caratteri; etichette del grafico troncate a 390 px | Corretti · Verificati con screenshot a 1440/768/390 |
| Pagina "non disponibile" in italiano per link revocati, scaduti o errati (prima: testo inglese predefinito) | Implementato · Verificato con screenshot |
| ESLint: su `main` falliva con 2 errori e 7 avvisi (il report precedente indicava 0 errori) | Corretto: 0 errori, 0 avvisi |
| E2E: porta configurabile con `E2E_PORT` (predefinita 3100) | Implementato · Usato per la prova (porta 3111) |
| Benchmark completo `npm run bench` prima/dopo | **Non eseguito**: macchina satura durante la sessione; resta valida solo la misura del contatore |

## Aggiornamento 25 dicembre 2026 — il percorso nell'elenco progetti

Stesso ramo `commerce-radar/upgrade-2026-12-24` (PR #1 verso `main`, **non unita, non deployata**). Verifiche solo in locale, con progetti inventati.

| Voce | Stato |
|---|---|
| **Colonna "Percorso" nell'elenco progetti** (vista Elenco e schede della Griglia): "3/7", barra e nome del prossimo passo come link alla sezione giusta del progetto (stessa destinazione del pulsante nella pagina progetto). Progetto completo: "7/7 · Pronta". Nessun dato: "0/7 · Primo passo: genera l'anteprima" | Implementato · Testato (unit + E2E) · Visto a 1440/768/390 px · Non deployato |
| **Filtro "Da fare adesso"** con contatore: solo i progetti il cui prossimo passo tocca all'operatore. Esclusi: generazione in corso, attesa della conferma scritta del cliente (passo 7), progetti pronti | Implementato · Testato (unit + E2E) |
| **Ordinamento per avanzamento** (più indietro prima / più avanti prima) | Implementato · Testato (unit + E2E) |
| **Nessuna query per riga**: `deliveryPaths()` riusa `deliveryPath()` e carica tutto con 5 query fisse (ultimo QA per progetto, ultimi materiali per progetto, link attivi, revisioni, soglie). `npm run bench:project-list`: 50 progetti da 209 query a 6, 200 progetti da 827 a 6 (tempi in TEST_REPORT.md) | Implementato · Testato su SQLite |
| Nuovo metodo dei driver `latestPer` (ultima riga di ogni gruppo). SQLite e Postgres usano la stessa istruzione; Supabase legge in ordine e tiene la prima riga di ogni gruppo | SQLite: testato. **Postgres (Neon, usato in produzione): non eseguito**, verificato solo il testo dell'istruzione con client simulato; caso di integrazione pronto (serve `TEST_DATABASE_URL`). **Supabase: non eseguito** |
| Controllo qualità e Materiali di vendita: `readinessMap` usa lo stesso caricamento (prima 2 query per progetto) | Implementato · Testato (unit: stesso risultato di prima) |
| Elenco a 768 e 390 px: restano Progetto e Percorso (lo stato va sotto il nome); le altre colonne compaiono da 1024 px in su. Prima la tabella scorreva in orizzontale dentro il riquadro | Implementato · Visto a schermo |
| Vista lotti ("Produzione in serie") | **Non toccata**: elenca lotti e job, non progetti; il percorso non si applica |

## Definition of Done

| Requisito | Stato |
|---|---|
| Inserire una fonte reale autorizzata | ❌ in attesa di materiale autorizzato dall'utente |
| Brand DNA e vetrina navigabile con link condivisibile | ✅ con dati di prova, anche online |
| Test desktop e mobile | ✅ Playwright, 5 settori |
| Esportazione in tema Shopify validato | ✅ Theme Check; ❌ caricamento su store |
| Più anteprime in coda con priorità e QA | ✅ anche online con il worker GitHub |
| Anteprime differenti e coerenti | ✅ controllo automatico in ogni QA |
| Costi, limiti e configurazione documentati | ✅ COSTS.md, .env.example |
