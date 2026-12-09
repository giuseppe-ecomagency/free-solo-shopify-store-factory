import { readAsset } from "@/lib/assets/store";

/** Asset ids are immutable (content-addressed bytes): long private caching with ETag revalidation. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("not found", { status: 404 });
  const a = await readAsset(id);
  if (!a) return new Response("not found", { status: 404 });
  if (!/^image\/(png|jpe?g|webp|gif|avif)$/.test(a.mime)) return new Response("unsupported", { status: 415 });
  const headers = {
    etag: `"${a.etag}"`,
    "cache-control": "private, max-age=31536000, immutable",
    "x-robots-tag": "noindex",
    "content-security-policy": "default-src 'none'",
    "x-content-type-options": "nosniff",
  };
  if (req.headers.get("if-none-match") === `"${a.etag}"`) return new Response(null, { status: 304, headers });
  return new Response(new Uint8Array(a.bytes), { headers: { ...headers, "content-type": a.mime, "content-length": String(a.bytes.length) } });
}
