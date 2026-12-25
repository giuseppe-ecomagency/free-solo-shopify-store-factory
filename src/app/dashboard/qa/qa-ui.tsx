/* Commercial QA UI pieces (server components): six dimension cards, ready-to-send checklist, human visual review form. */
import { ArrowRight, Circle, CircleCheck, CircleX, Eye, Info, ShieldCheck, TriangleAlert } from "lucide-react";
import type { QaReport } from "@/lib/qa/engine";
import { DIMENSIONS, DIMENSION_HINT, DIMENSION_LABEL, REVIEW_CHECKS, type DimensionResult, type DimensionStatus, type Readiness, type VisualReview } from "@/lib/qa/dimensions";
import Link from "next/link";
import { pathSummary, type DeliveryPath } from "@/lib/qa/path";
import { fmtDate } from "@/lib/dash";
import { Alert, Progress, ScoreRing, cx } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { visualReviewAction } from "../actions";

const ST: Record<DimensionStatus, [string, string]> = { pass: ["Superato", "badge-success"], warn: ["Attenzione", "badge-warning"], fail: ["Bloccato", "badge-danger"] };
const SEV: Record<string, [string, string]> = { blocker: ["Bloccante", "badge-danger"], major: ["Grave", "badge-warning"], minor: ["Minore", "badge"] };
const SHORT: Record<string, string> = { functional: "Funzionale", visual: "Visiva", brand: "Brand", copy: "Testi", commercial: "Commerciale", shopify: "Shopify" };

export function DimStatus({ status, label }: { status: DimensionStatus; label?: string }) {
  const [l, cls] = ST[status];
  return <span className={cx("badge badge-dot", cls)}>{label ?? l}</span>;
}

export function IndicatorNote() {
  return (
    <Alert tone="info" icon={<Info />} title="Punteggi automatici = indicatori, non garanzie">
      I punteggi di Visual, Brand e Copywriting QA sono stime automatiche basate su regole: segnalano problemi probabili ma non certificano la qualità estetica. L’invio al cliente richiede sempre la revisione visiva umana della versione esatta.
    </Alert>
  );
}

/** Compact six-status strip (lists). */
export function DimensionStrip({ dims }: { dims?: Partial<Record<string, DimensionResult>> }) {
  if (!dims) return <span className="badge">legacy</span>;
  return (
    <ul className="flex flex-wrap gap-1" aria-label="Stato delle sei dimensioni">
      {DIMENSIONS.map((d) => {
        const r = dims[d];
        return (
          <li key={d}>
            {r ? <span title={`${DIMENSION_LABEL[d]}: ${r.score}/100 (soglia ${r.threshold}) — ${ST[r.status][0]}`} className={cx("badge badge-dot", ST[r.status][1])}>{SHORT[d]} {r.score}</span> : <span className="badge">{SHORT[d]} —</span>}
          </li>
        );
      })}
    </ul>
  );
}

