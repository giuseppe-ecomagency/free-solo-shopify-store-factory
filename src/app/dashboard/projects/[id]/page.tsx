import Link from "next/link";
import { notFound } from "next/navigation";
import { TENANT, repo } from "@/lib/db";
import { latestDna, latestSpec } from "@/lib/pipeline";
import { ARCHETYPES, FONT_LIBRARY } from "@/lib/creative/archetypes";
import { getIndustry } from "@/lib/industry/registry";
import type { Fact } from "@/lib/schema/store";
import type { QaReport } from "@/lib/qa/engine";
import type { SalesAssets } from "@/lib/sales/engine";
import { fmtDate, s } from "@/lib/dash";
import { previewAction, productionApprovalAction, qaAction, regenerateProject, salesAction, saveEdits, sectionAction } from "../../actions";
import { EDITABLE_FIELDS } from "@/lib/editor/sections";
import { REQUIRED_CHECKS, type ProductionApproval } from "@/lib/shopify/deploy";

const KIND: Record<string, string> = { verified: "verificato", inferred: "dedotto", proposed: "proposto" };
function Kind({ k }: { k: string }) {
  return <span className={`badge k-${k}`}>{KIND[k] ?? k}</span>;
}
function FactRow({ label, f, render }: { label: string; f?: Fact<unknown>; render?: (v: unknown) => string }) {
  if (!f) return <tr><td>{label}</td><td className="muted" colSpan={3}>non rilevato</td></tr>;
  return (
    <tr>
      <td>{label}</td>
      <td>{render ? render(f.value) : Array.isArray(f.value) ? f.value.join(", ") : String(f.value)}</td>
      <td><Kind k={f.prov.kind} /> <span className="muted">{Math.round(f.prov.confidence * 100)}%</span></td>
      <td className="muted max-w-72 break-words">{f.prov.source}{f.prov.evidence ? ` — “${f.prov.evidence.slice(0, 140)}”` : ""}</td>
    </tr>
  );
}


