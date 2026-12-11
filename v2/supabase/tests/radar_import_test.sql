-- Verifies 20261211120000_hunt_radar_import.sql (applied twice). Raises on failure.
create or replace function pg_temp.check(ok boolean, msg text) returns void language plpgsql as
$$ begin if not coalesce(ok, false) then raise exception 'FAILED: %', msg; end if; end $$;
select pg_temp.check((select count(*) from cron.job where jobname = 'hunt-radar-import-6h') = 1, 'one radar import job');
select pg_temp.check((select count(*) from hunt_ops.scan_levels where jobname = 'hunt-radar-import-6h') = 4, 'listed at every level');
select pg_temp.check(hunt_ops.cron_runs_per_day((select schedule from cron.job where jobname = 'hunt-radar-import-6h')) = 4, '4 runs per day');
select pg_temp.check(exists (select 1 from pg_indexes where indexname = 'jobs_primary_apply_url_idx'), 'url index');
-- The watchdog pauses and resumes it like every other scanner.
select pg_temp.check((select active from cron.job where jobname = 'hunt-radar-import-6h') = not ((select suspended from hunt_ops.quota_control) or (select current_level = 'paused' from hunt_ops.scan_control)), 'respects the suspension');
select hunt_ops.apply_scan_level('minimal');
select pg_temp.check((select active from cron.job where jobname = 'hunt-radar-import-6h'), 'resumed with the scanners');
select hunt_ops.apply_scan_level('paused');
select pg_temp.check(not (select active from cron.job where jobname = 'hunt-radar-import-6h'), 'paused with the scanners');
select 'radar import SQL tests passed';
