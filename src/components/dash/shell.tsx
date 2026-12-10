"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  Blocks, ChevronsLeft, ChevronsRight, Cpu, Database, FolderKanban, Layers, LayoutDashboard, LogOut, Menu, Plus,
  ScrollText, Search, Send, Settings, ShieldCheck, Sparkles, TriangleAlert, Users, X,
} from "lucide-react";
import { ThemeToggle } from "@/components/ui/client";

type Item = { href: string; label: string; icon: typeof LayoutDashboard; exact?: boolean };
const GROUPS: { label: string; items: Item[] }[] = [
  { label: "Produzione", items: [
    { href: "/dashboard", label: "Panoramica", icon: LayoutDashboard, exact: true },
    { href: "/dashboard/new", label: "Genera store", icon: Sparkles },
    { href: "/dashboard/projects", label: "Progetti e anteprime", icon: FolderKanban },
    { href: "/dashboard/batch", label: "Produzione in serie", icon: Layers },
    { href: "/dashboard/qa", label: "Controllo qualità", icon: ShieldCheck },
  ] },
  { label: "Commerciale", items: [
    { href: "/dashboard/leads", label: "Lead e CRM", icon: Users },
    { href: "/dashboard/sales", label: "Materiali di vendita", icon: Send },
  ] },
  { label: "Sistema", items: [
    { href: "/dashboard/library", label: "Libreria componenti", icon: Blocks },
    { href: "/dashboard/ai", label: "AI e costi", icon: Cpu },
    { href: "/dashboard/settings", label: "Impostazioni", icon: Settings },
    { href: "/dashboard/logs", label: "Registro attività", icon: ScrollText },
  ] },
];
const ALL = GROUPS.flatMap((g) => g.items);
const isActive = (p: string, it: Item) => (it.exact ? p === it.href : p === it.href || p.startsWith(it.href + "/"));

function Logo({ collapsed }: { collapsed?: boolean }) {
  return (
    <Link href="/dashboard" className="flex items-center gap-2.5 no-underline" aria-label="Free Solo Store Factory, panoramica">
      <span className="grid size-8 shrink-0 place-items-center rounded-[9px] bg-gradient-to-br from-[#6d6df0] to-[#3b3bb3] text-white shadow-sm">
        <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 20 10 8l4 7 2-3 4 8" /><circle cx="17" cy="6" r="1.6" fill="currentColor" stroke="none" /></svg>
      </span>
      {!collapsed ? (
        <span className="min-w-0 leading-tight">
          <span className="block text-[14px] font-semibold tracking-tight">Free Solo</span>
          <span className="block text-[11.5px] text-muted">Store Factory</span>
        </span>
      ) : null}
    </Link>
  );
}

