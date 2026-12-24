/**
 * One file of an approved theme, behind the same expiring install link. Lets Shopify's Admin API
 * (themeFilesUpsert with body type URL) install the theme file by file into an unpublished theme.
 */
import { latestSpec } from "@/lib/pipeline";
import { compileTheme } from "@/lib/shopify/compile";
import { resolveInstallLink } from "@/lib/shopify/install-link";

export async function GET(_req: Request, { params }: { params: Promise<{ token: string; path: string[] }> }) {
  const { token, path } = await params;
  const link = await resolveInstallLink(token);
  if (!link) return new Response("link scaduto o non valido", { status: 404 });
  const spec = await latestSpec(link.projectId, link.version);
  if (!spec) return new Response("not found", { status: 404 });
  const files = compileTheme(spec) as Record<string, string | Uint8Array>;
  const name = path.join("/");
  if (!(name in files)) return new Response("not found", { status: 404 });
  const body = files[name];
  return new Response(typeof body === "string" ? body : new Uint8Array(body), { headers: { "content-type": "application/octet-stream", "cache-control": "no-store", "x-robots-tag": "noindex" } });
}

