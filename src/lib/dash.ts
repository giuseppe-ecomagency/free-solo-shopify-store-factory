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
