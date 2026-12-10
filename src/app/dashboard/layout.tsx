import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { authMode } from "@/lib/auth";
import { repo } from "@/lib/db";
import { Shell } from "@/components/dash/shell";
import { THEME_SCRIPT } from "@/components/ui/theme-script";

export const dynamic = "force-dynamic";

export default async function DashLayout({ children }: { children: ReactNode }) {
  const collapsed = (await cookies()).get("fs-sb")?.value === "1";
  return (
    <div className="app min-h-dvh">
      <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      <Shell initialCollapsed={collapsed} driver={repo().driver} openDev={authMode() === "open-dev"}>{children}</Shell>
    </div>
  );
}
