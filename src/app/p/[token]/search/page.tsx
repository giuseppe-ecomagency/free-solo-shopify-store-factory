import { SearchPage } from "@/components/store/render";
import { previewCtx, previewMetadata } from "@/lib/preview-ctx";

export const metadata = previewMetadata("Ricerca");

export default async function Page({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ q?: string }> }) {
  const { token } = await params;
  const { q } = await searchParams;
  return <SearchPage ctx={await previewCtx(token)} q={(q ?? "").slice(0, 100)} />;
}
