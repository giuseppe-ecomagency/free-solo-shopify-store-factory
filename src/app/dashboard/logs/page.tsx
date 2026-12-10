import { ScrollText, Search } from "lucide-react";
import { TENANT, repo } from "@/lib/db";
import { fmtDate, s } from "@/lib/dash";
import { ACTION_LABEL, actionLabel, actionTone } from "@/lib/activity";
import { EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Registro attività" };

export default async function Logs({ searchParams }: { searchParams: Promise<{ action?: string }> }) {
  const sp = await searchParams;
  const rows = await repo().list("audit_log", { where: { tenant_id: TENANT(), ...(sp.action ? { action: sp.action } : {}) }, order: "at desc", limit: 300 });
  const dot = { success: "bg-success", danger: "bg-danger", warning: "bg-warning", accent: "bg-accent", default: "bg-subtle" };
  return (
    <>
      <PageHeader title="Registro attività" description="Ogni operazione che modifica dati, link, impostazioni o approvazioni viene registrata. Nessun segreto o password viene salvato nel dettaglio." />
      <form className="flex flex-wrap gap-2" role="search" aria-label="Filtra registro">
        <div className="relative w-72">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden />
          <input name="action" list="actions" defaultValue={sp.action} placeholder="es. preview.revoke" aria-label="Filtra per azione" className="!pl-8" />
          <datalist id="actions">{Object.entries(ACTION_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</datalist>
        </div>
        <button className="btn btn-secondary">Filtra</button>
        {sp.action ? <a href="/dashboard/logs" className="btn btn-quiet">Azzera</a> : null}
      </form>
      {rows.length ? (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Quando</th><th>Azione</th><th>Chi</th><th>Oggetto</th><th>Dettaglio</th></tr></thead>
            <tbody>{rows.map((l) => (
              <tr key={s(l.id)}>
                <td className="whitespace-nowrap text-muted">{fmtDate(l.at)}</td>
                <td><div className="flex items-center gap-2"><span className={`size-2 shrink-0 rounded-full ${dot[actionTone(l.action)]}`} aria-hidden /><span className="whitespace-nowrap font-medium">{actionLabel(l.action)}</span></div><code className="mt-1 inline-block !text-[11px]">{s(l.action)}</code></td>
                <td>{s(l.actor)}</td>
                <td className="max-w-48 truncate font-mono text-xs text-muted">{s(l.target)}</td>
                <td className="max-w-lg break-words text-xs text-fg-2">{s(l.detail).slice(0, 300)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : <EmptyState icon={<ScrollText />} title="Nessuna attività" description={sp.action ? "Nessuna voce per questo filtro." : "Le operazioni compariranno qui."} />}
    </>
  );
}
