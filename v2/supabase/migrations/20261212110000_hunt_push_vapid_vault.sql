-- The private VAPID key of phone notifications lives only in Supabase Vault
-- (secret name 'hunt_vapid_private_key', created outside the repository).
-- Only the service role (the hunt-push-notify Edge Function) can read it.
create or replace function public.hunt_vapid_private_key()
returns text
language sql
security definer
set search_path = public, vault
as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'hunt_vapid_private_key' limit 1;
$$;
revoke all on function public.hunt_vapid_private_key() from public, anon, authenticated;
grant execute on function public.hunt_vapid_private_key() to service_role;
