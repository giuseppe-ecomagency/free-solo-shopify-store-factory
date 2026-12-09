/**
 * Login throttling persisted in the database, so it holds across serverless instances.
 * - per client: 5 failures → locked for 15 minutes
 * - global: 30 failures in 15 minutes from any client → login locked for everyone for 15 minutes
 * Client keys are hashed: raw IP addresses are not stored here.
 */
import { createHash } from "node:crypto";
import { repo, TENANT } from "../db";

const WINDOW_MS = 15 * 60_000;
const PER_CLIENT = 5;
const GLOBAL = 30;
type State = { n: number; first: number; until: number };

const keyOf = (client: string) => `auth:fail:${createHash("sha256").update(client).digest("hex").slice(0, 24)}`;

async function read(key: string): Promise<State> {
  const row = await repo().get("settings", { tenant_id: TENANT(), key });
  const v = (row?.value as { v?: State } | undefined)?.v;
  if (!v || Date.now() - v.first > WINDOW_MS && v.until < Date.now()) return { n: 0, first: Date.now(), until: 0 };
  return v;
}
const write = (key: string, v: State) => repo().upsert("settings", { tenant_id: TENANT(), key, value: { v } }, ["tenant_id", "key"]);

export async function loginBlocked(client: string): Promise<boolean> {
  const [c, g] = await Promise.all([read(keyOf(client)), read("auth:fail:*")]);
  return c.until > Date.now() || g.until > Date.now();
}

export async function recordFailure(client: string) {
  for (const [key, limit] of [[keyOf(client), PER_CLIENT], ["auth:fail:*", GLOBAL]] as const) {
    const s = await read(key);
    const n = s.n + 1;
    await write(key, { n, first: s.first, until: n >= limit ? Date.now() + WINDOW_MS : 0 });
  }
}

export async function clearFailures(client: string) {
  await write(keyOf(client), { n: 0, first: Date.now(), until: 0 });
}
