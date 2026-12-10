"use client";
import { useEffect, useRef, useState } from "react";
import { ExternalLink, Monitor, RotateCw, Smartphone, Tablet } from "lucide-react";

const DEVICES = { desktop: { w: 1440, label: "Desktop", I: Monitor }, tablet: { w: 820, label: "Tablet", I: Tablet }, mobile: { w: 390, label: "Mobile", I: Smartphone } } as const;
type Device = keyof typeof DEVICES;
const VAR: Record<string, string> = {
  color_background: "--fs-bg", color_surface: "--fs-surface", color_text: "--fs-text", color_mutedText: "--fs-muted", color_primary: "--fs-primary",
  color_onPrimary: "--fs-on-primary", color_accent: "--fs-accent", color_border: "--fs-border", color_sale: "--fs-sale",
};

/**
 * Same-origin preview with device frames. Colour and radius inputs of the editor form (`formId`) are applied
 * live to the iframe's CSS custom properties; texts, fonts and sections apply after "Salva nuova versione".
 */
export function LivePreview({ src, formId }: { src: string; formId?: string }) {
  const [device, setDevice] = useState<Device>("desktop");
  const [box, setBox] = useState({ w: 800, h: 640 });
  const [nonce, setNonce] = useState(0);
  const [loading, setLoading] = useState(true);
  const wrap = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const applyLive = () => {
    const form = formId ? (document.getElementById(formId) as HTMLFormElement | null) : null;
    const root = frame.current?.contentDocument?.querySelector<HTMLElement>(".fs-root");
    if (!form || !root) return;
    for (const [name, v] of Object.entries(VAR)) {
      const inp = form.elements.namedItem(name) as HTMLInputElement | null;
      if (inp?.value) root.style.setProperty(v, inp.value);
    }
    const rad = form.elements.namedItem("radius") as HTMLInputElement | null;
    if (rad?.value) root.style.setProperty("--fs-radius", `${rad.value}px`);
  };
  useEffect(() => {
    const form = formId ? document.getElementById(formId) : null;
    if (!form) return;
    form.addEventListener("input", applyLive);
    return () => form.removeEventListener("input", applyLive);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formId]);

  const d = DEVICES[device];
  const scale = Math.min(1, box.w / d.w);
  const frameH = Math.max(400, box.h / scale);

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <div className="flex gap-1.5" aria-hidden><span className="size-2.5 rounded-full bg-[#ff5f57]" /><span className="size-2.5 rounded-full bg-[#febc2e]" /><span className="size-2.5 rounded-full bg-[#28c840]" /></div>
        <div className="mx-2 hidden min-w-0 flex-1 truncate rounded-md bg-surface-2 px-2.5 py-1 font-mono text-[11.5px] text-muted sm:block">{src}</div>
        <div className="ml-auto inline-flex rounded-lg border border-border bg-surface-2 p-0.5" role="radiogroup" aria-label="Dispositivo">
          {(Object.keys(DEVICES) as Device[]).map((k) => {
            const I = DEVICES[k].I;
            return (
              <button key={k} type="button" role="radio" aria-checked={device === k} onClick={() => { setDevice(k); }} title={`${DEVICES[k].label} (${DEVICES[k].w}px)`}
                className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[12.5px] font-medium transition-colors ${device === k ? "bg-surface text-fg shadow-xs" : "text-muted hover:text-fg"}`}>
                <I className="size-4" aria-hidden /><span className="hidden xl:inline">{DEVICES[k].label}</span>
              </button>
            );
          })}
        </div>
        <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => { setLoading(true); setNonce((n) => n + 1); }} aria-label="Ricarica anteprima" title="Ricarica"><RotateCw aria-hidden /></button>
        <a className="btn btn-quiet btn-sm btn-icon" href={src} target="_blank" rel="noreferrer" aria-label="Apri anteprima in una nuova scheda" title="Apri in nuova scheda"><ExternalLink aria-hidden /></a>
      </div>
      <div ref={wrap} className="relative min-h-0 flex-1 overflow-hidden bg-[repeating-linear-gradient(45deg,var(--surface-2)_0_10px,var(--bg)_10px_20px)]">
        <div className="absolute left-1/2 top-0 origin-top transition-[width] duration-300" style={{ width: d.w, height: frameH, transform: `translateX(-50%) scale(${scale})` }}>
          <iframe key={nonce} ref={frame} title={`Anteprima ${d.label.toLowerCase()}`} src={src} onLoad={() => { setLoading(false); applyLive(); }}
            className={`size-full border-0 bg-white ${device !== "desktop" ? "shadow-pop" : ""}`} />
        </div>
        {loading ? <div className="absolute inset-0 grid place-items-center bg-surface/60 text-[13px] text-muted backdrop-blur-[1px]"><span className="inline-flex items-center gap-2"><RotateCw className="size-4 animate-spin" aria-hidden />Caricamento anteprima…</span></div> : null}
      </div>
    </div>
  );
}
