# Free Solo – Shopify Store Factory

> **A chi serve:** attività già esistenti, o in avvio ma con prodotti e articoli propri. Per partire da zero con prodotti da trovare (dropshipping) c'è Free Solo E-commerce (Free Solo Commerce Engine). Mappa di tutti i progetti: [free-solo-hub](https://github.com/giuseppe-ecomagency/free-solo-hub).

Genera **anteprime e-commerce personalizzate e navigabili** (singole o in serie) per acquisire clienti, e le
trasforma in **temi Shopify Online Store 2.0** riutilizzabili per lo store definitivo.

- Anteprima: home, catalogo, collezioni, prodotto, menu, ricerca e carrello dimostrativi; desktop e mobile.
- Link privato, non indovinabile (192 bit), revocabile, non indicizzabile, con banner "concept dimostrativo non ufficiale".
- Nessun checkout, pagamento o ordine. Immagini solo segnaposto dichiarati o caricate con diritti dichiarati.
- Nessun dato commerciale inventato: prezzi, recensioni, disponibilità e servizi compaiono solo se documentati; il resto è marcato come esempio.
- Esportazione: tema Shopify (Liquid, template JSON, impostazioni, traduzioni), CSV prodotti, piano di configurazione, ZIP.

Stato reale delle funzioni: **[STATO.md](STATO.md)**. Architettura: [ARCHITECTURE.md](ARCHITECTURE.md).
Costi e limiti: [COSTS.md](COSTS.md). Test: [TEST_REPORT.md](TEST_REPORT.md). Integrazioni: [INTEGRATIONS.md](INTEGRATIONS.md). Prossimi passi: [ROADMAP.md](ROADMAP.md).

## Avvio locale

```bash
npm install
```

```bash
npm run dev
```

Apri http://localhost:3000 → dashboard (in sviluppo senza `ADMIN_PASSWORD` l'accesso è aperto e segnalato).
Database: SQLite in `.data/factory.db`, creato automaticamente.

## Comandi

| Comando | Cosa fa |
|---|---|
| `npm test` | test unitari e di integrazione (offline, dati inventati) |
| `npm run typecheck` | controllo dei tipi TypeScript |
| `npm run theme-check` | compila un tema di prova e lo valida con Shopify Theme Check |
| `npm run build` / `npm start` | build e avvio di produzione |
| `npm run e2e` | test nel browser (Playwright): richiede `npm run build` prima |
| `npm run worker` / `npm run worker:loop` | esegue la coda di produzione in serie |
| `npm run shopify:push -- --project <id> --store <nome>.myshopify.com` | carica il tema approvato come tema **non pubblicato** (richiede approvazione e Shopify CLI) |
| `npm run shopify:compare -- --preview <link anteprima> --shopify "<url anteprima tema>"` | confronto visivo anteprima ↔ tema renderizzato da Shopify (sola lettura) |
| `node scripts/online-smoke.mjs <cartella>` | prova online completa (richiede `SESSION_SECRET` e `CRON_SECRET` nell'ambiente, mai stampati) |

## Flusso di lavoro

1. **Lead e CRM**: importa l'export CSV del Client Radar (o `radar.db` in sola lettura) oppure ricevili via API `/api/radar` → punteggio euristico configurabile, priorità in coda.
2. **Genera store** (singolo) o **Produzione in serie** (batch, coda, deduplica).
   Se il brand è già passato dal Free Solo Design Engine, parti dal suo **brand kit** (`fsde export store-factory <slug>`): colori con il loro ruolo, font e tono arrivano dal kit (dashboard → Nuovo, oppure `POST /api/brand-kit`; dettagli in `INTEGRATIONS.md`).
3. **Progetto**: Brand DNA con fonte di ogni dato, editor (colori, font, sezioni, testi) senza rigenerare, modifiche rapide per singola sezione, link condivisibile.
4. **Controllo qualità**: punteggio, screenshot desktop/mobile, coerenza con il brand, somiglianza con le altre anteprime, blocco sotto soglia.
5. **Materiali di vendita**: osservazioni verificabili, messaggio in bozza (mittente, fonte, opposizione), proposta dal tuo listino, mockup. Approvazione con nota; **nessun invio automatico**. CSV di consegna nel formato di importazione del Client Radar.
6. **Produzione Shopify**: approvazione umana per versione e store → push del tema non pubblicato nello store di trasferimento.

Configurazione: copia `.env.example` in `.env.local`. Tutti i brand nei test sono **inventati**.

## Operazioni manuali indispensabili
Elencate con i passaggi in [STATO.md](STATO.md) e nel resoconto della sessione: avvio del worker GitHub, sostituzione della password e rotazione dei segreti, conferma del piano Vercel, materiale reale autorizzato, store di sviluppo Shopify, token per l'API Radar.
