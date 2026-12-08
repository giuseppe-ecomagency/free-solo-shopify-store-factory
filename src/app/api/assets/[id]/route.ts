import { repo } from "@/lib/db";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("not found", { status: 404 });
  const a = await repo().get("assets", { id });
  if (!a) return new Response("not found", { status: 404 });
  const mime = String(a.mime);
  if (!/^image\/(png|jpe?g|webp|gif|avif)$/.test(mime)) return new Response("unsupported", { status: 415 });
  return new Response(Buffer.from(String(a.b64), "base64"), {
    headers: { "content-type": mime, "cache-control": "private, max-age=3600", "x-robots-tag": "noindex", "content-security-policy": "default-src 'none'", "x-content-type-options": "nosniff" },
  });
}
