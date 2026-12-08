import { TENANT, repo } from "@/lib/db";
import { fmtDate, s } from "@/lib/dash";

export default async function Logs({ searchParams }: { searchParams: Promise<{ action?: string }> }) {
  const sp = await searchParams;
  const rows = await repo().list("audit_log", { where: { tenant_id: TENANT(), ...(sp.action ? { action: sp.action } : {}) }, order: "at desc", limit: 300 });
  return (
    <>
      <h1>Registro attività</h1>
      <p className="muted">Ogni operazione che modifica dati, link, impostazioni o approvazioni viene registrata. Nessun segreto o password viene salvato nel dettaglio.</p>
      <form className="flex gap-2 max-w-sm"><input name="action" defaultValue={sp.action} placeholder="es. preview.revoke" /><button className="btn btn-ghost">Filtra</button></form>
      <div className="card">
        <table>
          <thead><tr><th>Quando</th><th>Chi</th><th>Azione</th><th>Oggetto</th><th>Dettaglio</th></tr></thead>
          <tbody>{rows.map((l) => <tr key={s(l.id)}><td>{fmtDate(l.at)}</td><td>{s(l.actor)}</td><td><code>{s(l.action)}</code></td><td className="text-xs">{s(l.target)}</td><td className="text-xs max-w-lg break-words">{s(l.detail).slice(0, 300)}</td></tr>)}</tbody>
        </table>
      </div>
    </>
  );
}
