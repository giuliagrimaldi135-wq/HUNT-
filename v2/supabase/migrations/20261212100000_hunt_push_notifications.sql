-- HUNT push notifications on the phone (authorised by the user on 12/12/2026:
-- «facciamo solo notifiche su tutto, anche sulle news»). Idempotent.
--
-- push_subscriptions: one row per device where the person pressed «Attiva le
--   notifiche». The browser gives an endpoint and two public keys; no personal
--   data beyond the account id.
-- notification_log: what was already sent, so the same reminder never arrives
--   twice (key examples: "int:<app>:<date>", "job:<job_id>", "news:<day>").
-- Which kinds of notification a person wants lives in
--   career_preferences.preferences.notifications (already editable by them).

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_success_at timestamptz,
  failures integer not null default 0
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists "own push subscriptions read" on public.push_subscriptions;
create policy "own push subscriptions read" on public.push_subscriptions for select using (auth.uid() = user_id);
drop policy if exists "own push subscriptions delete" on public.push_subscriptions;
create policy "own push subscriptions delete" on public.push_subscriptions for delete using (auth.uid() = user_id);

-- Save (or move to the current account) this device's subscription. The same
-- browser may have been used by another account before: the endpoint is unique.
create or replace function public.hunt_save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if coalesce(p_endpoint,'') !~ '^https://' or length(p_endpoint) > 1000 or coalesce(p_p256dh,'') = '' or coalesce(p_auth,'') = '' then
    raise exception 'invalid_subscription';
  end if;
  insert into public.push_subscriptions(user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
    set user_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, failures = 0;
end;
$$;
revoke all on function public.hunt_save_push_subscription(text,text,text,text) from public, anon;
grant execute on function public.hunt_save_push_subscription(text,text,text,text) to authenticated;

create table if not exists public.notification_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  title text,
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.notification_log enable row level security;
drop policy if exists "own notification log read" on public.notification_log;
create policy "own notification log read" on public.notification_log for select using (auth.uid() = user_id);

-- Three times a day, Italian morning, lunch and evening (UTC 7:31, 11:31, 17:31).
insert into hunt_ops.scan_levels(level, jobname, function_name, schedule)
values
  ('fast','hunt-push-notify','hunt-push-notify','31 7,11,17 * * *'),
  ('balanced','hunt-push-notify','hunt-push-notify','31 7,11,17 * * *'),
  ('economy','hunt-push-notify','hunt-push-notify','31 7,11,17 * * *'),
  ('minimal','hunt-push-notify','hunt-push-notify','31 7,11,17 * * *')
on conflict (level, jobname) do update set function_name = excluded.function_name, schedule = excluded.schedule;

do $do$
begin
  if not exists (select 1 from cron.job where jobname = 'hunt-push-notify') then
    perform cron.schedule('hunt-push-notify', '31 7,11,17 * * *', $cmd$
select net.http_post(
  url:='https://dfiokxjfgqoboxckcuut.supabase.co/functions/v1/hunt-push-notify',
  headers:=jsonb_build_object('Content-Type','application/json','x-hunt-cron',(select decrypted_secret from vault.decrypted_secrets where name='hunt_cron_token' limit 1)),
  body:='{"trigger":"cron"}'::jsonb,
  timeout_milliseconds:=120000
);$cmd$);
  end if;
  if exists (select 1 from hunt_ops.quota_control where suspended)
     or exists (select 1 from hunt_ops.scan_control where current_level = 'paused') then
    update cron.job set active = false where jobname = 'hunt-push-notify';
  end if;
end;
$do$;
