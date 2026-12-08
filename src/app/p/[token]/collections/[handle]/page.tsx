import { notFound } from "next/navigation";
import { CollectionPage } from "@/components/store/render";
import { previewCtx, previewMetadata } from "@/lib/preview-ctx";

export async function generateMetadata({ params }: { params: Promise<{ token: string; handle: string }> }) {
  const { token, handle } = await params;
  const ctx = await previewCtx(token);
  return previewMetadata(`${ctx.spec.collections.find((c) => c.handle === handle)?.title ?? ""} · ${ctx.spec.brand.name}`);
}

export default async function Page({ params }: { params: Promise<{ token: string; handle: string }> }) {
  const { token, handle } = await params;
  const ctx = await previewCtx(token);
  const c = ctx.spec.collections.find((x) => x.handle === handle);
  if (!c) notFound();
  return <CollectionPage ctx={ctx} c={c} />;
}
