import Link from "next/link";
import { CircleCheck, CircleX, Gauge, ShieldCheck } from "lucide-react";
import { TENANT, repo } from "@/lib/db";
import { getSetting } from "@/lib/queue/engine";
import type { QaReport } from "@/lib/qa/engine";
import { fmtDate, s } from "@/lib/dash";
import { EmptyState, Kpi, PageHeader, ScoreRing, Segmented, StatusBadge, Thumb, relTime } from "@/components/ui";

export const metadata = { title: "Controllo qualità" };

export default async function Qa({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const sp = await searchParams;
  const r = repo();
  const rows = await r.list("qa_reports", { where: { tenant_id: TENANT() }, order: "created_at desc", limit: 200 });
  const threshold = await getSetting("qa_threshold", 80);
  const projects = await r.list("projects", { where: { tenant_id: TENANT() }, limit: 1000 });
  const names = new Map(projects.map((p) => [s(p.id), s(p.name)]));
  const passed = rows.filter((q) => Number(q.passed)).length;
  const avg = rows.length ? Math.round(rows.reduce((a, q) => a + Number(q.score), 0) / rows.length) : null;
  const f = sp.f === "passed" || sp.f === "blocked" ? sp.f : "all";
  const list = rows.filter((q) => f === "all" || (f === "passed" ? Number(q.passed) : !Number(q.passed)));

  return (
    <>
      <PageHeader title="Controllo qualità" description={<>Soglia attuale {threshold} (Impostazioni). Pesi: bloccante −25, grave −8, minore −2. Un problema bloccante ferma sempre l’anteprima; un contrasto insufficiente fa rigenerare automaticamente con uno stile più neutro.</>} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Report" value={rows.length} icon={<ShieldCheck />} tone="accent" />
        <Kpi label="Superati" value={passed} icon={<CircleCheck />} tone="success" />
        <Kpi label="Bloccati" value={rows.length - passed} icon={<CircleX />} tone={rows.length - passed ? "danger" : "default"} />
        <Kpi label="Punteggio medio" value={avg ?? "—"} icon={<Gauge />} hint={`Soglia ${threshold}`} />
      </div>
      <div className="flex items-center justify-between">
        <Segmented value={f} items={[{ value: "all", href: "/dashboard/qa", label: "Tutti" }, { value: "passed", href: "/dashboard/qa?f=passed", label: "Superati" }, { value: "blocked", href: "/dashboard/qa?f=blocked", label: "Bloccati" }]} />
      </div>
      {list.length ? (
        <div className="grid gap-3">
          {list.map((q) => {
            const d = q.data as QaReport;
            const shot = d.screenshots?.find((x) => x.viewport === "desktop" && x.name === "home");
            const mob = d.screenshots?.find((x) => x.viewport === "mobile" && x.name === "home");
            const serious = d.issues.filter((i) => i.severity !== "minor");
            const checks = Object.values(d.checks ?? {});
            return (
              <Link key={s(q.id)} href={`/dashboard/projects/${q.project_id}#qa`} className="group grid gap-4 rounded-xl border border-border bg-surface p-3 no-underline shadow-xs transition-all hover:shadow-card sm:grid-cols-[200px_minmax(0,1fr)_auto] sm:items-center">
                <div className="relative">
                  <Thumb src={shot ? `/api/assets/${shot.assetId}` : null} name={names.get(s(q.project_id)) ?? "—"} className="rounded-lg border border-border" />
                  {mob ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/assets/${mob.assetId}`} alt="" loading="lazy" className="absolute -bottom-2 -right-2 h-[70%] w-auto rounded-md border-2 border-surface object-cover object-top shadow-card" style={{ aspectRatio: "9/16" }} />
                  ) : null}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-[14px] font-semibold group-hover:text-accent">{names.get(s(q.project_id)) ?? "Progetto eliminato"}</span>
                    <StatusBadge status={Number(q.passed) ? "superato" : "bloccato"} />
                    <span className="badge">v{s(q.spec_version)}</span>
                    <StatusBadge status={d.browser === "ok" ? "ok" : "skipped"} label={`browser: ${d.browser}`} />
                  </div>
                  <div className="mt-2 flex items-center gap-2 text-xs text-muted">
                    <span>{checks.filter((c) => c.ok).length}/{checks.length} controlli ok</span>
                    <span>·</span><span>{d.issues.length} segnalazioni</span>
                    <span>·</span><span title={fmtDate(q.created_at)}>{relTime(q.created_at)}</span>
                  </div>
                  {serious.length ? <p className="mt-1.5 line-clamp-2 text-[12.5px] text-danger">{serious.slice(0, 3).map((i) => i.message).join(" · ")}</p> : <p className="mt-1.5 text-[12.5px] text-success">Nessun problema grave o bloccante.</p>}
                </div>
                <ScoreRing score={Number(q.score)} threshold={threshold} size={56} />
              </Link>
            );
          })}
        </div>
      ) : (
        <EmptyState icon={<ShieldCheck />} title={rows.length ? "Nessun report in questo filtro" : "Nessun controllo qualità eseguito"} description="Esegui il QA dalla pagina di un progetto o lascia che il worker lo esegua dopo ogni generazione." />
      )}
    </>
  );
}
