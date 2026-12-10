/**
 * Sales Asset Engine. For each lead: preview link, desktop/mobile screenshots, mockup, brand summary,
 * opportunities, personalised message, economic proposal, quote CTA.
 * Rules (aligned with Client Radar's Compliance Engine):
 *  - messages use only verified observations with their source; inferences are labelled as such;
 *  - sender identified, source of data declared, opt-out sentence always present;
 *  - prices only from the operator's price list; nothing is ever sent automatically (status = bozza);
 *  - approval (and any export that prepares outreach) requires the project to be "Pronta per l'invio al
 *    cliente" (Commercial QA gate + human visual review of the same spec version, see lib/qa/review.ts).
 */
import { putAsset, readAsset } from "../assets/store";
import sharp from "sharp";
import type { BrandDNA, StoreSpec } from "../schema/store";
import { TENANT, audit, id, nowIso, repo } from "../db";
import { latestDna, latestSpec } from "../pipeline";
import { getSetting } from "../queue/engine";
import { getIndustry } from "../industry/registry";
import { escapeHtml } from "../security/sanitize";
import { readinessFor } from "../qa/review";

export interface PriceItem {
  id: string;
  label: string;
  price: number;
  currency: string;
  includes: string[];
}

export interface Sender {
  name: string;
  company: string;
  email: string;
  phone?: string;
  website?: string;
  vat?: string;
}

export interface SalesAssets {
  id: string;
  projectId: string;
  specVersion: number;
  status: "bozza" | "approvato" | "scartato";
  previewUrl: string;
  screenshots: { assetId: string; name: string; viewport: string }[];
  mockupAssetId?: string;
  summary: { label: string; value: string; kind: string; source: string }[];
  observations: { text: string; source: string }[];
  opportunities: { text: string; kind: string }[];
  message: { subject: string; body: string; channelNote: string };
  proposal: { items: PriceItem[]; total: number | null; currency: string; note: string; html: string };
  cta: { label: string; url: string };
  blockers: string[];
  /** snapshot of the ready-to-send gate when the materials were prepared (re-checked live on approval/export) */
  readiness?: { ready: boolean; reasons: string[]; specVersion: number | null; at: string };
  approvalNote?: string;
  approvedAt?: string;
  approvedReviewId?: string;
  createdAt: string;
}

