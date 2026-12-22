-- 23/12/2026: the old public access to the egress monitor is revoked (authorized
-- by the owner on 22/12/2026). Since 21/12 the monitor (hunt-supabase-guard.yml)
-- reads the status through the Edge Function hunt-egress-status, which accepts
-- only that workflow's GitHub OIDC identity and calls this function with the
-- service role. Checked before the revocation: no other function, view, cron
-- job or app code calls it; Supabase logs of 22/12 show only service-role calls.
-- Only the execute grant changes: the function body is untouched.
revoke all on function public.hunt_egress_alert() from public, anon, authenticated;
grant execute on function public.hunt_egress_alert() to service_role;
