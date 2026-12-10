import Link from "next/link";
import { CircleCheck, CircleX, Eye, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { TENANT, repo } from "@/lib/db";
import { getSetting } from "@/lib/queue/engine";
import type { QaReport } from "@/lib/qa/engine";
import { AESTHETIC, AESTHETIC_FLOOR, DIMENSIONS, DIMENSION_LABEL, readinessBucket } from "@/lib/qa/dimensions";
import { getThresholds, readinessMap } from "@/lib/qa/review";
import { fmtDate, s } from "@/lib/dash";
import { Card, EmptyState, Kpi, PageHeader, ScoreRing, Segmented, StatusBadge, Thumb, relTime } from "@/components/ui";
import { SubmitButton, Toast } from "@/components/ui/client";
import { qaThresholdsAction } from "../actions";
import { DimensionStrip, IndicatorNote } from "./qa-ui";

export const metadata = { title: "Controllo qualità" };

const FILTERS = { all: "Tutte", ready: "Pronte per l’invio", review: "Da rivedere", blocked: "Bloccate" } as const;
type F = keyof typeof FILTERS;

export default async function Qa({ searchParams }: { searchParams: Promise<{ f?: string; saved?: string }> }) {
  const sp = await searchParams;
  const r = repo();
  const rows = await r.list("qa_reports", { where: { tenant_id: TENANT() }, order: "created_at desc", limit: 400 });
  const [legacyThreshold, thresholds] = await Promise.all([getSetting("qa_threshold", 80), getThresholds()]);
  const projects = await r.list("projects", { where: { tenant_id: TENANT() }, limit: 1000 });
  const names = new Map(projects.map((p) => [s(p.id), s(p.name)]));
  // latest report per project
  const latest = new Map<string, (typeof rows)[number]>();
  for (const q of rows) if (!latest.has(s(q.project_id))) latest.set(s(q.project_id), q);
  const ready = await readinessMap([...latest.keys()]);
  const bucket = (pid: string) => readinessBucket(ready.get(pid)!);
  const count = (b: F) => [...latest.keys()].filter((pid) => b === "all" || bucket(pid) === b).length;
  const f: F = sp.f && sp.f in FILTERS ? (sp.f as F) : "all";
  const list = [...latest.values()].filter((q) => f === "all" || bucket(s(q.project_id)) === f);

  return (
    <>
      {sp.saved ? <Toast message="Soglie del QA commerciale salvate." /> : null}
      <PageHeader title="Controllo qualità" description={<>Sei dimensioni per progetto (funzionale, visiva, brand, testi, commerciale, Shopify). “Pronta per l’invio al cliente” richiede: nessun problema bloccante, ogni dimensione sopra soglia, zero immagini segnaposto o in attesa di autorizzazione e la revisione visiva umana della versione esatta.</>} />
      <IndicatorNote />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Progetti con QA" value={latest.size} icon={<ShieldCheck />} tone="accent" />
        <Kpi label="Pronte per l’invio" value={count("ready")} icon={<CircleCheck />} tone="success" href="/dashboard/qa?f=ready" />
        <Kpi label="Da rivedere" value={count("review")} icon={<Eye />} tone={count("review") ? "warning" : "default"} href="/dashboard/qa?f=review" hint="QA da rieseguire o revisione umana mancante" />
        <Kpi label="Bloccate" value={count("blocked")} icon={<CircleX />} tone={count("blocked") ? "danger" : "default"} href="/dashboard/qa?f=blocked" hint="Bloccanti, soglie o immagini non autorizzate" />
      </div>
      <div className="flex items-center justify-between">
        <Segmented value={f} items={(Object.keys(FILTERS) as F[]).map((k) => ({ value: k, href: k === "all" ? "/dashboard/qa" : `/dashboard/qa?f=${k}`, label: `${FILTERS[k]} (${count(k)})` }))} />
      </div>
      {list.length ? (
        <div className="grid gap-3">
          {list.map((q) => {
            const pid = s(q.project_id);
            const d = q.data as QaReport;
            const rd = ready.get(pid)!;
            const b = readinessBucket(rd);
            const shot = d.screenshots?.find((x) => x.viewport === "desktop" && x.name === "home");
            const firstReason = rd.checklist.find((c) => !c.ok);
            return (
              <Link key={s(q.id)} href={`/dashboard/projects/${pid}#qa`} className="group grid gap-4 rounded-xl border border-border bg-surface p-3 no-underline shadow-xs transition-all hover:shadow-card sm:grid-cols-[160px_minmax(0,1fr)_auto] sm:items-center">
                <Thumb src={shot ? `/api/assets/${shot.assetId}` : null} name={names.get(pid) ?? "—"} className="rounded-lg border border-border" />
                <div className="grid min-w-0 gap-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-[14px] font-semibold group-hover:text-accent">{names.get(pid) ?? "Progetto eliminato"}</span>
                    <span className={`badge badge-dot ${b === "ready" ? "badge-success" : b === "blocked" ? "badge-danger" : "badge-warning"}`}>{b === "ready" ? "Pronta per l’invio" : b === "blocked" ? "Bloccata" : "Da rivedere"}</span>
                    <span className="badge">v{s(q.spec_version)}</span>
                    {d.dimensions ? <StatusBadge status={d.browser === "ok" ? "ok" : "skipped"} label={`browser: ${d.browser}`} /> : <span className="badge">legacy</span>}
                  </div>
                  <DimensionStrip dims={d.dimensions} />
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    {firstReason ? <span className={b === "blocked" ? "text-danger" : ""}>{firstReason.label}{firstReason.detail ? `: ${firstReason.detail}` : ""}</span> : <span className="text-success">Tutti i requisiti soddisfatti.</span>}
                    <span>·</span><span title={fmtDate(q.created_at)}>{relTime(q.created_at)}</span>
                  </div>
                </div>
                <span className="grid justify-items-center gap-0.5 text-[11px] text-muted"><ScoreRing score={Number(q.score)} threshold={legacyThreshold} size={48} />tecnico</span>
              </Link>
            );
          })}
        </div>
      ) : (
        <EmptyState icon={<ShieldCheck />} title={latest.size ? "Nessun progetto in questo filtro" : "Nessun controllo qualità eseguito"} description="Esegui il QA dalla pagina di un progetto o lascia che il worker lo esegua dopo ogni generazione." />
      )}

      <Card title={<span className="inline-flex items-center gap-2"><SlidersHorizontal className="size-4 text-muted" aria-hidden />Soglie per dimensione</span>} description={<>Una dimensione sotto soglia blocca l’invio. Le soglie estetiche (visiva, brand, testi) non possono scendere sotto {AESTHETIC_FLOOR}. Soglia del punteggio tecnico complessivo (legacy, catena worker): {legacyThreshold}, in Impostazioni.</>}>
        <form action={qaThresholdsAction} className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6 sm:items-end">
          {DIMENSIONS.map((dm) => (
            <label key={dm} className="field">{DIMENSION_LABEL[dm]}<input type="number" name={`t_${dm}`} min={AESTHETIC.includes(dm) ? AESTHETIC_FLOOR : 0} max={100} defaultValue={thresholds[dm]} /></label>
          ))}
          <div className="sm:col-span-3 lg:col-span-6"><SubmitButton className="btn btn-primary btn-sm" pendingLabel="Salvo…">Salva soglie</SubmitButton></div>
        </form>
      </Card>
    </>
  );
}
