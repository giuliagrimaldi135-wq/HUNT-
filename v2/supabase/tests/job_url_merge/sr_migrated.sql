-- Dopo la migrazione 20261229100000 (applicata due volte).
\set ON_ERROR_STOP 1
do $$ declare bad int; begin
  -- 1. cambia solo il link normalizzato: nessun trigger è scattato (metadata, date, stato, updated_at identici)
  select count(*) into bad from sr.before o join public.jobs n using (id)
   where (to_jsonb(o) - 'canonical_apply_url') <> (to_jsonb(n) - 'canonical_apply_url');
  if bad > 0 then raise exception '% offerte modificate oltre al link normalizzato', bad; end if;
  if (select count(*) from sr.before) <> (select count(*) from public.jobs) then raise exception 'righe aggiunte o tolte'; end if;
  if exists (select * from sr.fp except select * from public.t_fingerprint() where t <> 'jobs')
     or exists (select * from public.t_fingerprint() where t <> 'jobs' except select * from sr.fp)
    then raise exception 'la migrazione ha toccato tabelle collegate'; end if;
  -- 2. la colonna salvata coincide con la regola nuova e ha ancora il suo indice
  if exists (select 1 from public.jobs where canonical_apply_url is distinct from public.hunt_canonical_apply_url(primary_apply_url))
    then raise exception 'colonna non ricalcolata'; end if;
  if not exists (select 1 from pg_indexes where tablename = 'jobs' and indexname = 'jobs_canonical_apply_url_idx')
    then raise exception 'indice mancante'; end if;
  -- 3. piano: solo Max Mara (coppia dichiarata) e Frette (stessa azienda); sopravvive la riga del radar
  if (select array_agg(loser_id::text order by loser_id) from hunt_ops.job_url_merge_plan())
     <> array['a1000000-0000-0000-0000-000000000002','a2000000-0000-0000-0000-000000000002']
    then raise exception 'piano inatteso: %', (select array_agg(loser_id) from hunt_ops.job_url_merge_plan()); end if;
  if (select array_agg(survivor_id::text order by survivor_id) from hunt_ops.job_url_merge_plan())
     <> array['a1000000-0000-0000-0000-000000000001','a2000000-0000-0000-0000-000000000001']
    then raise exception 'sopravvissuti inattesi'; end if;
  -- 4. aziende diverse non dichiarate: restano separate ma visibili
  if (select array_agg(job_id::text order by job_id) from hunt_ops.job_url_cross_company_duplicates())
     <> array['a3000000-0000-0000-0000-000000000001','a3000000-0000-0000-0000-000000000002']
    then raise exception 'doppioni tra aziende diverse inattesi'; end if;
  -- 5. nessuna azienda unita o modificata
  if (select count(*) from hunt_ops.job_company_merge_aliases) <> 1 then raise exception 'coppie di aziende attese: 1'; end if;
end $$;
\echo 'OK S1: migrazione: cambia solo il link normalizzato; piano Max Mara + Frette; aziende diverse non dichiarate restano separate'
