/**
 * Client Radar Adapter (documented in INTEGRATIONS.md).
 * Client Radar is a local-first Python/SQLite app: no shared cloud DB exists. Integration is file-based
 * and read-only, so Client Radar is never modified and leads are never duplicated:
 *   IN : profili.csv exported by Client Radar (EXPORT_COLUMNS, ';' separated, UTF-8 BOM)
 *        or radar.db opened READ-ONLY (table `profiles`).
 *   OUT: radar-handoff.csv in Client Radar's CSV import format (nome;fonte;sito;...;problema;servizio)
 *        with preview link and message draft (status: bozza da approvare). Sending stays in Radar/Outreach.
 * Leads are keyed by radar ref (platform:username|url) → idempotent across imports.
 */
import { TENANT, audit, id, nowIso, repo } from "../db";
import { classifyIndustry } from "../industry/classify";
import { getSetting } from "../queue/engine";
import type { SourceInput } from "../input/types";

export interface RadarProfile {
  name: string;
  platform: string;
  username?: string;
  url: string;
  followers?: number | null;
  followers_date?: string;
  sector?: string;
  category?: string;
  region?: string;
  province?: string;
  city?: string;
  website?: string;
  ecommerce?: string; // 'presente' | 'non rilevato' | 'sconosciuto'
  site_status?: string;
  score?: number | null;
  contactable?: string;
  reliability?: string;
  source?: string;
  servizi_vendibili?: string;
  motivazioni?: string;
}

export function parseCsv(text: string): Record<string, string>[] {
  text = text.replace(/^﻿/, "");
  const first = text.split(/\r?\n/, 1)[0] ?? "";
  const delim = (first.match(/;/g)?.length ?? 0) >= (first.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.some((c) => c.trim()));
  if (!head) return [];
  const keys = head.map((h) => h.trim().toLowerCase());
  return body.slice(0, 5000).map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])));
}

export function profilesFromCsv(text: string): RadarProfile[] {
  return parseCsv(text)
    .filter((r) => (r.name || r.nome) && (r.url || r.sito || r.website))
    .map((r) => ({
      name: r.name || r.nome,
      platform: r.platform || r.piattaforma || "web",
      username: r.username || undefined,
      url: r.url || r.website || r.sito,
      followers: r.followers ? Number(r.followers) : null,
      followers_date: r.followers_date,
      sector: r.sector || r.settore,
      category: r.category || r.categoria,
      region: r.region || r.regione,
      province: r.province || r.provincia,
      city: r.city || r.comune,
      website: r.website || r.sito,
      ecommerce: r.ecommerce,
      site_status: r.site_status,
      score: r.score ? Number(r.score) : null,
      contactable: r.contactable,
      reliability: r.reliability,
      source: r.source || r.fonte,
      servizi_vendibili: r.servizi_vendibili,
      motivazioni: r.motivazioni,
    }));
}

/** Read-only access to a Client Radar SQLite database (never writes). */
export function profilesFromRadarDb(file: string, limit = 2000): RadarProfile[] {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite"); // not bundled by Turbopack
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const cols = new Set((db.prepare("PRAGMA table_info(profiles)").all() as { name: string }[]).map((c) => c.name));
    const pick = ["name", "platform", "username", "url", "followers", "followers_date", "sector", "category", "region", "province", "city", "website", "ecommerce", "score", "contactable", "reliability", "source"].filter((c) => cols.has(c));
    if (cols.has("site_status")) pick.push("site_status");
    let rows = db.prepare(`SELECT ${pick.join(",")}, company_id FROM profiles ORDER BY coalesce(score,0) DESC LIMIT ?`).all(limit) as unknown as (RadarProfile & { company_id?: number })[];
    // respect Client Radar oppositions (do-not-contact list)
    const hasOpp = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='oppositions'").get();
    if (hasOpp) {
      const opp = new Set((db.prepare("SELECT kind||':'||value k FROM oppositions").all() as { k: string }[]).map((o) => o.k));
      rows = rows.filter((p) => {
        const dom = (p.website || "").replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, "");
        return !(dom && opp.has(`dominio:${dom}`));
      });
    }
    return rows;
  } finally {
    db.close();
  }
}

/* --------------------------------------------------------------- scoring */

export interface ScoringWeights {
  noEcommerce: number;
  obsoleteSite: number;
  sellsOnSocial: number;
  fashionFamily: number;
  physicalProducts: number;
  boutique: number;
  radarScore: number; // multiplier for Radar's own (heuristic) score 0..100
  followers: number; // per log10 follower
  notContactable: number; // penalty
}

export const DEFAULT_WEIGHTS: ScoringWeights = { noEcommerce: 30, obsoleteSite: 20, sellsOnSocial: 15, fashionFamily: 15, physicalProducts: 10, boutique: 10, radarScore: 0.2, followers: 3, notContactable: -40 };