export async function priceList(): Promise<PriceItem[]> {
  const raw = await getSetting<unknown>("price_list", []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((i) => i && typeof i.label === "string" && Number.isFinite(Number(i.price)) && Number(i.price) >= 0)
    .map((i, n) => ({ id: String(i.id ?? `voce-${n + 1}`), label: String(i.label).slice(0, 200), price: Number(i.price), currency: /^[A-Z]{3}$/.test(i.currency) ? i.currency : "EUR", includes: Array.isArray(i.includes) ? i.includes.map(String).slice(0, 20) : [] }));
}
export async function sender(): Promise<Sender | null> {
  return getSetting<Sender | null>("sender", null);
}

export function observationsFrom(dna: BrandDNA, spec: StoreSpec) {
  const obs: { text: string; source: string }[] = [];
  const v = (f?: { value: unknown; prov: { kind: string; source: string } }) => f && f.prov.kind === "verified";
  if (dna.website && v(dna.hasEcommerce) && dna.hasEcommerce.value === "yes") obs.push({ text: `sul vostro sito ${new URL(dna.website).hostname} sono pubblicati ${spec.products.filter((p) => !p.isDemo).length} prodotti con dati strutturati`, source: dna.hasEcommerce.prov.source });
  if (dna.platformDetected && v(dna.platformDetected)) obs.push({ text: `il sito attuale è basato su ${dna.platformDetected.value}`, source: dna.platformDetected.prov.source });
  const social = dna.socials.find((s) => ["instagram", "tiktok", "facebook"].includes(s.platform));
  if (social) obs.push({ text: `siete presenti su ${social.platform[0].toUpperCase() + social.platform.slice(1)} (${social.url.replace(/^https?:\/\/(www\.)?/, "")})`, source: social.url });
  if (dna.priceRange && v(dna.priceRange)) obs.push({ text: `i prezzi pubblicati vanno da ${dna.priceRange.value.min} a ${dna.priceRange.value.max} ${dna.priceRange.value.currency}`, source: dna.priceRange.prov.source });
  const documented = spec.products.filter((p) => !p.isDemo);
  if (documented.length) obs.push({ text: `nel concept abbiamo riportato ${documented.length} vostri prodotti (ad es. "${documented[0].title}")`, source: documented[0].prov.source });
  return obs;
}

async function mockup(desktop: Buffer, mobile: Buffer, bg: string): Promise<Buffer> {
  const W = 1600, H = 1000;
  const d = await sharp(desktop).resize(1200, 750, { fit: "cover", position: "top" }).toBuffer();
  const m = await sharp(mobile).resize(260, 560, { fit: "cover", position: "top" }).toBuffer();
  const frame = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="${bg}"/><rect x="88" y="88" width="1224" height="804" rx="18" fill="#111"/><rect x="1196" y="300" width="284" height="604" rx="34" fill="#111"/><text x="88" y="960" font-family="Helvetica" font-size="22" fill="#555">Concept dimostrativo non ufficiale — Free Solo</text></svg>`);
  return sharp(frame).composite([{ input: d, left: 100, top: 115 }, { input: m, left: 1208, top: 322 }]).jpeg({ quality: 80 }).toBuffer();
}

export function buildMessage(dna: BrandDNA, spec: StoreSpec, previewUrl: string, obs: { text: string; source: string }[], s: Sender | null) {
  const brand = dna.name.value;
  const sector = getIndustry(dna.industry.value).label.toLowerCase();
  const lines = [
    `Buongiorno ${brand},`,
    "",
    s ? `sono ${s.name} di ${s.company}: realizziamo e-commerce su Shopify per attività del settore ${sector}.` : `[mittente da configurare] — realizziamo e-commerce su Shopify per attività del settore ${sector}.`,
    "",
    obs.length ? `Guardando le vostre fonti pubbliche abbiamo notato che ${obs.slice(0, 3).map((o) => o.text).join("; ")}.` : "Abbiamo preparato un'idea partendo dalle informazioni che ci avete fornito.",
    "",
    `Per mostrarvi concretamente come potrebbe essere il vostro negozio online abbiamo preparato un concept dimostrativo (non ufficiale, nessun acquisto possibile): ${previewUrl}`,
    "Se vi interessa, possiamo trasformarlo nel vostro store Shopify riutilizzando il lavoro già fatto.",
    "",
    "Se preferite non ricevere altre comunicazioni da noi basta rispondere \"NO\" e non vi ricontatteremo.",
    `Fonte dei dati: ${[...new Set(obs.map((o) => { try { return new URL(o.source).hostname; } catch { return o.source; } }))].join(", ") || "informazioni fornite"}.`,
    "",
    s ? `${s.name} — ${s.company}${s.vat ? ` (P.IVA ${s.vat})` : ""}\n${s.email}${s.phone ? ` · ${s.phone}` : ""}${s.website ? ` · ${s.website}` : ""}` : "[firma da configurare]",
  ];
  return {
    subject: `${brand}: un'idea di negozio online (concept)`,
    body: lines.join("\n"),
    channelNote: "Bozza: invio solo manuale o tramite Outreach Engine/Client Radar dopo verifica della base giuridica (Compliance Engine). Un indirizzo pubblico non è consenso.",
  };
}

