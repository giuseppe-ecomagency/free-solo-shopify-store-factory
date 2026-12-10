# Costi e limiti — 10 dicembre 2026

## Costi effettivi

| Voce | Costo | Stato |
|---|---|---|
| AI (tutti i fornitori) | **0 €** | `AI_DAILY_BUDGET_EUR=0`: nessuna chiamata a pagamento possibile; nessuna chiave configurata |
| Supabase (`free-solo-store-factory`) | **0 €** | piano gratuito |
| GitHub (repo privato, CI e worker) | **0 €** | minuti gratuiti del piano Free |
| Vercel (`free-solo-store-factory`) | **20 $/mese se il team è su Pro** | scelta dell'utente ("Vercel Pro"); il piano attivo **non è leggibile da qui**: da confermare nella pagina Billing. Con il piano Hobby l'uso commerciale non è consentito |
| Shopify | **0 €** | nessuno store creato; uno store di sviluppo dal Partner Dashboard è gratuito |

Nessuna operazione a pagamento è stata eseguita in questa sessione.

## Costo per anteprima

| Modalità | AI | Costo variabile | Tempo misurato |
|---|---|---|---|
| Express (regole deterministiche) | no | 0 € | 0,1–0,3 s in locale; ~3 s online dal clic alla pagina progetto |
| QA con screenshot (6 catture) | no | 0 € (minuti GitHub) | ~7 s in locale; online non ancora misurato (worker mai eseguito) |
| Avanzata | solo gratuiti/locali con budget 0 | 0 € | non misurato (nessun fornitore attivo) |

## Archivio immagini (Supabase Free)
1 GB di storage, 5 GB di traffico al mese, file max 50 MB (bucket limitato a 10 MB, solo immagini). Le immagini sono convertite in WebP (max 2000 px) e salvate una sola volta per contenuto: una foto tipica da 3-5 MB diventa 150-400 KB. Le trasformazioni immagini di Supabase non sono incluse nel piano gratuito, quindi la compressione avviene nell'app.

## AI a costo zero: cosa è possibile davvero

| Fornitore | Variabile d'ambiente | Uso a 0 € dall'Italia | Nota |
|---|---|---|---|
| Ollama (locale) | `OLLAMA_URL`, `OLLAMA_MODEL`, `OLLAMA_VISION_MODEL` | ✅ | richiede un computer o una VM con Ollama; non raggiungibile da Vercel |
| **Gemini (Google AI Studio)** | **`GEMINI_API_KEY`** (facoltativa `GEMINI_MODEL`) | ❌ piano gratuito | termini Gemini API: "You may use only Paid Services when making API Clients available to users in the European Economic Area, Switzerland, or the United Kingdom" ([termini](https://ai.google.dev/gemini-api/terms)); inoltre i dati del piano gratuito possono essere usati per migliorare i prodotti Google e letti da revisori. Utilizzabile solo a pagamento, con budget autorizzato |
| Groq | `GROQ_API_KEY` | da verificare | limiti gratuiti non verificati; attivo solo se l'utente lo aggiunge a `AI_FREE_TIER_ACK` dopo aver letto i termini |
| OpenRouter (modelli `:free`) | `OPENROUTER_API_KEY` | da verificare | 20 richieste/min, 50/giorno senza acquisti |
| Mistral | `MISTRAL_API_KEY` | da verificare | piano gratuito esistente, limiti non verificati |
| GitHub Models | — | ❌ | servizio ritirato il 30/07/2026 |

Regole nel codice: `OPERATOR_REGION=EEA` esclude i piani gratuiti vietati nello SEE; un piano gratuito è usato solo se il suo id è in `AI_FREE_TIER_ACK`; alle API che addestrano sui dati non si mandano immagini (salvo `AI_FREE_TIER_IMAGES=1`) e si rimuovono email, telefoni e IBAN; quote giornaliere e al minuto per fornitore; se tutti falliscono si usa il testo deterministico.

## Alternative a Vercel (nessuna migrazione senza approvazione)

| Servizio | Uso commerciale gratis | Adatto a questa app | Nota |
|---|---|---|---|
| Vercel Hobby | ❌ | — | solo uso personale |
| **Vercel Pro** (attuale) | a pagamento (20 $/mese) | ✅ | nessuna modifica necessaria |
| **Netlify Free** | ✅ consentito | ✅ probabile (Next.js supportato) | funzioni sincrone 60 s, crediti mensili limitati; il QA con browser resterebbe sul worker GitHub. Da provare prima di decidere |
| Cloudflare Workers Free | ✅ | ❌ | 10 ms di CPU e `sharp` non funziona nei Worker |
| Render Free | ❌ sconsigliato per produzione | ❌ | si spegne quando inattivo |
| Google Cloud Run | richiede account di fatturazione | — | carta obbligatoria |
| **Oracle Cloud Always Free** | ✅ | ✅ tutto incluso (app + worker con browser + SQLite) | VM ARM 4 core / 24 GB gratuita, ma richiede una carta e la gestione del server |
| Koyeb | ❌ | — | niente più calcolo gratuito |

Raccomandazione: restare su Vercel Pro se già attivo; per arrivare a 0 € la candidata è **Netlify Free** (stessa architettura: Supabase + worker GitHub) dopo una prova su un progetto separato; Oracle Always Free se si vuole tutto su un server. Non è stata fatta nessuna migrazione.

## Capacità
10 e 100 anteprime/giorno: senza problemi. 1.000/giorno: generazione ok; il QA con browser (~7 s l'una ≈ 2 h di calcolo) supera i minuti gratuiti di GitHub Actions (circa 2.000/mese) → serve un worker su VM (Oracle Always Free) o un piano a pagamento.

## Controlli di spesa nel codice
- `AI_DAILY_BUDGET_EUR` è un **tetto**: la dashboard può solo abbassarlo.
- Il router prova prima i fornitori a costo zero ammessi, poi quelli a pagamento solo entro il budget residuo; ogni costo va nel registro.
- `max_generations_per_day` (200) e la concorrenza del worker limitano il carico.
