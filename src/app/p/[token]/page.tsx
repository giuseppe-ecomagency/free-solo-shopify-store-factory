import { HomePage } from "@/components/store/render";
import { previewCtx, previewMetadata } from "@/lib/preview-ctx";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ctx = await previewCtx(token);
  return previewMetadata(ctx.spec.brand.name);
}

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <HomePage ctx={await previewCtx(token, true)} />;
}
