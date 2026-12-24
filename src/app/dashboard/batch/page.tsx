import { Bot, CircleCheck, CircleX, Clock, Layers, ListPlus, Loader, Pause, Play, RotateCcw, Square, TriangleAlert, Zap } from "lucide-react";
import { TENANT, repo } from "@/lib/db";
import { estimateBatch, getSetting, queueStats } from "@/lib/queue/engine";
import { fmtDate, nowMs, s } from "@/lib/dash";
import { batchAction, batchControl } from "../actions";
import { Alert, Card, EmptyState, Kpi, PageHeader, Progress, StatusBadge, relTime } from "@/components/ui";
import { SubmitButton, Toast } from "@/components/ui/client";

export const metadata = { title: "Produzione in serie" };

const JOB_LABEL: Record<string, string> = { generate: "Generazione", qa: "QA", sales: "Materiali", regenerate: "Rigenerazione" };
const WORKED_LABEL: Record<string, string> = { claimed: "presi", done: "completati", failed: "falliti", skipped: "saltati", retried: "riprovati", ms: "ms" };

function workedText(raw: string) {
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    return Object.entries(o).filter(([, v]) => typeof v === "number" || typeof v === "string" || typeof v === "boolean").map(([k, v]) => `${WORKED_LABEL[k] ?? k} ${v}`).join(", ");
  } catch { return raw; }
}

