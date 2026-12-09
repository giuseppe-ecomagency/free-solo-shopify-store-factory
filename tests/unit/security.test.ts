import { beforeEach, describe, expect, it } from "vitest";
import { useMemoryRepo } from "@/lib/db";
import { authMode, bumpSessionEpoch, signSession, verifySession } from "@/lib/auth";
import { clearFailures, loginBlocked, recordFailure } from "@/lib/security/login-throttle";

beforeEach(() => {
  useMemoryRepo();
});

describe("sessions", () => {
  it("signed session verifies, tampered or revoked sessions do not", async () => {
    await bumpSessionEpoch(); // reset cache against the fresh repo
    const t = await signSession("admin");
    expect(await verifySession(t)).toBe("admin");
    const [p, sig] = t.split(".");
    const forged = Buffer.from(Buffer.from(p, "base64url").toString().replace(/^admin/, "root")).toString("base64url");
    expect(await verifySession(`${forged}.${sig}`)).toBeNull();
    await bumpSessionEpoch();
    expect(await verifySession(t)).toBeNull();
    expect(await verifySession(await signSession("admin"))).toBe("admin");
  });

  it("expired sessions are rejected", async () => {
    await bumpSessionEpoch();
    expect(await verifySession(await signSession("admin", -1))).toBeNull();
  });

  it("production requires a long SESSION_SECRET", () => {
    const env = process.env as Record<string, string | undefined>;
    const saved = { NODE_ENV: env.NODE_ENV, SESSION_SECRET: env.SESSION_SECRET, ADMIN_PASSWORD: env.ADMIN_PASSWORD };
    try {
      env.NODE_ENV = "production";
      env.ADMIN_PASSWORD = "x";
      env.SESSION_SECRET = "corto";
      expect(authMode()).toBe("locked");
      env.SESSION_SECRET = "a".repeat(32);
      expect(authMode()).toBe("password");
    } finally {
      Object.assign(env, saved);
      for (const [k, v] of Object.entries(saved)) if (v === undefined) delete env[k];
    }
  });
});

describe("login throttling (persisted)", () => {
  it("locks a client after 5 failures and unlocks on success", async () => {
    for (let i = 0; i < 4; i++) await recordFailure("1.2.3.4");
    expect(await loginBlocked("1.2.3.4")).toBe(false);
    await recordFailure("1.2.3.4");
    expect(await loginBlocked("1.2.3.4")).toBe(true);
    expect(await loginBlocked("5.6.7.8")).toBe(false);
    await clearFailures("1.2.3.4");
    expect(await loginBlocked("1.2.3.4")).toBe(false);
  });

  it("locks everyone after 30 failures overall", async () => {
    for (let i = 0; i < 30; i++) await recordFailure(`10.0.0.${i}`);
    expect(await loginBlocked("9.9.9.9")).toBe(true);
  });
});
