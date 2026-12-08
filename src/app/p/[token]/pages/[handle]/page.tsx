import { notFound } from "next/navigation";
import { GenericPage } from "@/components/store/render";
import { previewCtx, previewMetadata } from "@/lib/preview-ctx";

export const metadata = previewMetadata("Pagina");

export default async function Page({ params }: { params: Promise<{ token: string; handle: string }> }) {
  const { token, handle } = await params;
  const ctx = await previewCtx(token);
  if (!ctx.spec.pages.some((p) => p.template === "page" && p.handle === handle)) notFound();
  return <GenericPage ctx={ctx} handle={handle} />;
}
