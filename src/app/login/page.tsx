import { Layers, LockKeyhole, ShieldCheck, Sparkles, TriangleAlert } from "lucide-react";
import { RESET_URL } from "@/lib/security/unico";
import { PasswordField } from "./password-field";
import { THEME_SCRIPT } from "@/components/ui/theme-script";

export const metadata = { title: "Accedi" };

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const { error, next } = await searchParams;
  return (
    <div className="app grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      <aside className="relative hidden overflow-hidden bg-[#0d0d14] p-12 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute inset-0 opacity-90" style={{ background: "radial-gradient(60% 50% at 20% 10%, rgba(109,109,240,.45), transparent 70%), radial-gradient(50% 40% at 90% 90%, rgba(59,130,246,.25), transparent 70%)" }} aria-hidden />
        <div className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)", backgroundSize: "44px 44px" }} aria-hidden />
        <div className="relative flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-[10px] bg-gradient-to-br from-[#6d6df0] to-[#3b3bb3] shadow-lg">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 20 10 8l4 7 2-3 4 8" /><circle cx="17" cy="6" r="1.6" fill="currentColor" stroke="none" /></svg>
          </span>
          <span className="text-[15px] font-semibold tracking-tight">Free Solo <span className="font-normal text-white/60">Store Factory</span></span>
        </div>
        <div className="relative mt-auto max-w-md">
          <h2 className="!text-[34px] !font-semibold !leading-[1.1] !tracking-[-0.03em]">Anteprime e-commerce su misura, pronte per Shopify.</h2>
          <p className="mt-4 text-[15px] leading-relaxed text-white/65">Dal brand al tema Online Store 2.0 in pochi secondi, con controllo qualità, materiali di vendita e approvazione umana a ogni passo.</p>
          <ul className="mt-8 grid gap-3 text-[13.5px] text-white/80">
            <li className="flex items-center gap-3"><Sparkles className="size-4 text-[#a5a5ff]" aria-hidden />Brand DNA con fonte di ogni dato</li>
            <li className="flex items-center gap-3"><Layers className="size-4 text-[#a5a5ff]" aria-hidden />Produzione in serie con coda e worker</li>
            <li className="flex items-center gap-3"><ShieldCheck className="size-4 text-[#a5a5ff]" aria-hidden />QA con screenshot reali e punteggio</li>
          </ul>
        </div>
      </aside>
      <main className="grid place-items-center px-6 py-12">
        <form action="/api/login" method="post" className="grid w-full max-w-[360px] animate-slide-up gap-6">
          <div className="grid gap-2">
            <span className="grid size-11 place-items-center rounded-xl border border-border bg-surface shadow-xs"><LockKeyhole className="size-5 text-accent" aria-hidden /></span>
            <h1 className="mt-2 !text-[26px]">Bentornato</h1>
            <p className="text-[13.5px] text-muted">Accedi all’area operatore di Free Solo · Store Factory.</p>
          </div>
          <input type="hidden" name="next" value={next ?? "/dashboard"} />
          <label className="field">Email<input name="email" type="email" required autoFocus autoComplete="username" className="!h-10" /></label>
          <PasswordField />
          {error === "locked" ? (
            <p role="alert" className="flex gap-2 rounded-lg bg-danger-soft px-3 py-2.5 text-[13px] text-danger"><TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />Troppi tentativi: accesso bloccato per 15 minuti.</p>
          ) : error === "down" ? (
            <p role="alert" className="flex gap-2 rounded-lg bg-danger-soft px-3 py-2.5 text-[13px] text-danger"><TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />Il servizio di accesso non risponde: riprova tra poco.</p>
          ) : error ? (
            <p role="alert" className="flex gap-2 rounded-lg bg-danger-soft px-3 py-2.5 text-[13px] text-danger"><TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />Email o password non corretti.</p>
          ) : null}
          <button className="btn btn-primary !h-10 w-full">Accedi</button>
          <a href={RESET_URL} className="text-center text-[13px] text-accent underline-offset-4 hover:underline">Password dimenticata?</a>
          <p className="text-center text-xs text-subtle">Sessione firmata · area non indicizzata</p>
        </form>
      </main>
    </div>
  );
}
