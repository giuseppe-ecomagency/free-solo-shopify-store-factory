/** Human labels for audit_log actions (Italian UI). */
export const ACTION_LABEL: Record<string, string> = {
  "assets.migrate": "Asset migrati nello storage",
  "auth.blocked": "Accesso bloccato (troppi tentativi)",
  "auth.fail": "Tentativo di accesso fallito",
  "auth.login": "Accesso effettuato",
  "auth.logout-all": "Disconnessione da tutti i dispositivi",
  "batch.create": "Lotto creato",
  "batch.priority": "Priorità lotto modificata",
  export: "Export generato",
  "leads.import": "Lead importati",
  "leads.status": "Stato lead aggiornato",
  "preview.revoke": "Link anteprima revocato",
  "preview.rotate": "Nuovo link anteprima",
  "production.approve": "Produzione approvata",
  "production.push": "Invio a Shopify",
  "project.create": "Progetto creato",
  "project.generate": "Anteprima generata",
  "project.regenerate": "Rigenerazione in coda",
  "qa.run": "Controllo qualità eseguito",
  "radar.ingest": "Lead ricevuti dal Client Radar",
  "sales.approve": "Materiali approvati",
  "sales.build": "Materiali di vendita preparati",
  "settings.update": "Impostazioni aggiornate",
  "spec.edit": "Modifica rapida salvata",
};
export const actionLabel = (a: unknown) => ACTION_LABEL[String(a)] ?? String(a);
export const actionTone = (a: unknown): "success" | "danger" | "warning" | "accent" | "default" => {
  const s = String(a);
  if (s.startsWith("auth.fail") || s === "auth.blocked" || s === "preview.revoke") return "danger";
  if (s.includes("approve") || s === "project.generate" || s === "qa.run") return "success";
  if (s.startsWith("settings") || s.startsWith("auth")) return "warning";
  if (s.startsWith("project") || s.startsWith("batch") || s.startsWith("radar")) return "accent";
  return "default";
};
