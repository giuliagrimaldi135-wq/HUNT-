-- Minimal user tables, Auth and Storage objects for the backup export test.
create schema if not exists storage;
create table if not exists storage.objects(id uuid default gen_random_uuid() primary key, bucket_id text, name text, owner_id text, metadata jsonb);
alter table auth.users add column if not exists email text;
alter table auth.users add column if not exists encrypted_password text;
alter table auth.users add column if not exists recovery_token text;
alter table auth.users add column if not exists confirmation_token text;
do $$
declare t text;
begin
  foreach t in array array['profiles','user_cvs','career_preferences','user_personalization','applications','user_job_feedback','user_job_dossiers','push_subscriptions'] loop
    if to_regclass('public.' || t) is null then
      execute format('create table public.%I(user_id uuid, note text)', t);
    end if;
  end loop;
end $$;

