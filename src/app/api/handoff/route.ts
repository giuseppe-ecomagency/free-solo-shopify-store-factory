import { repo } from "@/lib/db";
import { handoffCsv } from "@/lib/radar/adapter";
import { sendableApprovedAssets, type SalesAssets } from "@/lib/sales/engine";

export async function GET() {
  const r = repo();
  // only approved materials whose project is still "Pronta per l'invio al cliente" (same spec version)
  const assets = await sendableApprovedAssets(1000);
  const rows = [];
  for (const a of assets) {
    const d = a.data as SalesAssets;
    const p = await r.get("projects", { id: a.project_id });
    const input = (p?.data as { input?: { url?: string; manual?: { city?: string; socials?: string[] } } })?.input;
    // "fonte" for Client Radar: the public profile the lead came from (Radar import), else the website
    rows.push({ name: String(p?.name ?? ""), sourceUrl: input?.manual?.socials?.[0] ?? input?.url, website: input?.url, city: input?.manual?.city, observation: d.observations.map((o) => o.text).join("; ").slice(0, 900) || "Concept e-commerce preparato", previewUrl: d.previewUrl, message: d.message.body });
  }
  return new Response(handoffCsv(rows), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="radar-handoff.csv"' } });
}
