/**
 * Industry + subsector classification. Deterministic keyword scoring with evidence;
 * returns ranked candidates with confidence so the result is always explainable.
 */
import { INDUSTRIES, getIndustry, type IndustryProfile } from "./registry";
import { detectFashionSubsector } from "../fashion/engine";

export interface Classification {
  industry: IndustryProfile;
  subsector?: { id: string; label: string };
  confidence: number;
  evidence: string[];
  ranking: { id: string; score: number }[];
}

function norm(s: string) {
  return " " + s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9'-]+/g, " ") + " ";
}

export function classifyIndustry(text: string, hint?: string): Classification {
  const t = norm(text);
  const scores: { p: IndustryProfile; score: number; ev: string[] }[] = [];
  for (const p of INDUSTRIES) {
    if (p.id === "general") continue;
    let score = 0;
    const ev: string[] = [];
    for (const kw of p.keywords) {
      const k = norm(kw);
      const re = new RegExp(k.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+"), "g");
      const n = (t.match(new RegExp(`\\b${re.source}`, "g")) || []).length;
      if (n) {
        score += Math.min(n, 5) * (k.trim().includes(" ") ? 1.5 : 1);
        if (ev.length < 6) ev.push(kw);
      }
    }
    if (hint && (norm(hint).includes(norm(p.id).trim()) || norm(p.label).includes(norm(hint).trim()))) {
      score += 10;
      ev.push(`indicazione operatore: ${hint}`);
    }
    scores.push({ p, score, ev });
  }
  scores.sort((a, b) => b.score - a.score);
  const top = scores[0];
  const second = scores[1]?.score ?? 0;
  if (!top || top.score === 0) {
    return { industry: getIndustry("general"), confidence: 0.2, evidence: ["nessuna parola chiave di settore trovata"], ranking: [] };
  }
  // fashion family: luxury/footwear/leather may co-occur with fashion
  const total = scores.reduce((a, s) => a + s.score, 0);
  const confidence = Math.min(0.95, 0.35 + (top.score - second) / (top.score + 1) * 0.4 + Math.min(top.score, 10) / 40) * (top.score / total > 0.5 ? 1 : 0.85);
  let subsector: Classification["subsector"];
  if (["fashion", "luxury", "footwear", "leather-accessories"].includes(top.p.id)) {
    const fs = detectFashionSubsector(text);
    if (fs) subsector = { id: fs.id, label: fs.label };
  } else {
    let best = 0;
    for (const s of top.p.subsectors) {
      const n = s.keywords.filter((k) => t.includes(norm(k).trim())).length;
      if (n > best) {
        best = n;
        subsector = { id: s.id, label: s.label };
      }
    }
  }
  return {
    industry: top.p,
    subsector,
    confidence: Math.round(confidence * 100) / 100,
    evidence: top.ev,
    ranking: scores.slice(0, 5).map((s) => ({ id: s.p.id, score: s.score })),
  };
}
