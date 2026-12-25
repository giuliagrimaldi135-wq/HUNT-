-- Età massima sulla pausa più lunga tra due giri (migrazione 20261225100000).
\set ON_ERROR_STOP 1
create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not coalesce(ok,false) then raise exception 'FAILED: %', what; end if; end $$;
-- Il 25/12 alle 06:17 UTC: ultimi giri di hunt-push-notify alle 7:31, 11:31 e 17:31 dei due giorni prima.
create temp table tg as select timestamptz '2026-12-25 06:17:00+00' t;
delete from hunt_ops.function_usage_hourly; delete from cron.job_run_details;
insert into cron.job_run_details(jobid, status, start_time)
select j.jobid, 'succeeded', s from cron.job j, unnest(array[
  timestamptz '2026-12-23 07:31+00', '2026-12-23 11:31+00', '2026-12-23 17:31+00',
  '2026-12-24 07:31+00', '2026-12-24 11:31+00', '2026-12-24 17:31+00']) s
where j.jobname = 'hunt-push-notify';
insert into hunt_ops.function_usage_hourly(bucket, function_name, bytes, requests, runs, empty_runs)
select date_trunc('hour', s), 'hunt-push-notify', 4000, 2, 1, 0 from unnest(array[
  timestamptz '2026-12-23 07:31+00', '2026-12-23 11:31+00', '2026-12-23 17:31+00',
  '2026-12-24 07:31+00', '2026-12-24 11:31+00', '2026-12-24 17:31+00']) s;
select pg_temp.check((hunt_ops.function_telemetry('hunt-push-notify', (select t from tg))->>'trusted')::boolean,
  'night pause of 14 hours is not stale: ' || hunt_ops.function_telemetry('hunt-push-notify', (select t from tg))::text);
select pg_temp.check((hunt_ops.function_telemetry('hunt-push-notify', (select t from tg))->>'max_age_minutes')::numeric = 930,
  'max age = 14 h + 90 min');
-- Se il giro delle 7:31 del 25/12 parte ma non lascia misure, alle 10:00 la funzione torna non affidabile.
insert into cron.job_run_details(jobid, status, start_time)
select j.jobid, 'succeeded', timestamptz '2026-12-25 07:31+00' from cron.job j where j.jobname = 'hunt-push-notify';
select pg_temp.check(not (hunt_ops.function_telemetry('hunt-push-notify', timestamptz '2026-12-25 10:00+00')->>'trusted')::boolean,
  'a missed morning run is still detected');
delete from hunt_ops.function_usage_hourly; delete from cron.job_run_details;
\echo 'OK telemetria sulla pausa più lunga'
