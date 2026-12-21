-- public.hunt_match_light_jobs: stesse offerte e stessi valori della lettura LIGHT.
\set ON_ERROR_STOP 1
insert into public.companies values ('00000000-0000-0000-0000-0000000000d1','L') on conflict do nothing;
insert into public.jobs(id,company_id,canonical_title,normalized_title,primary_apply_url,state,published_at,first_seen_at,last_verified_at,description,metadata)
 select ('a0000000-0000-0000-0000-'||lpad(g::text,12,'0'))::uuid,'00000000-0000-0000-0000-0000000000d1','T'||g,'t','https://l.com/'||g,
        case when g%10=0 then 'closed_verified' else 'active_verified' end,
        case when g%7=0 then null else now()-interval '2 days' end, now()-interval '3 days',
        case when g%9=0 then now()-interval '9 days' else now() end, 'desc '||g,
        case when g%5=0 then '{"hard_requirements":{"min_years_experience":2},"provider_creation_at":"2026-12-01T00:00:00"}' else '{}' end::jsonb
 from generate_series(1,2500) g;
do $$ declare a json; b json; n int; first json; c timestamptz := now()-interval '20 days'; v timestamptz := now()-interval '7 days';
begin
  a := public.hunt_match_light_jobs(c, v, null, 2000);
  b := public.hunt_match_light_jobs(c, v, ((a->(json_array_length(a)-1))->>0)::uuid, 2000);
  n := json_array_length(a) + json_array_length(b);
  assert json_array_length(a) = 2000, 'prima pagina incompleta';
  assert n = (select count(*) from public.jobs where id::text like 'a0000000%' and state in ('active_verified','active_likely')
                 and (published_at >= c or (published_at is null and first_seen_at >= c)) and last_verified_at >= v), 'offerte diverse dal filtro';
  first := a->0;
  assert json_array_length(first) = 18, 'forma della riga';
  -- stessi valori di to_json delle colonne (come PostgREST), nello stesso ordine
  assert (select (first->>0) = j.id::text and (first->>3) = j.primary_apply_url and (first->>4) = j.canonical_title
                 and (first->10)::text is not distinct from to_json(j.published_at)::text
                 and (first->12)::text = to_json(j.last_verified_at)::text and (first->>14) = j.state
                 and (first->>17) = md5(j.description)
            from public.jobs j where j.id = (first->>0)::uuid), 'valori diversi dalla lettura LIGHT';
  assert exists (select 1 from json_array_elements(a) e where (e->16->>'min_years_experience') = '2' and (e->>15) = '2026-12-01T00:00:00'), 'metadata non letti';
  assert (select bool_and(k < nk) is not false from (select e->>0 k, lead(e->>0) over (order by o) nk from json_array_elements(a) with ordinality t(e,o)) z where nk is not null), 'ordine';
end $$;
delete from public.jobs where id::text like 'a0000000%';
\echo 'OK L1: lettura compatta del matcher = stesse offerte e stessi valori, a pagine da 2000'