export function proposalHtml(dna: BrandDNA, items: PriceItem[], previewUrl: string, s: Sender | null) {
  const cur = items[0]?.currency ?? "EUR";
  const total = items.length ? items.reduce((a, i) => a + i.price, 0) : null;
  const fmt = (n: number) => new Intl.NumberFormat("it-IT", { style: "currency", currency: cur }).format(n);
  const rows = items.map((i) => `<tr><td><strong>${escapeHtml(i.label)}</strong><ul>${i.includes.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul></td><td style="text-align:right">${fmt(i.price)}</td></tr>`).join("");
  return {
    total,
    html: `<!doctype html><html lang="it"><head><meta charset="utf-8"><title>Proposta ${escapeHtml(dna.name.value)}</title><style>body{font:15px/1.6 system-ui;max-width:780px;margin:40px auto;padding:0 20px;color:#1a1a1a}table{width:100%;border-collapse:collapse}td{border-bottom:1px solid #ddd;padding:12px 6px;vertical-align:top}.tot{font-size:1.2em}</style></head><body>
<h1>Proposta per ${escapeHtml(dna.name.value)}</h1><p>Concept dimostrativo: <a href="${escapeHtml(previewUrl)}">${escapeHtml(previewUrl)}</a></p>
${items.length ? `<table>${rows}<tr class="tot"><td>Totale (IVA esclusa)</td><td style="text-align:right"><strong>${fmt(total!)}</strong></td></tr></table>` : `<p><em>Listino non configurato: inserire i prezzi in Impostazioni → Listino prima di inviare la proposta.</em></p>`}
<p>Abbonamento Shopify e app di terze parti sono a carico del cliente e non inclusi. Validità 30 giorni.</p>
<p>${s ? `${escapeHtml(s.name)} — ${escapeHtml(s.company)} · ${escapeHtml(s.email)}` : "[mittente da configurare]"}</p></body></html>`,
  };
}

export async function buildSalesAssets(projectId: string): Promise<SalesAssets> {
  const r = repo();
  const spec = await latestSpec(projectId);
  const dna = await latestDna(projectId);
  if (!spec || !dna) throw new Error("Progetto non generato");
  const preview = await r.get("previews", { project_id: projectId, revoked: 0, tenant_id: TENANT() });
  const base = process.env.APP_BASE_URL || process.env.QA_BASE_URL || "http://localhost:3000";
  const previewUrl = preview ? `${base}/p/${preview.token}` : "";
  const qa = (await r.list("qa_reports", { where: { project_id: projectId, tenant_id: TENANT() }, order: "created_at desc", limit: 1 }))[0];
  const screenshots = ((qa?.data as { screenshots?: SalesAssets["screenshots"] })?.screenshots ?? []).filter((s) => s.name === "home" || s.name === "product");
  let mockupAssetId: string | undefined;
  const dHome = screenshots.find((s) => s.viewport === "desktop" && s.name === "home");
  const mHome = screenshots.find((s) => s.viewport === "mobile" && s.name === "home");
  if (dHome && mHome) {
    const [a, b] = await Promise.all([readAsset(dHome.assetId), readAsset(mHome.assetId)]);
    if (a && b) {
      const buf = await mockup(a.bytes, b.bytes, spec.tokens.colors.surface);
      mockupAssetId = (await putAsset({ bytes: buf, kind: "mockup", projectId, license: "operator-uploaded", name: "mockup", maxSide: 3000 })).id;
    }
  }
  const obs = observationsFrom(dna, spec);
  const s = await sender();
  const items = await priceList();
  const { html, total } = proposalHtml(dna, items, previewUrl, s);
  const blockers: string[] = [];
  if (!s) blockers.push("Mittente non configurato (Impostazioni → Mittente)");
  if (!items.length) blockers.push("Listino non configurato (Impostazioni → Listino)");
  if (!preview) blockers.push("Nessun link di anteprima attivo");
  if (!qa || !Number(qa.passed)) blockers.push("Controllo qualità non superato");
  const summary = [
    { label: "Nome", value: dna.name.value, kind: dna.name.prov.kind, source: dna.name.prov.source },
    { label: "Settore", value: `${getIndustry(dna.industry.value).label}${dna.subsector ? ` · ${dna.subsector.value}` : ""}`, kind: dna.industry.prov.kind, source: dna.industry.prov.source },
    ...(dna.positioning ? [{ label: "Posizionamento", value: dna.positioning.value, kind: dna.positioning.prov.kind, source: dna.positioning.prov.evidence ?? dna.positioning.prov.source }] : []),
    ...(dna.priceRange ? [{ label: "Fascia prezzi documentata", value: `${dna.priceRange.value.min}–${dna.priceRange.value.max} ${dna.priceRange.value.currency}`, kind: dna.priceRange.prov.kind, source: dna.priceRange.prov.source }] : []),
    { label: "E-commerce", value: dna.hasEcommerce.value, kind: dna.hasEcommerce.prov.kind, source: dna.hasEcommerce.prov.evidence ?? dna.hasEcommerce.prov.source },
    ...(dna.toneOfVoice ? [{ label: "Tono di voce", value: dna.toneOfVoice.value.join(", "), kind: dna.toneOfVoice.prov.kind, source: dna.toneOfVoice.prov.source }] : []),
  ];
  const ready = await readinessFor(projectId);
  const assets: SalesAssets = {
    id: id(), projectId, specVersion: spec.version, status: "bozza", previewUrl, screenshots, mockupAssetId, summary,
    observations: obs,
    opportunities: dna.opportunities.map((o) => ({ text: o.value, kind: o.prov.kind })),
    message: buildMessage(dna, spec, previewUrl, obs, s),
    proposal: { items, total, currency: items[0]?.currency ?? "EUR", note: "Prezzi dal listino dell'operatore. IVA esclusa.", html },
    cta: { label: "Richiedi un preventivo", url: s ? `mailto:${s.email}?subject=${encodeURIComponent(`Preventivo store Shopify ${dna.name.value}`)}` : "" },
    blockers,
    readiness: { ready: ready.ready, reasons: ready.reasons, specVersion: ready.specVersion, at: nowIso() },
    createdAt: nowIso(),
  };
  await r.insert("sales_assets", { id: assets.id, tenant_id: TENANT(), project_id: projectId, spec_version: spec.version, status: "bozza", data: assets, created_at: nowIso() });
  await audit("sales.build", projectId, { blockers: blockers.length, ready: ready.ready });
  return assets;
}

