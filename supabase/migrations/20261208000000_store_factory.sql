-- Free Solo Shopify Store Factory — Supabase schema (Postgres).
-- All tables live in a dedicated schema-less prefix-free namespace but are tenant scoped.
-- The server uses the service role (bypasses RLS) and always filters by tenant_id in code;
-- RLS protects any access through the anon/authenticated keys: a user only sees rows of tenants
-- listed in factory_members for auth.uid().

create table if not exists factory_members(
  user_id uuid not null, tenant_id text not null, role text not null default 'operator',
  primary key(user_id, tenant_id));

create table if not exists projects(
  id text primary key, tenant_id text not null default 'default', name text not null, status text not null,
  source_kind text not null, source_url text, industry text, lead_ref text, mode text not null default 'express',
  dna_version int not null default 0, spec_version int not null default 0, quality_score real,
  data jsonb not null default '{}', created_at timestamptz not null, updated_at timestamptz not null);
create index if not exists projects_tenant on projects(tenant_id, created_at);
create unique index if not exists projects_lead on projects(tenant_id, lead_ref) where lead_ref is not null;

create table if not exists brand_dna(
  id text primary key, tenant_id text not null default 'default', project_id text not null references projects(id) on delete cascade,
  version int not null, data jsonb not null, created_at timestamptz not null, unique(project_id, version));
create table if not exists store_specs(
  id text primary key, tenant_id text not null default 'default', project_id text not null references projects(id) on delete cascade,
  version int not null, note text, data jsonb not null, created_at timestamptz not null, unique(project_id, version));
create table if not exists previews(
  token text primary key, tenant_id text not null default 'default', project_id text not null references projects(id) on delete cascade,
  spec_version int, revoked int not null default 0, views int not null default 0, created_at timestamptz not null, expires_at timestamptz);
create table if not exists batches(
  id text primary key, tenant_id text not null default 'default', name text not null, status text not null,
  total int not null default 0, data jsonb not null default '{}', created_at timestamptz not null);
create table if not exists jobs(
  id text primary key, tenant_id text not null default 'default', batch_id text references batches(id) on delete set null,
  type text not null, status text not null, priority int not null default 5, idempotency_key text not null,
  payload jsonb not null default '{}', result jsonb, attempts int not null default 0, max_attempts int not null default 3,
  run_after timestamptz not null, locked_until timestamptz, last_error text, project_id text,
  created_at timestamptz not null, updated_at timestamptz not null, unique(tenant_id, idempotency_key));
create index if not exists jobs_ready on jobs(status, priority, run_after);
create table if not exists ledger(
  id text primary key, tenant_id text not null default 'default', day text not null, provider text not null, model text not null,
  task text not null, cost_eur real not null, tokens int not null default 0, project_id text, created_at timestamptz not null);
create table if not exists audit_log(
  id text primary key, tenant_id text not null default 'default', at timestamptz not null, actor text not null,
  action text not null, target text, detail text);
create table if not exists assets(
  id text primary key, tenant_id text not null default 'default', project_id text, kind text not null, mime text not null,
  b64 text not null, license text not null, name text, created_at timestamptz not null);
create table if not exists qa_reports(
  id text primary key, tenant_id text not null default 'default', project_id text not null references projects(id) on delete cascade,
  spec_version int not null, score real not null, passed int not null, data jsonb not null, created_at timestamptz not null);
create table if not exists sales_assets(
  id text primary key, tenant_id text not null default 'default', project_id text not null references projects(id) on delete cascade,
  spec_version int not null, status text not null, data jsonb not null, created_at timestamptz not null);
create table if not exists leads(
  id text primary key, tenant_id text not null default 'default', source text not null, external_ref text not null,
  name text not null, url text, score real, status text not null default 'nuovo', project_id text, data jsonb not null default '{}',
  created_at timestamptz not null, unique(tenant_id, source, external_ref));
create table if not exists settings(
  key text not null, tenant_id text not null default 'default', value jsonb not null, primary key(tenant_id, key));

-- Row Level Security on every table
do $$
declare t text;
begin
  foreach t in array array['projects','brand_dna','store_specs','previews','batches','jobs','ledger','audit_log','assets','qa_reports','sales_assets','leads','settings']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists tenant_isolation on %I', t);
    execute format('create policy tenant_isolation on %I for all to authenticated using (tenant_id in (select tenant_id from factory_members where user_id = auth.uid())) with check (tenant_id in (select tenant_id from factory_members where user_id = auth.uid()))', t);
  end loop;
end $$;
alter table factory_members enable row level security;
drop policy if exists own_membership on factory_members;
create policy own_membership on factory_members for select to authenticated using (user_id = auth.uid());

-- Atomic job claim (FOR UPDATE SKIP LOCKED), respects paused batches and expired locks.
create or replace function claim_jobs(p_tenant text, p_limit int, p_lock_seconds int, p_types text[] default null)
returns setof jobs language plpgsql security definer set search_path = public as $$
begin
  update jobs set status = 'queued', locked_until = null
   where status = 'running' and locked_until < now() and tenant_id = p_tenant;
  return query
  with picked as (
    select j.id from jobs j left join batches b on b.id = j.batch_id
     where j.tenant_id = p_tenant and j.status = 'queued' and j.run_after <= now()
       and (b.status is null or b.status = 'active')
       and (p_types is null or j.type = any(p_types))
     order by j.priority asc, j.created_at asc
     limit p_limit
     for update of j skip locked)
  update jobs set status = 'running', attempts = attempts + 1,
         locked_until = now() + make_interval(secs => p_lock_seconds), updated_at = now()
   where id in (select id from picked)
  returning *;
end $$;
revoke all on function claim_jobs(text, int, int, text[]) from public, anon, authenticated;