export function DimensionCards({ qa }: { qa: QaReport }) {
  const dims = qa.dimensions!;
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {DIMENSIONS.map((d) => {
        const r = dims[d];
        if (!r) return null;
        const top = [...r.issues].sort((a, b) => ["blocker", "major", "minor"].indexOf(a.severity) - ["blocker", "major", "minor"].indexOf(b.severity)).slice(0, 3);
        const shots = d === "visual" ? qa.screenshots.filter((x) => x.name === "home") : [];
        return (
          <article key={d} aria-labelledby={`dim-${d}`} className={cx("grid content-start gap-3 rounded-xl border bg-surface p-4 shadow-xs", r.status === "fail" ? "border-danger/40" : r.status === "warn" ? "border-warning/40" : "border-border")}>
            <div className="flex items-start gap-3">
              <ScoreRing score={r.score} threshold={r.threshold} size={48} />
              <div className="min-w-0 flex-1">
                <h3 id={`dim-${d}`} className="text-[14px] font-semibold">{r.label}</h3>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <DimStatus status={r.status} />
                  <span className="text-xs text-muted">{r.score}/100 · soglia {r.threshold}</span>
                  {r.indicator ? <span className="badge" title="Stima automatica: non è una garanzia di qualità">indicatore</span> : null}
                  {r.partial ? <span className="badge badge-warning" title="Controlli nel browser non eseguiti">parziale</span> : null}
                </div>
              </div>
            </div>
            <p className="text-xs text-muted">{DIMENSION_HINT[d]}</p>
            <ul className="flex flex-wrap gap-1" aria-label="Controlli">
              {Object.entries(r.checks).map(([k, v]) => <li key={k}><span title={v.detail} className={cx("badge badge-dot", v.ok ? "badge-success" : "badge-danger")}>{k}</span></li>)}
            </ul>
            {top.length ? (
              <ul className="grid gap-1.5 text-[12.5px]">
                {top.map((i, n) => <li key={n} className="flex items-start gap-1.5"><span className={cx("badge shrink-0", SEV[i.severity]?.[1])}>{SEV[i.severity]?.[0]}</span><span className="min-w-0">{i.message}{i.where ? <span className="text-muted"> · {i.where}</span> : null}</span></li>)}
                {r.issues.length > 3 ? <li className="text-xs text-muted">… altre {r.issues.length - 3} segnalazioni (dettaglio sotto)</li> : null}
              </ul>
            ) : <p className="text-[12.5px] text-success">Nessun problema rilevato.</p>}
            {shots.length ? (
              <div className="grid grid-cols-2 gap-2">
                {shots.map((x) => (
                  <a key={x.assetId} href={`/api/assets/${x.assetId}`} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg border border-border bg-surface-2" aria-label={`Apri screenshot ${x.viewport} ${x.name}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/assets/${x.assetId}`} alt={`Visual QA: ${x.viewport} ${x.name}`} className={cx("w-full object-cover object-top", x.viewport === "mobile" ? "aspect-[9/16]" : "aspect-[4/5]")} loading="lazy" />
                  </a>
                ))}
              </div>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}

export function DimensionIssues({ qa }: { qa: QaReport }) {
  const all = DIMENSIONS.flatMap((d) => (qa.dimensions?.[d]?.issues ?? []).map((i) => ({ ...i, dim: d })));
  if (!all.length) return null;
  return (
    <details className="rounded-xl border border-border">
      <summary className="cursor-pointer px-4 py-2.5 text-[13px] font-medium">Tutte le segnalazioni per dimensione ({all.length})</summary>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Dimensione</th><th>Gravità</th><th>Problema</th><th>Dove</th></tr></thead>
          <tbody>{all.map((i, n) => <tr key={n}><td className="whitespace-nowrap text-muted">{SHORT[i.dim]}</td><td><span className={cx("badge", SEV[i.severity]?.[1])}>{SEV[i.severity]?.[0]}</span></td><td>{i.message}</td><td className="text-xs text-muted">{i.where}</td></tr>)}</tbody>
        </table>
      </div>
    </details>
  );
}

export function ReadinessPanel({ r }: { r: Readiness }) {
  return (
    <div className={cx("grid gap-3 rounded-xl border p-4", r.ready ? "border-success/40 bg-success-soft" : "border-danger/30 bg-surface-2")} data-testid="ready-to-send">
      <div className="flex items-center gap-2">
        {r.ready ? <CircleCheck className="size-5 text-success" aria-hidden /> : <CircleX className="size-5 text-danger" aria-hidden />}
        <h3 className="text-[15px] font-semibold">{r.ready ? "Pronta per l’invio al cliente" : "Non pronta per l’invio al cliente"}</h3>
      </div>
      <ul className="grid gap-1.5 text-[13px]" aria-label="Requisiti per l’invio">
        {r.checklist.map((c) => (
          <li key={c.key} className="flex items-start gap-2">
            {c.ok ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-label="soddisfatto" /> : <CircleX className="mt-0.5 size-4 shrink-0 text-danger" aria-label="non soddisfatto" />}
            <span className="min-w-0"><span className={c.ok ? "" : "font-medium"}>{c.label}</span>{c.detail ? <span className="text-muted"> — {c.detail}</span> : null}</span>
          </li>
        ))}
      </ul>
      {!r.ready ? <p className="text-xs text-muted">Materiali di vendita e consegna al Client Radar restano bloccati finché tutti i requisiti non sono soddisfatti.</p> : null}
    </div>
  );
}

export function ReviewPanel({ projectId, specVersion, review, history }: { projectId: string; specVersion: number | null; review: VisualReview | null; history: VisualReview[] }) {
  const valid = review && review.specVersion === specVersion;
  return (
    <section id="review" aria-labelledby="review-title" className="grid gap-4 rounded-xl border border-border p-4">
      <div className="flex items-center gap-2"><Eye className="size-4 text-muted" aria-hidden /><h3 id="review-title" className="text-[14px] font-semibold">Revisione visiva umana</h3></div>
      {review ? (
        <Alert tone={!valid ? "warning" : review.decision === "approved" ? "success" : "danger"} icon={valid && review.decision === "approved" ? <ShieldCheck /> : <TriangleAlert />}>
          {review.decision === "approved" ? "Approvata" : "Richiede modifiche"} v{review.specVersion} da {review.by} il {fmtDate(review.at)}: “{review.note}”
          {!valid ? <> — non valida: l’ultima versione è v{specVersion ?? "?"}, serve una nuova revisione.</> : null}
        </Alert>
      ) : <p className="text-[13px] text-muted">Nessuna revisione registrata. Apri l’anteprima e gli screenshot, poi registra l’esito per la versione v{specVersion ?? "?"}.</p>}
      <form action={visualReviewAction} className="grid gap-3">
        <input type="hidden" name="projectId" value={projectId} />
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-[13px] font-medium text-fg-2">Cosa ho verificato (tutte obbligatorie per approvare v{specVersion ?? "?"})</legend>
          {REVIEW_CHECKS.map((c) => <label key={c} className="flex items-start gap-2 !font-normal"><input type="checkbox" name="checks" value={c} className="mt-0.5" /> {c}</label>)}
        </fieldset>
        <label className="field">Nota del revisore (obbligatoria)<textarea name="note" required minLength={5} rows={3} placeholder="Cosa hai controllato, cosa va cambiato" /></label>
        <div className="flex flex-wrap gap-2">
          <SubmitButton className="btn btn-primary" name="decision" value="approved" pendingLabel="Registro…"><CircleCheck aria-hidden />Approva</SubmitButton>
          <SubmitButton className="btn btn-secondary" name="decision" value="changes" pendingLabel="Registro…"><TriangleAlert aria-hidden />Richiede modifiche</SubmitButton>
        </div>
        <p className="text-xs text-muted">La revisione vale solo per la versione v{specVersion ?? "?"}: qualsiasi nuova versione (modifica o rigenerazione) la annulla. Viene registrata con data, autore e nota nel registro attività.</p>
      </form>
      {history.length > 1 ? (
        <details>
          <summary className="cursor-pointer text-[13px] text-muted">Storico revisioni ({history.length})</summary>
          <ul className="mt-2 grid gap-1 text-xs text-muted">{history.map((h) => <li key={h.id}>{fmtDate(h.at)} · v{h.specVersion} · {h.decision === "approved" ? "approvata" : "richiede modifiche"} · {h.by}: {h.note}</li>)}</ul>
        </details>
      ) : null}
    </section>
  );
}

/** Seven-step path to delivery with a single next action (top of the project page). */
export function DeliveryPathPanel({ path }: { path: DeliveryPath }) {
  const { next } = path;
  return (
    <section aria-labelledby="path-title" data-testid="delivery-path" className="card grid gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <h2 id="path-title">Percorso verso la consegna</h2>
            <span className="text-[13px] text-muted tabular-nums" data-testid="path-count">{path.done} di {path.total} passi</span>
          </div>
          <p className="mt-1 text-[13px] text-fg-2">
            {next ? <><span className="font-semibold text-fg">Prossimo passo: {next.label.toLowerCase()}.</span>{next.detail ? <span className="text-muted"> {next.detail}</span> : null}</> : <span className="font-semibold text-success">Tutti i passi completati per questa versione.</span>}
          </p>
        </div>
        {next ? <a href={next.href} className="btn btn-primary shrink-0" data-testid="path-next">{next.cta}<ArrowRight aria-hidden /></a> : null}
      </div>
      <Progress value={path.done} max={path.total} tone={next ? "accent" : "success"} label={`Percorso verso la consegna: ${path.done} di ${path.total} passi`} />
      <ol className="grid gap-x-4 gap-y-2 text-[12.5px] sm:grid-cols-2 xl:grid-cols-4">
        {path.steps.map((s, i) => {
          const current = next?.key === s.key;
          return (
            <li key={s.key} aria-current={current ? "step" : undefined}>
              <a href={s.href} title={s.detail} className={cx("flex items-start gap-2 rounded-lg px-2 py-1.5 no-underline transition-colors hover:bg-surface-2", current && "bg-accent-soft")}>
                {s.done ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-label="completato" /> : <Circle className={cx("mt-0.5 size-4 shrink-0", current ? "text-accent" : "text-subtle")} aria-label="da fare" />}
                <span className={cx("min-w-0", s.done ? "text-fg-2" : current ? "font-semibold text-fg" : "text-muted")}>{i + 1}. {s.label}</span>
              </a>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** List rows: "3/7 · next step". The link lands on the same section as the button of the project page. */
export function PathCell({ path, projectId, status, inline }: { path: DeliveryPath; projectId: string; status?: string; inline?: boolean }) {
  const sum = pathSummary(path, status);
  const next = path.next;
  return (
    <div data-testid="path-cell" data-attention={sum.attention} className={cx("min-w-0", inline ? "flex flex-wrap items-center gap-x-2.5 gap-y-1" : "grid gap-1")}>
      <div className={cx("flex items-center gap-2", inline ? "w-24 shrink-0" : "max-w-32")}>
        <span className="shrink-0 text-xs font-semibold tabular-nums text-fg-2" data-testid="path-cell-count" title={`${path.done} di ${path.total} passi verso la consegna`}>{sum.count}</span>
        <Progress value={path.done} max={path.total} tone={next ? "accent" : "success"} label={`Percorso verso la consegna: ${path.done} di ${path.total} passi`} />
      </div>
      {next ? (
        <Link href={`/dashboard/projects/${projectId}${next.href}`} data-testid="path-cell-next" title={`${next.label}${next.detail ? ` — ${next.detail}` : ""}`}
          className={cx("min-w-0 text-[12.5px] no-underline hover:underline", !inline && "xl:whitespace-nowrap", sum.attention === "operator" ? "font-semibold text-accent" : "text-muted")}>
          {sum.label}{sum.attention === "operator" ? <>{"\u00a0"}<ArrowRight className="inline size-3.5 align-[-2px]" aria-hidden /></> : null}
        </Link>
      ) : (
        <span className="badge badge-success badge-dot w-fit" data-testid="path-cell-ready">{sum.label}</span>
      )}
    </div>
  );
}
