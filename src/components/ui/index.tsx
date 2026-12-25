/* Server-safe UI primitives for the admin (no hooks). Client pieces live in ./client.tsx. */
import Link from "next/link";
import type { ReactNode } from "react";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function PageHeader({ title, description, actions, eyebrow }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <header className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between animate-fade-in">
      <div className="min-w-0">
        {eyebrow ? <div className="mb-1.5 text-xs font-medium text-muted">{eyebrow}</div> : null}
        <h1 className="truncate">{title}</h1>
        {description ? <p className="mt-1 max-w-3xl text-[13.5px] text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function Card({ title, description, actions, children, className, flush, id }: { title?: ReactNode; description?: ReactNode; actions?: ReactNode; children?: ReactNode; className?: string; flush?: boolean; id?: string }) {
  return (
    <section id={id} className={cx("card", flush && "card-flush", className)}>
      {title || actions ? (
        <div className={cx("panel-title", flush && "px-5 pt-4")}>
          <div className="min-w-0">
            {title ? <h2>{title}</h2> : null}
            {description ? <p className="mt-0.5 text-[13px] text-muted">{description}</p> : null}
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Kpi({ label, value, hint, icon, tone = "default", href }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; tone?: "default" | "success" | "warning" | "danger" | "accent"; href?: string }) {
  const toneCls = { default: "bg-surface-2 text-fg-2", success: "bg-success-soft text-success", warning: "bg-warning-soft text-warning", danger: "bg-danger-soft text-danger", accent: "bg-accent-soft text-accent" }[tone];
  const body = (
    <div className="card h-full !p-4 transition-shadow hover:shadow-card">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-medium text-muted">{label}</span>
        {icon ? <span className={cx("grid size-7 place-items-center rounded-lg [&>svg]:size-4", toneCls)}>{icon}</span> : null}
      </div>
      <div className="mt-2 text-[26px] font-semibold leading-none tracking-tight tabular-nums">{value}</div>
      {hint ? <div className="mt-2 text-xs text-muted">{hint}</div> : null}
    </div>
  );
  return href ? <Link href={href} className="block rounded-xl no-underline">{body}</Link> : body;
}

const STATUS: Record<string, [string, string]> = {
  // projects
  created: ["Creato", "badge"], generating: ["In generazione", "badge-info"], ready: ["Pronto", "badge-accent"],
  "qa-passed": ["QA superato", "badge-success"], "qa-failed": ["QA bloccato", "badge-danger"], error: ["Errore", "badge-danger"],
  // jobs / batches
  queued: ["In coda", "badge-info"], running: ["In esecuzione", "badge-accent"], done: ["Completato", "badge-success"],
  failed: ["Fallito", "badge-danger"], cancelled: ["Annullato", "badge"], paused: ["In pausa", "badge-warning"], active: ["Attivo", "badge-accent"], completed: ["Completato", "badge-success"],
  // sales
  bozza: ["Bozza", "badge-warning"], approvato: ["Approvato", "badge-success"], rifiutato: ["Rifiutato", "badge-danger"],
  // qa
  superato: ["Superato", "badge-success"], bloccato: ["Bloccato", "badge-danger"], ok: ["ok", "badge-success"], skipped: ["saltato", "badge-warning"],
};
export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const [l, cls] = STATUS[status] ?? [status || "—", "badge"];
  return <span className={cx("badge badge-dot", cls)}>{label ?? l}</span>;
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border-strong bg-surface px-6 py-12 text-center">
      {icon ? <div className="grid size-11 place-items-center rounded-xl bg-surface-2 text-muted [&>svg]:size-5">{icon}</div> : null}
      <div>
        <div className="text-[15px] font-semibold">{title}</div>
        {description ? <p className="mx-auto mt-1 max-w-md text-[13px] text-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("skeleton", className)} aria-hidden />;
}

export function Alert({ tone = "info", title, children, icon }: { tone?: "info" | "success" | "warning" | "danger"; title?: ReactNode; children?: ReactNode; icon?: ReactNode }) {
  const cls = { info: "bg-info-soft text-info", success: "bg-success-soft text-success", warning: "bg-warning-soft text-warning", danger: "bg-danger-soft text-danger" }[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cx("flex gap-3 rounded-xl px-4 py-3 text-[13px]", cls)}>
      {icon ? <span className="mt-0.5 shrink-0 [&>svg]:size-4">{icon}</span> : null}
      <div className="min-w-0 text-fg-2">
        {title ? <div className="font-semibold text-fg">{title}</div> : null}
        {children}
      </div>
    </div>
  );
}

export function Progress({ value, max = 100, tone = "accent", label }: { value: number; max?: number; tone?: "accent" | "success" | "warning" | "danger"; label?: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  const bar = { accent: "bg-accent", success: "bg-success", warning: "bg-warning", danger: "bg-danger" }[tone];
  return (
    <div role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label} className="h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
      <div className={cx("h-full rounded-full transition-[width] duration-500", bar)} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function ScoreRing({ score, threshold = 80, size = 44 }: { score: number | null | undefined; threshold?: number; size?: number }) {
  const v = score == null || Number.isNaN(score) ? null : Math.round(score);
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  const color = v == null ? "var(--subtle)" : v >= threshold ? "var(--success)" : v >= threshold - 15 ? "var(--warning)" : "var(--danger)";
  return (
    <span className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }} title={v == null ? "Nessun QA" : `Punteggio ${v}/100`}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={4} />
        {v != null ? <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={4} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} /> : null}
      </svg>
      <span className="absolute text-[12px] font-semibold tabular-nums">{v ?? "—"}</span>
    </span>
  );
}

/** Minimal accessible bar chart (SVG, no dependency). */
export function BarChart({ data, height = 150, label }: { data: { label: string; value: number; title?: string }[]; height?: number; label: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const w = 100 / Math.max(1, data.length);
  return (
    <figure aria-label={label} className="w-full">
      <div className="relative" style={{ height }}>
        {[0.25, 0.5, 0.75, 1].map((g) => <div key={g} className="absolute inset-x-0 border-t border-dashed border-border" style={{ bottom: `${g * 100}%` }} />)}
        <div className="absolute inset-0 flex items-end">
          {data.map((d) => (
            <div key={d.label} className="group relative flex h-full flex-1 items-end justify-center px-[3px]" style={{ maxWidth: `${w}%` }}>
              <div className="w-full max-w-7 rounded-t-[4px] bg-accent/85 transition-colors group-hover:bg-accent" style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value ? 3 : 0 }} />
              <span className="pointer-events-none absolute -top-7 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-fg px-1.5 py-0.5 text-[11px] text-bg shadow-pop group-hover:block">{d.title ?? `${d.label}: ${d.value}`}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex text-[10.5px] text-subtle">
        {data.map((d, i) => <div key={d.label} className="flex min-w-0 flex-1 justify-center whitespace-nowrap">{i % 2 === 0 || data.length <= 8 ? d.label : ""}</div>)}
      </div>
      <figcaption className="sr-only">{label}: {data.map((d) => `${d.label} ${d.value}`).join(", ")}</figcaption>
    </figure>
  );
}

export function Donut({ segments, size = 132, center, label }: { segments: { label: string; value: number; color: string }[]; size?: number; center?: ReactNode; label: string }) {
  const total = segments.reduce((a, s) => a + s.value, 0);
  const r = (size - 16) / 2;
  const c = 2 * Math.PI * r;
  let off = 0;
  return (
    <div className="flex items-center gap-5">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" role="img" aria-label={`${label}: ${segments.map((s) => `${s.label} ${s.value}`).join(", ")}`}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={14} />
          {total > 0 ? segments.filter((s) => s.value > 0).map((s) => {
            const len = (s.value / total) * c;
            const el = <circle key={s.label} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.color} strokeWidth={14} strokeDasharray={`${Math.max(0, len - 2)} ${c}`} strokeDashoffset={-off} />;
            off += len;
            return el;
          }) : null}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">{center}</div>
      </div>
      <ul className="grid gap-1.5 text-[13px]">
        {segments.map((s) => (
          <li key={s.label} className="flex items-center gap-2">
            <span className="size-2.5 rounded-sm" style={{ background: s.color }} />
            <span className="text-fg-2">{s.label}</span>
            <span className="ml-auto pl-4 font-medium tabular-nums">{s.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Deterministic brand-ish gradient for projects that have no screenshot yet. */
export function gradientFor(seed: string) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const a = h % 360;
  const b = (a + 40 + (h % 60)) % 360;
  return `linear-gradient(135deg, hsl(${a} 55% 62%), hsl(${b} 60% 42%))`;
}

export function Thumb({ src, name, className, ratio = "aspect-[16/10]" }: { src?: string | null; name: string; className?: string; ratio?: string }) {
  return (
    <div className={cx("relative overflow-hidden bg-surface-2", ratio, className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={`Anteprima ${name}`} loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover object-top" />
      ) : (
        <div className="absolute inset-0 grid place-items-center" style={{ background: gradientFor(name) }}>
          <span className="px-3 text-center text-lg font-semibold tracking-tight text-white/95 drop-shadow-sm">{name}</span>
          <span className="absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/30 px-2 py-0.5 text-[10.5px] text-white/90 backdrop-blur">Screenshot dopo il primo QA</span>
        </div>
      )}
    </div>
  );
}

export function Segmented({ items, value }: { items: { href: string; label: ReactNode; value: string; title?: string }[]; value: string }) {
  return (
    <div className="inline-flex rounded-lg border border-border bg-surface-2 p-0.5" role="tablist">
      {items.map((it) => (
        <Link key={it.value} href={it.href} role="tab" aria-selected={it.value === value} title={it.title}
          className={cx("inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium no-underline transition-colors [&>svg]:size-4", it.value === value ? "bg-surface text-fg shadow-xs" : "text-muted hover:text-fg")}>
          {it.label}
        </Link>
      ))}
    </div>
  );
}

export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-0.5 truncate text-[13.5px] font-medium">{value}</div>
    </div>
  );
}

export function relTime(iso: unknown) {
  if (!iso) return "—";
  const d = new Date(String(iso)).getTime();
  const diff = (Date.now() - d) / 1000;
  if (diff < 60) return "adesso";
  if (diff < 3600) return `${Math.floor(diff / 60)} min fa`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h fa`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)} g fa`;
  return new Date(d).toLocaleDateString("it-IT", { day: "numeric", month: "short" });
}
