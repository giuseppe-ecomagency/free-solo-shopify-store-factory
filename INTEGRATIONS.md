# Integrazioni

| Integrazione | Stato | Dettagli |
|---|---|---|
| **Client Radar** (`client-radar-ai`) | Implementato, testato con CSV di prova; **nessuna modifica al progetto Radar** | Ingresso: export profili CSV (`;`, UTF-8 BOM, colonne `profiles.EXPORT_COLUMNS`) o lettura di `radar.db` in sola lettura (`RADAR_DB_PATH`), che rispetta la tabella opposizioni. Uscita: `/api/handoff` produce un CSV con le intestazioni del modello di importazione del Radar (`nome;fonte;sito;piva;email;telefono;comune;provincia;regione;problema;servizio;data_pubblicazione`) più anteprima, bozza messaggio e stato. L'invio resta al Radar, che applica il suo Compliance Engine |
| **Outreach / CRM Free Solo** | Tramite Client Radar | La Factory non invia messaggi: approva materiali e li consegna |
| **Shopify** (tema) | Compilatore testato con Theme Check | Upload reale non eseguito. `npm run shopify:push` usa la Shopify CLI ufficiale con `theme push --unpublished --theme <nome>` dopo l'approvazione registrata in dashboard; mai `--publish` |
| **Shopify** (prodotti) | CSV prodotti e metafield | Importazione manuale da Admin → Prodotti → Importa; prodotti senza prezzo documentato in stato `draft` |
| **Supabase** | Migrazione scritta, non eseguita | Attivazione: impostare `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`; applicare `supabase/migrations/20261208000000_store_factory.sql` |
| **Fornitori AI** | Router implementato; nessuno provato | Ollama (solo locale), Gemini, Qwen-VL (DashScope), endpoint OpenAI-compatibile (modelli open source), Anthropic (modello da `ANTHROPIC_MODEL`), OpenAI. Attivi solo con chiave + modello + budget |
| **Playwright** | Testato | QA con browser e test E2E |
| **GitHub Actions** | File pronti, non eseguiti | `ci.yml` (test, Theme Check, build, E2E); `worker.yml` disattivato finché `WORKER_ENABLED=true` |
| **Instagram, Facebook, TikTok, Google Business Profile** | Non connessi | Nessuna lettura automatica (niente scraping, login o aggiramento limiti). Fallback: screenshot e dati inseriti dall'operatore. Integrazione futura solo con API ufficiali e permessi del titolare |
| **Dawn** | Non usato come base | Il tema è generato da una libreria propria di sezioni OS 2.0 (stesse classi CSS dell'anteprima) per mantenere parità e controllo; struttura compatibile con le convenzioni Dawn |
