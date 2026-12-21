-- Lettura compatta delle offerte per hunt-match-refresh (21/12/2026).
-- Stesse offerte e stesse colonne della lettura LIGHT di PostgREST, più
-- md5(description), ma ogni offerta è un array: i nomi delle colonne non si
-- ripetono a ogni riga. Misurato su 6.235 offerte: da circa 5,0 MB (righe
-- LIGHT 4,5 MB + impronte 0,45 MB) a circa 2,9 MB per giro, con gli stessi dati.
-- Ordine dei valori: COMPACT_LIGHT_FIELDS in incremental-plan.mjs, poi md5.
create or replace function public.hunt_match_light_jobs(
  p_cutoff timestamptz, p_verified_since timestamptz,
  p_after uuid default null, p_limit integer default 2000)
returns json
language sql stable security invoker
set search_path = pg_catalog, public
as $fn$
  select coalesce(json_agg(x.r order by x.id), '[]'::json)
  from (
    select j.id, json_build_array(
      j.id, j.company_id, j.requisition_id, j.primary_apply_url, j.canonical_title, j.role_family,
      j.seniority, j.employment_type, j.city, j.remote_mode, j.published_at, j.first_seen_at,
      j.last_verified_at, j.vacancy_confidence, j.state,
      j.metadata->>'provider_creation_at', j.metadata->'hard_requirements',
      md5(coalesce(j.description, ''))) as r
    from public.jobs j
    where j.state in ('active_verified', 'active_likely')
      and (j.published_at >= p_cutoff or (j.published_at is null and j.first_seen_at >= p_cutoff))
      and j.last_verified_at >= p_verified_since
      and (p_after is null or j.id > p_after)
    order by j.id
    limit least(greatest(coalesce(p_limit, 2000), 1), 2000)
  ) x;
$fn$;
revoke all on function public.hunt_match_light_jobs(timestamptz, timestamptz, uuid, integer) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'revoke all on function public.hunt_match_light_jobs(timestamptz, timestamptz, uuid, integer) from anon, authenticated';
    execute 'grant execute on function public.hunt_match_light_jobs(timestamptz, timestamptz, uuid, integer) to service_role';
  end if;
end $$;
