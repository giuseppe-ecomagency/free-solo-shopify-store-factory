import { CalendarDays, Cpu, Receipt, Wallet } from "lucide-react";
import { TENANT, repo } from "@/lib/db";
import { PROVIDERS, availableProviders, dailyBudget, freeTierStatus, operatorRegion, spentToday } from "@/lib/ai/router";
import { fmtDate, s } from "@/lib/dash";
import { Card, EmptyState, Kpi, PageHeader, Progress } from "@/components/ui";

export const metadata = { title: "AI e costi" };

export default async function Ai() {
  const avail = new Set(availableProviders().map((p) => p.id));
  const [budget, spent, ledger] = await Promise.all([dailyBudget(), spentToday(), repo().list("ledger", { where: { tenant_id: TENANT() }, order: "created_at desc", limit: 100 })]);
  const month = new Date().toISOString().slice(0, 7);
  const monthTotal = ledger.filter((l) => s(l.day).startsWith(month)).reduce((a, l) => a + Number(l.cost_eur), 0);
  return (
    <>
      <PageHeader title="AI e costi" description={<>Il router prova prima i fornitori locali e i piani gratuiti confermati (AI_FREE_TIER_ACK), poi quelli a pagamento solo se la stima rientra nel budget residuo; in ultima istanza usa le regole deterministiche. Con budget 0 € nessuna chiamata a pagamento è possibile. Regione dell’operatore: <b>{operatorRegion()}</b>. Le chiavi si configurano solo come variabili d’ambiente. Prezzi: stime da verificare (COSTS.md).</>} />
      <div className="grid gap-3 md:grid-cols-4">
        <Kpi label="Budget giornaliero autorizzato" value={`${budget.toFixed(2)} €`} icon={<Wallet />} tone="accent" />
        <Kpi label="Spesa oggi" value={`${spent.toFixed(4)} €`} icon={<Receipt />} hint={budget > 0 ? <Progress value={spent} max={budget} tone={spent > budget * 0.8 ? "warning" : "accent"} label="Spesa rispetto al budget" /> : "Nessuna spesa autorizzata"} />
        <Kpi label="Spesa mese (ultime 100 voci)" value={`${monthTotal.toFixed(4)} €`} icon={<CalendarDays />} />
        <Kpi label="Fornitori attivi" value={`${avail.size} / ${PROVIDERS.length}`} icon={<Cpu />} tone={avail.size ? "success" : "warning"} />
      </div>
      <Card title="Fornitori" flush>
        <div className="overflow-x-auto border-t border-border">
          <table>
            <thead><tr><th>Fornitore</th><th>Modello</th><th>Compiti</th><th>Tipo</th><th>Uso a costo zero</th><th>€/M token in/out</th><th>Stato</th></tr></thead>
            <tbody>
              {PROVIDERS.map((p) => {
                const ft = freeTierStatus(p);
                return (
                  <tr key={p.id}>
                    <td className="font-medium">{p.label}</td><td>{p.model ? <code>{p.model}</code> : <span className="text-subtle">da configurare</span>}</td>
                    <td className="text-xs text-muted">{p.tasks.join(", ")}</td>
                    <td><span className="badge">{p.billing === "local" ? "locale" : p.billing === "free-tier" ? "piano gratuito" : "a pagamento"}</span></td>
                    <td className="max-w-64 text-xs">{ft.ok ? <span className="badge badge-success">sì</span> : <span className="text-muted">{ft.reason}</span>}</td>
                    <td className="tabular-nums">{p.costIn} / {p.costOut}</td>
                    <td>{avail.has(p.id) ? <span className="badge badge-success badge-dot">attivo</span> : <span className="badge">{p.envKey ? `manca ${p.envKey}` : "—"}</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
      <Card title="Registro costi" flush>
        {ledger.length ? (
          <div className="overflow-x-auto border-t border-border">
            <table>
              <thead><tr><th>Data</th><th>Fornitore</th><th>Modello</th><th>Compito</th><th>Token</th><th className="text-right">€</th></tr></thead>
              <tbody>{ledger.map((l) => <tr key={s(l.id)}><td className="text-muted">{fmtDate(l.created_at)}</td><td>{s(l.provider)}</td><td><code>{s(l.model)}</code></td><td>{s(l.task)}</td><td className="tabular-nums">{s(l.tokens)}</td><td className="text-right tabular-nums">{Number(l.cost_eur).toFixed(4)}</td></tr>)}</tbody>
            </table>
          </div>
        ) : <div className="px-5 pb-5"><EmptyState icon={<Receipt />} title="Nessuna spesa registrata" description="Le chiamate AI (anche gratuite) compaiono qui con token e costo stimato." /></div>}
      </Card>
    </>
  );
}
