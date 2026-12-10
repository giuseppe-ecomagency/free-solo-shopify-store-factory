import { cookies } from "next/headers";
import { COOKIE, authMode, verifySession } from "./auth";

/** Defence in depth: server actions re-check the session even though proxy.ts protects /dashboard. */
export async function requireOperator() {
  const mode = authMode();
  if (mode === "open-dev") return "dev";
  if (mode === "locked") throw new Error("Dashboard bloccata: configurare ADMIN_PASSWORD e SESSION_SECRET");
  const user = await verifySession((await cookies()).get(COOKIE)?.value);
  if (!user) throw new Error("Sessione scaduta: accedi di nuovo");
  return user;
}

export const fmtDate = (s: unknown) => (s ? new Date(String(s)).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" }) : "—");
export const s = (v: unknown) => (v == null ? "" : String(v));

/** Latest QA screenshot per project (desktop home preferred) → `/api/assets/<id>` URL. Real captures only, no placeholders. */
export async function latestScreens(limit = 400): Promise<Map<string, { desktop?: string; mobile?: string; score: number; passed: boolean; at: string }>> {
  const { TENANT, repo } = await import("./db");
  const rows = await repo().list("qa_reports", { where: { tenant_id: TENANT() }, order: "created_at desc", limit });
  const out = new Map<string, { desktop?: string; mobile?: string; score: number; passed: boolean; at: string }>();
  for (const q of rows) {
    const pid = String(q.project_id);
    const shots = ((q.data as { screenshots?: { name: string; assetId: string; viewport: string }[] })?.screenshots ?? []);
    const prev = out.get(pid);
    if (prev?.desktop) continue;
    const d = shots.find((x) => x.viewport === "desktop" && x.name === "home");
    const m = shots.find((x) => x.viewport === "mobile" && x.name === "home");
    if (!prev) out.set(pid, { desktop: d && `/api/assets/${d.assetId}`, mobile: m && `/api/assets/${m.assetId}`, score: Number(q.score), passed: !!Number(q.passed), at: String(q.created_at) });
    else if (d) out.set(pid, { ...prev, desktop: `/api/assets/${d.assetId}`, mobile: prev.mobile ?? (m && `/api/assets/${m.assetId}`) });
  }
  return out;
}

/** Request-time clock for server components (pages are dynamic; kept out of render for the purity lint). */
export const nowMs = () => Date.now();
