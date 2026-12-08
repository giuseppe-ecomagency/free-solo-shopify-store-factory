/**
 * Single-operator authentication with HMAC-signed session cookie (Web Crypto, works in proxy and routes).
 * - ADMIN_PASSWORD + SESSION_SECRET required in production; without them the dashboard is locked.
 * - In development without ADMIN_PASSWORD, access is open (local only) and flagged in the UI.
 */
export const COOKIE = "fs_session";
const enc = new TextEncoder();

async function key() {
  const secret = process.env.SESSION_SECRET || (process.env.NODE_ENV === "production" ? "" : "dev-insecure-secret");
  if (!secret) throw new Error("SESSION_SECRET mancante");
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
const b64 = (buf: ArrayBuffer) => Buffer.from(buf).toString("base64url");

export async function signSession(user: string, ttlHours = 12) {
  const payload = `${user}.${Date.now() + ttlHours * 3600_000}`;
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
  const [user, exp] = payload.split(".");
  return Number(exp) > Date.now() ? user : null;
}

export function authMode(): "open-dev" | "password" | "locked" {
  if (process.env.ADMIN_PASSWORD && (process.env.SESSION_SECRET || process.env.NODE_ENV !== "production")) return "password";
  return process.env.NODE_ENV === "production" ? "locked" : "open-dev";
}

export function timingSafeEqualStr(a: string, b: string) {
  const x = enc.encode(a), y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}
