# Roadmap

## Subito (servono decisioni/credenziali dell'utente)
1. Creare il repository privato `free-solo-shopify-store-factory` su GitHub e pushare (CI).
2. Scegliere l'hosting commerciale (vedi COSTS.md) e fare il primo deploy.
3. Prova con **una fonte reale autorizzata** (es. il sito di un cliente che ha dato il consenso) → aggiornare STATO.md.
4. Store di trasferimento Shopify (Partner) per la prima prova di `shopify:push`.

## Breve termine
- ~~Verifica font Shopify~~: fatto l’8/12 sulla documentazione ufficiale (20/20 famiglie presenti, formato `nome_n4` confermato); resta la prova su store reale.
- Confronto visivo anteprima ↔ tema renderizzato da Shopify (screenshot dell'anteprima tema dopo il push).
- Ridimensionamento immagini lato browser prima dell'upload (limite 4,5 MB).
- Immagini su storage oggetti invece che nel DB.
- Prova di un fornitore AI gratuito (Gemini free tier o Ollama locale) e benchmark della modalità avanzata.
- Analisi visiva degli screenshot con modello vision (oggi: solo palette e luminosità deterministiche).

## Medio termine
- Multi-operatore (utenti Supabase Auth, ruoli, tenant per agenzia).
- API ufficiali social con permessi del titolare (Meta Graph per pagine/profili business gestiti).
- Mappatura immagini nei settaggi del tema durante il push (upload file via Admin API, con approvazione).
- Statistiche link (visite per anteprima già registrate) nel CRM.
