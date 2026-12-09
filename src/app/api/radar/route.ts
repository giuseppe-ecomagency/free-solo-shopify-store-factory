import { NextResponse } from "next/server";
import { timingSafeEqualStr } from "@/lib/auth";
import { handoffRows, ingestRadar } from "@/lib/radar/ingest";
import { loginBlocked, recordFailure } from "@/lib/security/login-throttle";

/** Server-to-server API for Client Radar. Disabled unless RADAR_API_TOKEN (≥32 chars) is set. */
async function auth(req: Request) {
  const token = process.env.RADAR_API_TOKEN ?? "";
  if (token.length < 32) return NextResponse.json({ error: "API Radar disattivata: configurare RADAR_API_TOKEN (≥32 caratteri)" }, { status: 503 });
  const client = `radar:${req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "?"}`;
  if (await loginBlocked(client)) return NextResponse.json({ error: "troppi tentativi" }, { status: 429 });
  const bearer = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!timingSafeEqualStr(bearer, token)) {
    await recordFailure(client);
    return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  }
  return null;
}

export async function POST(req: Request) {
  const denied = await auth(req);
  if (denied) return denied;
  if (Number(req.headers.get("content-length") ?? 0) > 2_000_000) return NextResponse.json({ error: "richiesta troppo grande" }, { status: 413 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON non valido" }, { status: 400 });
  }
  try {
    return NextResponse.json(await ingestRadar(body));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message.slice(0, 500) }, { status: 400 });
  }
}

export async function GET(req: Request) {
  const denied = await auth(req);
  if (denied) return denied;
  return NextResponse.json({ rows: await handoffRows() }, { headers: { "cache-control": "no-store" } });
}
