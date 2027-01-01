import { AtSign, FileJson, Globe, ImageIcon, Info, Languages, Palette, ShieldCheck, ShoppingBag, Sparkles, Type } from "lucide-react";
import type { ReactNode } from "react";
import { INDUSTRIES } from "@/lib/industry/registry";
import { ARCHETYPES } from "@/lib/creative/archetypes";
import { createAndGenerate, importKit } from "../actions";
import { ImageInput } from "@/components/dash/image-input";
import { PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";

export const metadata = { title: "Genera store" };

const SERIF = /Cormorant|Playfair|Lora|Garamond|Serif|Libre Baskerville|DM Serif/i;

function Step({ n, icon, title, description, children }: { n: number; icon: ReactNode; title: string; description?: string; children: ReactNode }) {
  return (
    <section className="card grid gap-5" aria-labelledby={`step-${n}`}>
      <div className="flex items-start gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent-soft text-[13px] font-semibold text-accent">{n}</span>
        <div className="min-w-0">
          <h2 id={`step-${n}`} className="flex items-center gap-2">{title}<span className="text-muted [&>svg]:size-4">{icon}</span></h2>
          {description ? <p className="mt-0.5 text-[13px] text-muted">{description}</p> : null}
        </div>
      </div>
      {children}
    </section>
  );
}

export default async function NewStore({ searchParams }: { searchParams: Promise<{ errore?: string }> }) {
  const { errore } = await searchParams;
  return (
    <>
      {errore ? (
        <div role="alert" data-testid="form-error" className="card mb-6 border-danger/40 bg-danger/10 text-[14px]">
          <strong>Non ho potuto generare lo store.</strong> {errore.slice(0, 300)}
        </div>
      ) : null}
      <PageHeader title="Genera store" description="Dai dati pubblici del brand a un’anteprima e-commerce Shopify-native in pochi secondi. Prezzi, recensioni e disponibilità compaiono solo se forniti o documentati nella fonte." />
      <form action={importKit} className="card mb-6 grid gap-4" aria-labelledby="kit-title" data-testid="brand-kit-form">
        <div className="flex items-start gap-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent"><FileJson className="size-4" aria-hidden /></span>
          <div className="min-w-0">
            <h2 id="kit-title">Parti da un brand kit del Design Engine</h2>
            <p className="mt-0.5 text-[13px] text-muted">Il file <code>freesolo.brand_kit.v1</code> scritto da <code>fsde export store-factory &lt;slug&gt;</code>. Colori (con il loro ruolo: fondo, inchiostro, azione), font e tono arrivano dal kit e non vengono dedotti di nuovo. Il kit non contiene prodotti, prezzi o recensioni: il catalogo resta illustrativo finché non arriva quello del cliente.</p>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="field">File del brand kit (.json)<input name="kitFile" type="file" accept="application/json,.json" /></label>
          <label className="field">Logo del brand (SVG, PNG, JPG o WebP; facoltativo)<input name="kitLogo" type="file" accept="image/svg+xml,image/png,image/jpeg,image/webp,.svg" /><span className="hint">Se il kit contiene già il logo (diritti registrati nel Design Engine) non serve caricarlo: si usa solo con la dichiarazione dei diritti qui sotto. Un file caricato qui ha la precedenza.</span></label>
          <label className="field md:col-span-2">Oppure incolla il JSON<textarea name="kitJson" rows={3} className="font-mono !text-[13px]" placeholder={'{ "schema": "freesolo.brand_kit.v1", "type": "brand.kit", "data": { … } }'} /></label>
          <label className="flex items-start gap-2.5 !font-normal"><input type="checkbox" name="kitLogoRights" className="mt-0.5" /> Dichiaro di avere il diritto di usare questo logo (caricato o contenuto nel kit) nella demo</label>
          <label className="flex items-start gap-2.5 !font-normal"><input type="checkbox" name="kitReadSite" className="mt-0.5" /> Leggi anche le pagine pubbliche del sito indicato nel kit (catalogo e testi reali, rispettando robots.txt; mai per i brand dimostrativi)</label>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SubmitButton className="btn btn-primary !h-10" pendingLabel="Importazione in corso…"><FileJson aria-hidden />Importa il brand kit</SubmitButton>
          <p className="text-xs text-muted">Lo stesso kit non crea un secondo progetto: se è cambiato, aggiorna quello esistente.</p>
        </div>
      </form>
      <form action={createAndGenerate} className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid gap-5">
          <Step n={1} icon={<Globe />} title="Fonte del brand" description="Lettura solo delle pagine pubbliche, rispettando robots.txt. Instagram, Facebook, TikTok e Google Business Profile non vengono letti in automatico: carica screenshot o incolla i dati.">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="field md:col-span-2">Sito web del brand<input name="url" type="text" inputMode="url" autoComplete="url" placeholder="www.nomebrand.it" /></label>
              <label className="field">Nome del brand<input name="name" maxLength={120} placeholder="Come appare sull’insegna" /></label>
              <label className="field">Settore (facoltativo, altrimenti rilevato)
                <select name="industry" defaultValue=""><option value="">Rilevamento automatico</option>{INDUSTRIES.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}</select>
              </label>
              <label className="field">Città<input name="city" maxLength={80} /></label>
              <label className="field">Profili social (link separati da virgola)<input name="socials" placeholder="instagram.com/nomebrand, facebook.com/nomebrand" /></label>
            </div>
          </Step>

          <Step n={2} icon={<Type />} title="Identità e racconto" description="Testi del brand usati come fonte: niente viene inventato.">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="field md:col-span-2">Descrizione (testo del brand, bio)<textarea name="description" rows={4} maxLength={3000} placeholder="Chi sono, cosa fanno, cosa li rende unici…" /></label>
              <label className="field">Slogan<input name="tagline" maxLength={200} /></label>
              <label className="field">Colori del brand (hex, separati da virgola)<input name="colors" placeholder="#6b2737, #f4efe8" /></label>
            </div>
          </Step>

          <Step n={3} icon={<ShoppingBag />} title="Catalogo" description="Facoltativo. Senza prezzo documentato il prodotto resta senza prezzo (e in bozza nel CSV).">
            <label className="field">Prodotti, uno per riga: <span className="hint">Titolo | prezzo | categoria | taglie | colori</span>
              <textarea name="products" rows={6} className="font-mono !text-[13px]" placeholder={"Abito in lino | 189 | Abiti | S,M,L | Sabbia,Nero\nBorsa a mano | | Accessori"} />
            </label>
          </Step>

          <Step n={4} icon={<ImageIcon />} title="Immagini" description="PNG/JPG/WebP, ridotte automaticamente nel browser (max 4 MB in totale).">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="field md:col-span-2 rounded-xl border border-dashed border-border-strong bg-surface-2 p-4">Immagini (PNG/JPG/WebP, ridotte automaticamente; max 4 MB in totale)<ImageInput name="images" /></label>
              <label className="field">Tipo di immagini
                <select name="imageKind"><option value="screenshot">Screenshot (profilo/sito)</option><option value="logo">Logo</option><option value="product">Prodotti</option><option value="lifestyle">Lifestyle</option><option value="catalog">Catalogo</option></select>
              </label>
              <label className="field">Uso delle immagini del brand
                <select name="assetPolicy"><option value="placeholders-only">Solo segnaposto (consigliato)</option><option value="brand-owned-demo">Immagini del brand, marcate “da autorizzare”</option></select>
              </label>
              <label className="flex items-start gap-2.5 rounded-lg bg-surface-2 p-3 !font-normal md:col-span-2"><input type="checkbox" name="rights" className="mt-0.5" /> Dichiaro di avere il diritto di usare queste immagini nella demo</label>
            </div>
          </Step>

          <Step n={5} icon={<AtSign />} title="Materiali social autorizzati" description="Social DNA: analizziamo luce, colori, composizione, soggetti e tono di voce dei contenuti del brand. Nessuna pagina social viene letta in automatico: carica materiali autorizzati o usa la Graph API con il tuo token.">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="field md:col-span-2 rounded-xl border border-dashed border-border-strong bg-surface-2 p-4">Post, foto di campagna, pagine di catalogo o linee guida esportate come immagini (il totale con le immagini sopra resta max 4 MB)<ImageInput name="socialImages" budgetBytes={2_500_000} /></label>
              <label className="field">Tipo di materiale
                <select name="socialImageKind"><option value="social">Post / foto social del brand</option><option value="screenshot">Screenshot profilo / griglia</option><option value="catalog">Pagine di catalogo</option><option value="guidelines">Linee guida / moodboard</option></select>
              </label>
              <label className="field">Username Instagram (facoltativo)<input name="instagramUsername" maxLength={60} placeholder="@nomebrand" pattern="@?[A-Za-z0-9._]{1,30}" /></label>
              <label className="field md:col-span-2">Testi social (bio, didascalie, export): un testo per blocco, separati da una riga vuota o da ---
                <textarea name="socialTexts" rows={6} maxLength={40000} placeholder={"Bio del profilo…\n\nDidascalia del post 1 #hashtag\n---\nDidascalia del post 2"} />
              </label>
              <label className="flex items-start gap-2.5 !font-normal"><input type="checkbox" name="socialFirstIsBio" className="mt-0.5" /> Il primo blocco è la bio del profilo</label>
              <label className="flex items-start gap-2.5 !font-normal"><input type="checkbox" name="instagramGraph" defaultChecked className="mt-0.5" /> Leggi il profilo con la Instagram Graph API (solo account Business/Creator, token dell’operatore configurato sul server)</label>
              <label className="flex items-start gap-2.5 rounded-lg bg-surface-2 p-3 !font-normal md:col-span-2"><input type="checkbox" name="socialRights" className="mt-0.5" /> Dichiaro che questi materiali sono del brand o che ho l’autorizzazione del titolare a usarli per l’analisi e la demo</label>
            </div>
          </Step>

          <Step n={6} icon={<Palette />} title="Stile creativo" description="Lascia la scelta automatica oppure imponi una direzione visiva.">
            <label className="field">Siti di riferimento (facoltativi, max 5 URL https, uno per riga)
              <textarea name="referenceUrls" rows={3} className="font-mono !text-[13px]" placeholder={"https://www.riferimento-1.example\nhttps://www.riferimento-2.example"} />
              <span className="hint">Solo ispirazione: leggiamo la struttura astratta (sezioni, griglia, gerarchia, spazio bianco) rispettando robots.txt. Testi, immagini e codice non vengono mai copiati né salvati.</span>
            </label>
            <fieldset className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-5">
              <legend className="sr-only">Stile creativo</legend>
              <label className="group relative grid cursor-pointer gap-2 rounded-xl border border-border bg-surface p-2.5 !font-normal transition-all hover:border-border-strong has-[:checked]:border-accent has-[:checked]:ring-2 has-[:checked]:ring-[var(--ring)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent">
                <input type="radio" name="archetype" value="" defaultChecked className="peer sr-only" />
                <span className="grid aspect-[4/3] place-items-center rounded-lg bg-gradient-to-br from-accent-soft to-surface-2 text-accent"><Sparkles className="size-6" aria-hidden /></span>
                <span className="text-[13px] font-semibold text-fg">Scelta automatica</span>
                <span className="text-[11.5px] leading-snug text-muted">In base a settore, posizionamento e palette.</span>
              </label>
              {ARCHETYPES.map((a) => (
                <label key={a.id} title={a.rationale} className="group relative grid cursor-pointer gap-2 rounded-xl border border-border bg-surface p-2.5 !font-normal transition-all hover:border-border-strong has-[:checked]:border-accent has-[:checked]:ring-2 has-[:checked]:ring-[var(--ring)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent">
                  <input type="radio" name="archetype" value={a.id} className="sr-only" />
                  <span className="relative grid aspect-[4/3] content-center gap-1.5 overflow-hidden rounded-lg border px-3" style={{ background: a.neutrals.background, borderColor: a.neutrals.border, color: a.neutrals.text }}>
                    <span className={`text-[19px] leading-none ${SERIF.test(a.heading) ? "font-serif" : "font-sans"}`} style={{ fontWeight: a.headingWeight, textTransform: a.transform, letterSpacing: `${a.tracking}em` }}>Aa Brand</span>
                    <span className="h-1 w-3/4 rounded" style={{ background: a.neutrals.mutedText, opacity: 0.35 }} />
                    <span className="h-1 w-1/2 rounded" style={{ background: a.neutrals.mutedText, opacity: 0.25 }} />
                    <span className="mt-1 h-4 w-14" style={{ borderRadius: Math.min(a.radius, 10), ...(a.buttonStyle === "outline" ? { border: `1px solid ${a.neutrals.text}` } : { background: a.neutrals.text }) }} />
                    <span className="absolute right-2 top-2 size-6 rounded-full" style={{ background: a.neutrals.surface, border: `1px solid ${a.neutrals.border}` }} />
                  </span>
                  <span className="text-[13px] font-semibold text-fg">{a.label}</span>
                  <span className="line-clamp-2 text-[11.5px] leading-snug text-muted">{a.heading} · {a.body}</span>
                </label>
              ))}
            </fieldset>
          </Step>
        </div>

        <aside className="grid gap-4 xl:sticky xl:top-[80px]">
          <div className="card grid gap-4">
            <h2 className="flex items-center gap-2"><Languages className="size-4 text-muted" aria-hidden />Lingue e modalità</h2>
            <label className="field">Lingua principale
              <select name="locale" defaultValue="it">{[["it", "Italiano"], ["en", "Inglese"], ["fr", "Francese"], ["de", "Tedesco"], ["es", "Spagnolo"]].map(([l, n]) => <option key={l} value={l}>{n}</option>)}</select>
            </label>
            <div className="field"><span className="text-[13px] font-medium text-fg-2">Lingue aggiuntive</span>
              <div className="flex flex-wrap gap-1.5">{["en", "fr", "de", "es"].map((l) => (
                <label key={l} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 !text-[12.5px] uppercase has-[:checked]:border-accent has-[:checked]:bg-accent-soft has-[:checked]:text-accent"><input type="checkbox" name="extraLocales" value={l} className="!size-3.5" />{l}</label>
              ))}</div>
            </div>
            <label className="field">Modalità
              <select name="mode"><option value="express">Express (regole, 0 €)</option><option value="advanced">Avanzata (AI entro budget)</option></select>
            </label>
            <SubmitButton className="btn btn-primary !h-10 w-full" pendingLabel="Generazione in corso…"><Sparkles aria-hidden />Genera anteprima</SubmitButton>
            <p className="text-center text-xs text-muted">Di solito meno di 10 secondi. Nessun invio, nessun dato al cliente.</p>
          </div>
          <div className="card grid gap-2.5 !p-4 text-[12.5px] text-fg-2">
            <div className="flex items-center gap-2 font-semibold text-fg"><ShieldCheck className="size-4 text-success" aria-hidden />Regole di veridicità</div>
            <p className="flex gap-2"><Info className="mt-0.5 size-3.5 shrink-0 text-muted" aria-hidden />Ogni dato del Brand DNA indica fonte e confidenza (verificato, dedotto, proposto).</p>
            <p className="flex gap-2"><Info className="mt-0.5 size-3.5 shrink-0 text-muted" aria-hidden />Prezzi, recensioni e disponibilità non vengono mai inventati.</p>
            <p className="flex gap-2"><Info className="mt-0.5 size-3.5 shrink-0 text-muted" aria-hidden />Checkout e pagamenti sono sempre disattivati nelle anteprime.</p>
          </div>
        </aside>
      </form>
    </>
  );
}
