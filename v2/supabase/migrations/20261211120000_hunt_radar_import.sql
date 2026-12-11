-- HUNT radar -> jobs import (authorised by the user on 11/12/2026).
-- Idempotent. Adds: a lookup index on jobs.primary_apply_url, the
-- hunt-radar-import function in the scan levels (so the quota watchdog pauses
-- and resumes it like every other scanner) and its pg_cron job.

create index if not exists jobs_primary_apply_url_idx on public.jobs (primary_apply_url);

-- Same schedule at every level: the public radar itself changes every 6 hours.
insert into hunt_ops.scan_levels(level, jobname, function_name, schedule)
values
  ('fast','hunt-radar-import-6h','hunt-radar-import','52 2,8,14,20 * * *'),
  ('balanced','hunt-radar-import-6h','hunt-radar-import','52 2,8,14,20 * * *'),
  ('economy','hunt-radar-import-6h','hunt-radar-import','52 2,8,14,20 * * *'),
  ('minimal','hunt-radar-import-6h','hunt-radar-import','52 2,8,14,20 * * *')
on conflict (level, jobname) do update set function_name = excluded.function_name, schedule = excluded.schedule;

do $do$
begin
  if not exists (select 1 from cron.job where jobname = 'hunt-radar-import-6h') then
    perform cron.schedule('hunt-radar-import-6h', '52 2,8,14,20 * * *', $cmd$
select net.http_post(
  url:='https://dfiokxjfgqoboxckcuut.supabase.co/functions/v1/hunt-radar-import',
  headers:=jsonb_build_object('Content-Type','application/json','x-hunt-cron',(select decrypted_secret from vault.decrypted_secrets where name='hunt_cron_token' limit 1)),
  body:='{"trigger":"cron"}'::jsonb,
  timeout_milliseconds:=120000
);$cmd$);
  end if;
  -- Never start while the quota watchdog has HUNT paused: it resumes the job
  -- itself (apply_scan_level) when the scanners restart.
  if exists (select 1 from hunt_ops.quota_control where suspended)
     or exists (select 1 from hunt_ops.scan_control where current_level = 'paused') then
    update cron.job set active = false where jobname = 'hunt-radar-import-6h';
  end if;
end;
$do$;
