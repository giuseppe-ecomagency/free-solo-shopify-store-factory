import Link from "next/link";
import { CheckCheck, Download, ExternalLink, FileText, Send, ShieldCheck, ShieldX, TriangleAlert } from "lucide-react";
import { TENANT, repo } from "@/lib/db";
import type { SalesAssets } from "@/lib/sales/engine";
import { readinessMap } from "@/lib/qa/review";
import { fmtDate, s } from "@/lib/dash";
import { approveAction } from "../actions";
import { Alert, EmptyState, PageHeader, StatusBadge, Thumb } from "@/components/ui";
import { BulkCount, SelectAll, SubmitButton, Toast } from "@/components/ui/client";

export const metadata = { title: "Materiali di vendita" };

export default async function Sales({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const r = repo();
  const rows = await r.list("sales_assets", { where: { tenant_id: TENANT() }, order: "created_at desc", limit: 300 });
  const projects = await r.list("projects", { where: { tenant_id: TENANT() }, limit: 1000 });
  const names = new Map(projects.map((p) => [s(p.id), s(p.name)]));
  // live gate: "Pronta per l'invio al cliente" (Commercial QA + human visual review of the same spec version)
  const gate = await readinessMap(rows.map((a) => s(a.project_id)));
  const sendable = (a: (typeof rows)[number]) => {
    const g = gate.get(s(a.project_id));
    return !!g?.ready && g.specVersion === Number(a.spec_version);
  };
  const ready = rows.filter((a) => a.status !== "approvato" && !(a.data as SalesAssets).blockers.length && sendable(a)).length;

  return (
    <>
      {sp.approved ? <Toast tone={Number(sp.refused) ? "warning" : "success"} message={`Approvati ${sp.approved}; rifiutati ${sp.refused}${Number(sp.refused) ? ` (blocchi da risolvere o progetto non pronto per l’invio${sp.reason ? `: ${sp.reason}` : ""})` : ""}.`} /> : null}
      <PageHeader title="Materiali di vendita" description="Proposte, messaggi e mockup pronti per l’approvazione umana."
        actions={<a className="btn btn-secondary" href="/api/handoff"><Download aria-hidden />Scarica CSV per Client Radar (approvati)</a>} />
      <Alert tone="info" icon={<Send />} title="Nessun messaggio viene inviato da qui">Si possono approvare solo i materiali di progetti “Pronti per l’invio al cliente” (QA commerciale superato, zero immagini segnaposto o non autorizzate, revisione visiva umana della stessa versione). L’approvazione segna il materiale come pronto; l’invio avviene manualmente o tramite Client Radar/Outreach Engine, che applica il proprio controllo di conformità (base giuridica, opposizioni, canale). Il file di consegna usa il formato di importazione del Client Radar.</Alert>

      {rows.length ? (
        <form id="sales-bulk" action={approveAction} className="grid gap-4">
          <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {rows.map((a) => {
              const d = a.data as SalesAssets;
              const g = gate.get(s(a.project_id));
              const notReady = !sendable(a);
              const stale = !!g?.specVersion && g.specVersion !== Number(a.spec_version);
              const blocked = d.blockers.length > 0;
              const disabled = blocked || notReady || a.status === "approvato";
              return (
                <article key={s(a.id)} className={`relative grid grid-cols-[120px_minmax(0,1fr)] gap-3 rounded-xl border bg-surface p-3 shadow-xs transition-all has-[:checked]:border-accent has-[:checked]:ring-2 has-[:checked]:ring-[var(--ring)] ${blocked ? "border-danger/30" : "border-border"}`}>
                  <Thumb src={d.mockupAssetId ? `/api/assets/${d.mockupAssetId}` : d.screenshots?.[0] ? `/api/assets/${d.screenshots[0].assetId}` : null} name={names.get(s(a.project_id)) ?? "—"} ratio="aspect-[4/3]" className="rounded-lg border border-border [&_span:last-child]:hidden" />
                  <div className="grid min-w-0 content-start gap-1.5">
                    <div className="flex items-start gap-2">
                      <Link className="min-w-0 flex-1 truncate text-[13.5px] font-semibold no-underline hover:text-accent" href={`/dashboard/projects/${a.project_id}#sales`}>{names.get(s(a.project_id))}</Link>
                      <input type="checkbox" name="ids" value={s(a.id)} disabled={disabled} aria-label="Seleziona" />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5"><StatusBadge status={s(a.status)} /><span className="text-xs text-muted">{fmtDate(a.created_at)}</span></div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                      {d.previewUrl ? <a className="link inline-flex items-center gap-1" href={d.previewUrl} target="_blank" rel="noreferrer"><ExternalLink className="size-3" aria-hidden />anteprima</a> : <span className="text-muted">anteprima —</span>}
                      <a className="link inline-flex items-center gap-1" href={`/api/sales/${a.id}/proposal`} target="_blank" rel="noreferrer"><FileText className="size-3" aria-hidden />{d.proposal.total != null ? `${d.proposal.total} ${d.proposal.currency}` : "listino mancante"}</a>
                    </div>
                    {notReady ? (
                      <p className="flex gap-1.5 text-xs text-warning" title={g?.reasons.join("\n")}><ShieldX className="mt-0.5 size-3.5 shrink-0" aria-hidden />{stale ? `Materiali per v${s(a.spec_version)}, ultima versione v${g?.specVersion}: prepararli di nuovo.` : `Non pronta per l’invio al cliente — ${g?.checklist.find((c) => !c.ok)?.detail ?? "requisiti mancanti"}`}</p>
                    ) : <p className="flex gap-1.5 text-xs text-success"><ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />Pronta per l’invio al cliente</p>}
                    {blocked ? <p className="flex gap-1.5 text-xs text-danger"><TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />{d.blockers.join(" · ")}</p> : null}
                  </div>
                </article>
              );
            })}
          </div>
          <div className="sticky bottom-3 z-20 grid gap-3 rounded-xl border border-border bg-surface/95 p-4 shadow-pop backdrop-blur md:grid-cols-[auto_minmax(0,1fr)_auto] md:items-end">
            <div className="flex items-center gap-3"><label className="inline-flex items-center gap-2 !font-normal"><SelectAll formId="sales-bulk" />Tutti</label><BulkCount formId="sales-bulk" /><span className="text-xs text-muted">· {ready} pronti</span></div>
            <label className="field">Nota di approvazione (obbligatoria: cosa hai verificato)<input name="note" required placeholder="Verificati dati, link e prezzi" /></label>
            <SubmitButton className="btn btn-primary" pendingLabel="Approvo…"><CheckCheck aria-hidden />Approva selezionati</SubmitButton>
          </div>
        </form>
      ) : (
        <EmptyState icon={<Send />} title="Nessun materiale preparato" description="Apri un progetto e usa “Prepara materiali” nella sezione Vendita, oppure lascia che il worker li prepari dopo il QA." />
      )}
    </>
  );
}
