-- On-demand worker dispatch (free, reliable scheduling).
-- pg_cron checks the queue every 5 minutes inside the database (no GitHub minutes used); only when a
-- job is due it calls the GitHub API (workflow_dispatch) to start the QA worker. GitHub's own schedule
-- becomes a slow fallback. The GitHub token lives in Supabase Vault (secret name
-- 'github_worker_dispatch_token', fine-grained token: this repository only, Actions read/write):
-- without it the function does nothing and records why.

create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function public.fs_dispatch_worker()
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  due boolean;
  last_dispatch timestamptz;
  beat timestamptz;
  tok text;
  req bigint;
  outcome text;
begin
  select exists (
    select 1 from public.jobs
    where (status = 'queued' and run_after <= now()) or (status = 'running' and locked_until < now())
  ) into due;

  if not due then
    return 'coda vuota';
  end if;

  select (value #>> '{v,at}')::timestamptz into last_dispatch from public.settings where tenant_id = 'default' and key = 'worker_dispatch';
  select (value #>> '{v,at}')::timestamptz into beat from public.settings where tenant_id = 'default' and key = 'worker_heartbeat';
  -- one run at a time: wait for the previous run to report (heartbeat) or 20 minutes
  if last_dispatch is not null and last_dispatch > now() - interval '20 minutes' and (beat is null or beat < last_dispatch) then
    return 'esecuzione già avviata';
  end if;

  select decrypted_secret into tok from vault.decrypted_secrets where name = 'github_worker_dispatch_token' limit 1;
  if tok is null then
    outcome := 'token GitHub non configurato nel Vault';
  else
    select net.http_post(
      url := 'https://api.github.com/repos/giuseppe-ecomagency/free-solo-shopify-store-factory/actions/workflows/worker.yml/dispatches',
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || tok,
        'Accept', 'application/vnd.github+json',
        'X-GitHub-Api-Version', '2022-11-28',
        'User-Agent', 'free-solo-store-factory-dispatch'
      ),
      body := jsonb_build_object('ref', 'main'),
      timeout_milliseconds := 10000
    ) into req;
    outcome := 'avviato (richiesta ' || req || ')';
  end if;

  insert into public.settings (tenant_id, key, value)
  values ('default', 'worker_dispatch', jsonb_build_object('v', jsonb_build_object('at', case when tok is null then null else now() end, 'checked', now(), 'outcome', outcome)))
  on conflict (tenant_id, key) do update set value = excluded.value;
  return outcome;
end;
$$;

revoke all on function public.fs_dispatch_worker() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'fs-dispatch-worker';
select cron.schedule('fs-dispatch-worker', '*/5 * * * *', $$select public.fs_dispatch_worker()$$);
