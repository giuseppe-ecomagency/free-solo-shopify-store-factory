# Roadmap

## Subito (servono azioni dell'utente: vedi "Operazioni manuali" nel README)
1. Avviare il worker QA su GitHub e verificare il primo report.
2. Sostituire `ADMIN_PASSWORD` e ruotare `SESSION_SECRET` / `CRON_SECRET`.
3. Prima prova con **materiale reale autorizzato** → aggiornare STATO.md.
4. Store di sviluppo Shopify: `shopify:push` + `shopify:compare`.
5. Decidere l'hosting (Vercel Pro confermato o prova Netlify Free).

## Breve termine
- Fornitore AI a costo zero consentito nello SEE (Ollama su VM, oppure un piano gratuito di cui l'utente accetta i termini).
- ~~Correggere gli avvisi ESLint preesistenti~~ fatto il 24/12/2026 (0 errori, 0 avvisi).
- Mappatura immagini nei settaggi del tema durante il push.
- ~~Percorso verso la consegna nell'elenco progetti ("3/7 · prossimo passo")~~ fatto il 25/12/2026 (ramo non ancora unito).
- Eseguire i test di integrazione Postgres (`TEST_DATABASE_URL`) prima di unire il ramo: `latestPer` e `count(…, since)` non sono mai girati su Neon.
- Elenco progetti oltre 500 righe: paginazione (oggi il limite è 500) e miniature caricate con la stessa lettura dell'ultimo QA.

## Medio termine
- Multi-operatore (Supabase Auth, ruoli).
- API ufficiali social con permessi del titolare.
- Worker su VM per 1.000 anteprime/giorno con QA completo.
