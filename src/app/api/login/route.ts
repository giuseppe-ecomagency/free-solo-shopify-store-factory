import { NextResponse } from "next/server";
import { COOKIE, signSession, timingSafeEqualStr } from "@/lib/auth";
import { audit } from "@/lib/db";

/** Relative redirect: keeps the host the browser used (cookies stay valid behind proxies). */
const seeOther = (location: string) => new NextResponse(null, { status: 303, headers: { location } });

const attempts = new Map<string, { n: number; until: number }>();

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const a = attempts.get(ip);
  if (a && a.until > Date.now()) return NextResponse.json({ error: "Troppi tentativi, riprova tra qualche minuto" }, { status: 429 });
  const form = await req.formData();
  const pw = String(form.get("password") ?? "");
  const next = String(form.get("next") ?? "/dashboard");
  if (!process.env.ADMIN_PASSWORD || !timingSafeEqualStr(pw, process.env.ADMIN_PASSWORD)) {
    const n = (a?.n ?? 0) + 1;
    attempts.set(ip, { n, until: n >= 5 ? Date.now() + 10 * 60_000 : 0 });
    await audit("auth.fail", null, ip, "anonymous");
    return seeOther(`/login?error=1&next=${encodeURIComponent(next)}`);
  }
  attempts.delete(ip);
  const res = seeOther(/^\/(?![/\\])/.test(next) ? next : "/dashboard");
  res.cookies.set(COOKIE, await signSession("admin"), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 12 * 3600 });
  await audit("auth.login", null, ip, "admin");
  return res;
}
