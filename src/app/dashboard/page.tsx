import Link from "next/link";
import { TENANT, repo } from "@/lib/db";
import { generationsToday, getSetting, queueStats } from "@/lib/queue/engine";
import { dailyBudget, spentToday } from "@/lib/ai/router";
import { fmtDate, s } from "@/lib/dash";

export default async function Overview() {
  const r = repo();
  const t = TENANT();
  const [projects, ready, leads, approved, stats, gens, cap, budget, spent, recent] = await Promise.all([
    r.count("projects", { tenant_id: t }),
    r.count("projects", { tenant_id: t, status: "qa-passed" }),
    r.count("leads", { tenant_id: t }),
    r.count("sales_assets", { tenant_id: t, status: "approvato" }),
    queueStats(),
    generationsToday(),
    getSetting("max_generations_per_day", 200),
    dailyBudget(),
    spentToday(),
    r.list("projects", { where: { tenant_id: t }, order: "updated_at desc", limit: 8 }),
  ]);
  const tiles: [string, string | number][] = [
    ["Progetti", projects], ["QA superato", ready], ["Lead", leads], ["Proposte approvate", approved],
    ["Coda (in attesa)", stats.queued ?? 0], ["Job falliti", stats.failed ?? 0], ["Generazioni oggi", `${gens} / ${cap}`], ["Spesa AI oggi", `${spent.toFixed(2)} € / ${budget.toFixed(2)} €`],
  ];
  return (
    <>
      <div className="flex items-center justify-between">
        <h1>Panoramica</h1>
        <Link className="btn" href="/dashboard/new">+ Nuova anteprima</Link>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {tiles.map(([k, v]) => (
          <div key={k} className="card"><div className="muted">{k}</div><div className="text-2xl font-semibold mt-1">{v}</div></div>
        ))}
      </div>
      <div className="card">
        <h2>Ultimi progetti</h2>
        <table>
          <thead><tr><th>Nome</th><th>Settore</th><th>Stato</th><th>Qualità</th><th>Aggiornato</th></tr></thead>
          <tbody>
            {recent.map((p) => (
              <tr key={s(p.id)}>
                <td><Link className="underline" href={`/dashboard/projects/${p.id}`}>{s(p.name)}</Link></td>
                <td>{s(p.industry)}</td><td>{s(p.status)}</td><td>{p.quality_score != null ? Math.round(Number(p.quality_score)) : "—"}</td><td>{fmtDate(p.updated_at)}</td>
              </tr>
            ))}
            {!recent.length ? <tr><td colSpan={5} className="muted">Nessun progetto: inizia da “Genera store” o importa lead dal Client Radar.</td></tr> : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
