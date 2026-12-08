/**
 * Shopify Production step (human-gated). Pushes the compiled theme to the Client Transfer Store as an
 * UNPUBLISHED theme using the official Shopify CLI. Never publishes, never touches products, orders or payments.
 * Preconditions (all enforced): explicit production approval recorded in the dashboard for this exact spec
 * version and store, Shopify CLI installed and authenticated by the operator, store domain *.myshopify.com.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { TENANT, audit, nowIso, repo } from "../db";
import { latestSpec } from "../pipeline";
import { compileTheme } from "./compile";

export interface ProductionApproval {
  store: string;
  specVersion: number;
  note: string;
  checks: string[];
  at: string;
  by: string;
}

export const STORE_RE = /^[a-z0-9][a-z0-9-]{1,60}\.myshopify\.com$/;
export const REQUIRED_CHECKS = ["contratto o conferma scritta del cliente", "testi, prezzi e immagini approvati dal cliente", "store di trasferimento creato dall'operatore"];

export async function recordProductionApproval(projectId: string, a: Omit<ProductionApproval, "at">) {
  if (!STORE_RE.test(a.store)) throw new Error("Dominio store non valido (atteso nome.myshopify.com)");
  const missing = REQUIRED_CHECKS.filter((c) => !a.checks.includes(c));
  if (missing.length) throw new Error(`Conferme mancanti: ${missing.join("; ")}`);
  if (a.note.trim().length < 5) throw new Error("Nota di approvazione obbligatoria");
  const r = repo();
  const p = await r.get("projects", { id: projectId, tenant_id: TENANT() });
  if (!p) throw new Error("Progetto non trovato");
  const approval: ProductionApproval = { ...a, at: nowIso() };
  await r.update("projects", { id: projectId }, { data: { ...(p.data as object), productionApproval: approval }, updated_at: nowIso() });
  await audit("production.approve", projectId, { store: a.store, specVersion: a.specVersion, note: a.note.slice(0, 200) }, a.by);
  return approval;
}

export async function pushThemeToTransferStore(projectId: string, opts: { store: string; dryRun?: boolean }) {
  const r = repo();
  const p = await r.get("projects", { id: projectId, tenant_id: TENANT() });
  if (!p) throw new Error("Progetto non trovato");
  const approval = (p.data as { productionApproval?: ProductionApproval }).productionApproval;
  const spec = await latestSpec(projectId);
  if (!spec) throw new Error("Spec non trovata");
  if (!approval) throw new Error("Nessuna approvazione di produzione registrata: approvare dalla dashboard");
  if (approval.store !== opts.store) throw new Error(`Lo store approvato è ${approval.store}, non ${opts.store}`);
  if (approval.specVersion !== spec.version) throw new Error(`Approvata la versione v${approval.specVersion}, ma l'ultima è v${spec.version}: riapprovare`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fs-theme-"));
  for (const [file, content] of Object.entries(compileTheme(spec))) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), content);
  }
  const args = ["theme", "push", "--unpublished", "--store", opts.store, "--path", dir, "--theme", `Free Solo – ${spec.brand.name} v${spec.version}`.slice(0, 50), "--json"];
  if (opts.dryRun) return { dir, command: `shopify ${args.join(" ")}`, executed: false };
  const cli = spawnSync("shopify", ["version"], { encoding: "utf8" });
  if (cli.status !== 0) throw new Error("Shopify CLI non installata o non nel PATH (npm i -g @shopify/cli: richiede autorizzazione per installazione globale)");
  const res = spawnSync("shopify", args, { encoding: "utf8", timeout: 300_000 });
  await audit("production.push", projectId, { store: opts.store, version: spec.version, status: res.status, out: (res.stdout || res.stderr || "").slice(0, 300) });
  if (res.status !== 0) throw new Error(`shopify theme push fallito: ${(res.stderr || res.stdout).slice(0, 500)}`);
  return { dir, command: `shopify ${args.join(" ")}`, executed: true, output: res.stdout };
}
