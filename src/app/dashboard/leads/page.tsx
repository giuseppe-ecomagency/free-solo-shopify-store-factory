import { TENANT, repo } from "@/lib/db";
import { s } from "@/lib/dash";
import type { RadarProfile } from "@/lib/radar/adapter";
import { importLeadsAction, leadsAction } from "../actions";

const STATUSES = ["nuovo", "anteprima in coda", "anteprima pronta", "proposta approvata", "contattato (manuale)", "in trattativa", "cliente", "non interessato", "non contattare"];

export default async function Leads({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const rows = await repo().list("leads", { where: { tenant_id: TENANT() }, order: "score desc", limit: 1000 });
  const filtered = sp.status ? rows.filter((l) => l.status === sp.status) : rows;
  return (
    <>
      <h1>Lead e CRM</h1>
      {sp.created ? <p className="text-green-800">Importati {sp.created} nuovi lead, aggiornati {sp.updated}.</p> : null}
      <form action={importLeadsAction} className="card grid md:grid-cols-[1fr_auto_auto] gap-3 items-end" encType="multipart/form-data">
        <label className="grid gap-1">Export CSV del Client Radar (Profili → Esporta) o CSV con colonne nome/sito/settore<input type="file" name="csv" accept=".csv,text/csv" /></label>
        {process.env.RADAR_DB_PATH ? <label className="flex gap-2"><input type="checkbox" name="fromDb" /> Leggi radar.db (sola lettura)</label> : <span className="muted">Lettura diretta di radar.db: imposta RADAR_DB_PATH (solo locale)</span>}
        <button className="btn">Importa</button>
      </form>
      <p className="muted">Punteggio euristico configurabile in Impostazioni: non è una probabilità di vendita. I lead in “non contattare” non generano anteprime. I duplicati sono aggiornati, non ricreati.</p>
      <form className="flex gap-2 max-w-sm"><select name="status" defaultValue={sp.status ?? ""}><option value="">Tutti gli stati</option>{STATUSES.map((x) => <option key={x}>{x}</option>)}</select><button className="btn btn-ghost">Filtra</button></form>
      <form action={leadsAction} className="card grid gap-3">
        <table>
          <thead><tr><th></th><th>Nome</th><th>Canale</th><th>Settore</th><th>Zona</th><th>E-commerce</th><th>Punteggio</th><th>Motivi</th><th>Stato</th></tr></thead>
          <tbody>
            {filtered.map((l) => {
              const d = l.data as { profile: RadarProfile; scoring: { reasons: string[] } };
              return (
                <tr key={s(l.id)}>
                  <td><input type="checkbox" name="ids" value={s(l.id)} aria-label={`Seleziona ${s(l.name)}`} /></td>
                  <td><a className="underline" href={s(l.url)} target="_blank" rel="noreferrer noopener">{s(l.name)}</a></td>
                  <td>{d.profile.platform}</td><td>{d.profile.sector ?? ""}</td><td>{[d.profile.city, d.profile.province].filter(Boolean).join(" ")}</td>
                  <td>{d.profile.ecommerce ?? "—"}</td><td><strong>{s(l.score)}</strong></td>
                  <td className="muted text-xs max-w-72">{d.scoring.reasons.join(" · ")}</td><td>{s(l.status)}{l.project_id ? "" : ""}</td>
                </tr>
              );
            })}
            {!filtered.length ? <tr><td colSpan={9} className="muted">Nessun lead.</td></tr> : null}
          </tbody>
        </table>
        <div className="flex flex-wrap gap-3 items-end">
          <input type="hidden" name="mode" value="express" />
          <button className="btn" name="op" value="generate">Genera anteprime dei selezionati (in coda)</button>
          <label className="grid gap-1">Nuovo stato<select name="status">{STATUSES.map((x) => <option key={x}>{x}</option>)}</select></label>
          <button className="btn btn-ghost" name="op" value="status">Aggiorna stato</button>
        </div>
      </form>
    </>
  );
}
