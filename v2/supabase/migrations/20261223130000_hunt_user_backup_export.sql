-- 23/12/2026: export of the user data for the encrypted weekly backup
-- (v2/docs/HUNT_BACKUP_RIPRISTINO_2026-12-23.md). PREPARED, NOT APPLIED: apply
-- only after the owner's further verification.
--
-- hunt_ops.backup_user_export() returns one JSON document with every row of the
-- user tables, the Auth accounts (without one-time tokens) and the list of CV
-- files. It is executable ONLY by hunt_backup_reader, a role with no other
-- privilege: it cannot read any table directly. The role is created NOLOGIN;
-- login and password are set at activation time and the password is kept only
-- as a GitHub secret, never in this repository.
create schema if not exists hunt_ops;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'hunt_backup_reader') then
    create role hunt_backup_reader nologin noinherit;
  end if;
end $$;

create or replace function hunt_ops.backup_user_export()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'format', 1,
    'generated_at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'tables', jsonb_build_object(
      'profiles',             coalesce((select jsonb_agg(to_jsonb(t)) from public.profiles t), '[]'::jsonb),
      'user_cvs',             coalesce((select jsonb_agg(to_jsonb(t)) from public.user_cvs t), '[]'::jsonb),
      'career_preferences',   coalesce((select jsonb_agg(to_jsonb(t)) from public.career_preferences t), '[]'::jsonb),
      'user_personalization', coalesce((select jsonb_agg(to_jsonb(t)) from public.user_personalization t), '[]'::jsonb),
      'applications',         coalesce((select jsonb_agg(to_jsonb(t)) from public.applications t), '[]'::jsonb),
      'user_job_feedback',    coalesce((select jsonb_agg(to_jsonb(t)) from public.user_job_feedback t), '[]'::jsonb),
      'user_job_dossiers',    coalesce((select jsonb_agg(to_jsonb(t)) from public.user_job_dossiers t), '[]'::jsonb),
      'push_subscriptions',   coalesce((select jsonb_agg(to_jsonb(t)) from public.push_subscriptions t), '[]'::jsonb)),
    'auth_users', coalesce((select jsonb_agg(to_jsonb(u) - 'confirmation_token' - 'recovery_token'
                                              - 'email_change_token_new' - 'email_change_token_current'
                                              - 'reauthentication_token' - 'phone_change_token')
                            from auth.users u), '[]'::jsonb),
    'storage_objects', coalesce((select jsonb_agg(jsonb_build_object('bucket_id', o.bucket_id, 'name', o.name,
                                                  'owner_id', o.owner_id, 'metadata', o.metadata))
                                 from storage.objects o where o.bucket_id = 'cvs'), '[]'::jsonb))
$$;

revoke all on function hunt_ops.backup_user_export() from public, anon, authenticated, service_role;
grant usage on schema hunt_ops to hunt_backup_reader;
grant execute on function hunt_ops.backup_user_export() to hunt_backup_reader;
alter role hunt_backup_reader set statement_timeout = '60s';
