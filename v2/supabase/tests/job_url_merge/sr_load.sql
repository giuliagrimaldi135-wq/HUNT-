-- Doppioni SmartRecruiters come in produzione il 28/12/2026. Caricati PRIMA
-- della migrazione 20261229100000, con la regola del 21/12.
\set ON_ERROR_STOP 1
insert into public.companies(id, name, slug) values
 ('00000000-0000-0000-0000-0000000000d1','Max Mara','max-mara'),
 ('00000000-0000-0000-0000-0000000000d2','Max Mara Fashion Group','max-mara-fashion-group'),
 ('00000000-0000-0000-0000-0000000000d3','Frette','frette'),
 ('00000000-0000-0000-0000-0000000000d4','Altro Brand','altro-brand');
insert into public.sources values ('00000000-0000-0000-0000-0000000000b1','SmartRecruiters MaxMaraFashionGroup');
insert into auth.users values ('00000000-0000-0000-0000-0000000000e1'),('00000000-0000-0000-0000-0000000000e2');
insert into public.user_cvs values ('00000000-0000-0000-0000-0000000000f2','00000000-0000-0000-0000-0000000000e1');
insert into public.jobs(id,company_id,canonical_title,normalized_title,city,country_code,description,requisition_id,primary_apply_url,state,published_at,first_seen_at,updated_at,metadata) values
-- S1: Max Mara, riga del radar (Max Mara Fashion Group) + riga della scansione (Max Mara): si uniscono (coppia dichiarata)
 ('a1000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000d2','Accounting Specialist','accounting specialist','Reggio Emilia','IT','',null,
  'https://jobs.smartrecruiters.com/MaxMaraFashionGroup/744000168782629','active_verified',null,'2026-12-23','2026-12-28','{"discovered_by":"hunt-radar-import-v1"}'),
 ('a1000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000d1','Accounting Specialist','accounting specialist','Reggio Emilia','IT','Testo ufficiale','744000168782629',
  'https://jobs.smartrecruiters.com/MaxMaraFashionGroup/744000168782629-accounting-specialist?oga=true','active_verified','2026-12-22','2026-12-24','2026-12-28','{"discovered_by":"hunt-ats-board-v4","posted_date":"provider_date"}'),
-- S2: Frette, stessa azienda: si uniscono
 ('a2000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000d3','Accounts Payable Coordinator','accounts payable coordinator','Concorezzo','IT','',null,
  'https://jobs.smartrecruiters.com/Frette/3743990017378036','active_verified',null,'2026-12-10','2026-12-28','{"discovered_by":"hunt-radar-import-v1"}'),
 ('a2000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000d3','Accounts Payable Coordinator','accounts payable coordinator','Concorezzo','IT','Testo','3743990017378036',
  'https://jobs.smartrecruiters.com/Frette/3743990017378036-accounts-payable-coordinator-?oga=true','active_verified','2026-12-09','2026-12-10','2026-12-28','{"discovered_by":"hunt-ats-board-v4"}'),
-- S3: stesso annuncio sotto due aziende NON dichiarate: restano separate e compaiono tra i doppioni tra aziende diverse
 ('a3000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000d3','Store Manager','store manager','Milano','IT','',null,
  'https://jobs.smartrecruiters.com/Frette/3743990017999999','active_verified',null,'2026-12-11','2026-12-28','{"discovered_by":"hunt-radar-import-v1"}'),
 ('a3000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000d4','Store Manager','store manager','Milano','IT','',null,
  'https://jobs.smartrecruiters.com/Frette/3743990017999999-store-manager?oga=true','active_verified',null,'2026-12-12','2026-12-28','{"discovered_by":"hunt-ats-board-v4"}'),
