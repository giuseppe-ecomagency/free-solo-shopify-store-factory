/** Same download as /api/theme/[token], with a filename ending in .zip (Shopify's themeCreate needs it). */
import { GET as download } from "../route";

export async function GET(req: Request, { params }: { params: Promise<{ token: string; file: string }> }) {
  const { token, file } = await params;
  if (!/^[a-z0-9-]{1,60}\.zip$/.test(file)) return new Response("not found", { status: 404 });
  return download(req, { params: Promise.resolve({ token }) });
}
