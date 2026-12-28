-- Copia fedele (colonne, chiavi, vincoli, ON DELETE) delle tabelle di produzione
-- che puntano a public.jobs, letta il 21/12/2026. Solo per test locali.
create extension if not exists pgcrypto;
do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
  if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role; end if;
end $$;
create schema if not exists auth;
create table auth.users(id uuid primary key);
create table public.companies(id uuid primary key, name text, slug text);
create table public.sources(id uuid primary key, name text);
create table public.user_cvs(id uuid primary key, user_id uuid);
create table public.jobs(
  id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id),
  canonical_title text not null, normalized_title text not null, role_family text, seniority text,
  employment_type text, city text, region text, country_code text, remote_mode text, description text,
  description_fingerprint text, requisition_id text, primary_apply_url text,
  state text not null default 'discovered' check (state in ('discovered','active_verified','active_likely','evergreen_possible','stale_possible','closed_verified','unknown')),
  vacancy_confidence int check (vacancy_confidence between 0 and 100), confidence_label text,
  published_at timestamptz, first_seen_at timestamptz not null default now(), last_seen_at timestamptz not null default now(),
  last_verified_at timestamptz, closed_at timestamptz, metadata jsonb not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index on public.jobs(primary_apply_url);
create or replace function public.hunt_fill_explicit_country_code() returns trigger language plpgsql as $$
begin if new.country_code is null or btrim(new.country_code)='' then new.country_code := 'XX'; end if; return new; end $$;
create trigger hunt_fill_country_from_explicit_city before insert or update of city, country_code on public.jobs
  for each row execute function public.hunt_fill_explicit_country_code();
create table public.job_sources(
  id uuid primary key default gen_random_uuid(), job_id uuid not null references public.jobs(id) on delete cascade,
  source_id uuid not null references public.sources(id) on delete cascade, external_job_id text, listing_url text not null,
  apply_url text, requisition_id text, raw_title text, raw_location text, raw_description text, content_hash text,
  published_at timestamptz, first_seen_at timestamptz not null default now(), last_seen_at timestamptz not null default now(),
  last_verified_at timestamptz, active boolean, metadata jsonb not null default '{}', unique(source_id, listing_url));
create table public.job_observations(
  id bigserial primary key, job_id uuid not null references public.jobs(id) on delete cascade,
  job_source_id uuid references public.job_sources(id) on delete cascade, observed_at timestamptz not null default now(),
  listing_present boolean, apply_works boolean, http_status int, content_hash text, title text, location text,
  raw jsonb not null default '{}');
create table public.repost_events(
  id bigserial primary key, job_id uuid not null references public.jobs(id) on delete cascade, detected_at timestamptz not null default now(),
  prior_job_source_id uuid references public.job_sources(id) on delete set null,
  new_job_source_id uuid references public.job_sources(id) on delete set null,
  requisition_id_changed boolean, description_similarity numeric, reason text not null, evidence jsonb not null default '{}');
create table public.user_job_matches(
  user_id uuid not null references auth.users(id) on delete cascade, job_id uuid not null references public.jobs(id) on delete cascade,
  match_score int not null check (match_score between 0 and 100), priority_score int not null check (priority_score between 0 and 100),
  reasons jsonb not null default '[]', gaps jsonb not null default '[]', model_version text not null,
  calculated_at timestamptz not null default now(), primary key(user_id, job_id));
create table public.user_job_feedback(
  id bigserial primary key, user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade, feedback_type text not null, details jsonb not null default '{}',
  created_at timestamptz not null default now());
create table public.applications(
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete set null, company_id uuid references public.companies(id) on delete set null,
  status text not null default 'preparing', applied_at timestamptz, next_action_at timestamptz, notes text,
  metadata jsonb not null default '{}', created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create unique index on public.applications(user_id, job_id) where job_id is not null;
create table public.user_job_dossiers(
  user_id uuid not null references auth.users(id) on delete cascade, job_id uuid not null references public.jobs(id) on delete cascade,
  recommended_cv_id uuid references public.user_cvs(id) on delete set null, why_you text, why_now text, positioning_angle text,
  cv_reason text, gaps jsonb not null default '[]', what_to_emphasize jsonb not null default '[]', contact_route jsonb not null default '{}',
  ready_to_send_subject text, ready_to_send_message text, generated_from jsonb not null default '{}', model_version text,
  updated_at timestamptz not null default now(), primary key(user_id, job_id));

-- Impronta di ogni tabella: serve a dimostrare che "prima" e "dopo il ritorno indietro" coincidono.
create or replace function public.t_fingerprint() returns table(t text, rows bigint, md5 text) language sql as $$
  select 'jobs', count(*), md5(string_agg(x::text, '|' order by x.id)) from public.jobs x
  union all select 'job_sources', count(*), md5(string_agg(x::text, '|' order by x.id)) from public.job_sources x
  union all select 'job_observations', count(*), md5(string_agg(x::text, '|' order by x.id)) from public.job_observations x
  union all select 'repost_events', count(*), md5(string_agg(x::text, '|' order by x.id)) from public.repost_events x
  union all select 'user_job_matches', count(*), md5(string_agg(x::text, '|' order by x.user_id, x.job_id)) from public.user_job_matches x
  union all select 'user_job_feedback', count(*), md5(string_agg(x::text, '|' order by x.id)) from public.user_job_feedback x
  union all select 'applications', count(*), md5(string_agg(x::text, '|' order by x.id)) from public.applications x
  union all select 'user_job_dossiers', count(*), md5(string_agg(x::text, '|' order by x.user_id, x.job_id)) from public.user_job_dossiers x
$$;

grant usage on schema public to service_role;
grant select, insert, update on all tables in schema public to service_role;
grant usage on all sequences in schema public to service_role;
grant usage on schema public to anon, authenticated;
