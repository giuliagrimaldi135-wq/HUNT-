-- Telemetria secondo la cadenza (migrazione 20261222100000).
\set ON_ERROR_STOP 1
create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not coalesce(ok,false) then raise exception 'FAILED: %', what; end if; end $$;
create temp table tc as select now() t;
delete from hunt_ops.function_usage_hourly; delete from cron.job_run_details;

-- Funzione rara (2 giri lanciati in 48 ore, entrambi misurati, l'ultimo 20 ore fa): affidabile.
insert into cron.job_run_details(jobid, status, start_time)
select j.jobid, 'succeeded', (select t from tc) - make_interval(hours => h)
from cron.job j, unnest(array[20, 44]) h where j.jobname = 'hunt-global-news-5m';
insert into hunt_ops.function_usage_hourly(bucket, function_name, bytes, requests, runs, empty_runs)
select date_trunc('hour', (select t from tc) - make_interval(hours => h)), 'hunt-global-news', 115000, 6, 1, 0 from unnest(array[20, 44]) h;
select pg_temp.check((hunt_ops.function_telemetry('hunt-global-news', (select t from tc))->>'trusted')::boolean,
  'rare function measured on every run is trusted: ' || (hunt_ops.function_telemetry('hunt-global-news', (select t from tc)))::text);

-- Stessa funzione, ma l'ultimo record ha 80 ore: niente giri nelle 48 ore => non affidabile.
delete from hunt_ops.function_usage_hourly where function_name = 'hunt-global-news';
select pg_temp.check(not (hunt_ops.function_telemetry('hunt-global-news', (select t from tc))->>'trusted')::boolean, 'no measured run => untrusted');

-- Lanciata 2 volte ma misurata 1 volta: giri mancanti => non affidabile.
insert into hunt_ops.function_usage_hourly(bucket, function_name, bytes, requests, runs, empty_runs)
values (date_trunc('hour', (select t from tc) - interval '20 hours'), 'hunt-global-news', 115000, 6, 1, 0);
select pg_temp.check(not (hunt_ops.function_telemetry('hunt-global-news', (select t from tc))->>'trusted')::boolean, 'half the dispatched runs measured => untrusted');

-- 5 giri lanciati e 4 misurati (80 %): affidabile, come la regola sui giri mancanti.
delete from cron.job_run_details; delete from hunt_ops.function_usage_hourly;
insert into cron.job_run_details(jobid, status, start_time)
select j.jobid, 'succeeded', (select t from tc) - make_interval(hours => h)
from cron.job j, unnest(array[4, 12, 20, 28, 36]) h where j.jobname = 'hunt-global-news-5m';
insert into hunt_ops.function_usage_hourly(bucket, function_name, bytes, requests, runs, empty_runs)
select date_trunc('hour', (select t from tc) - make_interval(hours => h)), 'hunt-global-news', 115000, 6, 1, 0 from unnest(array[4, 12, 20, 28]) h;
select pg_temp.check((hunt_ops.function_telemetry('hunt-global-news', (select t from tc))->>'trusted')::boolean, '4 of 5 dispatched runs measured => trusted');
delete from hunt_ops.function_usage_hourly where function_name = 'hunt-global-news';
delete from cron.job_run_details;
insert into cron.job_run_details(jobid, status, start_time)
select j.jobid, 'succeeded', (select t from tc) - make_interval(hours => h)
from cron.job j, unnest(array[20, 44]) h where j.jobname = 'hunt-global-news-5m';

-- Funzione frequente (70 giri lanciati) con solo 2 giri misurati: resta non affidabile.
insert into cron.job_run_details(jobid, status, start_time)
select j.jobid, 'succeeded', (select t from tc) - make_interval(mins => 30 * g)
from cron.job j, generate_series(1, 70) g where j.jobname = 'hunt-ats-board-scan-5m';
insert into hunt_ops.function_usage_hourly(bucket, function_name, bytes, requests, runs, empty_runs)
select date_trunc('hour', (select t from tc) - make_interval(hours => h)), 'hunt-ats-board-scan', 50000, 4, 1, 0 from unnest(array[1, 2]) h;
select pg_temp.check(not (hunt_ops.function_telemetry('hunt-ats-board-scan', (select t from tc))->>'trusted')::boolean, 'frequent function with few measured runs stays untrusted');

-- Misure piccole ma reali (80 byte) accettate; 10 byte restano implausibili.
delete from hunt_ops.function_usage_hourly where function_name = 'hunt-global-news';
insert into hunt_ops.function_usage_hourly(bucket, function_name, bytes, requests, runs, empty_runs)
select date_trunc('hour', (select t from tc) - make_interval(hours => h)), 'hunt-global-news', 80, 1, 1, 0 from unnest(array[20, 44]) h;
select pg_temp.check((hunt_ops.function_telemetry('hunt-global-news', (select t from tc))->>'trusted')::boolean, '80-byte runs are plausible');
update hunt_ops.function_usage_hourly set bytes = 10 where function_name = 'hunt-global-news';
select pg_temp.check((hunt_ops.function_telemetry('hunt-global-news', (select t from tc))->'reasons') ? 'implausible_bytes', '10-byte runs stay implausible');

-- Senza storia di pg_cron valgono le soglie fisse di prima (6 giri, 3 ore).
delete from cron.job_run_details;
select pg_temp.check((hunt_ops.function_telemetry('hunt-global-news', (select t from tc))->'reasons') ? 'too_few_runs', 'no cron history => fixed thresholds');
delete from hunt_ops.function_usage_hourly;
\echo 'OK telemetria secondo la cadenza'
