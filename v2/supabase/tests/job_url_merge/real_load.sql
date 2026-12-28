-- Carica la copia dei dati reali (file JSON fuori dal repository, id persona già anonimizzati).
\set ON_ERROR_STOP 1
create temp table snap(d jsonb);
\copy snap from pstdin with (format csv, quote e'\x01', delimiter e'\x02')
-- aziende con nome e slug se presenti nella copia (servono alle coppie dichiarate), altrimenti solo l'id
insert into public.companies(id, name, slug) select (x->>'id')::uuid, x->>'name', x->>'slug' from snap, jsonb_array_elements(coalesce(d->'companies','[]')) x;
insert into public.companies(id) select distinct (x->>'company_id')::uuid from snap, jsonb_array_elements(d->'jobs') x
  where not exists (select 1 from public.companies c where c.id = (x->>'company_id')::uuid);
insert into public.sources select distinct (x->>'source_id')::uuid, null from snap, jsonb_array_elements(d->'job_sources') x;
insert into auth.users select distinct u from (
  select (x->>'user_id')::uuid u from snap, jsonb_array_elements(coalesce(d->'matches','[]')) x
  union select (x->>'user_id')::uuid from snap, jsonb_array_elements(coalesce(d->'feedback','[]')) x) z;
insert into public.jobs (id,company_id,canonical_title,normalized_title,role_family,seniority,employment_type,city,region,country_code,remote_mode,description,description_fingerprint,requisition_id,primary_apply_url,state,vacancy_confidence,confidence_label,published_at,first_seen_at,last_seen_at,last_verified_at,closed_at,metadata,created_at,updated_at) select r.id,r.company_id,r.canonical_title,r.normalized_title,r.role_family,r.seniority,r.employment_type,r.city,r.region,r.country_code,r.remote_mode,r.description,r.description_fingerprint,r.requisition_id,r.primary_apply_url,r.state,r.vacancy_confidence,r.confidence_label,r.published_at,r.first_seen_at,r.last_seen_at,r.last_verified_at,r.closed_at,r.metadata,r.created_at,r.updated_at from snap, jsonb_populate_recordset(null::public.jobs, d->'jobs') r;
insert into public.job_sources select r.* from snap, jsonb_populate_recordset(null::public.job_sources, d->'job_sources') r;
insert into public.job_observations select r.* from snap, jsonb_populate_recordset(null::public.job_observations, d->'observations') r;
insert into public.user_job_matches select r.* from snap, jsonb_populate_recordset(null::public.user_job_matches, coalesce(d->'matches','[]')) r;
insert into public.user_job_feedback select r.* from snap, jsonb_populate_recordset(null::public.user_job_feedback, coalesce(d->'feedback','[]')) r;
select (select count(*) from public.jobs) j, (select count(*) from public.job_sources) s, (select count(*) from public.job_observations) o,
       (select count(*) from public.user_job_matches) m, (select count(*) from public.user_job_feedback) f;
