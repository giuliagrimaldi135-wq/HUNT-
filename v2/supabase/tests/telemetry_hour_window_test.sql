-- Finestra allineata all'ora intera (migrazione 20261228100000).
\set ON_ERROR_STOP 1
create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not coalesce(ok,false) then raise exception 'FAILED: %', what; end if; end $$;
delete from hunt_ops.function_usage_hourly; delete from cron.job_run_details;
-- Il 28/12 alle 05:25 UTC: hunt-push-notify lanciata e misurata ogni giorno alle 05:36 (stesso job dei test).
insert into cron.job_run_details(jobid, status, start_time)
select j.jobid, 'succeeded', s from cron.job j, unnest(array[timestamptz '2026-12-26 05:36+00', '2026-12-27 05:36+00']) s
where j.jobname = 'hunt-push-notify';
insert into hunt_ops.function_usage_hourly(bucket, function_name, bytes, requests, runs, empty_runs)
select date_trunc('hour', s), 'hunt-push-notify', 10000, 2, 1, 0 from unnest(array[timestamptz '2026-12-26 05:36+00', '2026-12-27 05:36+00']) s;
select pg_temp.check((hunt_ops.function_telemetry('hunt-push-notify', timestamptz '2026-12-28 05:25+00')->>'trusted')::boolean,
  'run at 05:36 two days ago counted with its dispatch: ' || hunt_ops.function_telemetry('hunt-push-notify', timestamptz '2026-12-28 05:25+00')::text);
-- Un giro lanciato ma non misurato resta un giro mancante.
delete from hunt_ops.function_usage_hourly where bucket = timestamptz '2026-12-27 05:00+00';
select pg_temp.check(not (hunt_ops.function_telemetry('hunt-push-notify', timestamptz '2026-12-28 05:25+00')->>'trusted')::boolean, 'unmeasured run still missing');
delete from hunt_ops.function_usage_hourly; delete from cron.job_run_details;
\echo 'OK telemetria sulla finestra oraria'
