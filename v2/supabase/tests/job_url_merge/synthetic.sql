-- Casi sintetici: regola di normalizzazione e casi limite della fusione.
\set ON_ERROR_STOP 1
do $$ begin
  -- uguali dopo la normalizzazione
  assert public.hunt_canonical_apply_url('https://ex.com/job/1/') = public.hunt_canonical_apply_url('https://ex.com/job/1');
  assert public.hunt_canonical_apply_url('HTTPS://EX.com/job/1') = 'https://ex.com/job/1';
  assert public.hunt_canonical_apply_url('https://ex.com/j?utm_source=li&utm_medium=x') = 'https://ex.com/j';
  assert public.hunt_canonical_apply_url('https://ex.com/j?b=2&a=1') = 'https://ex.com/j?a=1&b=2';
  assert public.hunt_canonical_apply_url('https://ex.com/j#apply') = 'https://ex.com/j';
  assert public.hunt_canonical_apply_url('https://ex.com/j?gclid=1&JobID=9') = 'https://ex.com/j?JobID=9';
  -- diversi: parametri che identificano l'offerta restano
  assert public.hunt_canonical_apply_url('https://ex.com/job?JobID=1') <> public.hunt_canonical_apply_url('https://ex.com/job?JobID=2');
  assert public.hunt_canonical_apply_url('https://ex.com/job?id=1') <> public.hunt_canonical_apply_url('https://ex.com/job');
  assert public.hunt_canonical_apply_url('https://ex.com/job?gh_jid=77') = 'https://ex.com/job?gh_jid=77';
  assert public.hunt_canonical_apply_url('https://ex.com/job?jobId=A') <> public.hunt_canonical_apply_url('https://ex.com/job?jobid=a');
  -- diversi: il percorso conserva maiuscole e minuscole
  assert public.hunt_canonical_apply_url('https://ex.com/Job/ABC') <> public.hunt_canonical_apply_url('https://ex.com/job/abc');
  assert public.hunt_canonical_apply_url(null) is null;
  assert public.hunt_canonical_apply_url('not a url') = 'not a url';
end $$;
\echo 'OK 0: regola di normalizzazione (JobID, id, gh_jid e maiuscole del percorso restano)'

insert into public.companies values ('00000000-0000-0000-0000-0000000000c1','Brand');
insert into public.sources values ('00000000-0000-0000-0000-0000000000a1','S');
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'),('00000000-0000-0000-0000-00000000000b'),('00000000-0000-0000-0000-00000000000c');
insert into public.user_cvs values ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-00000000000b');
-- G1: riga radar (senza descrizione né data) + riga scanner con barra finale
insert into public.jobs(id,company_id,canonical_title,normalized_title,city,country_code,description,requisition_id,primary_apply_url,state,published_at,first_seen_at,metadata) values
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000c1','Buyer','buyer','Milano','IT','',null,'https://ex.com/job/1','active_verified',null,'2026-12-10','{"discovered_by":"hunt-radar-import-v1"}'),
 ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000c1','Buyer','buyer',null,null,'Descrizione ufficiale','R1','https://ex.com/job/1/','active_verified','2026-12-01','2026-12-02','{"discovered_by":"hunt-source-discovery-v3"}'),
-- G2: tre righe, nessuna dal radar (vince la prima vista)
 ('20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000c1','PR','pr','Paris','FR','d1',null,'https://Ex.COM/j/2?utm_source=x','active_likely','2026-12-05','2026-12-06','{}'),
 ('20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000c1','PR','pr','Paris','FR','d2',null,'https://ex.com/j/2','active_verified','2026-12-05','2026-12-04','{}'),
 ('20000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-0000000000c1','PR','pr','Paris','FR','d3',null,'https://ex.com/j/2#apply','active_verified','2026-12-05','2026-12-08','{}'),
-- G3: stessi parametri in ordine diverso
 ('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000c1','VM','vm','Roma','IT','x',null,'https://ex.com/v?a=1&b=2','active_verified','2026-12-05','2026-12-05','{}'),
 ('30000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000c1','VM','vm','Roma','IT','x',null,'https://ex.com/v?b=2&a=1','active_verified','2026-12-05','2026-12-07','{}'),
