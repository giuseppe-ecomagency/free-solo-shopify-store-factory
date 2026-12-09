import { TENANT, repo } from "@/lib/db";
import { PROVIDERS, availableProviders, dailyBudget, freeTierStatus, operatorRegion, spentToday } from "@/lib/ai/router";
import { fmtDate, s } from "@/lib/dash";

export default async function Ai() {
  const avail = new Set(availableProviders().map((p) => p.id));
  const [budget, spent, ledger] = await Promise.all([dailyBudget(), spentToday(), repo().list("ledger", { where: { tenant_id: TENANT() }, order: "created_at desc", limit: 100 })]);
  const month = new Date().toISOString().slice(0, 7);
  const monthTotal = ledger.filter((l) => s(l.day).startsWith(month)).reduce((a, l) => a + Number(l.cost_eur), 0);
  return (
    <>
      <h1>AI e costi</h1>
      <div className="grid md:grid-cols-3 gap-3">
        <div className="card"><div className="muted">Budget giornaliero autorizzato</div><div className="text-2xl font-semibold">{budget.toFixed(2)} €</div></div>
        <div className="card"><div className="muted">Spesa oggi</div><div className="text-2xl font-semibold">{spent.toFixed(4)} €</div></div>
        <div className="card"><div className="muted">Spesa mese (ultime 100 voci)</div><div className="text-2xl font-semibold">{monthTotal.toFixed(4)} €</div></div>
      </div>
      <p className="muted max-w-3xl">Il router prova prima i fornitori locali e i piani gratuiti confermati (AI_FREE_TIER_ACK), poi quelli a pagamento solo se la stima rientra nel budget residuo; se uno fallisce o supera i limiti passa al successivo, e in ultima istanza usa le regole deterministiche. Con budget 0 € nessuna chiamata a pagamento è possibile. Regione dell’operatore: <b>{operatorRegion()}</b> (i piani gratuiti vietati in questa regione dai termini del fornitore sono esclusi). Le chiavi si configurano solo come variabili d’ambiente (mai nel database). Prezzi: stime da verificare (COSTS.md).</p>
      <div className="card">
        <table>
          <thead><tr><th>Fornitore</th><th>Modello</th><th>Compiti</th><th>Tipo</th><th>Uso a costo zero</th><th>€/M token in/out</th><th>Stato</th></tr></thead>
          <tbody>
            {PROVIDERS.map((p) => (
              <tr key={p.id}>
                <td>{p.label}</td><td>{p.model || <span className="muted">da configurare</span>}</td><td>{p.tasks.join(", ")}</td>
                <td>{p.billing === "local" ? "locale" : p.billing === "free-tier" ? "piano gratuito" : "a pagamento"}</td>
                <td className="text-xs">{freeTierStatus(p).ok ? <span className="badge k-verified">sì</span> : <span className="muted">{freeTierStatus(p).reason}</span>}</td>
                <td>{p.costIn} / {p.costOut}</td>
                <td>{avail.has(p.id) ? <span className="badge k-verified">attivo</span> : <span className="badge muted">{p.envKey ? `manca ${p.envKey}` : "—"}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card">
        <h2>Registro costi</h2>
        <table>
          <thead><tr><th>Data</th><th>Fornitore</th><th>Modello</th><th>Compito</th><th>Token</th><th>€</th></tr></thead>
          <tbody>{ledger.map((l) => <tr key={s(l.id)}><td>{fmtDate(l.created_at)}</td><td>{s(l.provider)}</td><td>{s(l.model)}</td><td>{s(l.task)}</td><td>{s(l.tokens)}</td><td>{Number(l.cost_eur).toFixed(4)}</td></tr>)}
          {!ledger.length ? <tr><td colSpan={6} className="muted">Nessuna spesa registrata.</td></tr> : null}</tbody>
        </table>
      </div>
    </>
  );
}
