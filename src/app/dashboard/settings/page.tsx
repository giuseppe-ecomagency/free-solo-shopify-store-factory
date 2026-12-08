import { getSetting } from "@/lib/queue/engine";
import { priceList, sender } from "@/lib/sales/engine";
import { DEFAULT_WEIGHTS } from "@/lib/radar/adapter";
import { dailyBudget } from "@/lib/ai/router";
import { settingsAction } from "../actions";

export default async function Settings({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const [snd, prices, budget, qa, cap, conc, weights] = await Promise.all([
    sender(), priceList(), dailyBudget(), getSetting("qa_threshold", 80), getSetting("max_generations_per_day", 200), getSetting("worker_concurrency", 2), getSetting("lead_weights", {}),
  ]);
  return (
    <>
      <h1>Impostazioni</h1>
      {sp.saved ? <p className="text-green-800">Salvato.</p> : null}
      <form action={settingsAction} className="card grid md:grid-cols-3 gap-3">
        <input type="hidden" name="section" value="sender" />
        <h2 className="md:col-span-3">Mittente (compare in messaggi e proposte)</h2>
        <label className="grid gap-1">Nome e cognome<input name="name" defaultValue={snd?.name} required /></label>
        <label className="grid gap-1">Attività<input name="company" defaultValue={snd?.company} required /></label>
        <label className="grid gap-1">Email<input name="email" type="email" defaultValue={snd?.email} required /></label>
        <label className="grid gap-1">Telefono<input name="phone" defaultValue={snd?.phone} /></label>
        <label className="grid gap-1">Sito<input name="website" defaultValue={snd?.website} /></label>
        <label className="grid gap-1">Partita IVA<input name="vat" defaultValue={snd?.vat} /></label>
        <div><button className="btn">Salva mittente</button></div>
      </form>
      <form action={settingsAction} className="card grid gap-3">
        <input type="hidden" name="section" value="prices" />
        <h2>Listino (unica fonte dei prezzi nelle proposte)</h2>
        <label className="grid gap-1">Una voce per riga: <code>Nome | prezzo € | incluso; incluso; …</code>
          <textarea name="prices" rows={5} defaultValue={prices.map((p) => `${p.label} | ${p.price} | ${p.includes.join("; ")}`).join("\n")} />
        </label>
        <div><button className="btn">Salva listino</button></div>
      </form>
      <form action={settingsAction} className="card grid md:grid-cols-4 gap-3">
        <input type="hidden" name="section" value="limits" />
        <h2 className="md:col-span-4">Limiti e qualità</h2>
        <label className="grid gap-1">Budget AI giornaliero (€; 0 = nessuna spesa)<input name="budget" type="number" step="0.01" min={0} defaultValue={budget} /></label>
        <label className="grid gap-1">Soglia QA (0–100)<input name="qa" type="number" min={0} max={100} defaultValue={qa} /></label>
        <label className="grid gap-1">Generazioni massime al giorno<input name="cap" type="number" min={0} defaultValue={cap} /></label>
        <label className="grid gap-1">Job in parallelo (1–8)<input name="concurrency" type="number" min={1} max={8} defaultValue={conc} /></label>
        <p className="muted md:col-span-4">Se AI_DAILY_BUDGET_EUR è impostata nell’ambiente, è un tetto massimo: qui si può solo abbassare. Aumentare il budget autorizza spese reali sui fornitori configurati.</p>
        <div><button className="btn">Salva limiti</button></div>
      </form>
      <form action={settingsAction} className="card grid gap-3">
        <input type="hidden" name="section" value="weights" />
        <h2>Pesi del punteggio lead (euristico)</h2>
        <label className="grid gap-1">JSON: solo le chiavi da cambiare. Predefiniti: <code className="text-xs">{JSON.stringify(DEFAULT_WEIGHTS)}</code>
          <textarea name="weights" rows={3} defaultValue={JSON.stringify(weights)} />
        </label>
        <div><button className="btn">Salva pesi</button></div>
      </form>
    </>
  );
}
