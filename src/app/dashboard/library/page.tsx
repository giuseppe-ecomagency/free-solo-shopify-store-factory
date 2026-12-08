import { SECTIONS } from "@/lib/shopify/sections";
import { ARCHETYPES } from "@/lib/creative/archetypes";
import { INDUSTRIES } from "@/lib/industry/registry";

export default function Library() {
  return (
    <>
      <h1>Libreria componenti</h1>
      <p className="muted max-w-3xl">Gli store non sono generati riscrivendo codice per ogni cliente: vengono composti da queste sezioni Shopify-native (Liquid + schema), personalizzate con token di design. Le stesse classi CSS sono usate dall’anteprima e dal tema esportato.</p>
      <div className="card">
        <h2>Stili creativi ({ARCHETYPES.length})</h2>
        <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-3">
          {ARCHETYPES.map((a) => (
            <div key={a.id} className="border rounded-md p-3" style={{ background: a.neutrals.background, color: a.neutrals.text, borderRadius: a.radius }}>
              <div style={{ fontFamily: a.heading, fontWeight: a.headingWeight, textTransform: a.transform, fontSize: 20 }}>{a.label}</div>
              <div className="text-xs mt-1" style={{ color: a.neutrals.mutedText }}>{a.heading} / {a.body} · raggio {a.radius}px · bottoni {a.buttonStyle}</div>
              <p className="text-xs mt-2">{a.rationale}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="card">
        <h2>Sezioni Shopify ({SECTIONS.length})</h2>
        <table>
          <thead><tr><th>Sezione</th><th>Nome nel tema</th><th>Impostazioni</th><th>Blocchi</th><th>Usata da</th></tr></thead>
          <tbody>
            {SECTIONS.map((d) => (
              <tr key={d.type}>
                <td><code>{d.type}</code></td><td>{d.name}</td><td>{d.settings.length}</td><td>{(d.blocks ?? []).map((b) => b.type).join(", ")}</td>
                <td className="text-xs">{INDUSTRIES.filter((i) => i.homeSections.includes(d.type as never)).map((i) => i.id).join(", ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card">
        <h2>Settori ({INDUSTRIES.length})</h2>
        <table>
          <thead><tr><th>Settore</th><th>Filtri</th><th>Metafield</th><th>Formato immagini</th></tr></thead>
          <tbody>{INDUSTRIES.map((i) => <tr key={i.id}><td>{i.label}</td><td className="text-xs">{i.filters.join(", ")}</td><td className="text-xs">{i.metafields.map((m) => m.key).join(", ")}</td><td>{i.imageRatio}</td></tr>)}</tbody>
        </table>
      </div>
    </>
  );
}
