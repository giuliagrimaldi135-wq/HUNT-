-- Carica la copia dei dati reali (file JSON fuori dal repository, id persona già anonimizzati).
\set ON_ERROR_STOP 1
create temp table snap(d jsonb);
\copy snap from pstdin with (format csv, quote e'\x01', delimiter e'\x02')
insert into public.companies select distinct (x->>'company_id')::uuid, null from snap, jsonb_array_elements(d->'jobs') x;
insert into public.sources select distinct (x->>'source_id')::uuid, null from snap, jsonb_array_elements(d->'job_sources') x;
insert into auth.users select distinct u from (
  select (x->>'user_id')::uuid u from snap, jsonb_array_elements(coalesce(d->'matches','[]')) x
  union select (x->>'user_id')::uuid from snap, jsonb_array_elements(coalesce(d->'feedback','[]')) x) z;
insert into public.jobs select r.* from snap, jsonb_populate_recordset(null::public.jobs, d->'jobs') r;
insert into public.job_sources select r.* from snap, jsonb_populate_recordset(null::public.job_sources, d->'job_sources') r;
insert into public.job_observations select r.* from snap, jsonb_populate_recordset(null::public.job_observations, d->'observations') r;
insert into public.user_job_matches select r.* from snap, jsonb_populate_recordset(null::public.user_job_matches, coalesce(d->'matches','[]')) r;
insert into public.user_job_feedback select r.* from snap, jsonb_populate_recordset(null::public.user_job_feedback, coalesce(d->'feedback','[]')) r;
select (select count(*) from public.jobs) j, (select count(*) from public.job_sources) s, (select count(*) from public.job_observations) o,
       (select count(*) from public.user_job_matches) m, (select count(*) from public.user_job_feedback) f;
