import Link from "next/link";
import { ExternalLink, FolderKanban, LayoutGrid, List, ListTodo, Plus, RefreshCw, Search, SearchX } from "lucide-react";
import { TENANT, repo } from "@/lib/db";
import { ARCHETYPES } from "@/lib/creative/archetypes";
import { getSetting } from "@/lib/queue/engine";
import { fmtDate, latestScreens, s } from "@/lib/dash";
import { deliveryPaths } from "@/lib/qa/delivery";
import { byProgress, needsOperator } from "@/lib/qa/path";
import { regenerateSelected } from "../actions";
import { PathCell } from "../qa/qa-ui";
import { EmptyState, PageHeader, ScoreRing, Segmented, StatusBadge, Thumb, cx, relTime } from "@/components/ui";
import { BulkCount, SelectAll, SubmitButton, Toast } from "@/components/ui/client";

export const metadata = { title: "Progetti e anteprime" };

type SP = { queued?: string; q?: string; view?: string; status?: string; industry?: string; sort?: string; todo?: string };
const SORTS: Record<string, [string, (a: Record<string, unknown>, b: Record<string, unknown>) => number]> = {
  recent: ["Aggiornati di recente", (a, b) => s(b.updated_at).localeCompare(s(a.updated_at))],
  created: ["Creati di recente", (a, b) => s(b.created_at).localeCompare(s(a.created_at))],
  score: ["Punteggio QA", (a, b) => Number(b.quality_score ?? -1) - Number(a.quality_score ?? -1)],
  name: ["Nome A→Z", (a, b) => s(a.name).localeCompare(s(b.name), "it")],
};
/** Sorts on the delivery path (computed, not a column): applied after the path of every project is known. */
const PROGRESS_SORTS: Record<string, [string, "asc" | "desc"]> = { todo: ["Avanzamento: più indietro prima", "asc"], advanced: ["Avanzamento: più avanti prima", "desc"] };

