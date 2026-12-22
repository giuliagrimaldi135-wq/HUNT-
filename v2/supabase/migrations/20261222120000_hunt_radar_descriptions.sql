-- Testi ufficiali dal radar pubblico (22/12/2026).
-- Alcuni siti carriere rifiutano le richieste dai server di Supabase
-- (careers.otb.net: HTTP 403 a hunt-description-repair) ma non quelle del radar
-- su GitHub, che apre già le loro pagine. Il radar pubblica il testo
-- dell'annuncio in hunt2-preview/radar/descriptions.json; hunt-radar-import lo
-- passa qui. Il testo si scrive solo nelle offerte del radar attive che non
-- hanno ancora una descrizione sufficiente: un testo esistente non viene mai
-- sostituito. Restituisce solo il numero di offerte aggiornate (nessun egress).
create or replace function public.hunt_radar_set_descriptions(p_texts jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if p_texts is null or jsonb_typeof(p_texts) <> 'object' then return 0; end if;
  with given as (
    select public.hunt_canonical_apply_url(e.key) as k, e.value #>> '{}' as t
      from jsonb_each(p_texts) e
     where jsonb_typeof(e.value) = 'string'
       and length(e.value #>> '{}') between 250 and 12000
  ), done as (
    update public.jobs j
       set description = g.t,
           metadata = j.metadata || jsonb_build_object('description_repair',
             jsonb_build_object('status', 'repaired', 'method', 'radar_official_page', 'attempted_at', now())),
           updated_at = now()
      from given g
     where j.canonical_apply_url = g.k
       and j.metadata->>'discovered_by' = 'hunt-radar-import-v1'
       and j.state in ('active_verified', 'active_likely')
       and length(coalesce(btrim(j.description), '')) < 250
    returning 1)
  select count(*)::int into n from done;
  return n;
end $$;
revoke all on function public.hunt_radar_set_descriptions(jsonb) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'revoke all on function public.hunt_radar_set_descriptions(jsonb) from anon, authenticated';
    execute 'grant execute on function public.hunt_radar_set_descriptions(jsonb) to service_role';
  end if;
end $$;