function Nav({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <nav aria-label="Navigazione principale" className="grid gap-5">
      {GROUPS.map((g) => (
        <div key={g.label} className="grid gap-0.5">
          {!collapsed ? <div className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-subtle">{g.label}</div> : <div className="mx-auto mb-1 h-px w-5 bg-border" />}
          {g.items.map((it) => {
            const active = isActive(path, it);
            const I = it.icon;
            return (
              <Link key={it.href} href={it.href} onClick={onNavigate} aria-current={active ? "page" : undefined} title={collapsed ? it.label : undefined}
                className={`group relative flex h-8 items-center gap-2.5 rounded-lg text-[13.5px] font-medium no-underline transition-colors ${collapsed ? "justify-center px-0" : "px-2.5"} ${active ? "bg-surface-3 text-fg" : "text-fg-2 hover:bg-surface-2 hover:text-fg"}`}>
                {active && !collapsed ? <span className="absolute -left-3 top-1.5 bottom-1.5 w-[3px] rounded-r bg-accent" aria-hidden /> : null}
                <I className={`size-[17px] shrink-0 ${active ? "text-accent" : "text-muted group-hover:text-fg-2"}`} aria-hidden />
                {!collapsed ? <span className="truncate">{it.label}</span> : <span className="sr-only">{it.label}</span>}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

function Footer({ collapsed, driver, openDev }: { collapsed: boolean; driver: string; openDev: boolean }) {
  return (
    <div className="grid gap-2 border-t border-border pt-3">
      {openDev && !collapsed ? (
        <div className="flex gap-2 rounded-lg bg-warning-soft p-2 text-[11.5px] text-warning"><TriangleAlert className="size-3.5 shrink-0" aria-hidden />Accesso aperto (sviluppo locale): impostare ADMIN_PASSWORD prima del cloud.</div>
      ) : null}
      <div className={`flex items-center gap-2 ${collapsed ? "flex-col" : ""}`}>
        <span className="inline-flex items-center gap-1.5 text-[11.5px] text-muted" title={`Database: ${driver}`}>
          <Database className="size-3.5" aria-hidden />{!collapsed ? `DB: ${driver}` : null}
        </span>
        {!openDev ? (
          <form action="/api/logout" method="post" className={collapsed ? "" : "ml-auto"}>
            <button className="btn btn-quiet btn-sm" title="Esci" aria-label="Esci"><LogOut aria-hidden />{!collapsed ? "Esci" : null}</button>
          </form>
        ) : null}
      </div>
    </div>
  );
}

export function Shell({ children, initialCollapsed, driver, openDev }: { children: ReactNode; initialCollapsed: boolean; driver: string; openDev: boolean }) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [drawer, setDrawer] = useState(false);
  const path = usePathname();
  const current = ALL.filter((it) => isActive(path, it)).sort((a, b) => b.href.length - a.href.length)[0];

  const toggle = () => {
    const v = !collapsed;
    setCollapsed(v);
    document.cookie = `fs-sb=${v ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawer(false);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); document.getElementById("global-search")?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => { document.body.style.overflow = drawer ? "hidden" : ""; }, [drawer]);

  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2 focus:shadow-pop">Vai al contenuto</a>

      {/* desktop sidebar */}
      <aside className={`sticky top-0 hidden h-dvh shrink-0 flex-col gap-5 border-r border-border bg-surface px-3 py-4 transition-[width] duration-200 md:flex ${collapsed ? "w-[64px]" : "w-[248px]"}`}>
        <div className={`flex items-center ${collapsed ? "justify-center" : "justify-between pl-1"}`}>
          <Logo collapsed={collapsed} />
        </div>
        <div className="scrollbar-thin -mr-1 flex-1 overflow-y-auto pr-1"><Nav collapsed={collapsed} /></div>
        <button type="button" onClick={toggle} className={`btn btn-quiet btn-sm ${collapsed ? "btn-icon mx-auto" : "justify-start"}`} aria-label={collapsed ? "Espandi barra laterale" : "Comprimi barra laterale"} aria-expanded={!collapsed}>
          {collapsed ? <ChevronsRight aria-hidden /> : <><ChevronsLeft aria-hidden />Comprimi</>}
        </button>
        <Footer collapsed={collapsed} driver={driver} openDev={openDev} />
      </aside>

      {/* mobile drawer */}
      {drawer ? (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 animate-fade-in bg-black/40 backdrop-blur-[2px]" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-[280px] animate-slide-up flex-col gap-5 border-r border-border bg-surface px-3 py-4 shadow-pop">
            <div className="flex items-center justify-between pl-1">
              <Logo />
              <button type="button" className="btn btn-quiet btn-icon" onClick={() => setDrawer(false)} aria-label="Chiudi menu"><X aria-hidden /></button>
            </div>
            <div className="flex-1 overflow-y-auto"><Nav collapsed={false} onNavigate={() => setDrawer(false)} /></div>
            <Footer collapsed={false} driver={driver} openDev={openDev} />
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-border bg-bg/80 px-4 backdrop-blur-md md:px-6">
          <button type="button" className="btn btn-quiet btn-icon md:hidden" onClick={() => setDrawer(true)} aria-label="Apri menu"><Menu aria-hidden /></button>
          <div className="hidden min-w-0 items-center gap-1.5 text-[13px] sm:flex">
            <span className="text-muted">{GROUPS.find((g) => g.items.includes(current!))?.label ?? "Dashboard"}</span>
            <span className="text-subtle">/</span>
            <span className="truncate font-medium">{current?.label ?? "Dashboard"}</span>
          </div>
          <form action="/dashboard/projects" className="relative ml-auto w-full max-w-[300px]" role="search">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden />
            <input id="global-search" name="q" type="search" placeholder="Cerca progetti…" aria-label="Cerca progetti" className="!h-8 !py-0 !pl-8 !pr-12 !text-[13px] !shadow-none" />
            <span className="kbd pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 sm:inline">⌘K</span>
          </form>
          <ThemeToggle compact />
          <Link href="/dashboard/new" className="btn btn-primary btn-sm hidden sm:inline-flex"><Plus aria-hidden />Nuova anteprima</Link>
        </header>
        <main id="main" className="mx-auto grid w-full max-w-[1400px] min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-6 px-4 py-6 md:px-8 md:py-8">{children}</main>
      </div>
    </div>
  );
}