export default async function Projects({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const [rows, screens, threshold, previews] = await Promise.all([
    repo().list("projects", { where: { tenant_id: TENANT() }, order: "updated_at desc", limit: 500 }),
    latestScreens(500),
    getSetting("qa_threshold", 80),
    repo().list("previews", { where: { tenant_id: TENANT(), revoked: 0 }, limit: 1000 }),
  ]);
  // delivery path of every project: a fixed number of queries, none per row
  const paths = await deliveryPaths(rows, { previews });
  const tokenOf = new Map(previews.map((p) => [s(p.project_id), s(p.token)]));
  const view = sp.view === "list" ? "list" : "grid";
  const sort = SORTS[sp.sort ?? ""] || PROGRESS_SORTS[sp.sort ?? ""] ? sp.sort! : "recent";
  const todo = sp.todo === "1";
  const q = (sp.q ?? "").toLowerCase().trim();
  const industries = [...new Set(rows.map((p) => s(p.industry)).filter(Boolean))].sort();
  const statuses = [...new Set(rows.map((p) => s(p.status)))];
  const matching = rows
    .filter((p) => !q || `${p.name} ${p.industry} ${p.source_url}`.toLowerCase().includes(q))
    .filter((p) => !sp.status || s(p.status) === sp.status)
    .filter((p) => !sp.industry || s(p.industry) === sp.industry)
    .sort(SORTS[sort]?.[1] ?? SORTS.recent[1])
    .map((p) => ({ p, path: paths.get(s(p.id))!, status: s(p.status) }));
  const todoCount = matching.filter(needsOperator).length;
  const shown = todo ? matching.filter(needsOperator) : matching;
  const list = PROGRESS_SORTS[sort] ? byProgress(shown, PROGRESS_SORTS[sort][1]) : shown;
  const qs = (patch: Partial<SP>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ q: sp.q, view, status: sp.status, industry: sp.industry, sort, todo: todo ? "1" : undefined, ...patch })) if (v && !(k === "view" && v === "grid") && !(k === "sort" && v === "recent")) u.set(k, v);
    const str = u.toString();
    return `/dashboard/projects${str ? `?${str}` : ""}`;
  };
  const filtered = !!(q || sp.status || sp.industry || todo);
  const reset = qs({ q: undefined, status: undefined, industry: undefined, todo: undefined });

  return (
    <>
      {sp.queued ? <Toast message={`${sp.queued} rigenerazioni messe in coda: avviale da “Produzione in serie”.`} /> : null}
      <PageHeader title="Progetti e anteprime" description={`${rows.length} progetti. Screenshot reali dall’ultimo controllo qualità di ciascuna anteprima.`}
        actions={<Link href="/dashboard/new" className="btn btn-primary"><Plus aria-hidden />Nuova anteprima</Link>} />

      {rows.length ? (
        <>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <form className="flex flex-1 flex-wrap items-center gap-2" role="search" aria-label="Filtra progetti">
              <input type="hidden" name="view" value={view} />
              {todo ? <input type="hidden" name="todo" value="1" /> : null}
              <div className="relative min-w-[220px] flex-1 lg:max-w-xs">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden />
                <input name="q" defaultValue={sp.q} placeholder="Cerca nome, settore, sito" aria-label="Cerca nome, settore, sito" className="!pl-8" />
              </div>
              <select name="status" defaultValue={sp.status ?? ""} aria-label="Filtra per stato" className="!w-auto">
                <option value="">Tutti gli stati</option>
                {statuses.map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
              <select name="industry" defaultValue={sp.industry ?? ""} aria-label="Filtra per settore" className="!w-auto">
                <option value="">Tutti i settori</option>
                {industries.map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
              <select name="sort" defaultValue={sort} aria-label="Ordina" className="!w-auto">
                {Object.entries({ ...SORTS, ...PROGRESS_SORTS }).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
              </select>
              <button className="btn btn-secondary">Applica</button>
              {filtered ? <Link href={reset} className="btn btn-quiet">Azzera</Link> : null}
            </form>
            <Link href={qs({ todo: todo ? undefined : "1" })} aria-pressed={todo} data-testid="filter-todo" title="Solo i progetti il cui prossimo passo tocca a te"
              className={cx("btn", todo ? "btn-primary" : "btn-secondary")}><ListTodo aria-hidden />Da fare adesso<span className="tabular-nums opacity-80" data-testid="filter-todo-count">{todoCount}</span></Link>
            <Segmented value={view} items={[
              { value: "grid", href: qs({ view: "grid" }), label: <><LayoutGrid aria-hidden />Griglia</> },
              { value: "list", href: qs({ view: "list" }), label: <><List aria-hidden />Elenco</> },
            ]} />
          </div>

          <form id="bulk" action={regenerateSelected} className="grid gap-4">
            <div className="sticky top-14 z-30 -mx-1 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface/90 px-3 py-2 shadow-xs backdrop-blur">
              <label className="inline-flex items-center gap-2 text-[13px] font-normal"><SelectAll formId="bulk" />Tutti</label>
              <span className="mx-1 h-5 w-px bg-border" aria-hidden />
              <BulkCount formId="bulk" />
              <div className="ml-auto flex flex-wrap items-center gap-2">
                <select name="mode" aria-label="Modalità" className="!h-8 !w-auto !py-0 !text-[13px]"><option value="express">Express</option><option value="advanced">Avanzata</option></select>
                <select name="archetype" aria-label="Stile" className="!h-8 !w-auto !py-0 !text-[13px]"><option value="">Stile invariato/automatico</option>{ARCHETYPES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select>
                <SubmitButton className="btn btn-secondary btn-sm" pendingLabel="In coda…"><RefreshCw aria-hidden />Rigenera selezionati (in coda)</SubmitButton>
              </div>
            </div>

            {!list.length ? (
              <EmptyState icon={<SearchX />} title={todo && !todoCount ? "Niente da fare adesso" : "Nessun progetto corrisponde ai filtri"} description={todo && !todoCount ? "Nessun progetto aspetta una tua azione: gli altri sono pronti o in attesa (generazione, conferma del cliente)." : "Prova a cambiare la ricerca o azzera i filtri."} action={<Link href={reset} className="btn btn-secondary">Azzera filtri</Link>} />
            ) : view === "grid" ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {list.map(({ p, path }) => {
                  const sc = screens.get(s(p.id));
                  const tok = tokenOf.get(s(p.id));
                  return (
                    <article key={s(p.id)} className="group relative overflow-hidden rounded-xl border border-border bg-surface shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-card has-[:checked]:ring-2 has-[:checked]:ring-accent">
                      <div className="relative">
                        <Link href={`/dashboard/projects/${p.id}`} tabIndex={-1} aria-hidden className="block"><Thumb src={sc?.desktop} name={s(p.name)} className="border-b border-border" /></Link>
                        {tok ? <a href={`/p/${tok}`} target="_blank" rel="noreferrer" className="absolute bottom-2.5 right-2.5 hidden items-center gap-1 rounded-md bg-black/60 px-2 py-1 text-[11.5px] text-white no-underline backdrop-blur group-hover:inline-flex"><ExternalLink className="size-3" aria-hidden />Apri anteprima</a> : null}
                      </div>
                      <label className="absolute left-2.5 top-2.5 grid size-7 place-items-center rounded-md bg-surface/90 shadow-xs backdrop-blur" title="Seleziona">
                        <input type="checkbox" name="ids" value={s(p.id)} aria-label={`Seleziona ${s(p.name)}`} />
                      </label>
                      <div className="absolute right-2.5 top-2.5"><StatusBadge status={s(p.status)} /></div>
                      <div className="flex items-start gap-3 p-3.5">
                        <div className="min-w-0 flex-1">
                          <Link href={`/dashboard/projects/${p.id}`} className="block truncate text-[14px] font-semibold no-underline hover:text-accent">{s(p.name)}</Link>
                          <div className="mt-0.5 truncate text-xs text-muted">{s(p.industry) || "—"} · v{s(p.spec_version)} · {relTime(p.updated_at)}</div>
                        </div>
                        <ScoreRing score={p.quality_score as number | null} threshold={threshold} size={38} />
                      </div>
                      <div className="border-t border-border px-3.5 py-2.5"><PathCell path={path} projectId={s(p.id)} status={s(p.status)} inline /></div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead><tr><th className="w-8"><span className="sr-only">Selezione</span></th><th>Progetto</th><th>Percorso</th><th className="max-lg:hidden">Settore</th><th className="max-xl:hidden">Fonte</th><th className="max-lg:hidden">Stato</th><th className="max-lg:hidden">Qualità</th><th className="max-lg:hidden">Versione</th><th className="max-lg:hidden">Aggiornato</th></tr></thead>
                  <tbody>
                    {list.map(({ p, path }) => {
                      const sc = screens.get(s(p.id));
                      return (
                        <tr key={s(p.id)}>
                          <td><input type="checkbox" name="ids" value={s(p.id)} aria-label={`Seleziona ${s(p.name)}`} /></td>
                          <td>
                            <div className="flex items-center gap-3">
                              <Thumb src={sc?.desktop} name={s(p.name)} ratio="aspect-[16/10]" className="w-16 shrink-0 rounded-md border border-border max-lg:hidden [&_span]:hidden" />
                              <div className="grid min-w-0 gap-1">
                                <Link className="font-medium no-underline hover:text-accent" href={`/dashboard/projects/${p.id}`}>{s(p.name)}</Link>
                                {/* narrow screens: the Stato column is hidden, the badge moves under the name */}
                                <span className="lg:hidden"><StatusBadge status={s(p.status)} /></span>
                              </div>
                            </div>
                          </td>
                          <td className="min-w-36"><PathCell path={path} projectId={s(p.id)} status={s(p.status)} /></td>
                          <td className="max-lg:hidden">{s(p.industry)}</td>
                          <td className="max-w-56 truncate text-muted max-xl:hidden">{s(p.source_url) || s(p.source_kind)}</td>
                          <td className="max-lg:hidden"><StatusBadge status={s(p.status)} /></td>
                          <td className="max-lg:hidden"><ScoreRing score={p.quality_score as number | null} threshold={threshold} size={32} /></td>
                          <td className="tabular-nums max-lg:hidden">v{s(p.spec_version)}</td>
                          <td className="whitespace-nowrap text-muted max-lg:hidden">{fmtDate(p.updated_at)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </form>
        </>
      ) : (
        <EmptyState icon={<FolderKanban />} title="Nessun progetto" description="Le anteprime generate (manualmente, in serie o dal Client Radar) appariranno qui con lo screenshot reale."
          action={<Link className="btn btn-primary" href="/dashboard/new"><Plus aria-hidden />Genera la prima anteprima</Link>} />
      )}
    </>
  );
}
