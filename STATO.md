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
| Supabase (schema, RLS, claim_jobs) | ✅ migrazione SQL | ✅ applicata, RLS su tutte le tabelle, advisor sicurezza senza segnalazioni; ✅ app online legge e scrive (progetti, coda, audit) | ✅ progetto `free-solo-store-factory` (eu-central-1) | dati di prova inventati | piano gratuito: si mette in pausa dopo 1 settimana senza attività |
| CI (GitHub Actions) | ✅ | ✅ eseguita su GitHub: verde (test, Theme Check, build, E2E) | — | — | |
| Worker pianificato (GitHub Actions) | ✅ | ❌ non ancora eseguito online | — | — | job QA in coda su Supabase dal 9/12; il cron parte alle 7:00 UTC (lun-sab) o a mano con "Run workflow". Segreti/variabili GitHub inseriti dall'utente, non verificabili da qui |
| Deploy cloud (Vercel) | ✅ progetto `free-solo-store-factory` collegato a GitHub, regione fra1 | ✅ prove online 9/12 (`scripts/online-smoke.mjs`) | ✅ https://free-solo-store-factory.vercel.app | dati di prova inventati | `ADMIN_PASSWORD` provvisoria da sostituire; piano Pro da confermare dall'utente |
| QA su Vercel | ✅ senza browser: i job QA restano in coda per il worker GitHub | ✅ unit + online (job messo in coda, worker Vercel non lo prende) | ✅ | — | |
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
