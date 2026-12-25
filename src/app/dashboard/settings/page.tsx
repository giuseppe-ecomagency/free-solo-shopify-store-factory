import type { ReactNode } from "react";
import { Archive, Gauge, KeyRound, LogOut, Palette, Save, Scale, Tag, UserRound } from "lucide-react";
import { getSetting } from "@/lib/queue/engine";
import { priceList, sender } from "@/lib/sales/engine";
import { DEFAULT_WEIGHTS } from "@/lib/radar/adapter";
import { dailyBudget } from "@/lib/ai/router";
import { logoutEverywhereAction, migrateAssetsAction, settingsAction } from "../actions";
import { storageStats } from "@/lib/assets/store";
import { repo } from "@/lib/db";
import { SESSION_TTL_HOURS } from "@/lib/auth";
import { Alert, PageHeader } from "@/components/ui";
import { SubmitButton, ThemeToggle, Toast } from "@/components/ui/client";

export const metadata = { title: "Impostazioni" };

function Panel({ id, icon, title, description, children, footer }: { id: string; icon: ReactNode; title: string; description?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <section id={id} className="card card-flush">
      <div className="grid gap-5 p-5 md:grid-cols-[240px_minmax(0,1fr)]">
        <div>
          <h2 className="flex items-center gap-2"><span className="text-muted [&>svg]:size-4">{icon}</span>{title}</h2>
          {description ? <p className="mt-1 text-[13px] text-muted">{description}</p> : null}
        </div>
        <div className="grid min-w-0 gap-4">{children}</div>
      </div>
      {footer ? <div className="flex items-center justify-end gap-3 border-t border-border bg-surface-2 px-5 py-3">{footer}</div> : null}
    </section>
  );
}

