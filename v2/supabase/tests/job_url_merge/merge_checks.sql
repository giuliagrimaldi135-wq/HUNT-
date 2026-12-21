-- Verifiche comuni: si eseguono dopo aver caricato i dati (sintetici o copia reale).
\set ON_ERROR_STOP 1
drop schema if exists pre cascade; create schema pre;
create table pre.fp as select * from public.t_fingerprint();
create table pre.plan as select * from hunt_ops.job_url_merge_plan();
create table pre.jobs as select * from public.jobs;
create table pre.job_sources as select * from public.job_sources;
create table pre.job_observations as select * from public.job_observations;
create table pre.repost_events as select * from public.repost_events;
create table pre.user_job_matches as select * from public.user_job_matches;
create table pre.user_job_feedback as select * from public.user_job_feedback;
create table pre.applications as select * from public.applications;
create table pre.user_job_dossiers as select * from public.user_job_dossiers;
-- gruppo di ogni riga coinvolta (sopravvissuto incluso)
create table pre.member as
  select loser_id as id, survivor_id from pre.plan
  union select distinct survivor_id, survivor_id from pre.plan;

select count(*) as doppioni, count(distinct survivor_id) as gruppi from pre.plan \gset
\echo 'Piano: ' :gruppi ' gruppi, ' :doppioni ' righe doppie da unire'

-- 1. La simulazione (p_apply=false) non scrive niente.
create table pre.dry as select * from hunt_ops.merge_duplicate_job_urls(false);
do $$ begin
  if exists (select * from pre.fp except select * from public.t_fingerprint())
     or exists (select * from public.t_fingerprint() except select * from pre.fp)
     then raise exception 'la simulazione ha modificato dati'; end if;
  if (select count(*) from hunt_ops.job_url_merge_log) <> 0 then raise exception 'la simulazione ha scritto nel registro'; end if;
  if (select count(*) from pre.dry) <> (select count(*) from pre.plan) then raise exception 'simulazione e piano non coincidono'; end if;
end $$;
\echo 'OK 1: la simulazione non modifica nessun dato'

-- 2. Fusione vera.
create table pre.run as select * from hunt_ops.merge_duplicate_job_urls(true);

