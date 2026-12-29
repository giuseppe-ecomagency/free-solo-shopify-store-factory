import Link from "next/link";
import { FX_LABELS, NO_FX } from "@/lib/components/fx";
import { notFound } from "next/navigation";
import {
  ArrowDown, ArrowUp, ChevronRight, Download, ExternalLink, Eye, EyeOff, FileSpreadsheet, History, Link2, Package, Palette,
  PlayCircle, RefreshCw, RotateCcw, Save, ShieldCheck, ShoppingBag, Sparkles, TriangleAlert, Type, Wand2,
} from "lucide-react";
import { TENANT, repo } from "@/lib/db";
import { latestDna, latestSpec } from "@/lib/pipeline";
import { ARCHETYPES, FONT_LIBRARY } from "@/lib/creative/archetypes";
import { getIndustry } from "@/lib/industry/registry";
import type { Fact } from "@/lib/schema/store";
import type { QaReport } from "@/lib/qa/engine";
import type { SalesAssets } from "@/lib/sales/engine";
import { getReviewState, readinessFor } from "@/lib/qa/review";
import { DimensionCards, DimensionIssues, IndicatorNote, ReadinessPanel, ReviewPanel } from "../../qa/qa-ui";
import { fmtDate, s } from "@/lib/dash";
import { installLinkAction, previewAction, productionApprovalAction, qaAction, regenerateProject, salesAction, saveEdits } from "../../actions";
import { EDITABLE_FIELDS } from "@/lib/editor/sections";
import { REQUIRED_CHECKS, type ProductionApproval } from "@/lib/shopify/deploy";
import { INSTALL_LINK_TTL_MIN, lastInstallLink } from "@/lib/shopify/install-link";
import { Alert, Card, EmptyState, ScoreRing, StatusBadge, relTime } from "@/components/ui";
import { CopyButton, SubmitButton, Toast } from "@/components/ui/client";
import { LivePreview } from "@/components/dash/live-preview";
import { SectionNav } from "@/components/dash/section-nav";

const KIND: Record<string, string> = { verified: "verificato", inferred: "dedotto", proposed: "proposto" };
function Kind({ k }: { k: string }) {
  return <span className={`badge k-${k}`}>{KIND[k] ?? k}</span>;
}
function FactRow({ label, f, render, swatch }: { label: string; f?: Fact<unknown>; render?: (v: unknown) => string; swatch?: boolean }) {
  if (!f) return <tr><td className="font-medium">{label}</td><td className="text-subtle" colSpan={3}>non rilevato</td></tr>;
  const val = render ? render(f.value) : Array.isArray(f.value) ? f.value.join(", ") : String(f.value);
  return (
    <tr>
      <td className="whitespace-nowrap font-medium">{label}</td>
      <td>{swatch ? <span className="inline-flex items-center gap-2"><span className="size-4 rounded border border-border" style={{ background: val }} /><code>{val}</code></span> : val}</td>
      <td className="whitespace-nowrap"><Kind k={f.prov.kind} /> <span className="text-xs text-muted tabular-nums">{Math.round(f.prov.confidence * 100)}%</span></td>
      <td className="max-w-80 break-words text-xs text-muted">{f.prov.source}{f.prov.evidence ? ` — “${f.prov.evidence.slice(0, 140)}”` : ""}</td>
    </tr>
  );
}

