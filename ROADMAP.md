# Roadmap

## Subito (servono azioni dell'utente: vedi "Operazioni manuali" nel README)
1. Avviare il worker QA su GitHub e verificare il primo report.
2. Sostituire `ADMIN_PASSWORD` e ruotare `SESSION_SECRET` / `CRON_SECRET`.
3. Prima prova con **materiale reale autorizzato** → aggiornare STATO.md.
4. Store di sviluppo Shopify: `shopify:push` + `shopify:compare`.
5. Decidere l'hosting (Vercel Pro confermato o prova Netlify Free).

## Breve termine
- Fornitore AI a costo zero consentito nello SEE (Ollama su VM, oppure un piano gratuito di cui l'utente accetta i termini).
- Correggere gli avvisi ESLint preesistenti nei componenti del negozio (non bloccanti, la build passa).
- Mappatura immagini nei settaggi del tema durante il push.

## Medio termine
- Multi-operatore (Supabase Auth, ruoli).
- API ufficiali social con permessi del titolare.
- Worker su VM per 1.000 anteprime/giorno con QA completo.