-- da NON unire: numero diverso, bacheca diversa, riga già chiusa
 ('a4000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000d2','Sales Assistant','sales assistant','Milano','IT','',null,
  'https://jobs.smartrecruiters.com/MaxMaraFashionGroup/744000168000001','active_verified',null,'2026-12-20','2026-12-28','{"discovered_by":"hunt-radar-import-v1"}'),
 ('a4000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000d1','Sales Assistant','sales assistant','Milano','IT','',null,
  'https://jobs.smartrecruiters.com/MaxMaraFashionGroup/744000168000002-sales-assistant?oga=true','active_verified',null,'2026-12-20','2026-12-28','{"discovered_by":"hunt-ats-board-v4"}'),
 ('a5000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000d3','Buyer','buyer','Milano','IT','',null,
  'https://jobs.smartrecruiters.com/Frette/3743990017000005','active_verified',null,'2026-12-20','2026-12-28','{}'),
 ('a5000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000d3','Buyer','buyer','Milano','IT','',null,
  'https://jobs.smartrecruiters.com/OtherBoard/3743990017000005','active_verified',null,'2026-12-20','2026-12-28','{}'),
 ('a6000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000d3','VM','vm','Milano','IT','',null,
  'https://jobs.smartrecruiters.com/Frette/3743990017000006','active_verified',null,'2026-12-20','2026-12-28','{}'),
 ('a6000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000d3','VM','vm','Milano','IT','',null,
  'https://jobs.smartrecruiters.com/Frette/3743990017000006-vm?oga=true','closed_verified',null,'2026-11-01','2026-11-02','{}');
-- Riferimenti sulla riga della scansione Max Mara: link della sorgente, osservazione,
-- candidatura, match e dossier (anche in conflitto: la stessa persona su entrambe).
insert into public.job_sources(id,job_id,source_id,external_job_id,listing_url,apply_url,active) values
 ('b1000000-0000-0000-0000-000000000001','a1000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000b1','744000168782629',
  'https://jobs.smartrecruiters.com/MaxMaraFashionGroup/744000168782629-accounting-specialist','https://jobs.smartrecruiters.com/MaxMaraFashionGroup/744000168782629-accounting-specialist?oga=true',true);
insert into public.job_observations(job_id,job_source_id,raw) values ('a1000000-0000-0000-0000-000000000002','b1000000-0000-0000-0000-000000000001','{"sr":1}');
insert into public.applications(user_id,job_id,status) values
 ('00000000-0000-0000-0000-0000000000e1','a1000000-0000-0000-0000-000000000002','applied'),
 ('00000000-0000-0000-0000-0000000000e2','a1000000-0000-0000-0000-000000000001','preparing'),
 ('00000000-0000-0000-0000-0000000000e2','a1000000-0000-0000-0000-000000000002','applied');
insert into public.user_job_matches(user_id,job_id,match_score,priority_score,model_version) values
 ('00000000-0000-0000-0000-0000000000e1','a1000000-0000-0000-0000-000000000002',81,70,'m'),
 ('00000000-0000-0000-0000-0000000000e2','a1000000-0000-0000-0000-000000000001',75,60,'m'),
 ('00000000-0000-0000-0000-0000000000e2','a1000000-0000-0000-0000-000000000002',83,61,'m');
insert into public.user_job_dossiers(user_id,job_id,recommended_cv_id,why_you) values
 ('00000000-0000-0000-0000-0000000000e1','a1000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000f2','solo sul doppione');
insert into public.user_job_feedback(user_id,job_id,feedback_type) values ('00000000-0000-0000-0000-0000000000e1','a2000000-0000-0000-0000-000000000002','save');

-- Con la regola del 21/12 il piano non vede nessuno di questi doppioni.
do $$ begin
  assert (select count(*) from hunt_ops.job_url_merge_plan()) = 0, 'prima della migrazione il piano dovrebbe essere vuoto';
end $$;
drop schema if exists sr cascade; create schema sr;
create table sr.before as select * from public.jobs;
create table sr.fp as select * from public.t_fingerprint() where t <> 'jobs';
\echo 'OK S0: con la regola del 21/12 i doppioni SmartRecruiters non si vedono'
