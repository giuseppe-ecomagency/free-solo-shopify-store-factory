import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { repo, useMemoryRepo } from "@/lib/db";
import { BrandKitError, importBrandKit, logoToUpload } from "@/lib/brandkit/ingest";
import { brandKitFingerprint } from "@/lib/brandkit/import";
import { latestDna, latestSpec, resolvePreview } from "@/lib/pipeline";
import { POST } from "@/app/api/brand-kit/route";
import type { SourceInput } from "@/lib/input/types";

// Real envelopes of the Design Engine benchmarks (fictional brands, declared in the kit).
const kit = (name: string) => JSON.parse(fs.readFileSync(path.join(__dirname, "../fixtures/brandkit", `${name}.json`), "utf8"));
const reseal = <T extends { data: Record<string, unknown> }>(k: T): T => {
  k.data.fingerprint = brandKitFingerprint(k.data);
  return k;
};
const LOGO_SVG = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 40"><rect width="120" height="40" fill="#1f3c96"/><circle cx="20" cy="20" r="9" fill="#d8352c"/></svg>`);

beforeEach(() => {
  useMemoryRepo();
});

describe("brand kit import (project + preview)", () => {
  it("creates a project, a Brand DNA and a navigable preview from the kit", async () => {
    const res = await importBrandKit(kit("rotafissa"));
    expect(res.status).toBe("created");
    expect(res.generated).toBe(true);
    const project = await repo().get("projects", { id: res.projectId });
    expect(project?.name).toBe("Rotafissa");
    expect(project?.lead_ref).toBe("brandkit:bench-protocol-rotafissa");
    expect(project?.status).toBe("ready");
    const dna = await latestDna(res.projectId);
    expect(dna?.brandKit?.fingerprint).toBe(res.summary.fingerprint);
    const spec = await latestSpec(res.projectId);
    expect(spec?.tokens.colors.background).toBe("#f8faff");
    expect(spec?.tokens.colors.primary).toBe("#1f3c96");
    const preview = await repo().get("previews", { project_id: res.projectId });
    expect(await resolvePreview(String(preview?.token))).toBeDefined();
    const audit = await repo().list("audit_log", {});
    expect(audit.some((a) => a.action === "brandkit.import")).toBe(true);
  });

  it("is idempotent: the same kit changes nothing, a changed kit updates the same project", async () => {
    const first = await importBrandKit(kit("rotafissa"));
    const again = await importBrandKit({ ...kit("rotafissa"), id: "re-export", created_at: "2027-01-01T00:00:00.000Z" });
    expect(again).toMatchObject({ projectId: first.projectId, status: "unchanged", generated: false });
    expect(await repo().count("projects", {})).toBe(1);
    expect(await repo().count("store_specs", {})).toBe(1);
    const changed = kit("rotafissa");
    changed.data.sourceInput.manual.colors[3] = "#226633";
    changed.data.color_roles.action = "#226633"; // a re-export changes the role along with the palette
    const upd = await importBrandKit(reseal(changed));
    expect(upd).toMatchObject({ projectId: first.projectId, status: "updated", generated: true });
    expect(await repo().count("projects", {})).toBe(1);
    const spec = await latestSpec(first.projectId);
    expect(spec?.version).toBe(2);
    expect(spec?.tokens.colors.primary).toBe("#226633");
  });

  it("stores an uploaded SVG logo as a raster asset with the declared rights", async () => {
    const up = await logoToUpload({ name: "rotafissa.svg", mime: "image/svg+xml", bytes: LOGO_SVG, rightsDeclared: true });
    expect(up.dataUrl.startsWith("data:image/png;base64,")).toBe(true);
    const res = await importBrandKit(kit("rotafissa"), { logo: { name: "rotafissa.svg", mime: "image/svg+xml", bytes: LOGO_SVG, rightsDeclared: true } });
    const spec = await latestSpec(res.projectId);
    expect(spec?.brand.logo).toMatchObject({ license: "operator-uploaded", role: "logo" });
    expect(spec?.brand.logo?.url).toMatch(/^\/api\/assets\/[0-9a-f-]{36}$/);
    expect(res.warnings.join("\n")).not.toMatch(/Il kit indica il logo/);
    const pending = await importBrandKit(kit("lucernaria"), { logo: { name: "l.svg", mime: "image/svg+xml", bytes: LOGO_SVG, rightsDeclared: false } });
    expect((await latestSpec(pending.projectId))?.brand.logo?.license).toBe("brand-owned-pending");
    expect(pending.warnings.join("\n")).toMatch(/da autorizzare/);
  });

  it("refuses unsupported or oversized logos and invalid kits without creating anything", async () => {
    await expect(importBrandKit(kit("rotafissa"), { logo: { name: "x.gif", mime: "image/gif", bytes: Buffer.from("GIF89a"), rightsDeclared: true } })).rejects.toBeInstanceOf(BrandKitError);
    await expect(importBrandKit(kit("rotafissa"), { logo: { name: "x.svg", mime: "image/svg+xml", bytes: Buffer.from("not an svg"), rightsDeclared: true } })).rejects.toBeInstanceOf(BrandKitError);
    await expect(importBrandKit({ schema: "freesolo.brand_kit.v1", data: {} })).rejects.toBeInstanceOf(BrandKitError);
    expect(await repo().count("projects", {})).toBe(0);
  });

  it("never reads the website of a demo brand, and reads it for a real one only when asked", async () => {
    const demo = kit("rotafissa");
    demo.data.sourceInput.url = "https://rotafissa.example.test/";
    const r1 = await importBrandKit(reseal(demo), { readWebsite: true, generate: false });
    expect(((await repo().get("projects", { id: r1.projectId }))?.data as { input: SourceInput }).input.kind).toBe("manual");
    expect(r1.warnings.join("\n")).toMatch(/non viene letto/);
    const real = kit("lucernaria");
    real.data.dimostrativo = false;
    real.data.sourceInput.url = "https://lucernaria.example.test/";
    reseal(real);
    const r2 = await importBrandKit(real, { generate: false });
    expect(((await repo().get("projects", { id: r2.projectId }))?.data as { input: SourceInput }).input.kind).toBe("manual");
    const r3 = await importBrandKit(real, { readWebsite: true, generate: false });
    expect(r3.status).toBe("updated");
    expect(((await repo().get("projects", { id: r3.projectId }))?.data as { input: SourceInput }).input.kind).toBe("website");
  });
});

