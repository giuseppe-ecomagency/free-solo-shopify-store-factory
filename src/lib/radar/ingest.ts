/**
 * Client Radar → Store Factory push API (server-to-server, token protected).
 * Radar (or a script next to it) POSTs profiles it already holds; the factory scores and dedups them
 * as leads and, only if asked, queues previews with a priority derived from the lead score.
 * GET returns approved handoff rows (preview link + message draft, never sent automatically).
 */
import { z } from "zod";
import { TENANT, audit, repo } from "../db";
import { createBatch, getSetting } from "../queue/engine";
import type { SalesAssets } from "../sales/engine";
import { importLeads, radarRef, toSourceInput, type RadarProfile } from "./adapter";

const str = (max: number) => z.string().trim().max(max);
export const RadarProfileIn = z.object({
  name: str(200).min(1),
  platform: str(40).default("web"),
  username: str(120).optional(),
  url: z.url().max(500),
  followers: z.number().int().nonnegative().nullable().optional(),
  followers_date: str(40).optional(),
  sector: str(120).optional(),
  category: str(120).optional(),
  region: str(80).optional(),
  province: str(80).optional(),
  city: str(80).optional(),
  website: str(500).optional(),
  ecommerce: str(40).optional(),
  site_status: str(80).optional(),
  score: z.number().min(0).max(1000).nullable().optional(),
  contactable: str(80).optional(),
  reliability: str(80).optional(),
  source: str(120).optional(),
  servizi_vendibili: str(500).optional(),
  motivazioni: str(1000).optional(),
});
export const IngestBody = z.object({
  profiles: z.array(z.unknown()).min(1).max(200),
  generate: z.boolean().default(false),
  mode: z.enum(["express", "advanced"]).default("express"),
});

/** Higher lead score → lower number = processed first. */
export function priorityFromScore(score: number) {
  return score >= 70 ? 1 : score >= 55 ? 2 : score >= 40 ? 4 : 6;
}

export async function ingestRadar(raw: unknown) {
  const body = IngestBody.parse(raw);
  const valid: RadarProfile[] = [];
  const invalid: { index: number; error: string }[] = [];
  body.profiles.forEach((p, index) => {
    const r = RadarProfileIn.safeParse(p);
    if (r.success) valid.push(r.data as RadarProfile);
    else invalid.push({ index, error: r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ").slice(0, 200) });
  });
  const res = await importLeads(valid);
  const queued: Record<number, number> = {};
  let duplicates = 0;
  if (body.generate && valid.length) {
    const minScore = await getSetting("radar_auto_min_score", 40);
    const r = repo();
    const byPriority = new Map<number, RadarProfile[]>();
    for (const p of valid) {
      const lead = await r.get("leads", { tenant_id: TENANT(), source: "client-radar", external_ref: radarRef(p) });
      if (!lead || lead.status === "non contattare" || Number(lead.score) < minScore) continue;
      const pr = priorityFromScore(Number(lead.score));
      byPriority.set(pr, [...(byPriority.get(pr) ?? []), p]);
      await r.update("leads", { id: lead.id }, { status: "anteprima in coda" });
    }
    for (const [pr, list] of byPriority) {
      const b = await createBatch(`Radar API p${pr} ${new Date().toISOString().slice(0, 10)}`, list.map(toSourceInput), { mode: body.mode, priority: pr });
      queued[pr] = b.created;
      duplicates += b.duplicates;
    }
  }
  await audit("radar.ingest", null, { ...res, invalid: invalid.length, queued, duplicates }, "client-radar");
  return { ...res, invalid, queued, duplicates };
}

export async function handoffRows(limit = 500) {
  const r = repo();
  // only approved materials whose project is still "ready to send" (Commercial QA gate + human review)
  const { sendableApprovedAssets } = await import("../sales/engine");
  const assets = await sendableApprovedAssets(limit);
  const out = [];
  for (const a of assets) {
    const d = a.data as SalesAssets;
    const p = await r.get("projects", { id: a.project_id });
    const radar = (p?.data as { input?: { radarRef?: string } })?.input?.radarRef;
    out.push({ radarRef: radar ?? null, name: String(p?.name ?? ""), previewUrl: d.previewUrl, observations: d.observations.map((o) => o.text), message: d.message.body, status: "bozza da approvare" });
  }
  return out;
}
