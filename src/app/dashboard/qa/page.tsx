import Link from "next/link";
import { TENANT, repo } from "@/lib/db";
import { getSetting } from "@/lib/queue/engine";
import type { QaReport } from "@/lib/qa/engine";
import { fmtDate, s } from "@/lib/dash";

export default async function Qa() {
  const r = repo();
  const rows = await r.list("qa_reports", { where: { tenant_id: TENANT() }, order: "created_at desc", limit: 200 });
  const threshold = await getSetting("qa_threshold", 80);
  const names = new Map<string, string>();
  for (const q of rows) if (!names.has(s(q.project_id))) names.set(s(q.project_id), s((await r.get("projects", { id: q.project_id }))?.name));
  return (
    <>
      <h1>Controllo qualità</h1>
      <p className="muted">Soglia attuale {threshold} (Impostazioni). Pesi: bloccante −25, grave −8, minore −2. Un problema bloccante ferma sempre l’anteprima; un contrasto insufficiente fa rigenerare automaticamente con uno stile più neutro.</p>
      <div className="card">
        <table>
          <thead><tr><th>Progetto</th><th>Versione</th><th>Punteggio</th><th>Esito</th><th>Browser</th><th>Problemi principali</th><th>Data</th></tr></thead>
          <tbody>
            {rows.map((q) => {
              const d = q.data as QaReport;
              return (
                <tr key={s(q.id)}>
                  <td><Link className="underline" href={`/dashboard/projects/${q.project_id}#qa`}>{names.get(s(q.project_id))}</Link></td>
                  <td>v{s(q.spec_version)}</td><td>{s(q.score)}</td><td>{Number(q.passed) ? "superato" : "bloccato"}</td><td>{d.browser}</td>
                  <td className="text-xs">{d.issues.filter((i) => i.severity !== "minor").slice(0, 3).map((i) => i.message).join(" · ") || "—"}</td>
                  <td>{fmtDate(q.created_at)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
