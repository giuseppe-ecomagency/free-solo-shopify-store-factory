# Stato del progetto — 8 dicembre 2026

Repository: https://github.com/giuseppe-ecomagency/free-solo-shopify-store-factory (privato).
Font Shopify: 20/20 famiglie verificate sulla documentazione ufficiale.

Legenda: **Implementato** (codice presente) · **Testato** (test automatici superati) · **Deployato** · **Funzionante con dati reali** · **Simulato** · **Bloccato da credenziali/autorizzazioni** · **Non ancora implementato**.

| Area | Implementato | Testato | Deployato | Dati reali | Note |
|---|---|---|---|---|---|
| Input manuale (nome, testi, colori, prodotti, social) | ✅ | ✅ unit + E2E | ❌ | ❌ | dati di prova inventati |
| Input sito web (HTML, JSON-LD, CSS, font, products.json Shopify) | ✅ | ✅ su fixture offline | ❌ | ❌ **non provato su un sito reale**: la rete del container blocca i siti esterni |
| Caricamento immagini con dichiarazione diritti (ridotte nel browser e sul server) | ✅ | ✅ unit + E2E (PNG > 4,5 MB) | ❌ | ❌ | bug corretto: la generazione con immagini caricate falliva |
| Instagram / Facebook / TikTok / Google Business Profile | solo fallback manuale | — | — | — | lettura automatica **non implementata** di proposito: servono API ufficiali e permessi |
| Import Client Radar (CSV export e radar.db sola lettura) | ✅ | ✅ CSV; radar.db non testato su file reale | ❌ | ❌ | |
| Brand DNA versionato con provenienza (verificato/dedotto/proposto) | ✅ | ✅ | ❌ | ❌ | |
| Classificazione settore e sotto-settore (21 settori, 15 sotto-settori moda) | ✅ | ✅ | ❌ | ❌ | regole deterministiche |
| Fashion Engine (varianti, lookbook, shop the look, guida taglie, filtri, cross/upsell) | ✅ | ✅ | ❌ | ❌ | |
| AI Creative Director (8 stili, token, contrasto WCAG, CRO) | ✅ | ✅ | ❌ | ❌ | |
| Anteprima navigabile (home, collezioni, prodotto, ricerca, carrello demo) | ✅ | ✅ E2E desktop + mobile, 5 settori | ❌ | ❌ | |
| Link privati, revoca, rotazione, scadenza 90 gg, noindex | ✅ | ✅ unit + E2E | ❌ | — | |
| Editor senza rigenerazione (colori, font, sezioni, testi, versioni) | ✅ | ✅ E2E (colore) | ❌ | — | |
| Shopify Theme Compiler (Liquid, JSON, schema, locales, metafield, CSV, ZIP) | ✅ | ✅ Theme Check 0 problemi su 5 settori | ❌ | ❌ | **non ancora caricato su uno store Shopify reale** |
| Parità visiva anteprima ↔ tema | parziale | ✅ strutturale (ordine sezioni, colori, font) | — | — | confronto pixel tra anteprima e tema renderizzato da Shopify: non implementato |
| Produzione Shopify (approvazione umana + push non pubblicato) | ✅ | ✅ unit (blocchi e dry-run) | — | ❌ | **bloccato**: serve store di trasferimento, Shopify CLI autenticata |
| Coda di produzione (dedup, idempotenza, priorità, retry, timeout, pausa, limite giornaliero) | ✅ | ✅ unit + E2E | ❌ | ❌ | |
| Visual QA (statico + browser: screenshot, overflow, a11y base, performance, link) | ✅ | ✅ E2E con browser reale | ❌ | ❌ | |
| Sales Asset Engine (osservazioni, messaggio, proposta da listino, mockup, approvazione) | ✅ | ✅ unit + E2E | ❌ | ❌ | nessun invio: consegna al Client Radar via CSV |
| AI Provider Router con budget | ✅ | ✅ (budget 0 → nessuna chiamata) | ❌ | ❌ | **nessun fornitore AI provato davvero**: mancano chiavi e budget |
| Dashboard (11 sezioni) e login | ✅ | ✅ E2E | ❌ | — | |
| Supabase (schema, RLS, claim_jobs) | ✅ migrazione SQL | ✅ applicata, RLS attiva su tutte le tabelle, advisor sicurezza senza segnalazioni, `claim_jobs` eseguibile solo da service_role | ✅ progetto `free-solo-store-factory` (eu-central-1) | — | manca la chiave service role su Vercel e GitHub (la inserisce l'utente): app non ancora provata contro Supabase |
| CI (GitHub Actions) | ✅ | ✅ eseguita su GitHub: verde (test, Theme Check, build, E2E) | — | — | |
| Worker pianificato (GitHub Actions) | ✅ | ❌ | ❌ | — | disattivato finché non ci sono Supabase e `WORKER_ENABLED=true` |
| Deploy cloud (Vercel) | ✅ progetto `free-solo-store-factory` collegato a GitHub, regione fra1 | build Vercel riuscita | ✅ https://free-solo-store-factory.vercel.app | — | bloccato (503) finché mancano `ADMIN_PASSWORD` e Supabase; piano Pro da attivare dall'utente (Hobby è solo non commerciale) |
| QA su Vercel | ✅ senza browser: i job QA restano in coda per il worker GitHub | ✅ unit | — | — | il pulsante QA su Vercel mette in coda il QA completo |
| Invio messaggi | non previsto | — | — | — | per scelta: l'invio resta al Client Radar/Outreach con il suo Compliance Engine |

## Definition of Done

| Requisito | Stato |
|---|---|
| Inserire una fonte reale autorizzata | ❌ da fare: serve una fonte autorizzata e l'apertura della rete (o il deploy) |
| Brand DNA e vetrina navigabile con link condivisibile | ✅ con dati di prova |
| Test desktop e mobile | ✅ Playwright, 5 settori |
| Esportazione in tema Shopify validato | ✅ Theme Check; ❌ caricamento su store reale |
| Più anteprime in coda | ✅ |
| Screenshot e proposta commerciale | ✅ |
| Costi, limiti e configurazione documentati | ✅ COSTS.md, .env.example |
| 5 tipologie testate (fashion, beauty, gioielli, food, arredamento) | ✅ con dati inventati |