export default async function Batch({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const r = repo();
  const t = TENANT();
  const [batches, stats, paused, hb, est10, est100] = await Promise.all([
    r.list("batches", { where: { tenant_id: t }, order: "created_at desc", limit: 30 }),
    queueStats(),
    getSetting("queue_paused", false),
    getSetting<{ at: string; host: string; browser: boolean; idle?: boolean; claimed: number; done: number; failed: number } | null>("worker_heartbeat", null),
    estimateBatch(10, "express"),
    estimateBatch(100, "advanced"),
  ]);
  const jobsByBatch = new Map<string, { byType: Record<string, Record<string, number>>; total: number; done: number; failed: number; running: number }>();
  for (const b of batches) {
    const jobs = await r.list("jobs", { where: { batch_id: b.id, tenant_id: t }, limit: 5000 });
    const agg = { byType: {} as Record<string, Record<string, number>>, total: jobs.length, done: 0, failed: 0, running: 0 };
    for (const j of jobs) {
      const ty = s(j.type), st = s(j.status);
      (agg.byType[ty] ??= {})[st] = (agg.byType[ty][st] ?? 0) + 1;
      if (st === "done") agg.done++; else if (st === "failed") agg.failed++; else if (st === "running") agg.running++;
    }
    jobsByBatch.set(s(b.id), agg);
  }
  const now = nowMs();
  const recentFailed = await r.list("jobs", { where: { tenant_id: t, status: "failed" }, order: "updated_at desc", limit: 10 });
  const beatAge = hb ? (now - new Date(hb.at).getTime()) / 6e4 : null;

  return (
    <>
      {sp.created ? <Toast title="Lotto creato" message={`In coda: ${sp.created} · duplicati ignorati: ${sp.dup} · righe non valide: ${sp.invalid}`} /> : null}
      {sp.worked ? <Toast title="Worker completato" message={`Worker eseguito: ${workedText(sp.worked)}`} /> : null}

      <PageHeader title="Produzione in serie" description="Coda dei job di generazione, controllo qualità e materiali di vendita. Il worker in cloud (GitHub Actions) la elabora ogni 30 minuti nei giorni lavorativi."
        actions={paused ? <span className="badge badge-warning badge-dot">Coda in pausa</span> : <span className="badge badge-success badge-dot">Coda attiva</span>} />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <Kpi label="In coda" value={stats.queued ?? 0} icon={<Clock />} tone="accent" />
        <Kpi label="In esecuzione" value={stats.running ?? 0} icon={<Loader />} />
        <Kpi label="Completati" value={stats.done ?? 0} icon={<CircleCheck />} tone="success" />
        <Kpi label="Falliti" value={stats.failed ?? 0} icon={<CircleX />} tone={(stats.failed ?? 0) ? "danger" : "default"} />
        <Kpi label="Annullati" value={stats.cancelled ?? 0} icon={<Square />} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Card title="Worker" description="QA nel browser, screenshot e job in coda.">
          <div className="grid gap-4">
            <div className="flex items-center gap-3 rounded-xl bg-surface-2 p-3.5">
              <span className={`relative grid size-10 place-items-center rounded-xl ${beatAge != null && beatAge < 45 ? "bg-success-soft text-success" : "bg-warning-soft text-warning"}`}>
                <Bot className="size-5" aria-hidden />
                {beatAge != null && beatAge < 45 ? <span className="absolute -right-0.5 -top-0.5 size-2.5 animate-pulse rounded-full bg-success ring-2 ring-surface-2" aria-hidden /> : null}
              </span>
              <p className={`min-w-0 flex-1 text-[13px] ${hb ? "" : "text-warning"}`}>
                {hb ? <>Worker con browser: ultima esecuzione {fmtDate(hb.at)} <span className="text-muted">({relTime(hb.at)})</span><br /><span className="text-muted">{hb.host}{hb.idle ? ", coda vuota: nessun job da eseguire" : `, browser ${hb.browser ? "sì" : "no"}; presi ${hb.claimed}, completati ${hb.done}, falliti ${hb.failed}`}</span></> : <>Il worker con browser (QA e screenshot) non è mai stato eseguito su questo database.</>}
              </p>
            </div>
            <form action={batchControl} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="op" value="work" />
              <label className="field">Job da eseguire ora<input name="max" type="number" defaultValue={10} min={1} max={30} className="!w-24" /></label>
              <SubmitButton className="btn btn-primary" pendingLabel="Elaborazione…"><Zap aria-hidden />Esegui worker</SubmitButton>
            </form>
            <div className="flex flex-wrap gap-2">
              <form action={batchControl}><input type="hidden" name="op" value={paused ? "globalResume" : "globalPause"} /><SubmitButton className="btn btn-secondary btn-sm">{paused ? <><Play aria-hidden />Riprendi coda</> : <><Pause aria-hidden />Pausa globale</>}</SubmitButton></form>
              <form action={batchControl}><input type="hidden" name="op" value="retry" /><SubmitButton className="btn btn-secondary btn-sm"><RotateCcw aria-hidden />Riprova tutti i falliti</SubmitButton></form>
            </div>
            <p className="text-xs text-muted">In cloud il worker è avviato dalla pianificazione (/api/worker); localmente con questo pulsante o <code>npm run worker</code>.</p>
          </div>
        </Card>

        <Card title="Nuovo lotto" description="Fino a 1000 brand per volta; i duplicati vengono ignorati.">
          <form action={batchAction} className="grid gap-4">
            <label className="field">Un brand per riga: URL del sito oppure nome; facoltativo “; settore”
              <textarea name="lines" rows={5} className="font-mono !text-[13px]" placeholder={"https://brand-uno.example\nBoutique Due; fashion"} required />
            </label>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <label className="field">Nome lotto<input name="name" /></label>
              <label className="field">Modalità<select name="mode"><option value="express">Express</option><option value="advanced">Avanzata (AI entro budget)</option></select></label>
              <label className="field">Priorità (1 = alta)<input name="priority" type="number" min={1} max={9} defaultValue={5} /></label>
              <label className="field">Immagini<select name="assetPolicy"><option value="placeholders-only">Solo segnaposto</option><option value="brand-owned-demo">Immagini del brand da autorizzare</option></select></label>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <SubmitButton className="btn btn-primary" pendingLabel="Accodamento…"><ListPlus aria-hidden />Metti in coda</SubmitButton>
              <p className="text-xs text-muted">Stima: 10 express ≈ {est10.estMinutesTotal} min, {est10.aiCostEur} €; 100 avanzate ≈ {est100.estMinutesTotal} min, {est100.aiCostEur} € con {est100.provider} (budget giornaliero {est100.budgetEur} €). {est10.note}</p>
            </div>
          </form>
        </Card>
      </div>

      <Card title="Lotti" description={`${batches.length} lotti recenti`} flush>
        {batches.length ? (
          <ul className="divide-y divide-border border-t border-border">
            {batches.map((b) => {
              const a = jobsByBatch.get(s(b.id))!;
              const pct = a.total ? Math.round((a.done / a.total) * 100) : 0;
              return (
                <li key={s(b.id)} className="grid gap-3 px-5 py-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] lg:items-center">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2"><span className="truncate text-[14px] font-semibold">{s(b.name)}</span><StatusBadge status={s(b.status)} /></div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {Object.entries(a.byType).map(([ty, st]) => (
                        <span key={ty} className="badge !text-[11.5px]">{JOB_LABEL[ty] ?? ty}: {Object.entries(st).map(([k, v]) => `${v} ${k === "done" ? "ok" : k === "failed" ? "falliti" : k === "queued" ? "in coda" : k}`).join(" · ")}</span>
                      ))}
                      <span className="text-xs text-muted">· {fmtDate(b.created_at)}</span>
                    </div>
                  </div>
                  <div className="grid gap-1.5">
                    <div className="flex justify-between text-xs"><span className="text-muted">{a.done} / {a.total} job completati{a.failed ? ` · ${a.failed} falliti` : ""}</span><span className="font-medium tabular-nums">{pct}%</span></div>
                    <Progress value={a.done} max={a.total || 1} tone={a.failed ? "warning" : pct === 100 ? "success" : "accent"} label={`Avanzamento ${s(b.name)}`} />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <form action={batchControl} className="flex items-center gap-1"><input type="hidden" name="batchId" value={s(b.id)} /><input type="hidden" name="op" value="priority" />
                      <input name="priority" type="number" min={1} max={9} defaultValue={Number((b.data as { priority?: number })?.priority ?? 5)} className="!h-7 !w-12 !px-1.5 !text-center !text-xs" aria-label="Priorità (1 = alta)" /><button className="btn btn-quiet btn-sm">imposta</button>
                    </form>
                    {([["pause", "Pausa", Pause], ["active", "Riprendi", Play], ["cancelled", "Annulla", Square], ["retry", "Riprova falliti", RotateCcw]] as const).map(([op, label, I]) => (
                      <form key={op} action={batchControl}><input type="hidden" name="batchId" value={s(b.id)} /><input type="hidden" name="op" value={op} /><button className="btn btn-quiet btn-sm btn-icon" title={label} aria-label={`${label}: ${s(b.name)}`}><I aria-hidden /></button></form>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <div className="p-5 pt-0"><EmptyState icon={<Layers />} title="Nessun lotto" description="Incolla un elenco di siti o nomi qui sopra per produrre anteprime in serie." /></div>}
      </Card>

      {recentFailed.length ? (
        <Card title="Ultimi errori">
          <div className="grid gap-2">
            {recentFailed.map((j) => (
              <Alert key={s(j.id)} tone="danger" icon={<TriangleAlert />} title={`${JOB_LABEL[s(j.type)] ?? s(j.type)} · ${fmtDate(j.updated_at)}`}><span className="break-words">{s(j.last_error)}</span></Alert>
            ))}
          </div>
        </Card>
      ) : null}
    </>
  );
}
