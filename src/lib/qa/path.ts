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
