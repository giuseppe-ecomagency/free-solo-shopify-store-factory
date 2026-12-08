# Costi e limiti

**Stato attuale: 0 € spesi.** Nessun servizio a pagamento è attivo; il budget AI predefinito è 0 € (nessuna chiamata a pagamento possibile).

## Costo per anteprima

| Modalità | AI | Costo variabile | Tempo misurato |
|---|---|---|---|
| Express (regole deterministiche) | no | 0 € | 0,1–0,3 s per la generazione (5 settori, dati manuali, server locale) |
| QA con screenshot (6 catture) | no | 0 € (CPU) | ~7 s per anteprima |
| Avanzata | sì, entro budget | dipende dal fornitore: stime per 1.500 token in + 400 out nel router, **da verificare** | non misurato (nessuna chiave) |

Generazione da sito web reale: non misurata (rete del container bloccata); prevista dominata dai tempi del sito (timeout 12 s, max 3 fogli di stile).

## Hosting: limiti verificati e decisione da prendere

| Servizio | Piano gratuito | Vincolo rilevante |
|---|---|---|
| Vercel Hobby | gratuito | **solo uso personale, non commerciale**: per un uso commerciale serve Pro o Enterprise ([fair use](https://vercel.com/docs/limits/fair-use-guidelines), [Hobby](https://vercel.com/docs/plans/hobby)). Corpo richieste 4,5 MB. Browser per QA non disponibile nelle funzioni senza pacchetti aggiuntivi |
| Supabase Free | gratuito | 500 MB di database per progetto, 2 progetti attivi, **pausa dopo una settimana di inattività** ([pricing](https://supabase.com/pricing), [pausa](https://supabase.com/kb/faqs/platform/free-project-pausing)) |
| GitHub Actions (repo privato) | 2.000 minuti/mese sul piano Free secondo la documentazione ([billing](https://docs.github.com/en/billing/managing-billing-for-github-actions/about-billing-for-github-actions)); fonti secondarie riportano un passaggio a credito in dollari: verificare | worker pianificato ogni 30 min nelle ore lavorative ≈ 3–5 min a esecuzione |

Opzioni per l'uso commerciale (da scegliere, richiede autorizzazione):

1. **Una piccola VM** (o un PC sempre acceso, sconsigliato) con `npm start` + SQLite + worker: tutto incluso, compreso il browser per il QA. Costo indicativo di un VPS economico: pochi € al mese (prezzo da verificare al momento dell'acquisto).
2. **Vercel Pro + Supabase Free + GitHub Actions** per il worker con browser.
3. Altri hosting Node compatibili (Netlify, Cloudflare con adattatore): non ancora valutati in dettaglio.

Capacità stimata con un solo processo: 10/giorno e 100/giorno senza problemi; 1.000/giorno richiedono il worker in loop su una VM (≈ 1.000 × 7 s di QA ≈ 2 h di CPU) e attenzione ai 500 MB di Supabase se le immagini restano nel DB.

## Controlli di spesa nel codice

- `AI_DAILY_BUDGET_EUR` (ambiente) è un **tetto**: la dashboard può solo abbassarlo.
- Il router sceglie prima fornitori gratuiti/locali; quelli a pagamento solo se la stima rientra nel budget residuo; ogni costo va nel registro (AI e costi).
- `max_generations_per_day` (predefinito 200) e concorrenza del worker limitano il carico.
- Prezzi dei modelli nel router: stime modificabili, **non verificate** con i listini attuali.
