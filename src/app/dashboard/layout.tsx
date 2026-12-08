import Link from "next/link";
import type { ReactNode } from "react";
import { authMode } from "@/lib/auth";
import { repo } from "@/lib/db";

export const dynamic = "force-dynamic";

const NAV: [string, string][] = [
  ["/dashboard", "Panoramica"],
  ["/dashboard/new", "Genera store"],
  ["/dashboard/projects", "Progetti e anteprime"],
  ["/dashboard/leads", "Lead e CRM"],
  ["/dashboard/batch", "Produzione in serie"],
  ["/dashboard/qa", "Controllo qualità"],
  ["/dashboard/sales", "Materiali di vendita"],
  ["/dashboard/library", "Libreria componenti"],
  ["/dashboard/ai", "AI e costi"],
  ["/dashboard/settings", "Impostazioni"],
  ["/dashboard/logs", "Registro attività"],
];

export default async function DashLayout({ children }: { children: ReactNode }) {
  const mode = authMode();
  return (
    <div className="dash flex">
      <aside className="w-60 shrink-0 border-r border-neutral-200 bg-white min-h-screen p-4 flex flex-col gap-1 sticky top-0 h-screen overflow-y-auto">
        <div className="font-semibold mb-1">Free Solo</div>
        <div className="muted mb-4">Store Factory</div>
        {NAV.map(([href, label]) => (
          <Link key={href} href={href} className="rounded-md px-3 py-1.5 text-sm hover:bg-neutral-100">{label}</Link>
        ))}
        <div className="mt-auto muted text-xs pt-4">
          DB: {repo().driver}
          {mode === "open-dev" ? <div className="text-amber-700 mt-1">Accesso aperto (sviluppo locale): impostare ADMIN_PASSWORD prima del cloud.</div> : (
            <form action="/api/logout" method="post"><button className="underline mt-1">Esci</button></form>
          )}
        </div>
      </aside>
      <main className="flex-1 p-8 grid gap-6 content-start min-w-0">{children}</main>
    </div>
  );
}
