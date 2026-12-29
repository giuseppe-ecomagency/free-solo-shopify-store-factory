/**
 * Public, throttled worker tick for an external free scheduler (Cloudflare Workers cron).
 * No secret is shared: anyone may call it, but it runs at most once every TICK_MIN minutes and only
 * processes jobs already queued by operators (on Vercel: generation and sales materials; browser QA
 * stays with the GitHub Actions worker). Returns 429 when called too early.
 */
import { NextResponse } from "next/server";
import { processQueue, getSetting } from "@/lib/queue/engine";
import { TENANT, repo } from "@/lib/db";

// settings written without an audit entry (a tick every few minutes would flood the audit log)
const put = (key: string, v: unknown) => repo().upsert("settings", { tenant_id: TENANT(), key, value: { v } }, ["tenant_id", "key"]);

export const maxDuration = 300;
const TICK_MIN = 5;

export async function GET() {
  const last = await getSetting<number>("worker_tick_at", 0);
  if (Date.now() - last < TICK_MIN * 60_000) return NextResponse.json({ ok: false, reason: "troppo presto", next: new Date(last + TICK_MIN * 60_000).toISOString() }, { status: 429 });
  await put("worker_tick_at", Date.now());
  const res = await processQueue({ maxJobs: 5 });
  await put("worker_tick_heartbeat", { at: new Date().toISOString(), source: "cloudflare-cron", ...res });
  return NextResponse.json({ ok: true, ...res });
}
export const POST = GET;
