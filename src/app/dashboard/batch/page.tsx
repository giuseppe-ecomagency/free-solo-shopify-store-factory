import { TENANT, repo } from "@/lib/db";
import { estimateBatch, getSetting, queueStats } from "@/lib/queue/engine";
import { fmtDate, s } from "@/lib/dash";
import { batchAction, batchControl } from "../actions";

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
  const jobsByBatch = new Map<string, Record<string, number>>();
  for (const b of batches) {
    const jobs = await r.list("jobs", { where: { batch_id: b.id, tenant_id: t }, limit: 5000 });
    const c: Record<string, number> = {};
    for (const j of jobs) c[`${j.type}:${j.status}`] = (c[`${j.type}:${j.status}`] ?? 0) + 1;
    jobsByBatch.set(s(b.id), c);
  }
  const recentFailed = await r.list("jobs", { where: { tenant_id: t, status: "failed" }, order: "updated_at desc", limit: 10 });
  return (
    <>
      <h1>Produzione in serie</h1>
      {sp.created ? <p className="text-green-800">In coda: {sp.created} · duplicati ignorati: {sp.dup} · righe non valide: {sp.invalid}</p> : null}
      {sp.worked ? <p className="text-green-800">Worker eseguito: {sp.worked}</p> : null}
      <div className="grid md:grid-cols-5 gap-3">
        {Object.entries(stats).map(([k, v]) => <div key={k} className="card"><div className="muted">{k}</div><div className="text-2xl font-semibold">{v}</div></div>)}
      </div>
      <div className="card flex flex-wrap gap-3 items-end">
        <form action={batchControl} className="flex gap-2 items-end">
          <input type="hidden" name="op" value="work" />
          <label className="grid gap-1">Job da eseguire ora<input name="max" type="number" defaultValue={10} min={1} max={30} className="!w-24" /></label>
          <button className="btn">Esegui worker</button>
        </form>
        <form action={batchControl}><input type="hidden" name="op" value={paused ? "globalResume" : "globalPause"} /><button className={`btn ${paused ? "" : "btn-ghost"}`}>{paused ? "Riprendi coda" : "Pausa globale"}</button></form>
        <form action={batchControl}><input type="hidden" name="op" value="retry" /><button className="btn btn-ghost">Riprova tutti i falliti</button></form>
        <p className={hb ? "text-sm" : "text-sm text-amber-800"}>
          {hb ? <>Worker con browser: ultima esecuzione {fmtDate(hb.at)} ({hb.host}{hb.idle ? ", coda vuota: nessun job da eseguire" : `, browser ${hb.browser ? "sì" : "no"}; presi ${hb.claimed}, completati ${hb.done}, falliti ${hb.failed}`})</> : <>Il worker con browser (QA e screenshot) non è mai stato eseguito su questo database.</>}
        </p>
        <p className="muted">In cloud il worker è avviato dalla pianificazione (/api/worker); localmente con questo pulsante o <code>npm run worker</code>.</p>
      </div>
      <form action={batchAction} className="card grid gap-3">
        <h2>Nuovo batch</h2>
        <label className="grid gap-1">Un brand per riga: URL del sito oppure nome; facoltativo “; settore”
          <textarea name="lines" rows={6} placeholder={"https://brand-uno.example\nBoutique Due; fashion"} required />
        </label>
        <div className="grid md:grid-cols-4 gap-3">
          <label className="grid gap-1">Nome batch<input name="name" /></label>
          <label className="grid gap-1">Modalità<select name="mode"><option value="express">Express</option><option value="advanced">Avanzata (AI entro budget)</option></select></label>
          <label className="grid gap-1">Priorità (1 = alta)<input name="priority" type="number" min={1} max={9} defaultValue={5} /></label>
          <label className="grid gap-1">Immagini<select name="assetPolicy"><option value="placeholders-only">Solo segnaposto</option><option value="brand-owned-demo">Immagini del brand da autorizzare</option></select></label>
        </div>
        <p className="muted">Stima: 10 express ≈ {est10.estMinutesTotal} min, {est10.aiCostEur} €; 100 avanzate ≈ {est100.estMinutesTotal} min, {est100.aiCostEur} € con {est100.provider} (budget giornaliero {est100.budgetEur} €). {est10.note}</p>
        <div><button className="btn">Metti in coda</button></div>
      </form>
      <div className="card">
        <h2>Batch</h2>
        <table>
          <thead><tr><th>Nome</th><th>Stato</th><th>Priorità</th><th>Job</th><th>Creato</th><th></th></tr></thead>
          <tbody>
            {batches.map((b) => (
              <tr key={s(b.id)}>
                <td>{s(b.name)}</td><td>{s(b.status)}</td>
                <td>
                  <form action={batchControl} className="flex gap-1 items-center"><input type="hidden" name="batchId" value={s(b.id)} /><input type="hidden" name="op" value="priority" />
                    <input name="priority" type="number" min={1} max={9} defaultValue={Number((b.data as { priority?: number })?.priority ?? 5)} className="!w-14" aria-label="Priorità (1 = alta)" /><button className="underline text-xs">imposta</button>
                  </form>
                </td>
                <td className="text-xs">{Object.entries(jobsByBatch.get(s(b.id)) ?? {}).map(([k, v]) => `${k} ${v}`).join(" · ")}</td>
                <td>{fmtDate(b.created_at)}</td>
                <td className="flex gap-1">
                  {(["pause", "active", "cancelled", "retry"] as const).map((op) => (
                    <form key={op} action={batchControl}><input type="hidden" name="batchId" value={s(b.id)} /><input type="hidden" name="op" value={op} /><button className="underline text-xs">{{ pause: "pausa", active: "riprendi", cancelled: "annulla", retry: "riprova falliti" }[op]}</button></form>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {recentFailed.length ? (
        <div className="card"><h2>Ultimi errori</h2><table><tbody>{recentFailed.map((j) => <tr key={s(j.id)}><td>{s(j.type)}</td><td>{s(j.last_error)}</td><td>{fmtDate(j.updated_at)}</td></tr>)}</tbody></table></div>
      ) : null}
    </>
  );
}
