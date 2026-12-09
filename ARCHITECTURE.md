# Architettura

Un'unica app **Next.js 16 (App Router, TypeScript)** contiene dashboard, anteprime pubbliche e API. Tutte le anteprime
condividono lo stesso hosting: nessun abbonamento Shopify per prospect.

```
Fonti (sito pubblico, input manuale, immagini, CSV Client Radar)
  └─ input/ (SSRF-safe fetch, robots.txt, parsing)          → RawSignals
      └─ brand/dna.ts (+ analisi immagini con sharp)          → Brand DNA versionato (provenienza per ogni dato)
          └─ industry/ + fashion/ + creative/director.ts      → settore, archetipo, token, copy, CRO
              └─ compose/build.ts                              → Universal Store Schema (USS, zod)
                  ├─ components/store/* → anteprima /p/[token]   (React, CSS .fs-*)
                  └─ shopify/compile.ts → tema OS 2.0 + CSV + ZIP (Liquid, stesse classi .fs-*)
```

## Moduli (`src/lib`)

| Modulo | Ruolo |
|---|---|
| `schema/store.ts` | Universal Store Schema: unica fonte per anteprima e compilatore. `Fact = {value, prov}` con `kind` verified/inferred/proposed |
| `security/ssrf.ts`, `security/sanitize.ts` | fetch con blocco IP privati e redirect manuali, limiti di dimensione/tempo, robots.txt; pulizia testo, rilevamento prompt injection, escape HTML/Liquid |
| `input/` | estrazione da sito (HTML, JSON-LD, CSS, Google Fonts, `/products.json` Shopify), tipi di input |
| `brand/` | colori e contrasto WCAG, analisi immagini, Brand DNA |
| `industry/`, `fashion/` | registro estensibile di 21 settori; motore moda (sotto-settori, taglie, look) |
| `creative/` | 8 archetipi, libreria font Google↔Shopify, segnaposto SVG etichettati, direzione creativa |
| `compose/` | catalogo (prodotti reali + demo marcati, senza prezzo), pagine e sezioni |
| `components/css.ts` | libreria CSS condivisa anteprima/tema (parità visiva) |
| `shopify/` | sezioni Liquid con schema, compilatore tema, CSV prodotti/metafield, deploy con approvazione |
| `ai/router.ts` | router fornitori (deterministico, Ollama, Gemini, Qwen, open source, Anthropic, OpenAI), budget, ledger costi, validazione output |
| `pipeline.ts` | progetto → generazione → versioni → link anteprima; cache estrazioni 24 h |
| `queue/engine.ts` | coda persistente sul DB: idempotenza, dedup, priorità, retry esponenziale, timeout, concorrenza, limite giornaliero, pausa |
| `qa/engine.ts` | controlli statici + browser (Playwright), punteggio, rigenerazione automatica per contrasto |
| `sales/engine.ts` | osservazioni verificabili, messaggio in bozza, proposta da listino, mockup, approvazione |
| `radar/adapter.ts` | import Client Radar, punteggio lead, CSV di consegna nel formato di importazione del Radar |
| `db/` | `Repo` con driver SQLite (`node:sqlite`) e Supabase; isolamento per `tenant_id` |
| `auth.ts`, `proxy.ts` | sessione firmata HMAC, protezione di `/dashboard` e `/api` |

## Dati

Tabelle: projects, brand_dna, store_specs (versioni), previews, batches, jobs, ledger, audit_log, assets, qa_reports,
sales_assets, leads, settings. SQLite in locale; Postgres Supabase in cloud (`supabase/migrations`, RLS su tutte le
tabelle, funzione `claim_jobs` con `FOR UPDATE SKIP LOCKED`).

## Sicurezza

- Dashboard e API protette (password + cookie HMAC, httpOnly, 12 h; blocco dopo 5 tentativi). In produzione senza `ADMIN_PASSWORD`/`SESSION_SECRET` la dashboard è bloccata.
- Server Actions ricontrollano la sessione; protezione CSRF nativa di Next (controllo Origin).
- Anteprime: token 192 bit, revoca/rotazione/scadenza, `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer`, `robots.txt`.
- SSRF: solo http/https pubblici, DNS verificato, IP privati/loopback/link-local bloccati a ogni redirect.
- Prompt injection: testo delle fonti trattato come dato (`<untrusted_data>`), frasi sospette segnalate, output AI validato contro la fonte (niente numeri, premi, recensioni non presenti).
- CSV: neutralizzazione delle formule; HTML delle proposte con escape e CSP.
- Segreti solo da variabili d'ambiente; registro attività senza segreti.
- Nessun invio di messaggi; nessuna pubblicazione di temi; budget AI con tetto da ambiente.

## Decisioni reversibili prese

- Nessuna dipendenza da CMS o code esterne: la coda vive nel database (meno servizi, costo zero).
- Immagini caricate salvate come base64 nel DB (semplice; da spostare su storage oggetti oltre ~300 progetti con immagini).
- Le immagini non vengono inserite negli `image_picker` del tema: si caricano nello store in fase di produzione (piano di setup nel pacchetto).
- Cache Components di Next disattivati (app dinamica legata al DB).

## Deploy su Vercel

- Progetto Vercel `free-solo-store-factory` collegato al repository: ogni push su `main` fa un deploy di produzione. Regione funzioni: `fra1` (`vercel.json`), vicina a Supabase `eu-central-1`.
- Su Vercel il filesystem è in sola lettura e non c'è Chromium: i dati stanno su Supabase (senza `SUPABASE_URL` l'app si rifiuta di partire) e `browserAvailable()` è falso.
- Senza browser la coda prende solo job `generate` e `sales`. I job `qa` (screenshot, controlli nel browser) li esegue il worker GitHub Actions, che ha Chromium. `QA_BROWSER=on|off` forza il comportamento.
- Variabili impostate su Vercel: `SESSION_SECRET`, `CRON_SECRET`, `AI_DAILY_BUDGET_EUR=0`, `APP_BASE_URL`, `QA_BASE_URL`. Mancano `ADMIN_PASSWORD` (la sceglie l'operatore) e le chiavi Supabase: finché manca la password l'app risponde 503.
