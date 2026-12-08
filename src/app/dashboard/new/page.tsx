import { INDUSTRIES } from "@/lib/industry/registry";
import { ARCHETYPES } from "@/lib/creative/archetypes";
import { createAndGenerate } from "../actions";
import { ImageInput } from "@/components/dash/image-input";

export default function NewStore() {
  return (
    <>
      <h1>Genera store</h1>
      <p className="muted max-w-3xl">Inserisci il sito del brand (lettura solo delle pagine pubbliche, rispettando robots.txt) e/o i dati forniti manualmente.
        Per Instagram, Facebook, TikTok e Google Business Profile la lettura automatica non è attiva: carica screenshot o incolla i dati.
        Prezzi, recensioni e disponibilità compaiono solo se forniti o documentati nella fonte.</p>
      <form action={createAndGenerate} className="card grid gap-4 max-w-4xl" encType="multipart/form-data">
        <div className="grid md:grid-cols-2 gap-4">
          <label className="grid gap-1">Sito web del brand<input name="url" type="url" placeholder="https://..." /></label>
          <label className="grid gap-1">Nome del brand<input name="name" maxLength={120} /></label>
          <label className="grid gap-1">Settore (facoltativo, altrimenti rilevato)
            <select name="industry" defaultValue=""><option value="">Rilevamento automatico</option>{INDUSTRIES.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}</select>
          </label>
          <label className="grid gap-1">Città<input name="city" maxLength={80} /></label>
          <label className="grid gap-1 md:col-span-2">Descrizione (testo del brand, bio)<textarea name="description" rows={3} maxLength={3000} /></label>
          <label className="grid gap-1">Slogan<input name="tagline" maxLength={200} /></label>
          <label className="grid gap-1">Colori del brand (hex, separati da virgola)<input name="colors" placeholder="#6b2737, #f4efe8" /></label>
          <label className="grid gap-1 md:col-span-2">Profili social (URL https, separati da virgola)<input name="socials" /></label>
          <label className="grid gap-1 md:col-span-2">Prodotti, uno per riga: <code>Titolo | prezzo | categoria | taglie | colori</code>
            <textarea name="products" rows={5} placeholder={"Abito in lino | 189 | Abiti | S,M,L | Sabbia,Nero\nBorsa a mano | | Accessori"} />
          </label>
        </div>
        <fieldset className="grid md:grid-cols-3 gap-4 border-t pt-4">
          <label className="grid gap-1">Immagini (PNG/JPG/WebP, ridotte automaticamente; max 4 MB in totale)<ImageInput name="images" /></label>
          <label className="grid gap-1">Tipo di immagini
            <select name="imageKind"><option value="screenshot">Screenshot (profilo/sito)</option><option value="logo">Logo</option><option value="product">Prodotti</option><option value="lifestyle">Lifestyle</option><option value="catalog">Catalogo</option></select>
          </label>
          <label className="flex gap-2 items-start mt-5"><input type="checkbox" name="rights" /> Dichiaro di avere il diritto di usare queste immagini nella demo</label>
          <label className="grid gap-1">Uso delle immagini del brand
            <select name="assetPolicy"><option value="placeholders-only">Solo segnaposto (consigliato)</option><option value="brand-owned-demo">Immagini del brand, marcate “da autorizzare”</option></select>
          </label>
        </fieldset>
        <fieldset className="grid md:grid-cols-4 gap-4 border-t pt-4">
          <label className="grid gap-1">Lingua principale
            <select name="locale" defaultValue="it">{["it", "en", "fr", "de", "es"].map((l) => <option key={l}>{l}</option>)}</select>
          </label>
          <div className="grid gap-1"><span className="text-[13px]">Lingue aggiuntive</span>
            <div className="flex gap-3">{["en", "fr", "de", "es"].map((l) => <label key={l} className="flex gap-1"><input type="checkbox" name="extraLocales" value={l} />{l}</label>)}</div>
          </div>
          <label className="grid gap-1">Modalità
            <select name="mode"><option value="express">Express (regole, 0 €)</option><option value="advanced">Avanzata (AI entro budget)</option></select>
          </label>
          <label className="grid gap-1">Stile creativo
            <select name="archetype" defaultValue=""><option value="">Scelta automatica</option>{ARCHETYPES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select>
          </label>
        </fieldset>
        <div><button className="btn">Genera anteprima</button></div>
      </form>
    </>
  );
}
