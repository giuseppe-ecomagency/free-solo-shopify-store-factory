import Link from "next/link";
import { Columns3, ExternalLink, List, MapPin, Sparkles, Store, Upload, Users } from "lucide-react";
import { TENANT, repo } from "@/lib/db";
import { s } from "@/lib/dash";
import type { RadarProfile } from "@/lib/radar/adapter";
import { importLeadsAction, leadsAction } from "../actions";
import { Card, EmptyState, PageHeader, Segmented } from "@/components/ui";
import { AutoSubmitSelect, BulkCount, SelectAll, SubmitButton, Toast } from "@/components/ui/client";

export const metadata = { title: "Lead e CRM" };

const STATUSES = ["nuovo", "anteprima in coda", "anteprima pronta", "proposta approvata", "contattato (manuale)", "in trattativa", "cliente", "non interessato", "non contattare"];
const STAGE_COLOR: Record<string, string> = {
  nuovo: "var(--subtle)", "anteprima in coda": "var(--info)", "anteprima pronta": "var(--accent)", "proposta approvata": "#8b5cf6",
  "contattato (manuale)": "var(--warning)", "in trattativa": "#ea580c", cliente: "var(--success)", "non interessato": "var(--muted)", "non contattare": "var(--danger)",
};
type LeadData = { profile: RadarProfile; scoring: { reasons: string[] } };

function ScorePill({ v }: { v: number }) {
  const cls = v >= 70 ? "badge-success" : v >= 40 ? "badge-warning" : "badge";
  return <span className={`badge ${cls} tabular-nums`} title="Punteggio euristico, non è una probabilità di vendita">{Math.round(v)}</span>;
}

