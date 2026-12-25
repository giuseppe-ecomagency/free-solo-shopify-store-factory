/**
 * Delivery path of MANY projects (I/O side of path.ts) for the dashboard lists.
 * A fixed number of queries whatever the number of projects: latest QA report per project, latest sales assets
 * per project, active preview links, human reviews, thresholds. No query per row.
 */
import { repo } from "../db";
import type { Row } from "../db/schema";
import { deliveryPath, pathInput, type DeliveryPath } from "./path";
import { projectScope, readinessMany } from "./review";

export interface DeliveryPathsOpts {
  /** active preview rows already loaded by the caller (saves one query) */
  previews?: Row[];
}

/** `projects`: rows of the projects table (id, spec_version, data). Returns one path per project id. */
export async function deliveryPaths(projects: Row[], opts: DeliveryPathsOpts = {}): Promise<Map<string, DeliveryPath>> {
  const out = new Map<string, DeliveryPath>();
  if (!projects.length) return out;
  const scope = projectScope(projects.map((p) => String(p.id)));
  const [ready, sales, previews] = await Promise.all([
    readinessMany(projects),
    repo().latestPer("sales_assets", "project_id", scope),
    opts.previews ? Promise.resolve(opts.previews) : repo().list("previews", { where: { ...scope, revoked: 0 } }),
  ]);
  const salesOf = new Map(sales.map((a) => [String(a.project_id), a.data as { status: string; specVersion?: number }]));
  const linked = new Set(previews.filter((p) => !Number(p.revoked)).map((p) => String(p.project_id)));
  for (const p of projects) {
    const pid = String(p.id);
    out.set(pid, deliveryPath(pathInput({ specVersion: Number(p.spec_version) || null, hasLink: linked.has(pid), readiness: ready.get(pid)!, sales: salesOf.get(pid), projectData: p.data })));
  }
  return out;
}
