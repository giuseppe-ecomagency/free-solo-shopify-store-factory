import { NextResponse } from "next/server";
import { BRAND_KIT_MAX_BYTES, parseBrandKit } from "@/lib/brandkit/import";
import { BrandKitError, importBrandKit } from "@/lib/brandkit/ingest";

/**
 * Design Engine → Store Factory: import of a `freesolo.brand_kit.v1` envelope (operator session required:
 * this route is not in the public list of src/proxy.ts).
 *   POST /api/brand-kit            body = the envelope written by `fsde export store-factory <slug>`
 *   POST /api/brand-kit?dry=1      validates and returns the summary without creating anything
 *   POST /api/brand-kit?generate=0 creates/updates the project without generating the preview
 *   POST /api/brand-kit?site=1     also reads the public pages of the brand's site named in the kit
 *   POST /api/brand-kit?logoRights=1  the operator declares the right to use the logo the kit contains
 *                                  (without it the kit's logo is not imported)
 */
export async function POST(req: Request) {
  // session cookies are SameSite=Lax; this is a second line against cross-site posts
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (origin && host && new URL(origin).host !== host) return NextResponse.json({ error: "origine non ammessa" }, { status: 403 });
  if (Number(req.headers.get("content-length") ?? 0) > BRAND_KIT_MAX_BYTES) return NextResponse.json({ error: "richiesta troppo grande" }, { status: 413 });
  const text = await req.text();
  if (Buffer.byteLength(text) > BRAND_KIT_MAX_BYTES) return NextResponse.json({ error: "richiesta troppo grande" }, { status: 413 });
  const q = new URL(req.url).searchParams;
  if (q.get("dry") === "1") {
    const r = parseBrandKit(text);
    return r.ok ? NextResponse.json({ ok: true, summary: r.summary, warnings: r.warnings }) : NextResponse.json({ ok: false, errors: r.errors, warnings: r.warnings }, { status: 422 });
  }
  try {
    const res = await importBrandKit(text, { generate: q.get("generate") !== "0", readWebsite: q.get("site") === "1", logoRightsDeclared: q.get("logoRights") === "1", mode: q.get("mode") === "advanced" ? "advanced" : "express" });
    return NextResponse.json({ ok: true, ...res }, { status: res.status === "created" ? 201 : 200 });
  } catch (e) {
    if (e instanceof BrandKitError) return NextResponse.json({ ok: false, errors: e.errors, warnings: e.warnings }, { status: 422 });
    return NextResponse.json({ ok: false, errors: [(e as Error).message.slice(0, 300)] }, { status: 500 });
  }
}
