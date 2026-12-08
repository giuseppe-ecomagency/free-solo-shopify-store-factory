import { ListCollectionsPage } from "@/components/store/render";
import { previewCtx, previewMetadata } from "@/lib/preview-ctx";

export const metadata = previewMetadata("Collezioni");

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <ListCollectionsPage ctx={await previewCtx(token)} />;
}