const COLOR_LABEL: Record<string, string> = { background: "Sfondo", surface: "Superficie", text: "Testo", mutedText: "Testo secondario", primary: "Primario", onPrimary: "Testo su primario", accent: "Accento", border: "Bordi", sale: "Saldi" };
const FIELD_LABEL: Record<string, string> = { heading: "Titolo", subheading: "Sottotitolo", button_label: "Testo del pulsante", text: "Testo" };
const SEC_LABEL: Record<string, string> = {
  hero: "Hero", "rich-text": "Testo", "editorial-story": "Storia del brand", "image-with-text": "Immagine e testo", "featured-collection": "Collezione in evidenza",
  "category-tiles": "Categorie", newsletter: "Newsletter", faq: "Domande frequenti", lookbook: "Lookbook", "shop-the-look": "Shop the look",
  "announcement-bar": "Barra annunci", "trust-badges": "Garanzie", "usp-bar": "Punti di forza", testimonials: "Testimonianze",
};
const SEV: Record<string, [string, string]> = { blocker: ["Bloccante", "badge-danger"], major: ["Grave", "badge-warning"], minor: ["Minore", "badge"] };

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
  const installLink = await lastInstallLink(id);
  const installUrl = installLink ? `${(process.env.APP_BASE_URL ?? "").replace(/\/$/, "")}/api/theme/${installLink.token}/theme.zip` : "";
  const pdata = project.data as { warnings?: string[]; timings?: Record<string, number>; error?: string; productionApproval?: ProductionApproval };
  const qa = qaRows[0]?.data as QaReport | undefined;
  const sales = salesRows[0]?.data as SalesAssets | undefined;
  const [ready, reviewState] = await Promise.all([readinessFor(id), getReviewState(id)]);
  const home = spec?.pages.find((p) => p.template === "index");
  const ann = spec?.pages.flatMap((p) => p.sections).find((x) => x.type === "announcement-bar");
  const previewPath = preview ? `/p/${preview.token}` : "";
  const industryLabel = dna ? getIndustry(dna.industry.value).label : s(project.industry);

  return (
    <>
      {sp.saved === "1" ? <Toast message="Modifiche salvate come nuova versione (anteprima aggiornata, nessuna rigenerazione)." /> : null}
      {sp.warn ? <Toast tone="warning" title="Attenzione" message={sp.warn} /> : null}
      {sp.review ? <Toast tone={sp.review === "approved" ? "success" : "warning"} message={sp.review === "approved" ? "Revisione visiva umana registrata: approvata per questa versione." : "Revisione visiva umana registrata: richieste modifiche."} /> : null}
      {sp.qaQueued ? <Toast tone="info" message="QA completo messo in coda: screenshot e controlli browser li esegue il worker (GitHub Actions). Il risultato comparirà qui." /> : null}

      <header className="grid gap-4 animate-fade-in">
        <nav aria-label="Percorso" className="flex items-center gap-1 text-[13px] text-muted">
          <Link href="/dashboard/projects" className="no-underline hover:text-fg">Progetti</Link><ChevronRight className="size-3.5" aria-hidden /><span className="truncate text-fg-2">{s(project.name)}</span>
        </nav>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <ScoreRing score={project.quality_score as number | null} threshold={qa?.threshold ?? 80} size={52} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2"><h1 className="truncate">{s(project.name)}</h1><StatusBadge status={s(project.status)} /></div>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-muted">
                <span>{industryLabel}{dna?.subsector ? ` · ${dna.subsector.value}` : ""}</span>
                <span>Versione v{s(project.spec_version)}</span>
                <span>Modalità {s(project.mode)}</span>
                <span title={fmtDate(project.updated_at)}>Aggiornato {relTime(project.updated_at)}</span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {previewPath ? <a className="btn btn-secondary" href={previewPath} target="_blank" rel="noreferrer"><ExternalLink aria-hidden />Apri anteprima</a> : null}
            <form action={regenerateProject} className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface p-1 shadow-xs">
              <input type="hidden" name="projectId" value={id} />
              <select name="archetype" aria-label="Stile" defaultValue={spec?.tokens.archetype} className="!h-8 !w-auto !border-0 !py-0 !text-[13px] !shadow-none">{ARCHETYPES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select>
              <select name="mode" aria-label="Modalità" className="!h-8 !w-auto !border-0 !py-0 !text-[13px] !shadow-none"><option value="express">Express</option><option value="advanced">Avanzata</option></select>
              <SubmitButton className="btn btn-primary btn-sm" pendingLabel="Rigenero…"><RefreshCw aria-hidden />Rigenera</SubmitButton>
            </form>
          </div>
        </div>
      </header>

      {pdata.error ? <Alert tone="danger" icon={<TriangleAlert />} title="Errore nell’ultima generazione">{pdata.error}</Alert> : null}

      <SectionNav items={[
        { id: "link", label: "Link e anteprima" },
        ...(spec ? [{ id: "editor", label: "Editor" }] : []),
        ...(dna ? [{ id: "dna", label: "Brand DNA" }] : []),
        { id: "qa", label: "Qualità", badge: qa ? (ready.ready ? "pronta" : qa.dimensions ? "non pronta" : "legacy") : undefined },
        { id: "export", label: "Export Shopify" },
        { id: "production", label: "Produzione" },
        { id: "sales", label: "Vendita" },
      ]} />

      <section id="link" className="card grid gap-3">
        <div className="panel-title !mb-0">
          <div className="flex items-center gap-2"><Link2 className="size-4 text-muted" aria-hidden /><h2>Link condivisibile</h2></div>
          {preview ? <span className="text-xs text-muted">{s(preview.views)} visite · scade il {fmtDate(preview.expires_at)}</span> : null}
        </div>
        {preview ? (
          <>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <code className="min-w-0 flex-1 truncate !px-3 !py-2 text-[13px]">{previewPath}</code>
              <div className="flex flex-wrap gap-2">
                <CopyButton text={previewPath} label="Copia percorso" />
                <form action={previewAction}><input type="hidden" name="projectId" value={id} /><input type="hidden" name="op" value="rotate" /><SubmitButton className="btn btn-secondary btn-sm" pendingLabel="…">Nuovo link (revoca il vecchio)</SubmitButton></form>
                <form action={previewAction}><input type="hidden" name="projectId" value={id} /><input type="hidden" name="token" value={s(preview.token)} /><input type="hidden" name="op" value="revoke" /><SubmitButton className="btn btn-danger btn-sm" pendingLabel="Revoco…">Revoca link</SubmitButton></form>
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center" data-testid="presentation-link">
              <code className="min-w-0 flex-1 truncate !px-3 !py-2 text-[13px]">{previewPath.replace("/p/", "/presenta/")}</code>
              <div className="flex flex-wrap gap-2">
                <CopyButton text={previewPath.replace("/p/", "/presenta/")} label="Copia presentazione" />
                <a className="btn btn-secondary btn-sm" href={previewPath.replace("/p/", "/presenta/")} target="_blank" rel="noopener">Apri presentazione</a>
              </div>
            </div>
            <p className="muted">Il primo è il sito demo, il secondo la pagina di presentazione da mandare al cliente (demo su computer e telefono, cosa è stato costruito, i tuoi contatti da Impostazioni → mittente). Privati e non indicizzabili (noindex). Chi ha il link può vederlo: revocalo quando non serve più.</p>
          </>
        ) : (
          <div className="flex items-center justify-between gap-3 rounded-lg bg-surface-2 p-3">
            <span className="muted">Nessun link attivo: l’anteprima non è visibile a nessuno.</span>
            <form action={previewAction}><input type="hidden" name="projectId" value={id} /><input type="hidden" name="op" value="rotate" /><SubmitButton className="btn btn-primary btn-sm">Crea link</SubmitButton></form>
          </div>
        )}
      </section>

      {spec ? (
        <section id="editor" className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[400px_minmax(0,1fr)]">
          <form id="editor-form" action={saveEdits} className="card grid gap-6 !p-0">
            <input type="hidden" name="projectId" value={id} />
            {/* Default button for Enter-key submission: saves the whole version, never a section operation. */}
            <button type="submit" tabIndex={-1} aria-hidden className="sr-only">Salva</button>
            <div className="flex items-center gap-2 border-b border-border px-5 py-4">
              <Wand2 className="size-4 text-accent" aria-hidden />
              <div><h2>Editor</h2><p className="text-xs text-muted">Salva una nuova versione senza rigenerare</p></div>
            </div>

            <fieldset className="grid gap-3 px-5">
              <legend className="mb-3 flex items-center gap-2 text-[13px] font-semibold"><Palette className="size-4 text-muted" aria-hidden />Colori <span className="font-normal text-muted">· anteprima dal vivo</span></legend>
              <div className="grid grid-cols-3 gap-2.5">
                {Object.entries(spec.tokens.colors).map(([k, v]) => (
                  <label key={k} className="grid gap-1 !text-[11.5px] !font-normal text-muted">
                    <input type="color" name={`color_${k}`} defaultValue={v} className="!h-10" />
                    <span className="truncate">{COLOR_LABEL[k] ?? k}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="grid gap-3 px-5">
              <legend className="mb-3 flex items-center gap-2 text-[13px] font-semibold"><Type className="size-4 text-muted" aria-hidden />Tipografia e forma</legend>
              <div className="grid grid-cols-2 gap-3">
                <label className="field">Font titoli<select name="headingFont" defaultValue={spec.tokens.typography.heading.family}>{Object.keys(FONT_LIBRARY).map((f) => <option key={f}>{f}</option>)}</select></label>
                <label className="field">Font testo<select name="bodyFont" defaultValue={spec.tokens.typography.body.family}>{Object.keys(FONT_LIBRARY).map((f) => <option key={f}>{f}</option>)}</select></label>
                <label className="field">Arrotondamento (px)<input name="radius" type="number" min={0} max={32} defaultValue={spec.tokens.radius} /></label>
                <label className="field">Bottoni<select name="buttonStyle" defaultValue={spec.tokens.buttonStyle}><option value="solid">Pieni</option><option value="outline">Contorno</option><option value="underline">Sottolineati</option></select></label>
                <label className="field">Effetti di luce<select name="fxLight" defaultValue={(spec.tokens.fx ?? NO_FX).light}>{Object.entries(FX_LABELS.light).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
                <label className="field">Profondità e 3D<select name="fxDepth" defaultValue={(spec.tokens.fx ?? NO_FX).depth}>{Object.entries(FX_LABELS.depth).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
              </div>
              {ann ? <label className="field">Barra annunci<input name="announcement" defaultValue={s(ann.settings.text)} maxLength={200} /></label> : null}
            </fieldset>

            <fieldset className="grid gap-2 px-5">
              <legend className="mb-3 flex items-center gap-2 text-[13px] font-semibold"><Sparkles className="size-4 text-muted" aria-hidden />Sezioni della home <span className="font-normal text-muted">· ordine, visibilità e testi</span></legend>
              {home?.sections.map((sec, i) => {
                const fields = (EDITABLE_FIELDS[sec.type] ?? []).filter((k) => k in sec.settings);
                return (
                  <div key={sec.id} id={`sec-${sec.id}`} className={`grid gap-2.5 rounded-lg border border-border bg-surface p-3 transition-opacity ${sec.disabled ? "opacity-55" : ""}`}>
                    <div className="flex items-center gap-2">
                      <input name={`order_${sec.id}`} type="number" defaultValue={i + 1} className="!h-7 !w-12 !px-1.5 !text-center !text-xs" aria-label="Ordine" />
                      <label className="flex min-w-0 flex-1 items-center gap-2 !text-[13px]"><input type="checkbox" name={`enabled_${sec.id}`} defaultChecked={!sec.disabled} /><span className="truncate font-semibold text-fg">{SEC_LABEL[sec.type] ?? sec.type}</span></label>
                      <span className="flex shrink-0 gap-0.5">
                        <button className="btn btn-quiet btn-sm btn-icon" name="sectionOp" value={`up:${sec.id}`} title="Sposta su" aria-label={`Sposta su ${sec.type}`}><ArrowUp aria-hidden /></button>
                        <button className="btn btn-quiet btn-sm btn-icon" name="sectionOp" value={`down:${sec.id}`} title="Sposta giù" aria-label={`Sposta giù ${sec.type}`}><ArrowDown aria-hidden /></button>
                        <button className="btn btn-quiet btn-sm btn-icon" name="sectionOp" value={`toggle:${sec.id}`} title={sec.disabled ? "Mostra" : "Nascondi"} aria-label={sec.disabled ? "Mostra" : "Nascondi"}>{sec.disabled ? <Eye aria-hidden /> : <EyeOff aria-hidden />}</button>
                        {spec.version > 1 && <button className="btn btn-quiet btn-sm btn-icon" name="sectionOp" value={`restore:${sec.id}`} title={`Ripristina la sezione dalla versione v${spec.version - 1}`} aria-label={`Ripristina v${spec.version - 1}`}><RotateCcw aria-hidden /></button>}
                      </span>
                    </div>
                    {fields.map((k) => (
                      <label key={k} className="field !text-[12px] !font-normal text-muted">{FIELD_LABEL[k] ?? k}{k === "text" ? <textarea name={`s_${sec.id}_${k}`} defaultValue={s(sec.settings[k])} rows={3} /> : <input name={`s_${sec.id}_${k}`} defaultValue={s(sec.settings[k])} />}</label>
                    ))}
                    {fields.length ? <div><button className="btn btn-secondary btn-sm" name="sectionOp" value={`save:${sec.id}`}>Salva solo questa</button></div> : null}
                  </div>
                );
              })}
            </fieldset>

            <div className="sticky bottom-0 flex items-center gap-3 rounded-b-xl border-t border-border bg-surface/95 px-5 py-3 backdrop-blur">
              <SubmitButton className="btn btn-primary" pendingLabel="Salvataggio…"><Save aria-hidden />Salva nuova versione</SubmitButton>
              <span className="text-xs text-muted">v{spec.version} → v{spec.version + 1}</span>
            </div>
          </form>

          <div className="grid gap-4 xl:sticky xl:top-[124px]">
            <div className="h-[72vh] min-h-[520px]">
              {previewPath ? <LivePreview src={previewPath} formId="editor-form" /> : <EmptyState icon={<Link2 />} title="Anteprima non condivisa" description="Crea un link per vedere l’anteprima dal vivo." />}
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <details className="card !p-4 [&[open]_summary_svg.chev]:rotate-90">
                <summary className="flex cursor-pointer list-none items-center gap-2 text-[13px] font-semibold"><History className="size-4 text-muted" aria-hidden />Versioni ({versions.length})<ChevronRight className="chev ml-auto size-4 text-muted transition-transform" aria-hidden /></summary>
                <ul className="mt-3 grid gap-1.5 text-[13px]">
                  {versions.map((v) => (
                    <li key={s(v.id)} className="flex items-center gap-2"><span className="badge">v{s(v.version)}</span><span className="min-w-0 flex-1 truncate text-fg-2">{s(v.note)}</span><span className="text-xs text-muted">{relTime(v.created_at)}</span><a className="link text-xs" href={`/api/projects/${id}/export?type=theme&v=${v.version}`}>tema</a></li>
                  ))}
                </ul>
              </details>
              <details className="card !p-4 [&[open]_summary_svg.chev]:rotate-90">
                <summary className="flex cursor-pointer list-none items-center gap-2 text-[13px] font-semibold"><Sparkles className="size-4 text-muted" aria-hidden />Scelte creative e CRO<ChevronRight className="chev ml-auto size-4 text-muted transition-transform" aria-hidden /></summary>
                <ul className="mt-3 grid list-disc gap-1 pl-5 text-[13px] text-fg-2">{[...spec.creative.rationale, ...spec.creative.cro].map((x, i) => <li key={i}>{x}</li>)}</ul>
              </details>
            </div>
          </div>
        </section>
      ) : null}

      {dna ? (
        <Card id="dna" title={`Brand DNA v${dna.version}`} description={<>Ogni dato indica la fonte: <Kind k="verified" /> osservato · <Kind k="inferred" /> dedotto da regole · <Kind k="proposed" /> proposta creativa.</>}>
          {dna.brandKit ? (
            <div className="mb-4 grid gap-2 rounded-lg border border-border bg-surface-2 p-3 text-[13px]" data-testid="brand-kit-panel">
              <p className="font-semibold text-fg">Brand kit del Design Engine · <code>{dna.brandKit.slug}</code>{dna.brandKit.demo ? <span className="ml-2 rounded bg-warning-soft px-1.5 py-0.5 text-xs font-medium text-warning">brand dimostrativo</span> : null}</p>
              <p className="text-muted">Riferimento <code>{dna.brandKit.externalRef}</code> · impronta <code>{dna.brandKit.fingerprint.slice(0, 12)}…</code>{dna.brandKit.fingerprintVerified ? " (verificata)" : ""}{sp.kit ? ` · importazione: ${sp.kit === "created" ? "nuovo progetto" : sp.kit === "updated" ? "progetto aggiornato" : "kit già importato, nessuna modifica"}` : ""}</p>
              {dna.paletteRoles ? (
                <p className="flex flex-wrap items-center gap-x-4 gap-y-1">{(Object.entries({ Fondo: dna.paletteRoles.value.background, Superficie: dna.paletteRoles.value.surface, Inchiostro: dna.paletteRoles.value.text, "Testo secondario": dna.paletteRoles.value.muted, Azione: dna.paletteRoles.value.primary, Accento: dna.paletteRoles.value.accent }) as [string, string | undefined][]).filter(([, v]) => v).map(([k, v]) => (
                  <span key={k} className="inline-flex items-center gap-1.5"><span className="size-4 rounded border border-border" style={{ background: v }} />{k} <code>{v}</code></span>
                ))}</p>
              ) : null}
              {dna.paletteRoles ? <p className="text-xs text-muted">{dna.brandKit.rolesFromKit?.length ? "Ruoli colore dichiarati dai token del kit; quelli che il kit non nomina sono dedotti da ordine e contrasto." : "Ruoli colore dedotti da ordine e contrasto dei colori del kit."}</p> : null}
              {dna.brandKit.toneOfVoice ? <details><summary className="cursor-pointer font-medium text-fg-2">Tone of voice del kit (linee guida per chi scrive: non compaiono nello store)</summary><p className="mt-2 whitespace-pre-line text-muted">{dna.brandKit.toneOfVoice}</p></details> : null}
              {dna.brandKit.licenseNote ? <p className="text-xs text-muted">{dna.brandKit.licenseNote}</p> : null}
            </div>
          ) : null}
          {dna.palette.length ? (
            <div className="mb-4 flex h-12 overflow-hidden rounded-lg border border-border">
              {dna.palette.map((c, i) => <div key={i} className="flex-1" style={{ background: c.value }} title={c.value} />)}
            </div>
          ) : null}
          <div className="table-wrap">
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
                {dna.palette.map((c, i) => <FactRow key={`c${i}`} label={`Colore ${i + 1}`} f={c} render={(v) => String(v)} swatch />)}
                {dna.fonts.map((f, i) => <FactRow key={`f${i}`} label={`Font ${i + 1}`} f={f} />)}
                {dna.fontRoles ? <FactRow label="Font per ruolo" f={dna.fontRoles} render={(v) => { const r = v as { heading?: string; body?: string }; return [r.heading && `titoli: ${r.heading}`, r.body && `testo: ${r.body}`].filter(Boolean).join(" · "); }} /> : null}
                {dna.distinctive.map((f, i) => <FactRow key={`d${i}`} label="Elemento distintivo" f={f} />)}
                {dna.opportunities.map((f, i) => <FactRow key={`o${i}`} label="Opportunità" f={f} />)}
              </tbody>
            </table>
          </div>
          {dna.warnings.length ? <div className="mt-4"><Alert tone="warning" icon={<TriangleAlert />} title="Da verificare"><ul className="mt-1 list-disc pl-4">{dna.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></Alert></div> : null}
          {pdata.timings ? <p className="mt-3 text-xs text-muted">Tempi: {Object.entries(pdata.timings).map(([k, v]) => `${k} ${v} ms`).join(" · ")}</p> : null}
        </Card>
      ) : null}

      <section id="qa" className="card grid gap-4">
        <div className="panel-title !mb-0">
          <div className="flex items-center gap-2"><ShieldCheck className="size-4 text-muted" aria-hidden /><h2>Controllo qualità</h2></div>
          <form action={qaAction} className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="projectId" value={id} />
            <label className="inline-flex items-center gap-2 !font-normal"><input type="checkbox" name="screenshots" defaultChecked /> Screenshot desktop/mobile e controlli nel browser</label>
            <SubmitButton className="btn btn-primary btn-sm" pendingLabel="Controllo in corso…"><PlayCircle aria-hidden />Esegui QA</SubmitButton>
          </form>
        </div>
        {qa?.dimensions ? (
          <>
            <ReadinessPanel r={ready} />
            <IndicatorNote />
            <p className="text-[13px] text-fg-2"><strong>Punteggio {qa.score}</strong> tecnico complessivo / soglia {qa.threshold} — {qa.passed ? <span className="font-medium text-success">QA tecnico superato</span> : <span className="font-medium text-danger">QA tecnico bloccato</span>} <span className="text-muted">(v{qa.specVersion}, browser: {qa.browser}{qa.browserNote ? `, ${qa.browserNote}` : ""}, {fmtDate(qa.createdAt)})</span></p>
            <DimensionCards qa={qa} />
            <DimensionIssues qa={qa} />
            {qa.screenshots.length ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8" aria-label="Screenshot della Visual QA">
                {qa.screenshots.map((x) => (
                  <a key={x.assetId} href={`/api/assets/${x.assetId}`} target="_blank" rel="noreferrer" className="group grid gap-1.5 no-underline">
                    <span className={`block overflow-hidden rounded-lg border border-border bg-surface-2 ${x.viewport === "mobile" ? "aspect-[9/16]" : "aspect-[4/5]"}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/api/assets/${x.assetId}`} alt={`${x.viewport} ${x.name}`} className="size-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]" />
                    </span>
                    <span className="text-xs text-muted">{x.viewport === "mobile" ? "Mobile 390" : "Desktop 1440"} · {x.name}</span>
                  </a>
                ))}
              </div>
            ) : null}
            <ReviewPanel projectId={id} specVersion={ready.specVersion} review={reviewState.current} history={reviewState.history} />
          </>
        ) : qa ? (
          <>
            <Alert tone="warning" icon={<TriangleAlert />} title="Report legacy (un solo punteggio)">Questo report è precedente al QA commerciale a sei dimensioni: rieseguire il QA per valutare funzionalità, estetica, brand, testi, vendibilità e compatibilità Shopify.</Alert>
            <div className="flex flex-col gap-4 rounded-xl bg-surface-2 p-4 sm:flex-row sm:items-center">
              <ScoreRing score={qa.score} threshold={qa.threshold} size={64} />
              <div className="min-w-0 flex-1">
                <p className="text-[14px]"><strong>Punteggio {qa.score}</strong> / soglia {qa.threshold} — {qa.passed ? <span className="font-medium text-success">superato</span> : <span className="font-medium text-danger">bloccato</span>} <span className="text-muted">(v{qa.specVersion}, browser: {qa.browser}{qa.browserNote ? `, ${qa.browserNote}` : ""})</span></p>
                {(qa.checks.distinct?.detail || qa.metrics?.coherence !== undefined) && (
                  <p className="mt-1 text-xs text-muted">
                    {qa.metrics?.coherence !== undefined && <>Coerenza con il brand: {qa.metrics.coherence}/100. </>}
                    {qa.checks.distinct?.detail}
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">{Object.entries(qa.checks).map(([k, v]) => <span key={k} title={v.detail} className={`badge badge-dot ${v.ok ? "badge-success" : "badge-danger"}`}>{k} {v.ok ? "ok" : "ko"}</span>)}</div>
            {qa.issues.length ? (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Gravità</th><th>Controllo</th><th>Problema</th><th>Dove</th></tr></thead>
                  <tbody>{qa.issues.map((i, n) => <tr key={n}><td><span className={`badge ${SEV[i.severity]?.[1] ?? "badge"}`}>{SEV[i.severity]?.[0] ?? i.severity}</span></td><td className="text-muted">{i.check}</td><td>{i.message}</td><td className="text-xs text-muted">{i.where}</td></tr>)}</tbody>
                </table>
              </div>
            ) : <Alert tone="success">Nessun problema rilevato.</Alert>}
            {qa.screenshots.length ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {qa.screenshots.map((x) => (
                  <a key={x.assetId} href={`/api/assets/${x.assetId}`} target="_blank" rel="noreferrer" className="group grid gap-1.5 no-underline">
                    <span className={`block overflow-hidden rounded-lg border border-border bg-surface-2 ${x.viewport === "mobile" ? "aspect-[9/16]" : "aspect-[4/5]"}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/api/assets/${x.assetId}`} alt={`${x.viewport} ${x.name}`} className="size-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]" />
                    </span>
                    <span className="text-xs text-muted">{x.viewport === "mobile" ? "Mobile" : "Desktop"} · {x.name}</span>
                  </a>
                ))}
              </div>
            ) : null}
            <ReadinessPanel r={ready} />
          </>
        ) : <EmptyState icon={<ShieldCheck />} title="QA non ancora eseguito" description="Il QA commerciale valuta sei dimensioni (funzionale, visiva, brand, testi, vendibilità, Shopify) e cattura gli screenshot reali a 1440 e 390 px." />}
      </section>

      <Card id="export" title="Esporta per Shopify" description="Tema Online Store 2.0 (Liquid, template JSON, impostazioni, traduzioni) validato con Theme Check nei test. I prodotti dimostrativi sono esclusi dal CSV salvo richiesta; senza prezzo documentato restano in bozza.">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {([
            [`/api/projects/${id}/export?type=bundle`, "Pacchetto completo (.zip)", "Tema, CSV e documentazione", Package, true],
            [`/api/projects/${id}/export?type=theme`, "Solo tema (.zip)", "Da caricare come tema non pubblicato", Download, false],
            [`/api/projects/${id}/export?type=csv`, "CSV prodotti", "Solo prodotti reali del brand", FileSpreadsheet, false],
            [`/api/projects/${id}/export?type=csv&demo=1`, "CSV con prodotti demo", "Include segnaposto dimostrativi", FileSpreadsheet, false],
          ] as const).map(([href, label, desc, I, primary]) => (
            <a key={href} href={href} className={`group flex items-start gap-3 rounded-xl border p-4 no-underline transition-all hover:-translate-y-0.5 hover:shadow-card ${primary ? "border-accent/40 bg-accent-soft" : "border-border bg-surface"}`}>
              <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${primary ? "bg-accent text-accent-fg" : "bg-surface-2 text-fg-2"}`}><I className="size-[18px]" aria-hidden /></span>
              <span className="min-w-0"><span className="block text-[13.5px] font-semibold">{label}</span><span className="block text-xs text-muted">{desc}</span></span>
            </a>
          ))}
        </div>
      </Card>

      <Card id="production" title="Produzione Shopify (approvazione umana)">
        <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
          <div className="grid content-start gap-3 text-[13px] text-fg-2">
            <p>Il tema viene caricato come tema <strong>non pubblicato</strong> nello store di trasferimento del cliente, solo dopo questa approvazione e solo dall’operatore con Shopify CLI autenticata:</p>
            <code className="block !p-3 break-all">npm run shopify:push -- --project {id} --store nome.myshopify.com</code>
            <p className="text-muted">Nessuna pubblicazione, prodotto, ordine o pagamento viene creato automaticamente.</p>
            {pdata.productionApproval ? (
              <Alert tone={spec && pdata.productionApproval.specVersion !== spec.version ? "warning" : "success"} icon={<ShieldCheck />}>
                Approvato v{pdata.productionApproval.specVersion} per {pdata.productionApproval.store} il {fmtDate(pdata.productionApproval.at)}{spec && pdata.productionApproval.specVersion !== spec.version ? " — attenzione: esiste una versione più recente, riapprovare" : ""}.
              </Alert>
            ) : null}
            {pdata.productionApproval && spec && pdata.productionApproval.specVersion === spec.version ? (
              <div className="grid gap-2 rounded-xl border border-border bg-surface p-3" data-testid="install-link">
                <p className="font-medium text-fg">Installazione da link (senza CLI)</p>
                <p className="text-muted">Link temporaneo ({INSTALL_LINK_TTL_MIN} min) al tema v{spec.version}: in Shopify, Negozio online → Temi → Aggiungi tema, oppure Admin API <code>themeCreate</code> con ruolo non pubblicato.</p>
                {installLink ? <><code className="block !p-2 break-all">{installUrl}</code><CopyButton text={installUrl} /></> : null}
                <form action={installLinkAction}><input type="hidden" name="projectId" value={id} /><SubmitButton className="btn btn-secondary btn-sm" pendingLabel="Creo…">{installLink ? "Nuovo link" : "Crea link d’installazione"}</SubmitButton></form>
              </div>
            ) : null}
          </div>
          <form action={productionApprovalAction} className="grid gap-3 rounded-xl border border-border bg-surface-2 p-4">
            <input type="hidden" name="projectId" value={id} />
            <label className="field">Store di trasferimento<input name="store" placeholder="nome-cliente.myshopify.com" required pattern="[a-z0-9][a-z0-9-]{1,60}\.myshopify\.com" /></label>
            <fieldset className="grid gap-2"><legend className="mb-1 text-[13px] font-medium text-fg-2">Verifiche obbligatorie</legend>
              {REQUIRED_CHECKS.map((c) => <label key={c} className="flex items-start gap-2 !font-normal"><input type="checkbox" name="checks" value={c} required className="mt-0.5" /> {c}</label>)}
            </fieldset>
            <label className="field">Nota<input name="note" required minLength={5} /></label>
            <div><SubmitButton className="btn btn-primary" pendingLabel="Approvo…"><ShoppingBag aria-hidden />Approva v{spec?.version} per la produzione</SubmitButton></div>
          </form>
        </div>
      </Card>

      <section id="sales" className="card grid gap-4">
        <div className="panel-title !mb-0">
          <div><h2>Materiali di vendita</h2>{sales ? <p className="mt-0.5 text-[13px] text-muted"><StatusBadge status={sales.status} /> · {fmtDate(sales.createdAt)} · <Link className="link" href="/dashboard/sales">approva da “Materiali di vendita”</Link></p> : null}</div>
          <form action={salesAction}><input type="hidden" name="projectId" value={id} /><SubmitButton className="btn btn-primary btn-sm" pendingLabel="Preparo…"><Sparkles aria-hidden />Prepara materiali</SubmitButton></form>
        </div>
        {sales ? (
          <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
            <div className="grid content-start gap-4">
              {!ready.ready ? <Alert tone="warning" icon={<ShieldCheck />} title="Non pronta per l’invio al cliente">Approvazione e consegna dei materiali restano bloccate finché il progetto non supera il QA commerciale e la revisione visiva umana di questa versione. <a className="link" href="#qa">Vedi i requisiti mancanti</a>.</Alert> : <Alert tone="success" icon={<ShieldCheck />}>Pronta per l’invio al cliente (v{ready.specVersion}): i materiali possono essere approvati da “Materiali di vendita”. Nessun invio automatico.</Alert>}
              {sales.blockers.length ? <Alert tone="danger" icon={<TriangleAlert />} title="Da completare prima dell’invio"><ul className="mt-1 list-disc pl-4">{sales.blockers.map((b) => <li key={b}>{b}</li>)}</ul></Alert> : null}
              <div>
                <div className="mb-1.5 flex items-center justify-between"><span className="text-[13px] font-semibold">Messaggio (bozza, nessun invio automatico)</span><CopyButton text={`Oggetto: ${sales.message.subject}\n\n${sales.message.body}`} /></div>
                <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-surface-2 p-4 font-sans text-[13px] leading-relaxed">{`Oggetto: ${sales.message.subject}\n\n${sales.message.body}`}</pre>
                <p className="mt-1.5 text-xs text-muted">{sales.message.channelNote}</p>
              </div>
            </div>
            <div className="grid content-start gap-4">
              {sales.mockupAssetId ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/assets/${sales.mockupAssetId}`} alt="Mockup desktop e mobile" className="w-full rounded-lg border border-border" />
              ) : null}
              <div>
                <div className="mb-1.5 text-[13px] font-semibold">Osservazioni verificabili</div>
                <ul className="grid gap-1.5 text-[13px]">{sales.observations.map((o, i) => <li key={i} className="rounded-lg bg-surface-2 px-3 py-2">{o.text} <span className="text-xs text-muted">({o.source})</span></li>)}</ul>
              </div>
            </div>
          </div>
        ) : <p className="muted">Nessun materiale preparato.</p>}
      </section>
    </>
  );
}