export default async function Leads({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const rows = await repo().list("leads", { where: { tenant_id: TENANT() }, order: "score desc", limit: 1000 });
  const view = sp.view === "table" ? "table" : "pipeline";
  const q = (sp.q ?? "").toLowerCase().trim();
  const filtered = rows
    .filter((l) => !sp.status || l.status === sp.status)
    .filter((l) => { const d = l.data as LeadData; return !q || `${l.name} ${d.profile.sector ?? ""} ${d.profile.city ?? ""}`.toLowerCase().includes(q); });
  const byStage = new Map(STATUSES.map((st) => [st, filtered.filter((l) => l.status === st)]));
  const won = rows.filter((l) => l.status === "cliente").length;
  const active = rows.filter((l) => ["contattato (manuale)", "in trattativa", "proposta approvata"].includes(s(l.status))).length;
  const href = (v: string) => `/dashboard/leads?${new URLSearchParams({ ...(sp.status ? { status: sp.status } : {}), ...(sp.q ? { q: sp.q } : {}), view: v })}`;

  return (
    <>
      {sp.created ? <Toast message={`Importati ${sp.created} nuovi lead, aggiornati ${sp.updated}.`} /> : null}
      {sp.error ? <Toast tone="error" title="Operazione non riuscita" message={sp.error.slice(0, 300)} /> : null}
      <PageHeader title="Lead e CRM" description="Pipeline commerciale dei lead dal Client Radar. Il contatto resta sempre manuale: nessun invio automatico."
        actions={<div className="flex gap-4 whitespace-nowrap text-[13px]"><span><span className="font-semibold tabular-nums">{rows.length}</span> <span className="text-muted">lead</span></span><span><span className="font-semibold tabular-nums">{active}</span> <span className="text-muted">in corso</span></span><span><span className="font-semibold tabular-nums text-success">{won}</span> <span className="text-muted">clienti</span></span></div>} />

      <Card>
        <form action={importLeadsAction} className="grid items-end gap-3 lg:grid-cols-[minmax(0,1fr)_auto_auto]">
          <label className="field">Export CSV del Client Radar (Profili → Esporta) o CSV con colonne nome/sito/settore<input type="file" name="csv" accept=".csv,text/csv" /></label>
          {process.env.RADAR_DB_PATH ? <label className="flex items-center gap-2 !font-normal"><input type="checkbox" name="fromDb" /> Leggi radar.db (sola lettura)</label> : <span className="text-xs text-muted lg:max-w-56">Lettura diretta di radar.db: imposta RADAR_DB_PATH (solo locale)</span>}
          <SubmitButton className="btn btn-secondary" pendingLabel="Importo…"><Upload aria-hidden />Importa</SubmitButton>
        </form>
        <p className="mt-3 text-xs text-muted">Punteggio euristico configurabile in Impostazioni: non è una probabilità di vendita. I lead in “non contattare” non generano anteprime. I duplicati sono aggiornati, non ricreati.</p>
      </Card>

      {rows.length ? (
        <>
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <form className="flex flex-1 flex-wrap gap-2" role="search" aria-label="Filtra lead">
              <input type="hidden" name="view" value={view} />
              <input name="q" defaultValue={sp.q} placeholder="Cerca nome, settore, città" aria-label="Cerca lead" className="!w-64" />
              <select name="status" defaultValue={sp.status ?? ""} aria-label="Filtra per stato" className="!w-auto"><option value="">Tutti gli stati</option>{STATUSES.map((x) => <option key={x}>{x}</option>)}</select>
              <button className="btn btn-secondary">Filtra</button>
            </form>
            <Segmented value={view} items={[{ value: "pipeline", href: href("pipeline"), label: <><Columns3 aria-hidden />Pipeline</> }, { value: "table", href: href("table"), label: <><List aria-hidden />Tabella</> }]} />
          </div>

          {view === "pipeline" ? (
            <div className="scrollbar-thin -mx-4 overflow-x-auto px-4 pb-2 md:-mx-8 md:px-8">
              <div className="flex min-w-max gap-3">
                {STATUSES.map((st) => {
                  const items = byStage.get(st) ?? [];
                  return (
                    <section key={st} aria-label={`Fase ${st}`} className="flex w-[272px] shrink-0 flex-col rounded-xl border border-border bg-surface-2/60">
                      <header className="flex items-center gap-2 px-3 py-2.5">
                        <span className="size-2 rounded-full" style={{ background: STAGE_COLOR[st] }} aria-hidden />
                        <span className="text-[13px] font-semibold first-letter:uppercase">{st}</span>
                        <span className="ml-auto rounded-md bg-surface px-1.5 text-xs tabular-nums text-muted">{items.length}</span>
                      </header>
                      <div className="grid max-h-[62vh] content-start gap-2 overflow-y-auto px-2 pb-2">
                        {items.slice(0, 60).map((l) => {
                          const d = l.data as LeadData;
                          return (
                            <article key={s(l.id)} className="grid gap-2 rounded-lg border border-border bg-surface p-3 shadow-xs transition-shadow hover:shadow-card">
                              <div className="flex items-start gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-[13.5px] font-semibold">{s(l.name)}</div>
                                  <div className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted">{d.profile.sector ?? "—"}{d.profile.city ? <><MapPin className="ml-1 size-3" aria-hidden />{d.profile.city}</> : null}</div>
                                </div>
                                <ScorePill v={Number(l.score ?? 0)} />
                              </div>
                              <div className="flex items-center gap-1.5 text-xs text-muted">
                                <Store className="size-3.5" aria-hidden />{d.profile.platform}{d.profile.ecommerce ? ` · e-commerce ${d.profile.ecommerce}` : ""}
                              </div>
                              <div className="flex items-center gap-1.5">
                                <form action={leadsAction} className="min-w-0 flex-1">
                                  <input type="hidden" name="ids" value={s(l.id)} /><input type="hidden" name="op" value="status" />
                                  <AutoSubmitSelect name="status" defaultValue={s(l.status)} options={STATUSES} label={`Fase di ${s(l.name)}`} className="!h-7 !py-0 !pl-2 !text-xs" />
                                </form>
                                {l.project_id ? <Link href={`/dashboard/projects/${l.project_id}`} className="btn btn-quiet btn-sm btn-icon" title="Apri progetto" aria-label={`Apri progetto di ${s(l.name)}`}><Sparkles aria-hidden /></Link> : null}
                                {l.url ? <a href={s(l.url)} target="_blank" rel="noreferrer noopener" className="btn btn-quiet btn-sm btn-icon" title="Apri profilo" aria-label={`Apri profilo di ${s(l.name)}`}><ExternalLink aria-hidden /></a> : null}
                              </div>
                            </article>
                          );
                        })}
                        {items.length > 60 ? <p className="px-1 text-xs text-muted">+{items.length - 60} altri: usa la vista tabella</p> : null}
                        {!items.length ? <p className="rounded-lg border border-dashed border-border px-3 py-5 text-center text-xs text-subtle">Vuoto</p> : null}
                      </div>
                    </section>
                  );
                })}
              </div>
            </div>
          ) : (
            <form id="leads-bulk" action={leadsAction} className="grid gap-3">
              <div className="table-wrap">
                <table>
                  <thead><tr><th className="w-8"><SelectAll formId="leads-bulk" /></th><th>Nome</th><th>Canale</th><th>Settore</th><th>Zona</th><th>E-commerce</th><th>Punteggio</th><th>Motivi</th><th>Stato</th></tr></thead>
                  <tbody>
                    {filtered.map((l) => {
                      const d = l.data as LeadData;
                      return (
                        <tr key={s(l.id)}>
                          <td><input type="checkbox" name="ids" value={s(l.id)} aria-label={`Seleziona ${s(l.name)}`} /></td>
                          <td><a className="font-medium no-underline hover:text-accent" href={s(l.url)} target="_blank" rel="noreferrer noopener">{s(l.name)}</a></td>
                          <td>{d.profile.platform}</td><td>{d.profile.sector ?? ""}</td><td>{[d.profile.city, d.profile.province].filter(Boolean).join(" ")}</td>
                          <td>{d.profile.ecommerce ?? "—"}</td><td><ScorePill v={Number(l.score ?? 0)} /></td>
                          <td className="max-w-72 text-xs text-muted">{d.scoring.reasons.join(" · ")}</td>
                          <td><span className="badge badge-dot" style={{ color: STAGE_COLOR[s(l.status)] }}><span className="text-fg-2">{s(l.status)}</span></span></td>
                        </tr>
                      );
                    })}
                    {!filtered.length ? <tr><td colSpan={9} className="text-center text-muted">Nessun lead.</td></tr> : null}
                  </tbody>
                </table>
              </div>
              <div className="sticky bottom-3 flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface/95 p-3 shadow-pop backdrop-blur">
                <BulkCount formId="leads-bulk" />
                <input type="hidden" name="mode" value="express" />
                <SubmitButton className="btn btn-primary btn-sm" name="op" value="generate"><Sparkles aria-hidden />Genera anteprime dei selezionati (in coda)</SubmitButton>
                <label className="field ml-auto !text-xs">Nuovo stato<select name="status" className="!h-8 !py-0 !text-[13px]">{STATUSES.map((x) => <option key={x}>{x}</option>)}</select></label>
                <SubmitButton className="btn btn-secondary btn-sm" name="op" value="status">Aggiorna stato</SubmitButton>
              </div>
            </form>
          )}
        </>
      ) : (
        <EmptyState icon={<Users />} title="Nessun lead" description="Importa un CSV dal Client Radar oppure collega il Radar tramite l’API /api/radar (token in Impostazioni ambiente)." />
      )}
    </>
  );
}
