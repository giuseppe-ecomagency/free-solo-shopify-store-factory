import { CartPage } from "@/components/store/render";
import { previewCtx, previewMetadata } from "@/lib/preview-ctx";

export const metadata = previewMetadata("Carrello");

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <CartPage ctx={await previewCtx(token)} />;
}