describe("POST /api/brand-kit", () => {
  const req = (body: string, qs = "", headers: Record<string, string> = {}) => new Request(`http://factory.test/api/brand-kit${qs}`, { method: "POST", headers: { "content-type": "application/json", host: "factory.test", ...headers }, body });

  it("dry run validates without creating a project", async () => {
    const res = await POST(req(JSON.stringify(kit("quaderno-sila")), "?dry=1"));
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j.summary.roles.primary).toBe("#c4532f");
    expect(await repo().count("projects", {})).toBe(0);
  });

  it("imports (201), then reports the unchanged kit (200); invalid kits are 422 with reasons", async () => {
    const a = await POST(req(JSON.stringify(kit("officine-brezzi"))));
    expect(a.status).toBe(201);
    const ja = await a.json();
    expect(ja).toMatchObject({ ok: true, status: "created", generated: true });
    const b = await POST(req(JSON.stringify(kit("officine-brezzi"))));
    expect(b.status).toBe(200);
    expect((await b.json()).status).toBe("unchanged");
    const bad = await POST(req(JSON.stringify({ schema: "altro.v1", data: {} })));
    expect(bad.status).toBe(422);
    expect((await bad.json()).errors.join(" ")).toMatch(/non supportato/);
    expect((await POST(req("{oops"))).status).toBe(422);
  });

  it("refuses cross-origin posts and oversized bodies", async () => {
    expect((await POST(req(JSON.stringify(kit("rotafissa")), "", { origin: "https://evil.example.test" }))).status).toBe(403);
    expect((await POST(req("x".repeat(210_000)))).status).toBe(413);
    expect(await repo().count("projects", {})).toBe(0);
  });
});

describe("brand kit import: the logo the kit contains", () => {
  const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 40"><rect width="120" height="40" fill="#1f3c96"/><circle cx="20" cy="20" r="9" fill="#d8352c"/></svg>`;
  const kitWithLogo = () => {
    const k = kit("rotafissa");
    k.data.logo = { source_path: "00-inputs/logo/rotafissa.svg", mime: "image/svg+xml", sha256: createHash("sha256").update(SVG).digest("hex"), bytes: SVG.length, svg: SVG, license: "proprietà del cliente, uso concesso" };
    return reseal(k);
  };

  it("is not imported without the operator's rights declaration", async () => {
    const res = await importBrandKit(kitWithLogo());
    expect((await latestSpec(res.projectId))?.brand.logo).toBeUndefined();
    expect(res.warnings.join("\n")).toMatch(/contiene il logo .* non è stato importato: manca la dichiarazione dei diritti/);
  });

  it("is imported with the declaration; the same kit again changes nothing; an uploaded file wins", async () => {
    const res = await importBrandKit(kitWithLogo(), { logoRightsDeclared: true });
    const spec = await latestSpec(res.projectId);
    expect(spec?.brand.logo).toMatchObject({ license: "operator-uploaded", role: "logo" });
    expect(res.warnings.join("\n")).not.toMatch(/Il kit (indica|contiene) il logo/);
    const again = await importBrandKit(kitWithLogo(), { logoRightsDeclared: true });
    expect(again.status).toBe("unchanged");
    const uploaded = await importBrandKit(kitWithLogo(), { logoRightsDeclared: true, logo: { name: "altro.svg", mime: "image/svg+xml", bytes: LOGO_SVG, rightsDeclared: false } });
    expect(uploaded.status).toBe("updated");
    expect((await latestSpec(res.projectId))?.brand.logo?.license).toBe("brand-owned-pending");
  });

  it("POST /api/brand-kit?logoRights=1 declares the rights for the kit's logo", async () => {
    const r = await POST(new Request("http://factory.test/api/brand-kit?logoRights=1&generate=1", { method: "POST", headers: { "content-type": "application/json", host: "factory.test" }, body: JSON.stringify(kitWithLogo()) }));
    expect(r.status).toBe(201);
    const j = await r.json();
    expect((await latestSpec(j.projectId))?.brand.logo?.license).toBe("operator-uploaded");
  });
});
