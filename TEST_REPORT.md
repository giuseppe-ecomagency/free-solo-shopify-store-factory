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

## Non testato
- Siti web reali, Supabase, fornitori AI, upload su Shopify, worker pianificato, deploy cloud. Vedi STATO.md.

Screenshot di esempio: `docs/screenshots/`.
