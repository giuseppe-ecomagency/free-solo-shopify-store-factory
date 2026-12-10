# Integrazioni

| Integrazione | Stato | Dettagli |
|---|---|---|
| **Client Radar** (`client-radar-ai`) | Implementato e testato con profili di prova; **nessuna modifica al progetto Radar** | 1) File: export CSV dei profili o `radar.db` in sola lettura (`RADAR_DB_PATH`, solo locale). 2) **API** `POST /api/radar` con `Authorization: Bearer <RADAR_API_TOKEN>`: corpo `{"profiles":[...], "generate": true, "mode": "express"}` (max 200 profili). Valida, deduplica (chiave piattaforma+utente/URL), assegna il punteggio e, se `generate`, mette in coda le anteprime con priorità dal punteggio (≥70 → 1, ≥55 → 2, ≥40 → 4; sotto `radar_auto_min_score`, predefinito 40, nessuna generazione; esclusi i lead "non contattare"). 3) `GET /api/radar`: anteprime approvate con link, osservazioni e bozza messaggio (stato "bozza da approvare"). CSV di consegna in `/api/handoff` (dashboard). L'invio resta al Radar |
| **Outreach / CRM Free Solo** | Tramite Client Radar | La Factory non invia messaggi |
| **Shopify** (tema) | Compilatore testato con Theme Check | `npm run shopify:push` carica il tema come **non pubblicato** dopo l'approvazione registrata; mai `--publish`. Upload reale non ancora eseguito |
| **Shopify** (confronto visivo) | Implementato; provato solo lo strumento | `npm run shopify:compare -- --preview <link anteprima> --shopify "<url anteprima tema>"` → screenshot desktop/mobile, % di pixel diversi, zone con più differenze, immagine affiancata (anteprima / differenze / Shopify). Sola lettura |
| **Shopify** (prodotti) | CSV prodotti e metafield | Importazione manuale; prodotti senza prezzo documentato in `draft` |
| **Supabase** | Attivo | Database, coda (`claim_jobs`), bucket privato `assets` per le immagini |
| **Fornitori AI** | Router con fallback; nessuno attivo | Vedi COSTS.md. Gemini: variabile `GEMINI_API_KEY`, ma piano gratuito non consentito nello SEE |
| **Playwright** | Testato | QA con browser, E2E, confronto Shopify |
| **GitHub Actions** | CI verde; worker mai eseguito | `worker.yml` richiede la variabile `WORKER_ENABLED=true` e `APP_BASE_URL`, e i segreti `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` |
| **Instagram, Facebook, TikTok, Google Business Profile** | Non connessi | Nessuno scraping; solo dati e screenshot inseriti dall'operatore |
