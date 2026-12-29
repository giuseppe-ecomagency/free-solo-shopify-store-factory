import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, authMode, verifySession } from "./lib/auth";

const PUBLIC_API = [/^\/api\/login$/, /^\/api\/radar$/, /^\/api\/assets\/[0-9a-f-]{36}$/, /^\/api\/worker$/, /^\/api\/worker\/tick$/, /^\/api\/theme\/[A-Za-z0-9_-]{32}(\/[a-z0-9-]{1,60}\.zip|\/f\/[a-z]+\/[A-Za-z0-9_.-]{1,120})?$/];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC_API.some((r) => r.test(pathname))) return NextResponse.next();
  const mode = authMode();
  if (mode === "open-dev") return NextResponse.next();
  if (mode === "locked") return new NextResponse("Dashboard bloccata: configurare ADMIN_PASSWORD e SESSION_SECRET.", { status: 503 });
  const user = await verifySession(req.cookies.get(COOKIE)?.value);
  if (user) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "non autenticato" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = `?next=${encodeURIComponent(pathname)}`;
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/dashboard/:path*", "/api/:path*"] };
