/**
 * Presentation page for the prospect: the demo shown in desktop and mobile frames, what was built
 * (palette, type, effects, pages) and who prepared it. Same capability link as the preview (/p/<token>):
 * private, noindex, revocable. Always states that it is an unofficial concept.
 */
import type { Metadata } from "next";
import { previewCtx } from "@/lib/preview-ctx";
import { sender } from "@/lib/sales/engine";
import { googleFontsHref } from "@/lib/components/css";
import { FX_LABELS, NO_FX } from "@/lib/components/fx";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const { spec } = await previewCtx(token);
  return { title: `Proposta per ${spec.brand.name} · Concept dimostrativo`, robots: { index: false, follow: false, nocache: true }, referrer: "no-referrer" };
}

export default async function Presentation({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { spec, base } = await previewCtx(token, true);
  const who = await sender();
  const t = spec.tokens;
  const c = t.colors;
  const fx = t.fx ?? NO_FX;
  const fonts = googleFontsHref(t);
  const home = spec.pages.find((p) => p.template === "index");
  const firstProduct = spec.products.find((p) => !p.isDemo) ?? spec.products[0];
  const firstCollection = spec.collections.find((x) => x.handle !== "all") ?? spec.collections[0];
  const about = spec.pages.find((p) => /about|chi-siamo/.test(p.handle ?? ""));
  const links = [
    ["Home", base],
    firstCollection ? [firstCollection.title, `${base}/collections/${firstCollection.handle}`] : null,
    firstProduct ? [firstProduct.title, `${base}/products/${firstProduct.handle}`] : null,
    about ? ["Chi siamo", `${base}/pages/${about.handle}`] : null,
    ["Carrello (demo)", `${base}/cart`],
  ].filter(Boolean) as [string, string][];
  const sections = home?.sections.filter((s) => !s.disabled).length ?? 0;
  const realProducts = spec.products.filter((p) => !p.isDemo).length;
  const swatches = [...new Set([c.primary, c.accent, c.background, c.surface, c.text].map((x) => x.toLowerCase()))];
  const css = `
  .pz{--p:${c.primary};--a:${c.accent};--bg:${c.background};--tx:${c.text};--mu:${c.mutedText};--bd:${c.border};--sf:${c.surface};
    font-family:"${t.typography.body.family}",system-ui,sans-serif;background:var(--bg);color:var(--tx);min-height:100vh;margin:0}
  .pz h1,.pz h2{font-family:"${t.typography.heading.family}",Georgia,serif;font-weight:${t.typography.heading.weight};letter-spacing:${t.typography.heading.tracking}em;text-transform:${t.typography.heading.transform};margin:0}
  .pz-wrap{max-width:1240px;margin:0 auto;padding:clamp(24px,4vw,56px)}
  .pz-note{font-size:13px;color:var(--mu);border:1px solid var(--bd);border-radius:999px;padding:6px 14px;display:inline-block}
  .pz-hero{display:grid;gap:18px;margin:28px 0 40px}
  .pz-hero h1{font-size:clamp(34px,5.4vw,68px);line-height:1.02}
  .pz-hero p{font-size:clamp(16px,1.4vw,19px);color:var(--mu);max-width:60ch;margin:0}
  .pz-stage{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:28px;align-items:end}
  .pz-desk{border-radius:14px;overflow:hidden;border:1px solid var(--bd);box-shadow:0 40px 80px -40px rgba(0,0,0,.45);background:#fff}
  .pz-bar{height:30px;background:var(--sf);display:flex;gap:6px;align-items:center;padding:0 12px}.pz-bar i{width:10px;height:10px;border-radius:50%;background:var(--bd)}
  .pz-desk .pz-vp{position:relative;width:100%;aspect-ratio:16/10;overflow:hidden}
  .pz-desk iframe{position:absolute;inset:0;width:1440px;height:900px;border:0;transform-origin:0 0;transform:scale(var(--s,.62))}
  .pz-phone{border:10px solid #111;border-radius:38px;overflow:hidden;box-shadow:0 40px 80px -40px rgba(0,0,0,.55);background:#fff;aspect-ratio:9/19.5;position:relative}
  .pz-phone iframe{position:absolute;inset:0;width:390px;height:845px;border:0;transform-origin:0 0;transform:scale(.72)}
  .pz-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:16px;margin:56px 0}
  .pz-card{border:1px solid var(--bd);border-radius:14px;padding:20px;background:color-mix(in srgb,var(--sf) 55%,transparent)}
  .pz-card h2{font-size:22px;margin-bottom:10px}.pz-card p,.pz-card li{font-size:14.5px;color:var(--mu);margin:4px 0}
  .pz-sw{display:flex;gap:8px;margin-top:8px}.pz-sw span{width:34px;height:34px;border-radius:50%;border:1px solid var(--bd)}
  .pz-links{display:flex;flex-wrap:wrap;gap:10px;margin:8px 0 48px}
  .pz-btn{display:inline-flex;align-items:center;gap:8px;padding:13px 22px;border-radius:${Math.min(t.radius, 999)}px;background:var(--p);color:${c.onPrimary};text-decoration:none;font-weight:600}
  .pz-ghost{display:inline-flex;padding:11px 18px;border-radius:${Math.min(t.radius, 999)}px;border:1px solid var(--bd);color:var(--tx);text-decoration:none;font-size:14px}
  .pz-foot{border-top:1px solid var(--bd);padding-top:28px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:16px;font-size:14px;color:var(--mu)}
  @media (max-width:900px){.pz-stage{grid-template-columns:1fr}.pz-desk{display:none}.pz-phone{max-width:300px;margin:0 auto}}`;
  return (
    <div className="pz" lang="it">
      {fonts ? <link rel="stylesheet" href={fonts} /> : null}
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <div className="pz-wrap">
        <span className="pz-note" data-testid="concept-note">Concept dimostrativo non ufficiale · non è il sito di {spec.brand.name}</span>
        <header className="pz-hero">
          <h1>Una proposta di e-commerce per {spec.brand.name}</h1>
          <p>Abbiamo preparato un’anteprima navigabile, costruita sull’identità del vostro brand: colori, caratteri, tono e prodotti. Esploratela come la vedrebbero i vostri clienti, da computer e da telefono.</p>
          <div><a className="pz-btn" href={base} target="_blank" rel="noopener">Apri il sito demo →</a></div>
        </header>
        <div className="pz-stage">
          <div className="pz-desk"><div className="pz-bar"><i /><i /><i /></div><div className="pz-vp" data-pz-scale><iframe src={base} title={`Anteprima desktop di ${spec.brand.name}`} loading="lazy" tabIndex={-1} /></div></div>
          <div className="pz-phone"><iframe src={base} title={`Anteprima mobile di ${spec.brand.name}`} loading="lazy" tabIndex={-1} /></div>
        </div>
        <div className="pz-grid">
          <div className="pz-card"><h2>Identità</h2><p>Colori del brand</p><div className="pz-sw">{swatches.map((s, i) => <span key={i} style={{ background: s }} title={s} />)}</div><p style={{ marginTop: 12 }}>Titoli in {t.typography.heading.family}, testi in {t.typography.body.family}</p></div>
          <div className="pz-card"><h2>Esperienza</h2><ul style={{ paddingLeft: 18, margin: 0 }}><li>Luce: {FX_LABELS.light[fx.light]}</li><li>Profondità: {FX_LABELS.depth[fx.depth]}</li><li>{sections} sezioni in home, pensate per il settore {spec.industry?.label ?? ""}</li><li>Ottimizzato per telefono, accessibile, veloce</li></ul></div>
          <div className="pz-card"><h2>Catalogo</h2><p>{realProducts ? `${realProducts} prodotti dal vostro catalogo` : "Prodotti illustrativi: verranno sostituiti con il vostro catalogo"}</p><p>{spec.collections.length} collezioni · lingue: {spec.locales.join(", ").toUpperCase()}</p></div>
          <div className="pz-card"><h2>Pronto per Shopify</h2><p>Tema Online Store 2.0 modificabile dall’editor di Shopify: sezioni, colori, caratteri ed effetti si cambiano senza programmare.</p></div>
        </div>
        <h2 style={{ fontSize: 26, marginBottom: 12 }}>Pagine da esplorare</h2>
        <nav className="pz-links">{links.map(([l, h]) => <a key={h} className="pz-ghost" href={h} target="_blank" rel="noopener">{l}</a>)}</nav>
        <footer className="pz-foot">
          <div>{who ? <>Preparato da <strong>{who.company || who.name}</strong>{who.name && who.company ? ` · ${who.name}` : ""}</> : "Preparato con Free Solo"}<br />Testi, immagini e prezzi sono da confermare con voi prima di qualsiasi pubblicazione. Nessun acquisto è possibile nella demo.</div>
          {who ? <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>{who.email ? <a className="pz-btn" href={`mailto:${who.email}?subject=${encodeURIComponent(`Proposta e-commerce ${spec.brand.name}`)}`}>Scrivici</a> : null}{who.phone ? <a className="pz-ghost" href={`tel:${who.phone.replace(/\s+/g, "")}`}>{who.phone}</a> : null}{who.website ? <a className="pz-ghost" href={who.website} rel="noopener">{who.website.replace(/^https?:\/\//, "")}</a> : null}</div> : null}
        </footer>
      </div>
      <script dangerouslySetInnerHTML={{ __html: "(function(){var v=document.querySelector('[data-pz-scale]');if(!v)return;var f=function(){v.style.setProperty('--s',(v.clientWidth/1440).toFixed(4))};f();addEventListener('resize',f)})()" }} />
    </div>
  );
}