export default async function Settings({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const store = await storageStats();
  const [snd, prices, budget, qa, cap, conc, weights] = await Promise.all([
    sender(), priceList(), dailyBudget(), getSetting("qa_threshold", 80), getSetting("max_generations_per_day", 200), getSetting("worker_concurrency", 2), getSetting("lead_weights", {}),
  ]);
  const NAV = [["sender", "Mittente"], ["prices", "Listino"], ["limits", "Limiti e qualità"], ["weights", "Punteggio lead"], ["storage", "Archivio immagini"], ["appearance", "Aspetto"], ["security", "Sicurezza"]];
  return (
    <>
      {sp.saved ? <Toast message="Salvato." /> : null}
      {sp.error ? <Toast tone="error" title="Non salvato" message={sp.error.slice(0, 300)} /> : null}
      {sp.migrated ? <Toast message={`Spostate ${sp.migrated} immagini.`} /> : null}
      {sp.loggedOut ? <Toast message="Tutte le sessioni sono state chiuse." /> : null}
      <PageHeader title="Impostazioni" description="Configurazione dell’operatore. Chiavi e segreti si impostano solo come variabili d’ambiente, mai qui." />
      <div className="grid items-start gap-6 lg:grid-cols-[180px_minmax(0,1fr)]">
        <nav aria-label="Sezioni impostazioni" className="sticky top-20 hidden gap-0.5 lg:grid">
          {NAV.map(([id, l]) => <a key={id} href={`#${id}`} className="rounded-lg px-2.5 py-1.5 text-[13px] text-fg-2 no-underline hover:bg-surface-2 hover:text-fg">{l}</a>)}
        </nav>
        <div className="grid gap-5">
          <form action={settingsAction}>
            <input type="hidden" name="section" value="sender" />
            <Panel id="sender" icon={<UserRound />} title="Mittente" description="Compare in messaggi e proposte." footer={<SubmitButton className="btn btn-primary btn-sm" pendingLabel="Salvo…"><Save aria-hidden />Salva mittente</SubmitButton>}>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="field">Nome e cognome<input name="name" defaultValue={snd?.name} required /></label>
                <label className="field">Attività<input name="company" defaultValue={snd?.company} required /></label>
                <label className="field">Email<input name="email" type="email" defaultValue={snd?.email} required /></label>
                <label className="field">Telefono<input name="phone" defaultValue={snd?.phone} /></label>
                <label className="field">Sito<input name="website" defaultValue={snd?.website} /></label>
                <label className="field">Partita IVA<input name="vat" defaultValue={snd?.vat} /></label>
              </div>
            </Panel>
          </form>

          <form action={settingsAction}>
            <input type="hidden" name="section" value="prices" />
            <Panel id="prices" icon={<Tag />} title="Listino" description="Unica fonte dei prezzi nelle proposte: nessun prezzo viene inventato." footer={<SubmitButton className="btn btn-primary btn-sm" pendingLabel="Salvo…"><Save aria-hidden />Salva listino</SubmitButton>}>
              <label className="field">Una voce per riga: <span className="hint font-mono">Nome | prezzo € | incluso; incluso; …</span>
                <textarea name="prices" rows={5} className="font-mono !text-[13px]" defaultValue={prices.map((p) => `${p.label} | ${p.price} | ${p.includes.join("; ")}`).join("\n")} />
              </label>
            </Panel>
          </form>

          <form action={settingsAction}>
            <input type="hidden" name="section" value="limits" />
            <Panel id="limits" icon={<Gauge />} title="Limiti e qualità" description="Se AI_DAILY_BUDGET_EUR è impostata nell’ambiente, è un tetto massimo: qui si può solo abbassare." footer={<SubmitButton className="btn btn-primary btn-sm" pendingLabel="Salvo…"><Save aria-hidden />Salva limiti</SubmitButton>}>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="field">Budget AI giornaliero (€; 0 = nessuna spesa)<input name="budget" type="number" step="0.01" min={0} defaultValue={budget} /></label>
                <label className="field">Soglia QA (0–100)<input name="qa" type="number" min={0} max={100} defaultValue={qa} /></label>
                <label className="field">Generazioni massime al giorno<input name="cap" type="number" min={0} defaultValue={cap} /></label>
                <label className="field">Job in parallelo (1–8)<input name="concurrency" type="number" min={1} max={8} defaultValue={conc} /></label>
              </div>
              <Alert tone="warning">Aumentare il budget autorizza spese reali sui fornitori configurati.</Alert>
            </Panel>
          </form>

          <form action={settingsAction}>
            <input type="hidden" name="section" value="weights" />
            <Panel id="weights" icon={<Scale />} title="Punteggio lead" description="Euristico: non è una probabilità di vendita." footer={<SubmitButton className="btn btn-primary btn-sm" pendingLabel="Salvo…"><Save aria-hidden />Salva pesi</SubmitButton>}>
              <label className="field">JSON: solo le chiavi da cambiare.
                <textarea name="weights" rows={3} className="font-mono !text-[13px]" defaultValue={JSON.stringify(weights)} />
              </label>
              <p className="text-xs text-muted">Predefiniti: <code className="break-all">{JSON.stringify(DEFAULT_WEIGHTS)}</code></p>
            </Panel>
          </form>

          <form action={migrateAssetsAction}>
            <Panel id="storage" icon={<Archive />} title="Archivio immagini" description={store.backend === "supabase" ? "Supabase Storage (bucket privato)" : repo().driver === "postgres" ? "Database Postgres (Neon), immagini compresse e deduplicate" : "Database locale"}
              footer={store.legacy ? <SubmitButton className="btn btn-secondary btn-sm" pendingLabel="Sposto…">Sposta le immagini vecchie nell’archivio</SubmitButton> : undefined}>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {([["Immagini", store.assets], ["File unici", store.uniqueBlobs], ["Spazio (WebP)", `${(store.bytes / 1048576).toFixed(1)} MB`], ["Formato vecchio", store.legacy]] as const).map(([k, v]) => (
                  <div key={k} className="rounded-lg bg-surface-2 p-3"><div className="text-xs text-muted">{k}</div><div className="mt-0.5 text-lg font-semibold tabular-nums">{v}</div></div>
                ))}
              </div>
            </Panel>
          </form>

          <Panel id="appearance" icon={<Palette />} title="Aspetto" description="Preferenza salvata in questo browser.">
            <div className="flex items-center gap-3"><span className="text-[13px] text-fg-2">Tema</span><ThemeToggle /></div>
          </Panel>

          <form action={logoutEverywhereAction}>
            <Panel id="security" icon={<KeyRound />} title="Sicurezza" description={`Le sessioni durano ${SESSION_TTL_HOURS} ore.`} footer={<SubmitButton className="btn btn-danger btn-sm" pendingLabel="Chiudo…"><LogOut aria-hidden />Esci da tutti i dispositivi</SubmitButton>}>
              <p className="text-[13px] text-fg-2">Dopo 5 password errate l’accesso da quel dispositivo si blocca per 15 minuti (30 errori complessivi bloccano tutti).</p>
            </Panel>
          </form>
        </div>
      </div>
    </>
  );
}
