-- Telemetria: finestra di 48 ore allineata all'ora intera (28/12/2026).
-- Le misure sono per ora (bucket 05:00), i lanci di pg_cron al minuto (05:36).
-- Con la finestra "ultimi 48 ore" il giro di due giorni prima usciva dalle misure
-- alle 05:00 ma dai lanci solo alle 05:46: per hunt-brand-website-repair
-- (ogni giorno alle 05:36) risultava un giro mancante ogni mattina.
-- Ora misure e lanci partono dalla stessa ora intera. Include la regola della
-- pausa più lunga (20261225100000).
create or replace function hunt_ops.function_telemetry(p_function text, p_now timestamptz default now())
returns jsonb language plpgsql stable
set search_path = pg_catalog, hunt_ops, cron
as $fn$
declare
  c hunt_ops.budget_config%rowtype;
  runs bigint; empty bigint; total_bytes numeric; last_seen timestamptz; dispatched bigint := null;
  longest_gap_minutes numeric := null;
  avg_valid numeric; reasons text[] := '{}';
  needed numeric; max_age_minutes numeric;
begin
  select * into c from hunt_ops.budget_config where singleton = 1;
  select coalesce(sum(u.runs), 0), coalesce(sum(u.empty_runs), 0),
         coalesce(sum(u.bytes), 0), max(u.bucket) + interval '1 hour'
    into runs, empty, total_bytes, last_seen
  from hunt_ops.function_usage_hourly u
  where u.function_name = p_function and u.bucket >= date_trunc('hour', p_now - interval '48 hours') and u.bucket <= p_now;
  -- Empty runs carry 0 bytes, so this is the average of the non-empty runs.
  avg_valid := case when runs - empty > 0 then total_bytes / (runs - empty) end;
  if to_regclass('cron.job_run_details') is not null then
    execute $q$
      select count(*) from cron.job_run_details d
      join cron.job j on j.jobid = d.jobid
      join hunt_ops.scan_levels l on l.jobname = j.jobname and l.level = 'fast'
      where l.function_name = $1
        and d.start_time >= date_trunc('hour', $2 - interval '48 hours')
        and d.start_time <= $2 - interval '10 minutes'
    $q$ into dispatched using p_function, p_now;
    execute $q$
      select extract(epoch from max(g.gap)) / 60 from (
        select d.start_time - lag(d.start_time) over (order by d.start_time) gap
        from cron.job_run_details d
        join cron.job j on j.jobid = d.jobid
        join hunt_ops.scan_levels l on l.jobname = j.jobname and l.level = 'fast'
        where l.function_name = $1
          and d.start_time >= date_trunc('hour', $2 - interval '48 hours')
          and d.start_time <= $2
      ) g
    $q$ into longest_gap_minutes using p_function, p_now;
  end if;
  -- Expectations follow the function's own cron cadence when pg_cron history
  -- exists: a job dispatched twice in 48 hours cannot show 6 runs, nor a record
  -- younger than 3 hours. Without history the fixed thresholds apply.
  needed := c.min_trusted_runs;
  max_age_minutes := c.telemetry_max_age_minutes;
  if coalesce(dispatched, 0) > 0 then
    -- Same coverage as missing_runs_vs_cron: 80 % of the dispatched runs.
    needed := least(c.min_trusted_runs, greatest(ceil(dispatched * c.min_dispatch_coverage), 2));
    max_age_minutes := greatest(c.telemetry_max_age_minutes, ceil(1.5 * 2880.0 / dispatched),
                                 coalesce(ceil(longest_gap_minutes) + 90, 0));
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
