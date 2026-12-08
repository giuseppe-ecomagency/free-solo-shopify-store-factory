import type { ReactNode } from "react";
import { Shell } from "@/components/store/render";
import { previewCtx } from "@/lib/preview-ctx";

export const dynamic = "force-dynamic";

export default async function PreviewLayout({ children, params }: { children: ReactNode; params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ctx = await previewCtx(token);
  return <Shell ctx={ctx}>{children}</Shell>;
}
