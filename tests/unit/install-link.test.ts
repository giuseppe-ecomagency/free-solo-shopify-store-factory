import { beforeEach, describe, expect, it } from "vitest";
import { useMemoryRepo } from "@/lib/db";
import { createInstallLink, lastInstallLink, resolveInstallLink } from "@/lib/shopify/install-link";

describe("theme install link", () => {
  beforeEach(() => { useMemoryRepo(); });

  it("resolves a fresh link to the exact version and store", async () => {
    const l = await createInstallLink("p1", 3, "demo.myshopify.com");
    expect(l.token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(await resolveInstallLink(l.token)).toMatchObject({ projectId: "p1", version: 3, store: "demo.myshopify.com" });
    expect((await lastInstallLink("p1"))?.token).toBe(l.token);
  });

  it("rejects expired, unknown and malformed tokens", async () => {
    const l = await createInstallLink("p1", 1, "demo.myshopify.com", -1);
    expect(await resolveInstallLink(l.token)).toBeNull();
    expect(await lastInstallLink("p1")).toBeNull();
    expect(await resolveInstallLink("x".repeat(32))).toBeNull();
    expect(await resolveInstallLink("../../etc")).toBeNull();
  });
});
