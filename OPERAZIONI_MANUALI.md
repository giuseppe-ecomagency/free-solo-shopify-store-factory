# Operazioni manuali indispensabili

Solo ciò che richiede il tuo account o una tua decisione. Nessuna di queste operazioni attiva pagamenti.
Non incollare mai chiavi o token nella chat: dove serve, ti viene mostrato un modulo sicuro oppure li inserisci
direttamente nel servizio indicato.

## 1. AI multimodale gratuita (Cloudflare Workers AI) — circa 5 minuti

Perché: è l'unico fornitore trovato con piano gratuito utilizzabile per uso commerciale da un operatore europeo,
con modello di visione (Llama 4 Scout) e senza conservazione dei dati inviati. Con il piano Workers **Free**,
superate le 10.000 unità giornaliere le richieste vengono rifiutate: non viene addebitato nulla.

1. Vai su https://dash.cloudflare.com/sign-up e crea un account (non serve la carta). Non attivare "Workers Paid".
2. Nella dashboard apri **Workers AI** (menu AI). Copia l'**Account ID** mostrato a destra.
3. Apri **My Profile → API Tokens → Create Token**, scegli il modello **"Workers AI"** (permesso Workers AI: Read/Edit
   sul tuo account), crea il token e tienilo aperto.
4. Dimmi in chat solo «token Cloudflare pronto» e l'Account ID (non è segreto): ti mostrerò un modulo sicuro dove
   incollare il token, poi eseguo la prova reale (`npm run ai:probe`: un'immagine di prova con contenuto noto).
5. Dopo la prova, aggiungi in **Vercel → progetto → Settings → Environment Variables** (Production) e in
   **GitHub → repository → Settings → Secrets and variables → Actions** (Secrets):
   - `CLOUDFLARE_AI_TOKEN` = il token
   - `CLOUDFLARE_ACCOUNT_ID` = l'Account ID
   - `AI_FREE_TIER_ACK` = `cloudflare-ai` (conferma che l'account non ha fatturazione attiva)

## 2. Avvio del worker su richiesta (affidabile e gratuito) — circa 3 minuti

Il database controlla la coda ogni 5 minuti (già attivo) e avvia il worker GitHub solo quando c'è lavoro.
Manca solo il permesso di avviarlo:

1. GitHub → foto profilo → **Settings → Developer settings → Personal access tokens → Fine-grained tokens →
   Generate new token**. Nome: `store-factory-dispatch`; scadenza: 1 anno; **Repository access: Only select
   repositories → free-solo-shopify-store-factory**; **Permissions → Actions: Read and write**. Genera e copia.
2. Supabase → progetto `free-solo-store-factory` → **SQL Editor** → incolla ed esegui (sostituisci il testo tra apici):
   `select vault.create_secret('INCOLLA_QUI_IL_TOKEN', 'github_worker_dispatch_token');`
3. Fatto: al prossimo job in coda il worker parte entro 5 minuti. Lo stato è visibile in Produzione in serie.

## 3. Hosting commerciale gratuito (Netlify) — circa 10 minuti

Vercel Hobby non consente l'uso commerciale. Netlify Free lo consente (300 crediti al mese; a crediti esauriti il
sito si ferma fino al mese successivo, senza addebiti). Il deployment Vercel attuale resta com'è.

1. https://app.netlify.com/signup → accedi con GitHub → piano **Free**.
2. **Add new project → Import an existing project → GitHub → free-solo-shopify-store-factory**. Le impostazioni di
   build sono lette da `netlify.toml`.
3. Prima del deploy, in **Environment variables**, copia le stesse variabili di Vercel (Settings → Environment
   Variables): `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `CRON_SECRET`, e imposta
   `APP_BASE_URL` all'indirizzo Netlify (es. `https://NOME.netlify.app`).
4. Deploy. Dimmi l'indirizzo: eseguo io le prove online.

## 4. Shopify

Lo store collegato agli strumenti Shopify di questa sessione è un **negozio reale in attività**: non viene usato per
le prove. Per la validazione uso uno store di prova separato. Per lo store di sviluppo definitivo:

1. https://www.shopify.com/partners → crea un account Partner (gratuito).
2. **Stores → Add store → Development store**, scopo "test", nome a piacere.
3. Nella dashboard Free Solo apri un progetto → **Esporta** → scarica lo ZIP del tema.
4. Nello store di sviluppo: **Negozio online → Temi → Aggiungi tema → Carica file ZIP**. Non pubblicarlo.
5. Dimmi il dominio `.myshopify.com` e il nome del tema caricato: eseguo il confronto visivo desktop/mobile con
   l'anteprima e ti riporto le differenze.

## 5. Brand reali autorizzati

Il sistema non è pronto per la vendita finché non è stato provato su brand reali che hanno autorizzato l'uso dei
propri materiali. Per ciascuno: nome, sito o profili, testi del brand, foto prodotto e immagini con diritti
(caricabili dal generatore, sezione "materiali autorizzati"). Bastano 2-3 brand per la prima validazione.
