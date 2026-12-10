import { Blocks, Palette, Store } from "lucide-react";
import { SECTIONS } from "@/lib/shopify/sections";
import { ARCHETYPES } from "@/lib/creative/archetypes";
import { INDUSTRIES } from "@/lib/industry/registry";
import { Card, PageHeader } from "@/components/ui";

export const metadata = { title: "Libreria componenti" };

export default function Library() {
  return (
    <>
      <PageHeader title="Libreria componenti" description="Gli store non sono generati riscrivendo codice per ogni cliente: vengono composti da sezioni Shopify-native (Liquid + schema), personalizzate con token di design. Le stesse classi CSS sono usate dall’anteprima e dal tema esportato."
        actions={<div className="flex gap-2"><span className="badge"><Palette className="size-3.5" aria-hidden />{ARCHETYPES.length} stili</span><span className="badge"><Blocks className="size-3.5" aria-hidden />{SECTIONS.length} sezioni</span><span className="badge"><Store className="size-3.5" aria-hidden />{INDUSTRIES.length} settori</span></div>} />
      <Card title={`Stili creativi (${ARCHETYPES.length})`}>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {ARCHETYPES.map((a) => (
            <article key={a.id} className="overflow-hidden rounded-xl border border-border">
              <div className="grid gap-2 p-4" style={{ background: a.neutrals.background, color: a.neutrals.text }}>
                <div className="flex items-center justify-between">
                  <span style={{ fontFamily: `${a.heading}, ${/Cormorant|Playfair|Lora/.test(a.heading) ? "Georgia, serif" : "system-ui, sans-serif"}`, fontWeight: a.headingWeight, textTransform: a.transform, letterSpacing: `${a.tracking}em`, fontSize: 21 }}>{a.label}</span>
                  <span className="flex -space-x-1.5">{[a.neutrals.background, a.neutrals.surface, a.neutrals.border, a.neutrals.mutedText, a.neutrals.text].map((c, i) => <span key={i} className="size-4 rounded-full ring-2" style={{ background: c, ["--tw-ring-color" as string]: a.neutrals.background }} />)}</span>
                </div>
                <span className="inline-block w-fit px-3 py-1 text-[11px]" style={{ borderRadius: a.radius, ...(a.buttonStyle === "outline" ? { border: `1px solid ${a.neutrals.text}` } : a.buttonStyle === "underline" ? { borderBottom: `2px solid ${a.neutrals.text}`, paddingInline: 0 } : { background: a.neutrals.text, color: a.neutrals.background }) }}>Scopri la collezione</span>
              </div>
              <div className="grid gap-1.5 border-t border-border bg-surface p-3.5">
                <div className="text-xs text-muted">{a.heading} / {a.body} · raggio {a.radius}px · bottoni {a.buttonStyle}</div>
                <p className="text-[12.5px] text-fg-2">{a.rationale}</p>
              </div>
            </article>
          ))}
        </div>
      </Card>
      <Card title={`Sezioni Shopify (${SECTIONS.length})`} flush>
        <div className="overflow-x-auto border-t border-border">
          <table>
            <thead><tr><th>Sezione</th><th>Nome nel tema</th><th>Impostazioni</th><th>Blocchi</th><th>Usata da</th></tr></thead>
            <tbody>
              {SECTIONS.map((d) => (
                <tr key={d.type}>
                  <td><code>{d.type}</code></td><td className="font-medium">{d.name}</td><td className="tabular-nums">{d.settings.length}</td><td className="text-xs text-muted">{(d.blocks ?? []).map((b) => b.type).join(", ") || "—"}</td>
                  <td><div className="flex flex-wrap gap-1">{INDUSTRIES.filter((i) => i.homeSections.includes(d.type as never)).map((i) => <span key={i.id} className="badge !h-5 !text-[11px]">{i.id}</span>)}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card title={`Settori (${INDUSTRIES.length})`} flush>
        <div className="overflow-x-auto border-t border-border">
          <table>
            <thead><tr><th>Settore</th><th>Filtri</th><th>Metafield</th><th>Formato immagini</th></tr></thead>
            <tbody>{INDUSTRIES.map((i) => <tr key={i.id}><td className="font-medium">{i.label}</td><td className="text-xs text-muted">{i.filters.join(", ")}</td><td className="text-xs text-muted">{i.metafields.map((m) => m.key).join(", ")}</td><td><span className="badge">{i.imageRatio}</span></td></tr>)}</tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