do $$ declare bad int; begin
  -- 2a. nessuna riga cancellata, in nessuna tabella
  select count(*) into bad from pre.fp p join public.t_fingerprint() n using (t) where p.rows <> n.rows;
  if bad > 0 then raise exception 'righe cancellate o aggiunte in % tabelle', bad; end if;
  -- 2b. nessun doppione rimasto
  if exists (select 1 from hunt_ops.job_url_merge_plan()) then raise exception 'restano doppioni'; end if;
  -- 2c. ogni doppione è chiuso e punta al sopravvissuto; i sopravvissuti restano attivi
  select count(*) into bad from pre.plan p join public.jobs j on j.id = p.loser_id
   where j.state <> 'closed_verified' or j.metadata->>'merged_into' <> p.survivor_id::text or j.closed_at is null;
  if bad > 0 then raise exception '% doppioni non chiusi correttamente', bad; end if;
  select count(*) into bad from (select distinct survivor_id from pre.plan) p join public.jobs j on j.id = p.survivor_id
   where j.state not in ('active_verified','active_likely','evergreen_possible');
  if bad > 0 then raise exception '% sopravvissuti non più attivi', bad; end if;
  -- 2d. ogni riga collegata esiste ancora, identica tranne job_id, e job_id resta nello stesso gruppo
  select count(*) into bad from pre.job_sources o left join public.job_sources n using (id) left join pre.member m on m.id = o.job_id
   where n.id is null or (to_jsonb(o)-'job_id') <> (to_jsonb(n)-'job_id') or n.job_id <> coalesce(m.survivor_id, o.job_id);
  if bad > 0 then raise exception 'job_sources: % righe perse o alterate', bad; end if;
  select count(*) into bad from pre.job_observations o left join public.job_observations n using (id) left join pre.member m on m.id = o.job_id
   where n.id is null or (to_jsonb(o)-'job_id') <> (to_jsonb(n)-'job_id') or n.job_id <> coalesce(m.survivor_id, o.job_id);
  if bad > 0 then raise exception 'job_observations: % righe perse o alterate', bad; end if;
  select count(*) into bad from pre.user_job_feedback o left join public.user_job_feedback n using (id) left join pre.member m on m.id = o.job_id
   where n.id is null or (to_jsonb(o)-'job_id') <> (to_jsonb(n)-'job_id') or n.job_id <> coalesce(m.survivor_id, o.job_id);
  if bad > 0 then raise exception 'user_job_feedback: % righe perse o alterate', bad; end if;
  select count(*) into bad from pre.repost_events o left join public.repost_events n using (id) left join pre.member m on m.id = o.job_id
   where n.id is null or (to_jsonb(o)-'job_id') <> (to_jsonb(n)-'job_id') or n.job_id <> coalesce(m.survivor_id, o.job_id);
  if bad > 0 then raise exception 'repost_events: % righe perse o alterate', bad; end if;
  select count(*) into bad from pre.applications o left join public.applications n using (id) left join pre.member m on m.id = o.job_id
   where n.id is null or (to_jsonb(o)-'job_id') <> (to_jsonb(n)-'job_id') or n.job_id not in (o.job_id, coalesce(m.survivor_id, o.job_id));
  if bad > 0 then raise exception 'applications: % righe perse o alterate', bad; end if;
  -- 2e. chi aveva un match o un dossier su una riga del gruppo lo ha sul sopravvissuto
  select count(*) into bad from (select distinct o.user_id, m.survivor_id from pre.user_job_matches o join pre.member m on m.id = o.job_id) x
   where not exists (select 1 from public.user_job_matches n where n.user_id = x.user_id and n.job_id = x.survivor_id);
  if bad > 0 then raise exception '% persone hanno perso il match sul sopravvissuto', bad; end if;
  select count(*) into bad from (select distinct o.user_id, m.survivor_id from pre.user_job_dossiers o join pre.member m on m.id = o.job_id) x
   where not exists (select 1 from public.user_job_dossiers n where n.user_id = x.user_id and n.job_id = x.survivor_id);
  if bad > 0 then raise exception '% persone hanno perso il dossier sul sopravvissuto', bad; end if;
  -- 2f. sopravvissuto: valori presi solo da righe del suo gruppo, mai inventati
  select count(*) into bad from (select distinct survivor_id from pre.plan) p join public.jobs n on n.id = p.survivor_id
   where n.first_seen_at <> (select min(o.first_seen_at) from pre.jobs o join pre.member m on m.id = o.id where m.survivor_id = p.survivor_id)
      or (n.published_at is not null and n.published_at not in (select o.published_at from pre.jobs o join pre.member m on m.id = o.id where m.survivor_id = p.survivor_id and o.published_at is not null))
      or (n.published_at is null and exists (select 1 from pre.jobs o join pre.member m on m.id = o.id where m.survivor_id = p.survivor_id and o.published_at is not null
            and (o.metadata->>'date_posted_source' is not null or o.metadata->>'provider_date' = 'posted')))
      or (n.published_at is distinct from (select o.published_at from pre.jobs o where o.id = p.survivor_id)
            and (select o.published_at from pre.jobs o where o.id = p.survivor_id) is not null)
      or jsonb_array_length(coalesce(n.metadata->'merge_dates','[]')) <> (select count(*) from pre.member m where m.survivor_id = p.survivor_id)
      or coalesce(n.description,'') not in (select coalesce(o.description,'') from pre.jobs o join pre.member m on m.id = o.id where m.survivor_id = p.survivor_id)
      or (coalesce(btrim(n.description),'') = '' and exists (select 1 from pre.jobs o join pre.member m on m.id = o.id where m.survivor_id = p.survivor_id and coalesce(btrim(o.description),'') <> ''));
  if bad > 0 then raise exception '% sopravvissuti con valori non provenienti dal gruppo', bad; end if;
  -- 2g. colonne di jobs che la fusione non deve toccare
  select count(*) into bad from pre.jobs o join public.jobs n using (id)
   where (to_jsonb(o) - array['first_seen_at','published_at','description','requisition_id','role_family','metadata','updated_at','state','closed_at'])
      <> (to_jsonb(n) - array['first_seen_at','published_at','description','requisition_id','role_family','metadata','updated_at','state','closed_at']);
  if bad > 0 then raise exception '% offerte con colonne alterate fuori dal previsto (azienda, città, link...)', bad; end if;
  select count(*) into bad from pre.jobs o join public.jobs n using (id) where o.id not in (select id from pre.member)
   and to_jsonb(o) <> to_jsonb(n);
  if bad > 0 then raise exception '% offerte non coinvolte sono cambiate', bad; end if;
  -- 2h. registro completo: una riga per doppione con le immagini "prima"
  select count(*) into bad from pre.plan p left join hunt_ops.job_url_merge_log g on g.loser_id = p.loser_id
   where g.loser_id is null or g.loser_before <> (select to_jsonb(o) from pre.jobs o where o.id = p.loser_id);
  if bad > 0 then raise exception 'registro incompleto per % doppioni', bad; end if;
