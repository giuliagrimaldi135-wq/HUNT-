-- Telemetria dei consumi secondo la cadenza di ogni funzione (22/12/2026).
--
-- Prima: una funzione era "affidabile" solo con almeno 6 giri in 48 ore e un
-- record più recente di 3 ore. Le 8 funzioni che pg_cron chiama 1-2 volte al
-- giorno (notizie, scoperta brand, riparazione siti...) non potevano mai
-- esserlo, e l'allerta telemetry_untrusted restava accesa per sempre.
-- Ora, quando esiste la storia di pg_cron, i giri richiesti e l'età massima
-- seguono la cadenza della funzione: giri richiesti = min(6, giri lanciati da
-- pg_cron, almeno 2); età massima = max(3 ore, 1,5 volte l'intervallo medio).
-- Le altre protezioni restano uguali: giri a zero byte, misure troppo piccole,
-- giri lanciati ma non registrati. Soglia dei byte plausibili da 1000 a 50:
-- le funzioni che leggono una sola riga misurano davvero 80-220 byte a giro.

create or replace function hunt_ops.function_telemetry(p_function text, p_now timestamptz default now())
returns jsonb language plpgsql stable
set search_path = pg_catalog, hunt_ops, cron
as $fn$
declare
  c hunt_ops.budget_config%rowtype;
  runs bigint; empty bigint; total_bytes numeric; last_seen timestamptz; dispatched bigint := null;
  avg_valid numeric; reasons text[] := '{}';
  needed numeric; max_age_minutes numeric;
begin
  select * into c from hunt_ops.budget_config where singleton = 1;
  select coalesce(sum(u.runs), 0), coalesce(sum(u.empty_runs), 0),
         coalesce(sum(u.bytes), 0), max(u.bucket) + interval '1 hour'
    into runs, empty, total_bytes, last_seen
  from hunt_ops.function_usage_hourly u
  where u.function_name = p_function and u.bucket > p_now - interval '48 hours' and u.bucket <= p_now;
  -- Empty runs carry 0 bytes, so this is the average of the non-empty runs.
  avg_valid := case when runs - empty > 0 then total_bytes / (runs - empty) end;
  if to_regclass('cron.job_run_details') is not null then
    execute $q$
      select count(*) from cron.job_run_details d
      join cron.job j on j.jobid = d.jobid
      join hunt_ops.scan_levels l on l.jobname = j.jobname and l.level = 'fast'
      where l.function_name = $1
        and d.start_time > $2 - interval '48 hours'
        and d.start_time <= $2 - interval '10 minutes'
    $q$ into dispatched using p_function, p_now;
  end if;
  -- Expectations follow the function's own cron cadence when pg_cron history
  -- exists: a job dispatched twice in 48 hours cannot show 6 runs, nor a record
  -- younger than 3 hours. Without history the fixed thresholds apply.
  needed := c.min_trusted_runs;
  max_age_minutes := c.telemetry_max_age_minutes;
  if coalesce(dispatched, 0) > 0 then
    needed := least(c.min_trusted_runs, greatest(dispatched, 2));
    max_age_minutes := greatest(c.telemetry_max_age_minutes, ceil(1.5 * 2880.0 / dispatched));
  end if;
  if runs < needed then reasons := reasons || 'too_few_runs'::text; end if;
  if runs > 0 and empty::numeric / runs > c.max_empty_run_share then reasons := reasons || 'empty_runs'::text; end if;
  if avg_valid is null or avg_valid < c.min_plausible_run_bytes then reasons := reasons || 'implausible_bytes'::text; end if;
  if last_seen is null or last_seen < p_now - make_interval(mins => max_age_minutes::int) then reasons := reasons || 'stale'::text; end if;
  if coalesce(dispatched, 0) > 0 and runs::numeric < dispatched * c.min_dispatch_coverage then reasons := reasons || 'missing_runs_vs_cron'::text; end if;
  return jsonb_build_object('function', p_function, 'trusted', cardinality(reasons) = 0, 'reasons', to_jsonb(reasons),
    'runs', runs, 'empty_runs', empty, 'avg_bytes_per_valid_run', round(avg_valid),
    'last_seen', last_seen, 'cron_dispatched', dispatched, 'needed_runs', needed, 'max_age_minutes', max_age_minutes);
end;
$fn$;


update hunt_ops.budget_config set min_plausible_run_bytes = 50 where singleton = 1 and min_plausible_run_bytes = 1000;
alter table hunt_ops.budget_config alter column min_plausible_run_bytes set default 50;
