#!/usr/bin/env bash
# Runs HUNT SQL migration tests on an empty PostgreSQL (psql connection via PG* env vars).
set -euo pipefail
cd "$(dirname "$0")/../../.."
q(){ psql -v ON_ERROR_STOP=1 -q -X "$@"; }
q -f v2/supabase/tests/stub_supabase_schema.sql
q -f v2/supabase/tests/stub_cron_net.sql
# Production state before this work: the 2026-11-19 quota watchdog.
q -f v2/supabase/migrations/20261119151000_hunt_quota_watchdog_and_safe_scanning.sql
q -c "create table public.cron_before as select jobid, schedule, active from cron.job"
for m in v2/supabase/migrations/20261124120000_hunt_incremental_matching_state.sql \
         v2/supabase/migrations/20261124130000_hunt_egress_budget_guard.sql; do
  [ -f "$m" ] || continue
  q -f "$m"; q -f "$m"   # idempotent
done
q -f v2/supabase/tests/incremental_matching_test.sql
[ -f v2/supabase/tests/egress_guard_test.sql ] && q -f v2/supabase/tests/egress_guard_test.sql
# 2026-12-11: radar import (applied after the guard tests, which count the 2026-11-24 jobs).
q -f v2/supabase/migrations/20261211120000_hunt_radar_import.sql
q -f v2/supabase/migrations/20261211120000_hunt_radar_import.sql   # idempotent
q -f v2/supabase/tests/radar_import_test.sql
# 2026-12-12: phone notifications.
for m in v2/supabase/migrations/20261212100000_hunt_push_notifications.sql v2/supabase/migrations/20261212110000_hunt_push_vapid_vault.sql v2/supabase/migrations/20261212120000_hunt_push_vapid_selfgen.sql v2/supabase/migrations/20261214100000_hunt_delete_my_account.sql v2/supabase/migrations/20261214110000_hunt_outreach_auto.sql; do
  q -f "$m"; q -f "$m"   # idempotent
done
q -f v2/supabase/tests/push_notifications_test.sql
# 2026-12-22: telemetry follows each function's cron cadence.
q -f v2/supabase/migrations/20261222100000_hunt_telemetry_cadence.sql
q -f v2/supabase/migrations/20261222100000_hunt_telemetry_cadence.sql   # idempotent
q -f v2/supabase/migrations/20261222110000_hunt_telemetry_coverage.sql
q -f v2/supabase/tests/telemetry_cadence_test.sql
# 2026-12-25: max age follows the longest pause between two dispatches.
q -f v2/supabase/migrations/20261225100000_hunt_telemetry_longest_gap.sql
q -f v2/supabase/migrations/20261225100000_hunt_telemetry_longest_gap.sql   # idempotent
q -f v2/supabase/tests/telemetry_cadence_test.sql
q -f v2/supabase/tests/telemetry_longest_gap_test.sql
# 2026-12-28: measures and dispatches share the same hour-aligned 48-hour window.
q -f v2/supabase/migrations/20261228100000_hunt_telemetry_hour_window.sql
q -f v2/supabase/migrations/20261228100000_hunt_telemetry_hour_window.sql   # idempotent
q -f v2/supabase/tests/telemetry_cadence_test.sql
q -f v2/supabase/tests/telemetry_longest_gap_test.sql
q -f v2/supabase/tests/telemetry_hour_window_test.sql
# 2026-12-23: the egress monitor status is no longer public.
q -f v2/supabase/migrations/20261223100000_hunt_egress_alert_private.sql
q -f v2/supabase/migrations/20261223100000_hunt_egress_alert_private.sql   # idempotent
q -f v2/supabase/tests/egress_alert_private_test.sql
# 2026-12-23: user data export for the encrypted backup (prepared, not applied in production).
q -f v2/supabase/tests/stub_user_tables.sql
q -f v2/supabase/migrations/20261223130000_hunt_user_backup_export.sql
q -f v2/supabase/migrations/20261223130000_hunt_user_backup_export.sql   # idempotent
q -f v2/supabase/tests/user_backup_export_test.sql
echo "All HUNT SQL tests passed"
