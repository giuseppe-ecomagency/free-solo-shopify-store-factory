import { NextResponse } from "next/server";
import { processQueue } from "@/lib/queue/engine";
import { COOKIE, verifySession } from "@/lib/auth";
import { timingSafeEqualStr } from "@/lib/auth";

export const maxDuration = 300;

async function authorized(req: Request) {
  const bearer = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (process.env.CRON_SECRET && timingSafeEqualStr(bearer, process.env.CRON_SECRET)) return true;
  const cookie = req.headers.get("cookie")?.match(new RegExp(`${COOKIE}=([^;]+)`))?.[1];
  if (await verifySession(cookie)) return true;
  return !process.env.ADMIN_PASSWORD && process.env.NODE_ENV !== "production";
}

async function run(req: Request) {
  if (!(await authorized(req))) return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  const url = new URL(req.url);
  const res = await processQueue({ maxJobs: Math.min(50, Number(url.searchParams.get("max") ?? 10)) });
  return NextResponse.json(res);
}
export const GET = run;
export const POST = run;