export function scoreLead(p: RadarProfile, w: ScoringWeights = DEFAULT_WEIGHTS) {
  const reasons: string[] = [];
  let s = 0;
  const add = (pts: number, why: string) => {
    s += pts;
    reasons.push(`${pts >= 0 ? "+" : ""}${Math.round(pts)} ${why}`);
  };
  const text = `${p.name} ${p.sector ?? ""} ${p.category ?? ""} ${p.motivazioni ?? ""}`;
  const cls = classifyIndustry(text, p.sector);
  if (p.ecommerce === "non rilevato") add(w.noEcommerce, "e-commerce non rilevato (Radar)");
  if (p.site_status && /non funzionante|obsolet/i.test(p.site_status)) add(w.obsoleteSite, `sito: ${p.site_status}`);
  if (["instagram", "tiktok", "facebook"].includes(p.platform) && p.ecommerce !== "presente") add(w.sellsOnSocial, `attività presente su ${p.platform}`);
  if (["fashion", "footwear", "leather-accessories", "luxury", "jewelry"].includes(cls.industry.id)) add(w.fashionFamily, `settore ${cls.industry.label}`);
  if (cls.industry.physical && cls.industry.id !== "general") add(w.physicalProducts, "prodotti fisici");
  if (/boutique|multibrand|multimarca|concept store/i.test(text)) add(w.boutique, "boutique/multibrand");
  if (p.score != null) add(p.score * w.radarScore, `punteggio Radar ${p.score}`);
  if (p.followers) add(Math.log10(Math.max(1, p.followers)) * w.followers, `${p.followers} follower (${p.followers_date || "data n.d."})`);
  if (p.contactable && /^no|non contattabile/i.test(p.contactable)) add(w.notContactable, "non contattabile");
  return { score: Math.round(s * 10) / 10, reasons, industry: cls.industry.id, disclaimer: "Punteggio euristico: non è una probabilità di vendita." };
}

export function radarRef(p: RadarProfile) {
  return `radar:${p.platform}:${(p.username || p.url).toLowerCase()}`;
}

export function toSourceInput(p: RadarProfile): SourceInput {
  const site = p.website && /^https?:\/\//.test(p.website) ? p.website : undefined;
  return {
    kind: site ? "website" : undefined,
    url: site ?? p.url,
    name: p.name,
    manual: { name: p.name, industryHint: p.sector || undefined, city: p.city || undefined, socials: /^https?:\/\//.test(p.url) && p.url !== site ? [p.url] : undefined },
    assetPolicy: "placeholders-only",
    radarRef: radarRef(p),
  };
}

export async function importLeads(profiles: RadarProfile[], source = "client-radar") {
  const r = repo();
  const w = { ...DEFAULT_WEIGHTS, ...(await getSetting<Partial<ScoringWeights>>("lead_weights", {})) };
  let created = 0, updated = 0;
  for (const p of profiles) {
    const ref = radarRef(p);
    const sc = scoreLead(p, w);
    const existing = await r.get("leads", { tenant_id: TENANT(), source, external_ref: ref });
    if (existing) {
      await r.update("leads", { id: existing.id }, { score: sc.score, data: { profile: p, scoring: sc } });
      updated++;
    } else {
      await r.insert("leads", { id: id(), tenant_id: TENANT(), source, external_ref: ref, name: p.name.slice(0, 200), url: p.url, score: sc.score, status: "nuovo", data: { profile: p, scoring: sc }, created_at: nowIso() });
      created++;
    }
  }
  await audit("leads.import", source, { created, updated });
  return { created, updated };
}

/** Client Radar service categories (radar_core.SERVICES): an unknown "servizio" makes Radar reject the row. */
export const RADAR_SERVICE = "E-commerce";

/**
 * Handoff file in Client Radar's own CSV import format (template headers) + extra columns.
 * Verified against Client Radar's importer (csv_import.read_csv + preview): "fonte" must be a public
 * http(s) link (the profile/site where the business was found) and "servizio" one of Radar's services.
 * Rows without any http(s) source are left out and returned in `skipped`.
 */
export function handoffRows(rows: { name: string; sourceUrl?: string; website?: string; city?: string; province?: string; region?: string; observation: string; previewUrl: string; message: string }[]) {
  const http = (u?: string) => (u && /^https?:\/\//i.test(u) ? u : undefined);
  const ok = rows.filter((r) => http(r.sourceUrl) || http(r.website));
  return { ok, skipped: rows.filter((r) => !ok.includes(r)).map((r) => r.name) };
}

export function handoffCsv(rows: { name: string; sourceUrl?: string; website?: string; city?: string; province?: string; region?: string; observation: string; previewUrl: string; message: string }[]) {
  const head = ["nome", "fonte", "sito", "piva", "email", "telefono", "comune", "provincia", "regione", "problema", "servizio", "data_pubblicazione", "anteprima", "bozza_messaggio", "stato"];
  const esc = (raw: string) => {
    const s = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw; // CSV formula injection guard
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = handoffRows(rows).ok.map((r) => [r.name, /^https?:\/\//i.test(r.sourceUrl ?? "") ? r.sourceUrl! : r.website!, r.website ?? "", "", "", "", r.city ?? "", r.province ?? "", r.region ?? "", r.observation, RADAR_SERVICE, new Date().toISOString().slice(0, 10), r.previewUrl, r.message, "bozza da approvare"].map((x) => esc(String(x))).join(";"));
  return "﻿" + [head.join(";"), ...lines].join("\r\n") + "\r\n";
}
