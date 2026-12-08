import { TENANT, repo } from "@/lib/db";
import type { SalesAssets } from "@/lib/sales/engine";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = await repo().get("sales_assets", { id, tenant_id: TENANT() });
  if (!row) return new Response("not found", { status: 404 });
  return new Response((row.data as SalesAssets).proposal.html, {
    headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:", "x-robots-tag": "noindex" },
  });
}