export default async function ProjectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const r = repo();
  const t = TENANT();
  const project = await r.get("projects", { id, tenant_id: t });
  if (!project) notFound();
  const [spec, dna, preview, versions, qaRows, salesRows] = await Promise.all([
    latestSpec(id),
    latestDna(id),
    r.get("previews", { project_id: id, revoked: 0, tenant_id: t }),
    r.list("store_specs", { where: { project_id: id, tenant_id: t }, order: "version desc", limit: 20 }),
    r.list("qa_reports", { where: { project_id: id, tenant_id: t }, order: "created_at desc", limit: 1 }),
    r.list("sales_assets", { where: { project_id: id, tenant_id: t }, order: "created_at desc", limit: 1 }),
  ]);
  const pdata = project.data as { warnings?: string[]; timings?: Record<string, number>; error?: string; productionApproval?: ProductionApproval };
  const qa = qaRows[0]?.data as QaReport | undefined;
  const sales = salesRows[0]?.data as SalesAssets | undefined;
  const home = spec?.pages.find((p) => p.template === "index");
  const ann = spec?.pages.flatMap((p) => p.sections).find((x) => x.type === "announcement-bar");
  const previewPath = preview ? `/p/${preview.token}` : "";

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1>{s(project.name)}</h1>
          <div className="muted">{dna ? getIndustry(dna.industry.value).label : s(project.industry)}{dna?.subsector ? ` · ${dna.subsector.value}` : ""} · stato {s(project.status)} · spec v{s(project.spec_version)} · {fmtDate(project.updated_at)}</div>
        </div>
        <div className="flex gap-2">
          {previewPath ? <a className="btn" href={previewPath} target="_blank" rel="noreferrer">Apri anteprima ↗</a> : null}
          <form action={regenerateProject} className="flex gap-2">
            <input type="hidden" name="projectId" value={id} />
            <select name="archetype" aria-label="Stile" defaultValue={spec?.tokens.archetype}>{ARCHETYPES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select>
            <select name="mode" aria-label="Modalità"><option value="express">Express</option><option value="advanced">Avanzata</option></select>
            <button className="btn btn-ghost">Rigenera</button>
          </form>
        </div>
      </div>
      {sp.saved === "1" ? <p className="text-green-800">Modifiche salvate come nuova versione (anteprima aggiornata, nessuna rigenerazione).</p> : null}
      {sp.warn ? <p className="text-amber-800">Attenzione: {sp.warn}. </p> : null}
      {pdata.error ? <p className="text-red-800">Errore ultima generazione: {pdata.error}</p> : null}

      <section className="card grid gap-3">
        <h2>Link condivisibile</h2>
        {preview ? (
          <>
            <code className="text-sm break-all">{previewPath}</code>
            <p className="muted">Privato, non indicizzabile (noindex), scade il {fmtDate(preview.expires_at)}. Visite: {s(preview.views)}. Chi ha il link può vederlo: revocalo quando non serve più.</p>
            <div className="flex gap-2">
              <form action={previewAction}><input type="hidden" name="projectId" value={id} /><input type="hidden" name="token" value={s(preview.token)} /><input type="hidden" name="op" value="revoke" /><button className="btn btn-danger">Revoca link</button></form>
              <form action={previewAction}><input type="hidden" name="projectId" value={id} /><input type="hidden" name="op" value="rotate" /><button className="btn btn-ghost">Nuovo link (revoca il vecchio)</button></form>
            </div>
            <div className="grid lg:grid-cols-[1fr_400px] gap-4 mt-2">
              <iframe title="Anteprima desktop" src={previewPath} className="w-full h-[640px] border rounded-md bg-white" />
              <iframe title="Anteprima mobile" src={previewPath} className="w-[390px] h-[640px] border rounded-md bg-white" />
            </div>
          </>
        ) : (
          <form action={previewAction}><input type="hidden" name="projectId" value={id} /><input type="hidden" name="op" value="rotate" /><button className="btn">Crea link</button></form>
        )}
      </section>

      {dna ? (
        <section className="card">
          <h2>Brand DNA v{dna.version}</h2>
          <p className="muted mb-3">Ogni dato indica la fonte. <Kind k="verified" /> osservato nella fonte · <Kind k="inferred" /> dedotto da regole · <Kind k="proposed" /> proposta creativa.</p>
          <table>
            <thead><tr><th>Campo</th><th>Valore</th><th>Tipo</th><th>Fonte / evidenza</th></tr></thead>
            <tbody>
              <FactRow label="Nome" f={dna.name} />
              <FactRow label="Slogan" f={dna.tagline} />
              <FactRow label="Settore" f={dna.industry} render={(v) => getIndustry(String(v)).label} />
              <FactRow label="Sotto-settore" f={dna.subsector} />
              <FactRow label="Lingua" f={dna.language} />
              <FactRow label="Posizionamento" f={dna.positioning} />
              <FactRow label="Fascia prezzi" f={dna.priceRange} render={(v) => { const p = v as { min: number; max: number; currency: string }; return `${p.min}–${p.max} ${p.currency}`; }} />
              <FactRow label="Tono di voce" f={dna.toneOfVoice} />
              <FactRow label="Stile visivo" f={dna.visualStyle} />
              <FactRow label="E-commerce" f={dna.hasEcommerce} />
              <FactRow label="Piattaforma" f={dna.platformDetected} />
              {dna.palette.map((c, i) => <FactRow key={`c${i}`} label={`Colore ${i + 1}`} f={c} render={(v) => String(v)} />)}
              {dna.fonts.map((f, i) => <FactRow key={`f${i}`} label={`Font ${i + 1}`} f={f} />)}
              {dna.distinctive.map((f, i) => <FactRow key={`d${i}`} label="Elemento distintivo" f={f} />)}
              {dna.opportunities.map((f, i) => <FactRow key={`o${i}`} label="Opportunità" f={f} />)}
            </tbody>
          </table>
          {dna.warnings.length ? <ul className="mt-3 text-amber-800 text-sm list-disc pl-5">{dna.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul> : null}
          {pdata.timings ? <p className="muted mt-2">Tempi: {Object.entries(pdata.timings).map(([k, v]) => `${k} ${v} ms`).join(" · ")}</p> : null}
        </section>
      ) : null}

      {spec ? (
        <section className="card">
          <h2>Editor (salva una nuova versione senza rigenerare)</h2>
          <form action={saveEdits} className="grid gap-5">
            <input type="hidden" name="projectId" value={id} />
            <div className="grid grid-cols-3 md:grid-cols-5 gap-3">
              {Object.entries(spec.tokens.colors).map(([k, v]) => (
                <label key={k} className="grid gap-1">{k}<input type="color" name={`color_${k}`} defaultValue={v} className="h-9 w-full" /></label>
              ))}
            </div>
            <div className="grid md:grid-cols-4 gap-3">
              <label className="grid gap-1">Font titoli<select name="headingFont" defaultValue={spec.tokens.typography.heading.family}>{Object.keys(FONT_LIBRARY).map((f) => <option key={f}>{f}</option>)}</select></label>
              <label className="grid gap-1">Font testo<select name="bodyFont" defaultValue={spec.tokens.typography.body.family}>{Object.keys(FONT_LIBRARY).map((f) => <option key={f}>{f}</option>)}</select></label>
              <label className="grid gap-1">Arrotondamento (px)<input name="radius" type="number" min={0} max={32} defaultValue={spec.tokens.radius} /></label>
              <label className="grid gap-1">Bottoni<select name="buttonStyle" defaultValue={spec.tokens.buttonStyle}><option value="solid">Pieni</option><option value="outline">Contorno</option><option value="underline">Sottolineati</option></select></label>
            </div>
            {ann ? <label className="grid gap-1">Barra annunci<input name="announcement" defaultValue={s(ann.settings.text)} maxLength={200} /></label> : null}
            <div className="grid gap-2">
              <div className="font-medium text-sm">Sezioni della home (ordine, visibilità e testi)</div>
              {home?.sections.map((sec, i) => (
                <div key={sec.id} id={`sec-${sec.id}`} className={`border rounded-md p-3 grid gap-2 ${sec.disabled ? "opacity-60" : ""}`}>
                  <div className="flex gap-3 items-center flex-wrap">
                    <input name={`order_${sec.id}`} type="number" defaultValue={i + 1} className="!w-16" aria-label="Ordine" />
                    <label className="flex gap-2 items-center"><input type="checkbox" name={`enabled_${sec.id}`} defaultChecked={!sec.disabled} /> <strong>{sec.type}</strong></label>
                    <span className="flex gap-1 ml-auto text-xs">
                      <button className="btn btn-ghost !px-2 !py-1 !text-xs" formAction={sectionAction} name="sectionOp" value={`up:${sec.id}`} title="Sposta su">↑</button>
                      <button className="btn btn-ghost !px-2 !py-1 !text-xs" formAction={sectionAction} name="sectionOp" value={`down:${sec.id}`} title="Sposta giù">↓</button>
                      <button className="btn btn-ghost !px-2 !py-1 !text-xs" formAction={sectionAction} name="sectionOp" value={`toggle:${sec.id}`}>{sec.disabled ? "Mostra" : "Nascondi"}</button>
                      {(EDITABLE_FIELDS[sec.type] ?? []).some((k) => k in sec.settings) && <button className="btn btn-ghost !px-2 !py-1 !text-xs" formAction={sectionAction} name="sectionOp" value={`save:${sec.id}`}>Salva solo questa</button>}
                      {spec.version > 1 && <button className="btn btn-ghost !px-2 !py-1 !text-xs" formAction={sectionAction} name="sectionOp" value={`restore:${sec.id}`} title="Ripristina la sezione dalla versione precedente">↺ v{spec.version - 1}</button>}
                    </span>
                  </div>
                  {(EDITABLE_FIELDS[sec.type] ?? []).filter((k) => k in sec.settings).map((k) => (
                    <label key={k} className="grid gap-1">{k}{k === "text" ? <textarea name={`s_${sec.id}_${k}`} defaultValue={s(sec.settings[k])} rows={2} /> : <input name={`s_${sec.id}_${k}`} defaultValue={s(sec.settings[k])} />}</label>
                  ))}
                </div>
              ))}
            </div>
            <div><button className="btn">Salva nuova versione</button></div>
          </form>
          <details className="mt-4"><summary className="cursor-pointer text-sm">Versioni ({versions.length})</summary>
            <table className="mt-2"><tbody>{versions.map((v) => <tr key={s(v.id)}><td>v{s(v.version)}</td><td>{s(v.note)}</td><td>{fmtDate(v.created_at)}</td><td><a className="underline" href={`/api/projects/${id}/export?type=theme&v=${v.version}`}>tema</a></td></tr>)}</tbody></table>
          </details>
          <details className="mt-2"><summary className="cursor-pointer text-sm">Scelte creative e CRO</summary>
            <ul className="list-disc pl-5 text-sm mt-2">{[...spec.creative.rationale, ...spec.creative.cro].map((x, i) => <li key={i}>{x}</li>)}</ul>
          </details>
        </section>
      ) : null}

      <section className="card" id="qa">
        <h2>Controllo qualità</h2>
        {sp.qaQueued ? <p className="text-green-800 mb-3">QA completo messo in coda: screenshot e controlli browser li esegue il worker (GitHub Actions). Il risultato comparirà qui.</p> : null}
        <form action={qaAction} className="flex gap-3 items-center mb-3">
          <input type="hidden" name="projectId" value={id} />
          <label className="flex gap-2"><input type="checkbox" name="screenshots" defaultChecked /> Screenshot desktop/mobile e controlli nel browser</label>
          <button className="btn">Esegui QA</button>
        </form>
        {qa ? (
          <>
            <p><strong>Punteggio {qa.score}</strong> / soglia {qa.threshold} — {qa.passed ? <span className="text-green-800">superato</span> : <span className="text-red-800">bloccato</span>} (v{qa.specVersion}, browser: {qa.browser}{qa.browserNote ? `, ${qa.browserNote}` : ""})</p>
            <div className="flex flex-wrap gap-2 my-2">{Object.entries(qa.checks).map(([k, v]) => <span key={k} title={v.detail} className={`badge ${v.ok ? "k-verified" : "text-red-800"}`}>{k} {v.ok ? "ok" : "ko"}</span>)}</div>
            {(qa.checks.distinct?.detail || qa.metrics?.coherence !== undefined) && (
              <p className="text-xs text-neutral-600 my-1">
                {qa.metrics?.coherence !== undefined && <>Coerenza con il brand: {qa.metrics.coherence}/100. </>}
                {qa.checks.distinct?.detail}
              </p>
            )}
            {qa.issues.length ? <table><tbody>{qa.issues.map((i, n) => <tr key={n}><td>{i.severity}</td><td>{i.check}</td><td>{i.message}</td><td className="muted">{i.where}</td></tr>)}</tbody></table> : <p className="muted">Nessun problema rilevato.</p>}
            <div className="flex flex-wrap gap-3 mt-3">{qa.screenshots.map((x) => (
              <a key={x.assetId} href={`/api/assets/${x.assetId}`} target="_blank" rel="noreferrer" className="grid gap-1 text-xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/assets/${x.assetId}`} alt={`${x.viewport} ${x.name}`} className={`border rounded ${x.viewport === "mobile" ? "h-48" : "h-48"} object-cover object-top`} />
                {x.viewport} · {x.name}
              </a>
            ))}</div>
          </>
        ) : <p className="muted">QA non ancora eseguito.</p>}
      </section>

      <section className="card">
        <h2>Esporta per Shopify</h2>
        <p className="muted mb-3">Tema Online Store 2.0 (Liquid, template JSON, impostazioni, traduzioni) validato con Theme Check nei test. I prodotti dimostrativi sono esclusi dal CSV salvo richiesta; senza prezzo documentato restano in bozza.</p>
        <div className="flex flex-wrap gap-2">
          <a className="btn" href={`/api/projects/${id}/export?type=bundle`}>Pacchetto completo (.zip)</a>
          <a className="btn btn-ghost" href={`/api/projects/${id}/export?type=theme`}>Solo tema (.zip)</a>
          <a className="btn btn-ghost" href={`/api/projects/${id}/export?type=csv`}>CSV prodotti</a>
          <a className="btn btn-ghost" href={`/api/projects/${id}/export?type=csv&demo=1`}>CSV con prodotti demo</a>
        </div>
      </section>

      <section className="card" id="production">
        <h2>Produzione Shopify (approvazione umana)</h2>
        <p className="muted mb-3">Il tema viene caricato come tema <strong>non pubblicato</strong> nello store di trasferimento del cliente, solo dopo questa approvazione e solo dall’operatore con Shopify CLI autenticata (<code>npm run shopify:push -- --project {id} --store nome.myshopify.com</code>). Nessuna pubblicazione, prodotto, ordine o pagamento viene creato automaticamente.</p>
        {pdata.productionApproval ? <p className="text-green-800 mb-3">Approvato v{pdata.productionApproval.specVersion} per {pdata.productionApproval.store} il {fmtDate(pdata.productionApproval.at)}{spec && pdata.productionApproval.specVersion !== spec.version ? " — attenzione: esiste una versione più recente, riapprovare" : ""}.</p> : null}
        <form action={productionApprovalAction} className="grid gap-2 max-w-2xl">
          <input type="hidden" name="projectId" value={id} />
          <label className="grid gap-1">Store di trasferimento<input name="store" placeholder="nome-cliente.myshopify.com" required pattern="[a-z0-9][a-z0-9-]{1,60}\.myshopify\.com" /></label>
          {REQUIRED_CHECKS.map((c) => <label key={c} className="flex gap-2"><input type="checkbox" name="checks" value={c} required /> {c}</label>)}
          <label className="grid gap-1">Nota<input name="note" required minLength={5} /></label>
          <div><button className="btn">Approva v{spec?.version} per la produzione</button></div>
        </form>
      </section>

      <section className="card" id="sales">
        <h2>Materiali di vendita</h2>
        <form action={salesAction} className="mb-3"><input type="hidden" name="projectId" value={id} /><button className="btn">Prepara materiali</button></form>
        {sales ? (
          <div className="grid gap-3">
            <p className="muted">Stato: {sales.status} · {fmtDate(sales.createdAt)} · <Link className="underline" href="/dashboard/sales">approva da “Materiali di vendita”</Link></p>
            {sales.blockers.length ? <ul className="text-red-800 text-sm list-disc pl-5">{sales.blockers.map((b) => <li key={b}>{b}</li>)}</ul> : null}
            <div><div className="font-medium text-sm">Osservazioni verificabili</div><ul className="list-disc pl-5 text-sm">{sales.observations.map((o, i) => <li key={i}>{o.text} <span className="muted">({o.source})</span></li>)}</ul></div>
            <div><div className="font-medium text-sm">Messaggio (bozza, nessun invio automatico)</div><pre className="whitespace-pre-wrap text-sm bg-neutral-50 border rounded p-3">{`Oggetto: ${sales.message.subject}\n\n${sales.message.body}`}</pre><p className="muted">{sales.message.channelNote}</p></div>
            {sales.mockupAssetId ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/assets/${sales.mockupAssetId}`} alt="Mockup desktop e mobile" className="max-w-xl border rounded" />
            ) : null}
          </div>
        ) : <p className="muted">Nessun materiale preparato.</p>}
      </section>
    </>
  );
}
