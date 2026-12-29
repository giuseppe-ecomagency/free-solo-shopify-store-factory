import { beforeEach, describe, expect, it } from "vitest";
import { useMemoryRepo } from "@/lib/db";
import { GET } from "@/app/api/worker/tick/route";
import { getSetting } from "@/lib/queue/engine";

beforeEach(() => useMemoryRepo());

describe("public worker tick", () => {
  it("runs once, then refuses until the interval has passed", async () => {
    const a = await GET();
    expect(a.status).toBe(200);
    expect((await a.json()).ok).toBe(true);
    const b = await GET();
    expect(b.status).toBe(429);
    expect(await getSetting("worker_tick_heartbeat", null)).toMatchObject({ source: "cloudflare-cron" });
  });
});
