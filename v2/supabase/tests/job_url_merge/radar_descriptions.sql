-- public.hunt_radar_set_descriptions: scrive solo dove manca il testo.
\set ON_ERROR_STOP 1
insert into public.companies values ('00000000-0000-0000-0000-0000000000e1','O') on conflict do nothing;
insert into public.jobs(id,company_id,canonical_title,normalized_title,primary_apply_url,state,description,metadata) values
 ('b0000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000e1','A','a','https://careers.otb.net/job/A/1/','active_verified',null,'{"discovered_by":"hunt-radar-import-v1","radar_source_key":"k","hard_requirements":{"v":1}}'),
 ('b0000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000e1','B','b','https://careers.otb.net/job/B/2','active_verified',repeat('testo esistente ',30),'{"discovered_by":"hunt-radar-import-v1"}'),
 ('b0000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-0000000000e1','C','c','https://careers.otb.net/job/C/3','active_verified',null,'{"discovered_by":"hunt-source-discovery-v3"}'),
 ('b0000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-0000000000e1','D','d','https://careers.otb.net/job/D/4','closed_verified',null,'{"discovered_by":"hunt-radar-import-v1"}');
set role service_role;
create temp table rd as select public.hunt_radar_set_descriptions(jsonb_build_object(
  'https://careers.otb.net/job/A/1', repeat('nuovo testo ufficiale ', 20),
  'https://careers.otb.net/job/B/2', repeat('altro testo ', 30),
  'https://careers.otb.net/job/C/3', repeat('altro testo ', 30),
  'https://careers.otb.net/job/D/4', repeat('altro testo ', 30),
  'https://careers.otb.net/job/E/5', 'troppo corto')) as n;
reset role;
do $$ begin
  assert (select n from rd) = 1, 'solo l''offerta del radar attiva senza testo';
  assert (select description like 'nuovo testo ufficiale%' and metadata->>'radar_source_key'='k' and metadata ? 'hard_requirements'
            and metadata->'description_repair'->>'method'='radar_official_page' from public.jobs where id='b0000000-0000-0000-0000-000000000001'), 'testo e metadata';
  assert (select description like 'testo esistente%' from public.jobs where id='b0000000-0000-0000-0000-000000000002'), 'testo esistente sostituito';
  assert (select description is null from public.jobs where id='b0000000-0000-0000-0000-000000000003'), 'scritto su riga di un altro scanner';
  assert (select description is null from public.jobs where id='b0000000-0000-0000-0000-000000000004'), 'scritto su offerta chiusa';
  assert public.hunt_radar_set_descriptions('[]'::jsonb) = 0 and public.hunt_radar_set_descriptions(null) = 0, 'input non valido';
end $$;
set role anon;
do $$ begin
  begin perform public.hunt_radar_set_descriptions('{}'::jsonb); assert false, 'anon può scrivere';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
delete from public.jobs where id::text like 'b0000000%';
\echo 'OK D1: testi dal radar solo nelle offerte del radar attive senza descrizione; anon escluso'