end $$;
\echo 'OK 2: fusione senza cancellazioni, riferimenti spostati, nessun valore inventato, registro completo'

-- 2bis. Dopo la fusione gli scanner riscrivono come fanno oggi (prova annullata alla fine).
do $$ begin
  begin
    -- radar: riscrive le proprie righe con metadata nuovi e prima osservazione del file
    update public.jobs j set metadata = jsonb_build_object('discovered_by','hunt-radar-import-v1','provider_date','posted'),
           first_seen_at = j.first_seen_at + interval '3 days'
     where j.id in (select distinct survivor_id from pre.plan) and j.metadata->>'discovered_by' = 'hunt-radar-import-v1';
    -- successfactors / source-discovery: ritrovano il link del doppione e lo riattivano
    update public.jobs set state = 'active_verified', closed_at = null, metadata = '{"discovered_by":"hunt-successfactors-public-v1"}'
     where id in (select loser_id from pre.plan);
    assert not exists (select 1 from hunt_ops.job_url_merge_plan()), 'gli scanner hanno fatto ricomparire doppioni';
    assert not exists (select 1 from public.jobs j join pre.plan p on p.loser_id = j.id
                        where j.state <> 'closed_verified' or j.metadata->>'merged_into' <> p.survivor_id::text), 'doppione riattivato';
    assert not exists (select 1 from public.jobs j join (select distinct survivor_id from pre.plan) p on p.survivor_id = j.id
                        where not (j.metadata ? 'merged_from') or not (j.metadata ? 'merge_dates')), 'marcatori di fusione persi';
    assert not exists (select 1 from public.jobs j join (select distinct survivor_id from pre.plan) p on p.survivor_id = j.id
                        where j.first_seen_at > (select min(o.first_seen_at) from pre.jobs o join pre.member m on m.id = o.id where m.survivor_id = p.survivor_id)),
           'prima osservazione spostata in avanti';
    raise exception using errcode = 'HU001', message = 'annulla la prova';
  exception when sqlstate 'HU001' then null;
  end;
end $$;
\echo 'OK 2bis: le riscritture degli scanner non riattivano doppioni e non cancellano i marcatori'

-- 3. Il cron di pulizia (ogni 5 minuti) cancella i match delle offerte chiuse.
--    Le righe rimaste sui doppioni devono essere tutte nel registro.
delete from public.user_job_matches m using public.jobs j where m.job_id = j.id and j.state not in ('active_verified','active_likely');
do $$ declare bad int; begin
  select count(*) into bad from pre.user_job_matches o
   where not exists (select 1 from public.user_job_matches n where n.user_id = o.user_id and n.job_id in (o.job_id, (select survivor_id from pre.member where id = o.job_id)) and (to_jsonb(n)-'job_id') = (to_jsonb(o)-'job_id'))
     and not exists (select 1 from hunt_ops.job_url_merge_log g, jsonb_array_elements(g.kept_on_loser->'user_job_matches') x where x = to_jsonb(o))
     and o.job_id in (select id from pre.member);
  if bad > 0 then raise exception '% match persi dopo la pulizia e assenti dal registro', bad; end if;
end $$;
\echo 'OK 3: dopo la pulizia automatica ogni match è ancora in tabella o salvato nel registro'

-- 4. Ritorno indietro: tutte le tabelle tornano identiche a prima (stessa impronta md5).
do $$ declare v_run uuid := (select run_id from pre.run limit 1); n int; bad int; begin
  n := hunt_ops.rollback_job_url_merge(v_run);
  if n <> (select count(*) from pre.plan) then raise exception 'ripristinati % su %', n, (select count(*) from pre.plan); end if;
  select count(*) into bad from (select * from pre.fp except select * from public.t_fingerprint()) x;
  if bad > 0 then raise exception 'dopo il ritorno indietro % tabelle differiscono', bad; end if;
  if hunt_ops.rollback_job_url_merge(v_run) <> 0 then raise exception 'il secondo ritorno indietro non è un no-op'; end if;
end $$;
\echo 'OK 4: ritorno indietro esatto (impronta md5 identica in tutte le 8 tabelle); ripeterlo non fa nulla'
