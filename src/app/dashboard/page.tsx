import Link from "next/link";
import { ArrowRight, Bot, Clock, FolderKanban, Plus, ShieldCheck, Sparkles, Users, Wallet } from "lucide-react";
import { TENANT, repo } from "@/lib/db";
import { generationsToday, getSetting, queueStats } from "@/lib/queue/engine";
import { dailyBudget, spentToday } from "@/lib/ai/router";
import { latestScreens, nowMs, s } from "@/lib/dash";
import { actionLabel, actionTone } from "@/lib/activity";
import { BarChart, Card, Donut, EmptyState, Kpi, PageHeader, Progress, ScoreRing, Thumb, relTime } from "@/components/ui";

export const metadata = { title: "Panoramica" };

type Beat = { at: string; host: string; browser: boolean; idle?: boolean; claimed: number; done: number; failed: number } | null;

export default async function Overview() {
  const r = repo();
  const t = TENANT();
  const [projects, ready, leads, approved, stats, gens, cap, budget, spent, recent, activity, gensLog, beat, screens, threshold] = await Promise.all([
    r.count("projects", { tenant_id: t }),
    r.count("projects", { tenant_id: t, status: "qa-passed" }),
    r.count("leads", { tenant_id: t }),
    r.count("sales_assets", { tenant_id: t, status: "approvato" }),
    queueStats(),
    generationsToday(),
    getSetting("max_generations_per_day", 200),
    dailyBudget(),
    spentToday(),
    r.list("projects", { where: { tenant_id: t }, order: "updated_at desc", limit: 6 }),
    r.list("audit_log", { where: { tenant_id: t }, order: "at desc", limit: 9 }),
    r.list("audit_log", { where: { tenant_id: t, action: "project.generate" }, order: "at desc", limit: 2000 }),
    getSetting<Beat>("worker_heartbeat", null),
    latestScreens(200),
    getSetting("qa_threshold", 80),
  ]);

  const now = nowMs();
  // Real generations per day (audit log), last 14 days.
  const days = [...Array(14)].map((_, i) => {
    const d = new Date(now - (13 - i) * 864e5);
    return { key: d.toISOString().slice(0, 10), label: d.toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit" }) };
  });
  const perDay = new Map<string, number>();
  for (const g of gensLog) perDay.set(String(g.at).slice(0, 10), (perDay.get(String(g.at).slice(0, 10)) ?? 0) + 1);
  const chart = days.map((d) => ({ label: d.label, value: perDay.get(d.key) ?? 0, title: `${d.label}: ${perDay.get(d.key) ?? 0} generazioni` }));
  const total14 = chart.reduce((a, c) => a + c.value, 0);

  const jobsTotal = Object.values(stats).reduce((a, b) => a + b, 0);
  const beatAge = beat ? (now - new Date(beat.at).getTime()) / 6e4 : null;
  const workerTone = beatAge == null ? "warning" : beatAge < 45 ? "success" : beatAge < 24 * 60 ? "warning" : "danger";

  return (
    <>
      <PageHeader title="Panoramica" description="Stato della produzione, della coda e dell’attività commerciale. Tutti i numeri provengono dal database: nessun dato dimostrativo."
        actions={<><Link className="btn btn-secondary" href="/dashboard/batch"><Clock aria-hidden />Coda di produzione</Link><Link className="btn btn-secondary" href="/dashboard/qa"><ShieldCheck aria-hidden />Controllo qualità</Link></>} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Progetti" value={projects} icon={<FolderKanban />} tone="accent" hint={`${ready} con QA superato`} href="/dashboard/projects" />
        <Kpi label="Lead" value={leads} icon={<Users />} hint={`${approved} proposte approvate`} href="/dashboard/leads" />
        <Kpi label="Generazioni oggi" value={<>{gens}<span className="text-[15px] font-normal text-muted"> / {cap}</span></>} icon={<Sparkles />} tone="success"
          hint={<Progress value={gens} max={cap} label="Generazioni rispetto al limite giornaliero" />} />
        <Kpi label="Spesa AI oggi" value={`${spent.toFixed(2)} €`} icon={<Wallet />} tone={spent > budget ? "danger" : "default"} hint={`Budget giornaliero ${budget.toFixed(2)} €`} href="/dashboard/ai" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Generazioni negli ultimi 14 giorni" description={`${total14} anteprime generate (dal registro attività)`}>
          <BarChart data={chart} label="Generazioni giornaliere" />
        </Card>
        <Card title="Coda di produzione" actions={<Link href="/dashboard/batch" className="link text-[13px]">Gestisci</Link>}>
          <Donut label="Job per stato" center={<div><div className="text-xl font-semibold tabular-nums">{jobsTotal}</div><div className="text-[11px] text-muted">job</div></div>}
            segments={[
              { label: "In coda", value: stats.queued ?? 0, color: "var(--info)" },
              { label: "In esecuzione", value: stats.running ?? 0, color: "var(--accent)" },
              { label: "Completati", value: stats.done ?? 0, color: "var(--success)" },
              { label: "Falliti", value: stats.failed ?? 0, color: "var(--danger)" },
            ]} />
          <div className="mt-4 flex items-center gap-2.5 rounded-lg bg-surface-2 px-3 py-2.5 text-[12.5px]">
            <Bot className="size-4 shrink-0 text-muted" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="font-medium">Worker</span>{" "}
              <span className="text-muted">{beat ? `ultimo segnale ${relTime(beat.at)}${beat.idle ? " (coda vuota)" : ` · ${beat.done} completati, ${beat.failed} falliti`}` : "nessun segnale registrato"}</span>
            </span>
            <span className={`size-2 shrink-0 rounded-full ${workerTone === "success" ? "bg-success" : workerTone === "warning" ? "bg-warning" : "bg-danger"}`} aria-label={`Stato worker: ${workerTone}`} />
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Ultimi progetti" actions={<Link href="/dashboard/projects" className="link inline-flex items-center gap-1 text-[13px]">Tutti<ArrowRight className="size-3.5" aria-hidden /></Link>}>
          {recent.length ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {recent.map((p) => {
                const sc = screens.get(s(p.id));
                return (
                  <Link key={s(p.id)} href={`/dashboard/projects/${p.id}`} className="group overflow-hidden rounded-xl border border-border bg-surface no-underline transition-all hover:-translate-y-0.5 hover:shadow-card">
                    <Thumb src={sc?.desktop} name={s(p.name)} className="border-b border-border" />
                    <div className="flex items-center gap-3 p-3">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13.5px] font-semibold group-hover:text-accent">{s(p.name)}</div>
                        <div className="mt-0.5 truncate text-xs text-muted">{s(p.industry) || "—"} · {relTime(p.updated_at)}</div>
                      </div>
                      <ScoreRing score={p.quality_score as number | null} threshold={threshold} size={36} />
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <EmptyState icon={<Sparkles />} title="Nessun progetto ancora" description="Genera la prima anteprima da un sito, da un testo o da un lead del Client Radar."
              action={<Link className="btn btn-primary" href="/dashboard/new"><Plus aria-hidden />Genera store</Link>} />
          )}
        </Card>
        <Card title="Attività recente" actions={<Link href="/dashboard/logs" className="link text-[13px]">Registro</Link>}>
          {activity.length ? (
            <ol className="relative grid gap-3.5 before:absolute before:left-[7px] before:top-1 before:bottom-1 before:w-px before:bg-border">
              {activity.map((a) => {
                const tone = actionTone(a.action);
                const dot = { success: "bg-success", danger: "bg-danger", warning: "bg-warning", accent: "bg-accent", default: "bg-subtle" }[tone];
                return (
                  <li key={s(a.id)} className="relative flex gap-3 pl-0">
                    <span className={`relative z-10 mt-1 size-[15px] shrink-0 rounded-full border-[3px] border-surface ${dot}`} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-medium">{actionLabel(a.action)}</div>
                      <div className="truncate text-xs text-muted">{relTime(a.at)} · {s(a.actor)}</div>
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : <p className="muted">Nessuna attività registrata.</p>}
        </Card>
      </div>

    </>
  );
}
