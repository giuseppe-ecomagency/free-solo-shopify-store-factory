/**
 * Delivery path: the seven steps between "preview generated" and "theme approved for the client's store",
 * with ONE next action. Pure function (no I/O): the project page feeds it with state it already loads.
 *
 * It does not add a new gate: every step is derived from existing facts (spec, preview link, QA report,
 * ready-to-send gate, human review, sales assets, production approval). A step bound to a spec version
 * is done only for the CURRENT version, exactly like the gates it summarises.
 */
import type { Readiness } from "./dimensions";

export type PathStepKey = "generate" | "link" | "qa" | "fixes" | "review" | "sales" | "production";

export interface PathStep {
  key: PathStepKey;
  label: string;
  done: boolean;
  /** why it is not done (or what was verified) */
  detail?: string;
  /** in-page anchor of the section where the step is completed */
  href: string;
  /** label of the action that completes the step */
  cta: string;
}

export interface DeliveryPath {
  steps: PathStep[];
  done: number;
  total: number;
  percent: number;
  /** first step still open, in order: the single next action */
  next: PathStep | null;
}

export interface PathInput {
  /** current spec version, null when nothing has been generated yet */
  specVersion: number | null;
  /** an active (not revoked) preview link exists */
  hasLink: boolean;
  readiness: Readiness;
  /** latest sales assets, if any */
  sales?: { status: string; specVersion?: number } | null;
  /** latest production approval, if any */
  approval?: { specVersion: number; store: string } | null;
}

const item = (r: Readiness, key: string) => r.checklist.find((c) => c.key === key);

export function deliveryPath(input: PathInput): DeliveryPath {
  const { specVersion: v, readiness: r } = input;
  const generated = v != null;
  const qa = item(r, "qa");
  const browser = item(r, "browser");
  const review = item(r, "review");
  const qaDone = generated && !!qa?.ok && !!browser?.ok;
  // automated requirements still open (everything in the gate except "was the QA run" and the human review)
  const open = r.checklist.filter((c) => !c.ok && c.key !== "qa" && c.key !== "browser" && c.key !== "review");
  const fixesDone = qaDone && open.length === 0;
  const reviewDone = generated && !!review?.ok;
  const salesCurrent = !!input.sales && (input.sales.specVersion == null || input.sales.specVersion === v);
  const salesDone = generated && r.ready && salesCurrent && input.sales?.status === "approvato";
  const approvalDone = generated && !!input.approval && input.approval.specVersion === v;

  const steps: PathStep[] = [
    { key: "generate", label: "Anteprima generata", done: generated, detail: generated ? `v${v}` : "Nessuna versione generata", href: "#link", cta: "Rigenera" },
    { key: "link", label: "Link condivisibile attivo", done: generated && input.hasLink, detail: input.hasLink ? undefined : "Nessun link attivo: l’anteprima non è visibile", href: "#link", cta: "Crea il link" },
    {
      key: "qa", label: "Controllo qualità con browser", done: qaDone, href: "#qa", cta: "Esegui il QA",
      detail: qaDone ? `v${v}` : !qa?.ok ? (qa?.detail ?? "Eseguire il QA") : (browser?.detail ?? "Eseguire il QA con il browser"),
    },
    {
      key: "fixes", label: "Requisiti automatici soddisfatti", done: fixesDone, href: "#qa", cta: "Vedi cosa correggere",
      detail: fixesDone ? undefined : !qaDone ? "Disponibile dopo il QA" : `${open.length} da sistemare: ${open[0].label}${open[0].detail ? ` (${open[0].detail})` : ""}`,
    },
    { key: "review", label: "Revisione visiva umana", done: reviewDone, detail: review?.detail, href: "#review", cta: "Registra la revisione" },
    {
      key: "sales", label: "Materiali di vendita approvati", done: salesDone, href: "#sales", cta: input.sales && salesCurrent ? "Approva i materiali" : "Prepara i materiali",
      detail: salesDone ? undefined : !input.sales ? "Nessun materiale preparato" : !salesCurrent ? `Materiali preparati per v${input.sales.specVersion}: riprepararli per v${v ?? "?"}` : !r.ready ? "Approvazione bloccata finché l’anteprima non è pronta per l’invio" : "Materiali in bozza: da approvare",
    },
    {
      key: "production", label: "Approvazione per lo store Shopify", done: approvalDone, href: "#production", cta: "Approva per la produzione",
      detail: approvalDone ? input.approval!.store : input.approval ? `Approvata v${input.approval.specVersion}: riapprovare v${v ?? "?"}` : "Dopo la conferma scritta del cliente",
    },
  ];
  const done = steps.filter((s) => s.done).length;
  return { steps, done, total: steps.length, percent: Math.round((done / steps.length) * 100), next: steps.find((s) => !s.done) ?? null };
}

/** What the pages already load about a project, mapped to the input of deliveryPath (one mapping for the project page and the lists). */
export interface PathFacts {
  /** current spec version; 0/null/undefined = never generated */
  specVersion?: number | null;
  hasLink: boolean;
  readiness: Readiness;
  /** `data` of the latest sales_assets row */
  sales?: { status: string; specVersion?: number } | null;
  /** `data` of the projects row (holds the production approval) */
  projectData?: unknown;
}
export function pathInput(f: PathFacts): PathInput {
  const approval = (f.projectData as { productionApproval?: { specVersion: number; store: string } } | null | undefined)?.productionApproval;
  return {
    specVersion: f.specVersion || null,
    hasLink: f.hasLink,
    readiness: f.readiness,
    sales: f.sales ? { status: f.sales.status, specVersion: f.sales.specVersion } : null,
    approval: approval ?? null,
  };
}

/** Who has to move for the next step: the operator now, someone else (generation running, client confirmation), nobody. */
export type PathAttention = "operator" | "waiting" | "done";
const GENERATING = new Set(["created", "queued", "generating"]);
export function pathAttention(path: DeliveryPath, projectStatus?: string): PathAttention {
  if (!path.next) return "done";
  if (path.next.key === "generate" && GENERATING.has(projectStatus ?? "")) return "waiting";
  // the production approval follows the client's written confirmation: nothing to do until it arrives
  if (path.next.key === "production") return "waiting";
  return "operator";
}

/** Short text for list rows ("3/7 · next step"): the action of the next step, or who is being waited for. */
export function pathSummary(path: DeliveryPath, projectStatus?: string): { count: string; label: string; attention: PathAttention } {
  const attention = pathAttention(path, projectStatus);
  const next = path.next;
  const label = !next ? "Pronta" : next.key === "generate" ? (attention === "waiting" ? "Generazione in corso" : "Primo passo: genera l’anteprima") : next.key === "production" ? "Attesa conferma del cliente" : next.cta;
  return { count: `${path.done}/${path.total}`, label, attention };
}

export type PathRow = { path: DeliveryPath; status?: string };
/** "Da fare adesso": only the rows whose next step is an operator action. */
export const needsOperator = (row: PathRow) => pathAttention(row.path, row.status) === "operator";
/** Order by progress, least advanced first; `desc` puts the closest to delivery first. Stable for equal progress. */
export function byProgress<T extends PathRow>(rows: T[], dir: "asc" | "desc" = "asc"): T[] {
  return rows.map((r, i) => [r, i] as const).sort((a, b) => (dir === "asc" ? a[0].path.done - b[0].path.done : b[0].path.done - a[0].path.done) || a[1] - b[1]).map(([r]) => r);
}
