/** Table definitions shared by the SQLite driver and the Supabase migration. */
export const JSON_COLS: Record<string, string[]> = {
  projects: ["data"],
  brand_dna: ["data"],
  store_specs: ["data"],
  jobs: ["payload", "result"],
  qa_reports: ["data"],
  leads: ["data"],
  settings: ["value"],
  sales_assets: ["data"],
  batches: ["data"],
};

export const SQLITE_DDL = `
CREATE TABLE IF NOT EXISTS projects(
  id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL DEFAULT 'default', name TEXT NOT NULL, status TEXT NOT NULL,
  source_kind TEXT NOT NULL, source_url TEXT, industry TEXT, lead_ref TEXT, mode TEXT NOT NULL DEFAULT 'express',
  dna_version INTEGER NOT NULL DEFAULT 0, spec_version INTEGER NOT NULL DEFAULT 0, quality_score REAL,
  data TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS projects_tenant ON projects(tenant_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS projects_lead ON projects(tenant_id, lead_ref) WHERE lead_ref IS NOT NULL;
CREATE TABLE IF NOT EXISTS brand_dna(
  id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL DEFAULT 'default', project_id TEXT NOT NULL, version INTEGER NOT NULL,
  data TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(project_id, version));
CREATE TABLE IF NOT EXISTS store_specs(
  id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL DEFAULT 'default', project_id TEXT NOT NULL, version INTEGER NOT NULL,
  note TEXT, data TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(project_id, version));
CREATE TABLE IF NOT EXISTS previews(
  token TEXT PRIMARY KEY, tenant_id TEXT NOT NULL DEFAULT 'default', project_id TEXT NOT NULL, spec_version INTEGER,
  revoked INTEGER NOT NULL DEFAULT 0, views INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, expires_at TEXT);
CREATE INDEX IF NOT EXISTS previews_project ON previews(project_id);
CREATE TABLE IF NOT EXISTS batches(
  id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL DEFAULT 'default', name TEXT NOT NULL, status TEXT NOT NULL,
  total INTEGER NOT NULL DEFAULT 0, data TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS jobs(
  id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL DEFAULT 'default', batch_id TEXT, type TEXT NOT NULL, status TEXT NOT NULL,
  priority INTEGER NOT NULL DEFAULT 5, idempotency_key TEXT NOT NULL, payload TEXT NOT NULL DEFAULT '{}', result TEXT,
  attempts INTEGER NOT NULL DEFAULT 0, max_attempts INTEGER NOT NULL DEFAULT 3, run_after TEXT NOT NULL,
  locked_until TEXT, last_error TEXT, project_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  UNIQUE(tenant_id, idempotency_key));
CREATE INDEX IF NOT EXISTS jobs_ready ON jobs(status, priority, run_after);
CREATE TABLE IF NOT EXISTS ledger(
  id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL DEFAULT 'default', day TEXT NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL,
  task TEXT NOT NULL, cost_eur REAL NOT NULL, tokens INTEGER NOT NULL DEFAULT 0, project_id TEXT, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ledger_day ON ledger(tenant_id, day);
CREATE TABLE IF NOT EXISTS audit_log(
  id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL DEFAULT 'default', at TEXT NOT NULL, actor TEXT NOT NULL,
  action TEXT NOT NULL, target TEXT, detail TEXT);
CREATE INDEX IF NOT EXISTS audit_at ON audit_log(tenant_id, at);
CREATE TABLE IF NOT EXISTS assets(
  id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL DEFAULT 'default', project_id TEXT, kind TEXT NOT NULL, mime TEXT NOT NULL,
  b64 TEXT NOT NULL DEFAULT '', license TEXT NOT NULL, name TEXT, created_at TEXT NOT NULL,
  sha256 TEXT, src_sha256 TEXT, size INTEGER, width INTEGER, height INTEGER);
CREATE INDEX IF NOT EXISTS assets_src ON assets(tenant_id, src_sha256);
CREATE TABLE IF NOT EXISTS blobs(sha256 TEXT PRIMARY KEY, mime TEXT NOT NULL, b64 TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS qa_reports(
  id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL DEFAULT 'default', project_id TEXT NOT NULL, spec_version INTEGER NOT NULL,
  score REAL NOT NULL, passed INTEGER NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sales_assets(
  id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL DEFAULT 'default', project_id TEXT NOT NULL, spec_version INTEGER NOT NULL,
  status TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS leads(
  id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL DEFAULT 'default', source TEXT NOT NULL, external_ref TEXT NOT NULL,
  name TEXT NOT NULL, url TEXT, score REAL, status TEXT NOT NULL DEFAULT 'nuovo', project_id TEXT, data TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL, UNIQUE(tenant_id, source, external_ref));
CREATE TABLE IF NOT EXISTS settings(
  key TEXT NOT NULL, tenant_id TEXT NOT NULL DEFAULT 'default', value TEXT NOT NULL, PRIMARY KEY(tenant_id, key));
`;

export type Row = Record<string, unknown>;

/** Postgres DDL derived from the SQLite one: same columns, JSON columns as jsonb, ISO timestamps kept as text. */
export function postgresDdl(): string {
  let ddl = SQLITE_DDL.replace(/\bREAL\b/g, "double precision").replace(/\bINTEGER\b/g, "integer");
  for (const [table, cols] of Object.entries(JSON_COLS)) {
    const start = ddl.indexOf(`CREATE TABLE IF NOT EXISTS ${table}(`);
    const end = ddl.indexOf(");", start);
    let body = ddl.slice(start, end);
    for (const c of cols) body = body.replace(new RegExp(`\\b${c} TEXT`), `${c} jsonb`);
    body = body.replace(/jsonb NOT NULL DEFAULT '\{\}'/g, "jsonb NOT NULL DEFAULT '{}'::jsonb");
    ddl = ddl.slice(0, start) + body + ddl.slice(end);
  }
  return ddl;
}
