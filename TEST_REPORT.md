# Test report — 8 dicembre 2026

Ambiente: container Linux, Node 22.23, Next.js 16.5.1 (build di produzione), Chromium preinstallato. Rete esterna non disponibile.
Tutti i dati sono **inventati** (marcati "prova").

## Unit e integrazione — `npm test` → **43/43 superati**
- Estrazione da HTML di prova (JSON-LD, font, colori, social), rilevamento prompt injection, parsing `products.json`.
- Brand DNA: provenienza, nessun prezzo/recensione inventati; contrasto WCAG; 5 settori manuali; classificatore.
- Anteprima: creazione, risoluzione, revoca; modalità avanzata senza budget → nessuna spesa.
- Compilatore Shopify: **Theme Check 0 problemi su fashion, beauty, gioielli, food, arredamento**; template con sole impostazioni dichiarate; parità strutturale; CSV (demo esclusi, draft senza prezzo, righe varianti); ZIP.
- Theme Check verificato iniettando 3 errori (filtro inesistente, chiave di traduzione mancante, snippet mancante): tutti rilevati.
- Coda: chiavi normalizzate, dedup e idempotenza tra batch, catena generate→qa→sales, pausa batch e globale, limite giornaliero, retry/fallimento/ripresa.
- QA statico: blocco per contrasto e disclaimer mancante.
- Vendite: blocchi senza mittente/listino, approvazione rifiutata/accettata, escape HTML.
- Client Radar: parsing export, punteggio con motivazioni, import idempotente, CSV di consegna con neutralizzazione formule.
- Produzione Shopify: rifiuto senza approvazione, conferme mancanti, dominio non valido, store diverso, versione superata; comando sempre `--unpublished`.

## End-to-end — `npm run e2e` → **19/19 superati** (≈1 min)
- Upload di un'immagine PNG > 4,5 MB: ridotta nel browser (≤ 1600 px) e usata nell'anteprima.
- Login (password errata/giusta), protezione dashboard e API, token worker.
- Generazione dalla dashboard di 5 brand (fashion, beauty, gioielli, food, arredamento).
- Per ognuno, desktop 1440×900 e mobile 390×844: HTTP 200, `X-Robots-Tag: noindex`, banner demo, un solo H1, nessun overflow orizzontale, collezione → prodotto → carrello (checkout disabilitato), ricerca.
- Prodotto senza prezzo: nessun importo mostrato.
- Editor: nuovo colore primario visibile nell'anteprima senza rigenerare.
- QA con browser reale su 2 progetti: punteggio 98/100, 6 screenshot ciascuno.
- Export: ZIP con tema completo e CSV.
- Materiali di vendita: blocchi, configurazione mittente/listino, approvazione, CSV per il Radar.
- Batch: 3 righe → 2 in coda + 1 duplicato; worker esegue generazione + QA + vendite.
- Revoca link → 404.

## Tempi misurati (server locale, modalità Express)
| Caso | Tempo |
|---|---|
| Generazione (5 settori, input manuale) | 113–263 ms |
| Clic "Genera" → pagina progetto (incluso rendering) | 0,7–0,9 s |
| QA con 6 screenshot | ~7 s |
| Batch di 2 brand (generazione + QA + vendite) | 6,5–7,5 s |

## CI su GitHub Actions
Eseguita a ogni push: typecheck, test, Theme Check, build, E2E. Prima esecuzione verde l'8/12/2026.

## Prove online (Vercel + Supabase, 9/12/2026)
Script `scripts/online-smoke.mjs`, contro https://free-solo-store-factory.vercel.app con database Supabase reale. Accesso alla dashboard con sessione firmata dal segreto di sessione (il login con password giusta non è stato provato: la password non è nota a chi ha eseguito le prove).