/**
 * Why these materials cannot be approved/exported now (empty = sendable): static blockers, materials
 * prepared for an older spec version, project not "Pronta per l'invio al cliente".
 */
export async function sendBlockers(row: Record<string, unknown>): Promise<string[]> {
  const data = row.data as SalesAssets;
  const out = [...(data.blockers ?? [])];
  const ready = await readinessFor(String(row.project_id));
  if (ready.specVersion != null && data.specVersion !== ready.specVersion) out.push(`Materiali preparati per v${data.specVersion}, ultima versione v${ready.specVersion}: preparare di nuovo`);
  if (!ready.ready) out.push(`Non pronta per l’invio al cliente — ${ready.reasons.join("; ")}`);
  return out;
}

/** Mass approval (human, with note): only assets without blockers whose project is ready to send; never sends anything. */
export async function approveAssets(ids: string[], note: string) {
  const r = repo();
  const approved: string[] = [];
  const refused: { id: string; reason: string }[] = [];
  for (const aid of ids) {
    const row = await r.get("sales_assets", { id: aid, tenant_id: TENANT() });
    if (!row) continue;
    const data = row.data as SalesAssets;
    const why = await sendBlockers(row);
    if (why.length) {
      refused.push({ id: aid, reason: why.join("; ") });
      continue;
    }
    const review = (await readinessFor(String(row.project_id))).review;
    await r.update("sales_assets", { id: aid }, { status: "approvato", data: { ...data, status: "approvato", approvalNote: note.slice(0, 500), approvedAt: nowIso(), approvedReviewId: review?.id } });
    approved.push(aid);
  }
  await audit("sales.approve", approved.join(",").slice(0, 500), { note: note.slice(0, 200), refused: refused.length });
  return { approved, refused };
}

/**
 * Approved materials that can still be handed to outreach (Client Radar CSV/API): the project must still
 * be ready to send and the materials must match the current spec version (a newer version invalidates
 * the human review, hence the approval).
 */
export async function sendableApprovedAssets(limit = 500) {
  const rows = await repo().list("sales_assets", { where: { tenant_id: TENANT(), status: "approvato" }, order: "created_at desc", limit });
  const out = [];
  for (const row of rows) if (!(await sendBlockers(row)).length) out.push(row);
  return out;
}
