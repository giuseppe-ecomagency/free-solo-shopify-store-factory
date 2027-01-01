import { NextResponse } from "next/server";
import { COOKIE, SESSION_TTL_HOURS, signSession, timingSafeEqualStr } from "@/lib/auth";
import { audit } from "@/lib/db";
import { verifyOwnerPassword } from "@/lib/security/unico";
import { clearFailures, loginBlocked, recordFailure } from "@/lib/security/login-throttle";

/** Relative redirect: keeps the host the browser used (cookies stay valid behind proxies). */
const seeOther = (location: string) => new NextResponse(null, { status: 303, headers: { location } });

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (await loginBlocked(ip)) {
    await audit("auth.blocked", null, "", "anonymous");
    return seeOther("/login?error=locked");
  }
  const form = await req.formData();
  const pw = String(form.get("password") ?? "");
  const next = String(form.get("next") ?? "/dashboard");
  // Single Free Solo password first; ADMIN_PASSWORD stays as an emergency key if that service is unreachable.
  const sso = await verifyOwnerPassword(String(form.get("email") ?? ""), pw);
  const emergency = !!process.env.ADMIN_PASSWORD && timingSafeEqualStr(pw, process.env.ADMIN_PASSWORD);
  if (sso !== "ok" && !emergency) {
    if (sso === "down") return seeOther(`/login?error=down&next=${encodeURIComponent(next)}`);
    await recordFailure(ip);
    await audit("auth.fail", null, "", "anonymous");
    return seeOther(`/login?error=1&next=${encodeURIComponent(next)}`);
  }
  await clearFailures(ip);
  const res = seeOther(/^\/(?![/\\])/.test(next) ? next : "/dashboard");
  res.cookies.set(COOKIE, await signSession("admin"), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: SESSION_TTL_HOURS * 3600 });
  await audit("auth.login", null, "", "admin");
  return res;
}
