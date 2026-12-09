/**
 * Single-operator authentication with HMAC-signed session cookie (Web Crypto, works in proxy and routes).
 * - ADMIN_PASSWORD + SESSION_SECRET (>= 32 chars) required in production; without them the dashboard is locked.
 * - Cookies carry a session epoch: "esci da tutti i dispositivi" bumps it and invalidates every session.
 * - Login throttling is persisted in the database (works across serverless instances), see login-throttle.ts.
 * - In development without ADMIN_PASSWORD, access is open (local only) and flagged in the UI.
 */
export const COOKIE = "fs_session";
const enc = new TextEncoder();

/** Minimum secret length in production: shorter secrets keep the dashboard locked. */
export const MIN_SECRET_LEN = 32;

async function key() {
  const secret = process.env.SESSION_SECRET || (process.env.NODE_ENV === "production" ? "" : "dev-insecure-secret");
  if (!secret) throw new Error("SESSION_SECRET mancante");
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

/* Session epoch: bumping it (logout everywhere) invalidates every issued cookie. Cached briefly per instance. */
let epochCache: { v: number; at: number } | undefined;
export async function sessionEpoch(): Promise<number> {
  if (epochCache && Date.now() - epochCache.at < 15_000) return epochCache.v;
  const { repo, TENANT } = await import("./db");
  const row = await repo().get("settings", { tenant_id: TENANT(), key: "session_epoch" });
  const v = Number((row?.value as { v?: number } | undefined)?.v ?? 0);
  epochCache = { v, at: Date.now() };
  return v;
}
export async function bumpSessionEpoch() {
  const { repo, TENANT } = await import("./db");
  const v = (await sessionEpoch()) + 1;
  await repo().upsert("settings", { tenant_id: TENANT(), key: "session_epoch", value: { v } }, ["tenant_id", "key"]);
  epochCache = { v, at: Date.now() };
  return v;
}

const b64 = (buf: ArrayBuffer) => Buffer.from(buf).toString("base64url");

export const SESSION_TTL_HOURS = 8;

export async function signSession(user: string, ttlHours = SESSION_TTL_HOURS) {
  const payload = `${user}.${Date.now() + ttlHours * 3600_000}.${await sessionEpoch()}`;
  const sig = await crypto.subtle.sign("HMAC", await key(), enc.encode(payload));
  return `${Buffer.from(payload).toString("base64url")}.${b64(sig)}`;
}

export async function verifySession(token: string | undefined): Promise<string | null> {
  if (!token) return null;
  const [p, s] = token.split(".");
  if (!p || !s) return null;
  const payload = Buffer.from(p, "base64url").toString();
  const ok = await crypto.subtle.verify("HMAC", await key(), Buffer.from(s, "base64url"), enc.encode(payload));
  if (!ok) return null;
  const [user, exp, epoch] = payload.split(".");
  if (!(Number(exp) > Date.now()) || epoch === undefined) return null;
  return Number(epoch) === (await sessionEpoch()) ? user : null;
}

export function authMode(): "open-dev" | "password" | "locked" {
  const prod = process.env.NODE_ENV === "production";
  if (process.env.ADMIN_PASSWORD && (!prod || (process.env.SESSION_SECRET?.length ?? 0) >= MIN_SECRET_LEN)) return "password";
  return process.env.NODE_ENV === "production" ? "locked" : "open-dev";
}

export function timingSafeEqualStr(a: string, b: string) {
  const x = enc.encode(a), y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}