-- da NON unire: JobID diverso, maiuscole del percorso, riga già chiusa
 ('40000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000c1','A','a','Milano','IT','x',null,'https://ex.com/job?JobID=1','active_verified','2026-12-05','2026-12-05','{}'),
 ('40000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000c1','B','b','Milano','IT','x',null,'https://ex.com/job?JobID=2','active_verified','2026-12-05','2026-12-05','{}'),
 ('50000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000c1','C','c','Milano','IT','x',null,'https://ex.com/Job/ABC','active_verified','2026-12-05','2026-12-05','{}'),
 ('50000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000c1','C','c','Milano','IT','x',null,'https://ex.com/job/abc','active_verified','2026-12-05','2026-12-05','{}'),
 ('60000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000c1','D','d','Milano','IT','x',null,'https://ex.com/d/1','active_verified','2026-12-05','2026-12-05','{}'),
 ('60000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000c1','D','d','Milano','IT','x',null,'https://ex.com/d/1/','closed_verified','2026-11-01','2026-11-01','{}');
-- riferimenti su G1: tutti i tipi, compresi i conflitti di chiave
insert into public.job_sources(id,job_id,source_id,listing_url) values ('70000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000a1','https://ex.com/job/1/');
insert into public.job_observations(job_id,job_source_id,raw) values ('10000000-0000-0000-0000-000000000002','70000000-0000-0000-0000-000000000001','{"k":1}');
insert into public.repost_events(job_id,reason) values ('10000000-0000-0000-0000-000000000002','test');
insert into public.user_job_matches(user_id,job_id,match_score,priority_score,model_version) values
 ('00000000-0000-0000-0000-00000000000a','10000000-0000-0000-0000-000000000002',80,70,'m'),  -- solo sul doppione: si sposta
 ('00000000-0000-0000-0000-00000000000b','10000000-0000-0000-0000-000000000001',77,60,'m'),  -- su entrambe: resta sul doppione
 ('00000000-0000-0000-0000-00000000000b','10000000-0000-0000-0000-000000000002',82,61,'m'),
 ('00000000-0000-0000-0000-00000000000c','20000000-0000-0000-0000-000000000003',72,50,'m');
insert into public.user_job_feedback(user_id,job_id,feedback_type) values ('00000000-0000-0000-0000-00000000000a','10000000-0000-0000-0000-000000000002','hide');
insert into public.applications(user_id,job_id,status) values
 ('00000000-0000-0000-0000-00000000000c','10000000-0000-0000-0000-000000000002','applied'),
 ('00000000-0000-0000-0000-00000000000b','10000000-0000-0000-0000-000000000001','preparing'),
 ('00000000-0000-0000-0000-00000000000b','10000000-0000-0000-0000-000000000002','applied');
insert into public.user_job_dossiers(user_id,job_id,recommended_cv_id,why_you) values
 ('00000000-0000-0000-0000-00000000000b','10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000f1','s'),
 ('00000000-0000-0000-0000-00000000000b','10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000f1','l'),
 ('00000000-0000-0000-0000-00000000000a','10000000-0000-0000-0000-000000000002',null,'only loser');

do $$ begin
  assert (select count(*) from hunt_ops.job_url_merge_plan()) = 4, 'attesi 4 doppioni (G1:1, G2:2, G3:1)';
  assert (select array_agg(distinct survivor_id order by survivor_id) from hunt_ops.job_url_merge_plan())
       = array['10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000001']::uuid[],
       'sopravvissuti attesi: radar in G1, prima vista in G2 e G3';
  assert not exists (select 1 from hunt_ops.job_url_merge_plan() where loser_id::text ~ '^(4|5|6)'), 'unite offerte che non vanno unite';
end $$;
\echo 'OK 0b: piano sintetico corretto (JobID, maiuscole e righe chiuse restano separate)'
