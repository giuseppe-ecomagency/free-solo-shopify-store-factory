import Link from "next/link";
import { TENANT, repo } from "@/lib/db";
import { ARCHETYPES } from "@/lib/creative/archetypes";
import { fmtDate, s } from "@/lib/dash";
import { regenerateSelected } from "../actions";

export default async function Projects({ searchParams }: { searchParams: Promise<{ queued?: string; q?: string }> }) {
  const sp = await searchParams;
  const rows = await repo().list("projects", { where: { tenant_id: TENANT() }, order: "updated_at desc", limit: 500 });
  const q = (sp.q ?? "").toLowerCase();
  const list = q ? rows.filter((p) => `${p.name} ${p.industry} ${p.source_url}`.toLowerCase().includes(q)) : rows;
  return (
    <>
      <h1>Progetti e anteprime</h1>
      {sp.queued ? <p className="text-green-800">{sp.queued} rigenerazioni messe in coda: avviale da “Produzione in serie”.</p> : null}
      <form className="flex gap-2 max-w-md"><input name="q" defaultValue={sp.q} placeholder="Cerca nome, settore, sito" /><button className="btn btn-ghost">Cerca</button></form>
      <form action={regenerateSelected} className="card grid gap-3">
        <table>
          <thead><tr><th></th><th>Nome</th><th>Settore</th><th>Fonte</th><th>Stato</th><th>Qualità</th><th>Versione</th><th>Aggiornato</th></tr></thead>
          <tbody>
            {list.map((p) => (
              <tr key={s(p.id)}>
                <td><input type="checkbox" name="ids" value={s(p.id)} aria-label={`Seleziona ${s(p.name)}`} /></td>
                <td><Link className="underline" href={`/dashboard/projects/${p.id}`}>{s(p.name)}</Link></td>
                <td>{s(p.industry)}</td><td className="max-w-56 truncate">{s(p.source_url) || s(p.source_kind)}</td><td>{s(p.status)}</td>
                <td>{p.quality_score != null ? Math.round(Number(p.quality_score)) : "—"}</td><td>v{s(p.spec_version)}</td><td>{fmtDate(p.updated_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex gap-2 items-end">
          <label className="grid gap-1">Modalità<select name="mode"><option value="express">Express</option><option value="advanced">Avanzata</option></select></label>
          <label className="grid gap-1">Stile<select name="archetype"><option value="">Invariato/automatico</option>{ARCHETYPES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></label>
          <button className="btn">Rigenera selezionati (in coda)</button>
        </div>
      </form>
    </>
  );
}
