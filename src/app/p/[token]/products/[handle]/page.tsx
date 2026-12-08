import { notFound } from "next/navigation";
import { ProductPage } from "@/components/store/render";
import { previewCtx, previewMetadata } from "@/lib/preview-ctx";

export async function generateMetadata({ params }: { params: Promise<{ token: string; handle: string }> }) {
  const { token, handle } = await params;
  const ctx = await previewCtx(token);
  return previewMetadata(`${ctx.spec.products.find((p) => p.handle === handle)?.title ?? ""} · ${ctx.spec.brand.name}`);
}

export default async function Page({ params }: { params: Promise<{ token: string; handle: string }> }) {
  const { token, handle } = await params;
  const ctx = await previewCtx(token);
  const p = ctx.spec.products.find((x) => x.handle === handle);
  if (!p) notFound();
  return <ProductPage ctx={ctx} p={p} />;
}