| Prova | Esito |
|---|---|
| /dashboard senza sessione → /login | ✅ |
| /api/worker e /api/handoff senza credenziali → 401 | ✅ |
| Login con password sbagliata rifiutato (e registrato nell'audit) | ✅ |
| Dashboard con sessione (legge Supabase) | ✅ HTTP 200 |
| Generazione anteprima food dalla dashboard | ✅ ~3 s dal clic alla pagina progetto |
| Anteprima desktop e mobile: noindex, nessun overflow, collezione → prodotto, prodotto senza prezzo senza importo, checkout disattivato | ✅ |
| Pulsante QA su Vercel → job messo in coda per il worker | ✅ |
| /api/worker con CRON_SECRET: non prende i job QA (niente browser) | ✅ |
| Export tema (58 file), CSV, bundle | ✅ |
| Revoca link → 404 | ✅ |

## Prove del 9-10/12/2026 (completamento operativo)

| Prova | Tipo | Esito |
|---|---|---|
| Test unitari (10 file) | locale | ✅ 76/76 |
| E2E Playwright (19 test, 5 settori, desktop + mobile) | locale, browser reale | ✅ 19/19 |
| Theme Check | locale | ✅ 0 problemi |
| Build di produzione | locale + Vercel | ✅ deploy `bb6e043` READY |
| Sessioni: firma manomessa, revoca globale, scadenza, segreto corto → bloccato | unit | ✅ |
| Blocco login: 5 errori per IP, 30 globali | unit | ✅ |
| Asset: dedup (2 caricamenti → 1 file), WebP più leggero, max 2000 px, migrazione dal DB, file non immagine rifiutato | unit | ✅ |
| Router AI: Gemini escluso nello SEE, piano gratuito non accettato escluso, budget 0 → nessuna chiamata a pagamento, fallback su 429, testo con affermazioni inventate scartato, quota giornaliera, tutto fallito → testo deterministico, anonimizzazione | unit, **trasporto simulato** (nessuna chiamata reale) | ✅ |
| Coerenza e distinzione: 3 brand diversi → somiglianza 33-39% (limite 82%), coerenza 100/100; copia di un'anteprima → segnalata; nome/lingua/settore/colori sbagliati → segnalati | unit | ✅ |
| Modifiche rapide per sezione: salva, sposta, nascondi, ripristina, link pubblico aggiornato, blocco prompt injection | unit | ✅ |
| API Client Radar: validazione, dedup, priorità da punteggio, idempotenza, token | unit | ✅ |
| Fashion: taglie dal catalogo (lettere, scarpe, IT), materiali/origine/certificazioni con citazione | unit | ✅ |
| Confronto visivo: immagini uguali → 0%, banda diversa localizzata | unit | ✅ |
| Online: header CSP/Referrer/Permissions/nosniff/X-Frame | online | ✅ |
| Online: /dashboard senza sessione → login; /api/worker e /api/handoff → 401; /api/radar senza token configurato → 503 | online | ✅ |
| Online: strumento di confronto visivo sull'anteprima pubblica (contro sé stessa) | online | ✅ 0% differenze desktop e mobile |
| Online con sessione firmata (generazione con immagine, Storage, ETag/304, modifica rapida) | online | ⏸ non eseguita: lo script è pronto, ma serve che l'utente fornisca i segreti nell'ambiente di prova (o la esegua lui); il recupero dei segreti dal registro della sessione è stato bloccato dal controllo di sicurezza |

## Worker online (10/12/2026)
| Verifica | Esito |
|---|---|
| Esecuzione manuale Worker #14 (1 min 26 s) | ✅ 2 job QA + 2 job materiali di vendita completati, 0 errori |
| Report QA nel database | ✅ 2 report, punteggio 90; uno con browser reale (6 screenshot), uno senza screenshot perché il link era revocato (prima non era spiegato: corretto) |
| Screenshot su Supabase Storage, servite dall'app con ETag/304 | ✅ |
| Esecuzione pianificata successiva | ✅ registrata alle 17:03 UTC (coda vuota) |
| Controllo di distinzione | ✅ le 2 anteprime di prova, create con gli stessi dati, risultano simili al 92% e segnalate; ora una copia non supera il QA e viene rigenerata con un altro stile (test unitario) |

## Riprogettazione interfaccia (10/12/2026)
| Verifica | Esito |
|---|---|
| Causa degli stili mancanti in produzione | ✅ trovata: Tailwind non veniva eseguito da Turbopack (CSS online di 1,3 kB senza classi di utilità). Corretto; CSS online verificato con le utilità |
| `npm test` | ✅ 78/78 |
| E2E Playwright | ✅ 19/19 dopo la riprogettazione |
| Theme Check | ✅ 0 problemi |
| Build di produzione | ✅ |
| Screenshot di ogni pagina (chiaro 1440 px, scuro, mobile 390 px) | ✅ controllati a vista; nessuno scorrimento orizzontale su mobile |
| Anteprime clienti (moda editoriale, alimentare) a 1440 e 390 px | ✅ controllate a vista; segnaposto ridisegnati |

## Nucleo commerciale (10/12/2026 sera)

- `npx tsc --noEmit` pulito · `npx eslint .` 0 errori · `npm test` **218/218** · `npx playwright test` **20/20** · Theme Check 0 problemi · `npm run build` OK · CI GitHub verde (`695d731`).
- Screenshot reali (dev server, 1440 e 390 px, anche con "riduci movimento" e senza JavaScript) di 5 anteprime: 5 sequenze di sezioni diverse, 4 tipi di hero; nessuno scorrimento orizzontale, un solo H1, nessun elemento cliccabile sotto 44 px, 0 errori in console. Immagini **sintetiche**: non è una prova con brand reali.
- Online (Vercel): un'anteprima esistente si apre con il nuovo codice, 200, 0 errori, nessuno scorrimento orizzontale a 1440 e 390.
- Benchmark `npm run bench -- 1,10,100 4` (SQLite locale, brand fittizi, nessuna AI): 1 anteprima 0,4 s · 10 in 0,65 s (65 ms l'una) · 100 in 31,9 s (319 ms l'una) · 100 temi esportati (5.533 file) in 77 ms · 0 errori. Il tempo per anteprima cresce con il numero di progetti: da ottimizzare il confronto di somiglianza prima di volumi molto alti.
- Store Shopify: creato un PreviewStore isolato di prova (non lo store reale), ma il tema **non è stato caricato** (il canale disponibile richiede di riscrivere a mano 130 kB di file). Validazione Shopify ancora da fare: vedi `OPERAZIONI_MANUALI.md` §4.

## Verifica locale del 24/12/2026 (ramo `commerce-radar/upgrade-2026-12-24`)

Windows 11, Node 24.14 (il progetto indica 22.x), SQLite locale, nessun servizio esterno. Macchina molto carica: i tempi non sono indicativi.

| Comando | Prima (`main` 157ad5c) | Dopo |
|---|---|---|
| `npx tsc --noEmit -p .` | 0 errori | 0 errori |
| `npx eslint` | **2 errori, 7 avvisi** | 0 errori, 0 avvisi |
| `npx vitest run` | 226 superati, 5 saltati (Postgres: serve `DATABASE_URL`) | **239 superati**, 5 saltati |
| `npm run theme-check` | non eseguito | 0 problemi |
| `npm run build` | non eseguito | OK (riuscita al terzo tentativo: i primi due falliti per memoria esaurita della macchina, non per il codice) |
| `E2E_PORT=3111 npx playwright test` | non eseguito | **21/21** in 6,3 min |
| `npm run bench:daily-count -- 100,1000,5000,8000 15` | 9,6 · 79 · 437 · 517 ms per conteggio | 1,5 · 1,2 · 1,5 · 6,5 ms |

- Controllo a vista con Playwright (build di produzione su 127.0.0.1:3101, un brand inventato "Atelier Nebbia (prova)"): 77 schermate a 1440, 768 e 390 px (11 pagine dell'area operatore vuote e piene, stati di errore, pagina del progetto, tema scuro, anteprima cliente: home, collezione, prodotto, carrello, link inesistente). Dopo le correzioni: nessuno scorrimento orizzontale, un solo H1 per pagina, 0 errori in console (escluso il 404 atteso del link inesistente).
- Difetti rimasti, visti e non corretti: tabella Brand DNA stretta a 768 px; nome del brand troncato nell'intestazione dell'anteprima a 390 px quando è lungo.
- Online (sola lettura, `curl`): `/` → 307 → `/login` 200; `/dashboard` 307; `/api/worker` e `/api/radar` 401; link inesistente 404; intestazioni di sicurezza presenti. Il ramo **non è deployato**: online gira ancora `main`.
- Non eseguiti: test di integrazione Postgres, benchmark completo `npm run bench`, importazione lead e impostazioni con dati non validi (solo lettura del codice e typecheck).

## Verifica locale del 25/12/2026 — percorso nell'elenco progetti (stesso ramo)

Windows 11, Node 24.14 (il progetto indica 22.x), SQLite locale, nessun servizio esterno, progetti **inventati** scritti direttamente nel database di prova (`tests/fixtures/delivery-stages.ts`). Macchina molto carica (altre sessioni in parallelo): i tempi assoluti sono indicativi, i conteggi delle query no.

| Comando | Esito |
|---|---|
| `npx tsc --noEmit -p .` | 0 errori |
| `npx eslint` | 0 errori, 0 avvisi |
| `npx vitest run` | **255 superati**, 6 saltati (Postgres: serve `TEST_DATABASE_URL`). 16 test nuovi: 13 sull'elenco (`delivery-list`), 3 sull'istruzione Postgres con client simulato |
| `npm run build` | OK |
| `E2E_PORT=3111 npx playwright test` | **22/22** (1 test nuovo: colonna, link, filtro, ordinamento, nessuno scorrimento orizzontale a 768 e 390 px). Eseguito con `E2E_SERVER_TIMEOUT=240000 E2E_EXPECT_TIMEOUT=20000`: con le attese predefinite, a macchina satura, due esecuzioni si sono fermate all'avvio del server (60 s) e una ha fallito il test della revisione umana per tempo scaduto (5 s) |

Percorso di N progetti, `npm run bench:project-list -- 50,200 15` (SQLite in memoria; ogni progetto con QA ha 3 report da circa 7,5 kB):

| Progetti | Una lettura per riga (come la pagina progetto, ripetuta) | `deliveryPaths()` |
|---|---|---|
| 50 | 209 query · 67 ms | **6 query · 12 ms** |
| 200 | 827 query · 343 ms | **6 query · 27 ms** |

Le 6 query comprendono la lettura dei progetti; stesso risultato nei due modi (verificato dallo script). In una prima esecuzione, con la macchina più carica: 157 → 22 ms e 411 → 46 ms.

Pagina elenco completa (build di produzione su 127.0.0.1:3101, HTML intero, mediana di 7 richieste, **solo dopo**: il "prima" non è stato misurato):

| Progetti | Elenco | Griglia | Elenco con "Da fare adesso" |
|---|---|---|---|
| 50 | 112 ms (393 kB) | 86 ms | 90 ms |
| 200 | 376 ms (1,4 MB) | 363 ms | 300 ms |

- Controllo a vista con Playwright (10 progetti: uno per stadio da 0/7 a 7/7, uno in generazione, più "Atelier Nebbia (prova)" generato davvero): 9 schermate di Griglia, Elenco e "Da fare adesso" a 1440, 768 e 390 px. Nessuno scorrimento orizzontale della pagina né della tabella, 0 errori o avvisi in console.
- Difetti visti e corretti durante la prova: a 768 px la colonna Stato usciva dal riquadro e i nomi andavano a capo parola per parola; la freccia del link finiva da sola su una riga; nelle schede strette il prossimo passo era troncato.
- Visto e non corretto: nella Griglia la miniatura reale di "Atelier Nebbia" resta grigia nello screenshot a pagina intera (immagine caricata in ritardo; nell'Elenco si vede). Con 200 progetti la pagina pesa 1,4 MB: serve la paginazione.
- **Non eseguiti**: driver Postgres/Neon e Supabase (nessuna credenziale in questa sessione); `latestPer` su Postgres è verificato solo come testo dell'istruzione. Theme Check e `npm run bench` completo non rieseguiti (codice non toccato).

## Non testato
- Attività reali (nessun materiale autorizzato fornito), fornitori AI reali, upload e confronto su Shopify, caricamento di immagini dell'operatore su Storage dalla dashboard online, login con la password vera. Vedi STATO.md.

Screenshot di esempio: `docs/screenshots/`.
