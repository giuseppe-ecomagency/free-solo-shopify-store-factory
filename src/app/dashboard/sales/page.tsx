import Link from "next/link";
import { TENANT, repo } from "@/lib/db";
import type { SalesAssets } from "@/lib/sales/engine";
import { fmtDate, s } from "@/lib/dash";
import { approveAction } from "../actions";

export default async function Sales({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const r = repo();
  const rows = await r.list("sales_assets", { where: { tenant_id: TENANT() }, order: "created_at desc", limit: 300 });
  const names = new Map<string, string>();
  for (const a of rows) if (!names.has(s(a.project_id))) names.set(s(a.project_id), s((await r.get("projects", { id: a.project_id }))?.name));
  return (
    <>
      <h1>Materiali di vendita</h1>
      {sp.approved ? <p className="text-green-800">Approvati {sp.approved}; rifiutati {sp.refused} (hanno ancora blocchi da risolvere).</p> : null}
      <p className="muted max-w-3xl">Nessun messaggio viene inviato da qui. L’approvazione segna il materiale come pronto; l’invio avviene manualmente o tramite Client Radar/Outreach Engine, che applica il proprio controllo di conformità (base giuridica, opposizioni, canale). Il file di consegna usa il formato di importazione del Client Radar.</p>
      <div className="flex gap-2"><a className="btn btn-ghost" href="/api/handoff">Scarica CSV per Client Radar (approvati)</a></div>
      <form action={approveAction} className="card grid gap-3">
        <table>
          <thead><tr><th></th><th>Progetto</th><th>Stato</th><th>Anteprima</th><th>Proposta</th><th>Blocchi</th><th>Data</th></tr></thead>
          <tbody>
            {rows.map((a) => {
              const d = a.data as SalesAssets;
              return (
                <tr key={s(a.id)}>
                  <td><input type="checkbox" name="ids" value={s(a.id)} disabled={d.blockers.length > 0 || a.status === "approvato"} aria-label="Seleziona" /></td>
                  <td><Link className="underline" href={`/dashboard/projects/${a.project_id}#sales`}>{names.get(s(a.project_id))}</Link></td>
                  <td>{s(a.status)}</td>
                  <td>{d.previewUrl ? <a className="underline" href={d.previewUrl} target="_blank" rel="noreferrer">apri</a> : "—"}</td>
                  <td><a className="underline" href={`/api/sales/${a.id}/proposal`} target="_blank" rel="noreferrer">{d.proposal.total != null ? `${d.proposal.total} ${d.proposal.currency}` : "listino mancante"}</a></td>
                  <td className="text-xs text-red-800">{d.blockers.join(" · ")}</td>
                  <td>{fmtDate(a.created_at)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <label className="grid gap-1 max-w-xl">Nota di approvazione (obbligatoria: cosa hai verificato)<input name="note" required placeholder="Verificati dati, link e prezzi" /></label>
        <div><button className="btn">Approva selezionati</button></div>
      </form>
    </>
  );
}
