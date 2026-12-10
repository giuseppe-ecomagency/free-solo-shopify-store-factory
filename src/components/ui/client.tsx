"use client";
import { useEffect, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Check, CircleAlert, Copy, Info, Loader2, Monitor, Moon, Sun, TriangleAlert, X } from "lucide-react";

/* ---------------------------------------------------------------- submit button with pending state */
export function SubmitButton({ children, className = "btn btn-primary", pendingLabel, name, value, formAction, disabled, title }: {
  children: ReactNode; className?: string; pendingLabel?: string; name?: string; value?: string; formAction?: (fd: FormData) => void | Promise<void>; disabled?: boolean; title?: string;
}) {
  const { pending, data } = useFormStatus();
  // Only the button that submitted shows the spinner (forms can hold several submit buttons).
  const mine = pending && (!name || data?.get(name) === value);
  return (
    <button className={className} name={name} value={value} formAction={formAction} disabled={disabled || pending} aria-busy={mine} title={title}>
      {mine ? <Loader2 className="animate-spin" aria-hidden /> : null}
      {mine && pendingLabel ? pendingLabel : children}
    </button>
  );
}

/* ---------------------------------------------------------------- toasts */
type Tone = "success" | "error" | "warning" | "info";
const ICON = { success: Check, error: CircleAlert, warning: TriangleAlert, info: Info };
const TONE = { success: "text-success", error: "text-danger", warning: "text-warning", info: "text-info" };

/** Renders a server-provided result message as a toast (once; dismissible; errors stay until closed). */
export function Toast({ tone = "success", title, message, duration }: { tone?: Tone; title?: string; message: ReactNode; duration?: number }) {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    const ms = duration ?? (tone === "error" || tone === "warning" ? 0 : 9000);
    if (!ms) return;
    const t = setTimeout(() => setOpen(false), ms);
    return () => clearTimeout(t);
  }, [tone, duration]);
  if (!open) return null;
  const I = ICON[tone];
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex justify-center px-4 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:justify-end">
      <div role={tone === "error" ? "alert" : "status"} aria-live="polite" className="pointer-events-auto flex w-full max-w-md animate-slide-up items-start gap-3 rounded-xl border border-border bg-surface p-3.5 pr-2.5 text-[13.5px] shadow-pop">
        <I className={`mt-0.5 size-[18px] shrink-0 ${TONE[tone]}`} aria-hidden />
        <div className="min-w-0 flex-1">
          {title ? <div className="font-semibold">{title}</div> : null}
          <div className="text-fg-2 break-words">{message}</div>
        </div>
        <button type="button" onClick={() => setOpen(false)} className="btn btn-quiet btn-sm btn-icon -mt-0.5" aria-label="Chiudi notifica"><X aria-hidden /></button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- theme */
type Theme = "light" | "dark" | "system";

function applyTheme(t: Theme) {
  const d = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", d);
}

export function ThemeToggle({ compact }: { compact?: boolean }) {
  const [theme, setTheme] = useState<Theme>("system");
  useEffect(() => {
    const saved = (localStorage.getItem("fs-theme") as Theme | null) ?? "system";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading a browser-only preference after mount
    setTheme(saved);
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const on = () => (localStorage.getItem("fs-theme") ?? "system") === "system" && applyTheme("system");
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const set = (t: Theme) => { setTheme(t); localStorage.setItem("fs-theme", t); applyTheme(t); };
  const opts: [Theme, typeof Sun, string][] = [["light", Sun, "Tema chiaro"], ["dark", Moon, "Tema scuro"], ["system", Monitor, "Tema di sistema"]];
  if (compact) {
    const next: Theme = theme === "light" ? "dark" : theme === "dark" ? "system" : "light";
    const Cur = opts.find((o) => o[0] === theme)![1];
    return <button type="button" className="btn btn-quiet btn-icon" onClick={() => set(next)} aria-label={`Tema: ${opts.find((o) => o[0] === theme)![2]}. Cambia`} title="Cambia tema"><Cur aria-hidden /></button>;
  }
  return (
    <div className="inline-flex rounded-lg border border-border bg-surface-2 p-0.5" role="radiogroup" aria-label="Tema">
      {opts.map(([t, I, l]) => (
        <button key={t} type="button" role="radio" aria-checked={theme === t} aria-label={l} title={l} onClick={() => set(t)}
          className={`grid h-6 w-7 place-items-center rounded-md transition-colors ${theme === t ? "bg-surface text-fg shadow-xs" : "text-muted hover:text-fg"}`}>
          <I className="size-3.5" aria-hidden />
        </button>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- copy to clipboard */
export function CopyButton({ text, label = "Copia" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn btn-secondary btn-sm" onClick={async () => { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1600); }}>
      {done ? <Check aria-hidden /> : <Copy aria-hidden />}{done ? "Copiato" : label}
    </button>
  );
}

/* ---------------------------------------------------------------- select-all checkbox for bulk tables */
export function SelectAll({ name = "ids", formId, label = "Seleziona tutti" }: { name?: string; formId?: string; label?: string }) {
  return (
    <input type="checkbox" aria-label={label} onChange={(e) => {
      const root = formId ? document.getElementById(formId) : e.currentTarget.closest("form");
      root?.querySelectorAll<HTMLInputElement>(`input[type=checkbox][name="${name}"]:not([disabled])`).forEach((c) => { c.checked = e.currentTarget.checked; c.dispatchEvent(new Event("change", { bubbles: true })); });
    }} />
  );
}

/** Shows "N selezionati" for a bulk form and enables its submit buttons only when something is selected. */
export function BulkCount({ formId, name = "ids" }: { formId: string; name?: string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const f = document.getElementById(formId);
    if (!f) return;
    const upd = () => setN(f.querySelectorAll(`input[type=checkbox][name="${name}"]:checked`).length);
    f.addEventListener("change", upd);
    upd();
    return () => f.removeEventListener("change", upd);
  }, [formId, name]);
  return <span className="text-[13px] text-muted tabular-nums">{n ? `${n} selezionati` : "Nessuna selezione"}</span>;
}

/** <select> that submits its form on change (used for quick stage moves in the CRM pipeline). */
export function AutoSubmitSelect({ name, defaultValue, options, label, className }: { name: string; defaultValue: string; options: string[]; label: string; className?: string }) {
  return (
    <select name={name} defaultValue={defaultValue} aria-label={label} className={className} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );
}
