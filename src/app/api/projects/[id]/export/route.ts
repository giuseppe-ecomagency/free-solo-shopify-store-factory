import { latestSpec } from "@/lib/pipeline";
import { buildExportZip, productCsv } from "@/lib/shopify/compile";
import { audit } from "@/lib/db";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = new URL(req.url);
  const spec = await latestSpec(id, url.searchParams.get("v") ? Number(url.searchParams.get("v")) : undefined);
  if (!spec) return new Response("not found", { status: 404 });
  const type = url.searchParams.get("type") ?? "bundle";
  const slug = spec.brand.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40);
  const opts = { includeDemo: url.searchParams.get("demo") === "1", includeImages: url.searchParams.get("images") === "1" };
  await audit("export", id, { type, version: spec.version, ...opts });
  if (type === "csv") {
    const { csv } = productCsv(spec, opts);
    return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${slug}-products.csv"` } });
  }
  const { zip, themeZip } = await buildExportZip(spec, opts);
  const body = type === "theme" ? themeZip : zip;
  return new Response(new Uint8Array(body), { headers: { "content-type": "application/zip", "content-disposition": `attachment; filename="${slug}-${type}-v${spec.version}.zip"` } });
}
