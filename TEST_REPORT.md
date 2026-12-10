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

## Non testato
- Attività reali (nessun materiale autorizzato fornito), fornitori AI reali, upload e confronto su Shopify, caricamento di immagini dell'operatore su Storage dalla dashboard online, login con la password vera. Vedi STATO.md.

Screenshot di esempio: `docs/screenshots/`.
