import { latestSpec } from "@/lib/pipeline";
import { buildExportZip } from "@/lib/shopify/compile";
import { resolveInstallLink } from "@/lib/shopify/install-link";
import { audit } from "@/lib/db";

/** Public, expiring download of one approved theme version (used by Shopify to install it). */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const link = await resolveInstallLink(token);
  if (!link) return new Response("link scaduto o non valido", { status: 404 });
  const spec = await latestSpec(link.projectId, link.version);
  if (!spec) return new Response("not found", { status: 404 });
  const { themeZip } = await buildExportZip(spec, { includeDemo: false, includeImages: false });
  await audit("export.install_link", link.projectId, { version: link.version, store: link.store });
  return new Response(new Uint8Array(themeZip), {
    headers: { "content-type": "application/zip", "content-disposition": `attachment; filename="theme-v${link.version}.zip"`, "cache-control": "no-store", "x-robots-tag": "noindex" },
  });
}
