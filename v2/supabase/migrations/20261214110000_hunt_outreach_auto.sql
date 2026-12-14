-- «Brand da contattare» automatico (authorised by the user on 14/12/2026).
-- Public information only (brand, city, article link, date): readable by
-- everyone, written only by the hunt-outreach-signals Edge Function.
create table if not exists public.outreach_auto_signals (
  key text primary key,
  brand text not null,
  cities text[] not null default '{}',
  lead jsonb not null,
  latest_at date not null,
  updated_at timestamptz not null default now()
);
create index if not exists outreach_auto_signals_latest_idx on public.outreach_auto_signals(latest_at desc);
alter table public.outreach_auto_signals enable row level security;
drop policy if exists "outreach auto signals are public" on public.outreach_auto_signals;
create policy "outreach auto signals are public" on public.outreach_auto_signals for select using (true);
grant select on public.outreach_auto_signals to anon, authenticated;

-- Every 6 hours (UTC 1:43, 7:43, 13:43, 19:43), right after the news sync.
insert into hunt_ops.scan_levels(level, jobname, function_name, schedule)
values
  ('fast','hunt-outreach-signals-6h','hunt-outreach-signals','43 1,7,13,19 * * *'),
  ('balanced','hunt-outreach-signals-6h','hunt-outreach-signals','43 1,7,13,19 * * *'),
  ('economy','hunt-outreach-signals-6h','hunt-outreach-signals','43 1,7,13,19 * * *'),
  ('minimal','hunt-outreach-signals-6h','hunt-outreach-signals','43 1,7,13,19 * * *')
on conflict (level, jobname) do update set function_name = excluded.function_name, schedule = excluded.schedule;

do $do$
begin
  if not exists (select 1 from cron.job where jobname = 'hunt-outreach-signals-6h') then
    perform cron.schedule('hunt-outreach-signals-6h', '43 1,7,13,19 * * *', $cmd$
select net.http_post(
  url:='https://dfiokxjfgqoboxckcuut.supabase.co/functions/v1/hunt-outreach-signals',
  headers:=jsonb_build_object('Content-Type','application/json','x-hunt-cron',(select decrypted_secret from vault.decrypted_secrets where name='hunt_cron_token' limit 1)),
  body:='{"trigger":"cron"}'::jsonb,
  timeout_milliseconds:=120000
);$cmd$);
  end if;
  if exists (select 1 from hunt_ops.quota_control where suspended)
     or exists (select 1 from hunt_ops.scan_control where current_level = 'paused') then
    update cron.job set active = false where jobname = 'hunt-outreach-signals-6h';
  end if;
end;
$do$;
