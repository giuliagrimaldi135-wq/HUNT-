-- Guardia su jobs e regola condivisa con gli scanner (canonical_cases.json).
\set ON_ERROR_STOP 1
create temp table cases(d jsonb);
\copy cases from pstdin with (format csv, quote e'\x01', delimiter e'\x02')
do $$ declare c jsonb; begin
  for c in select jsonb_array_elements(d) from cases loop
    if public.hunt_canonical_apply_url(c->>0) is distinct from c->>1 then
      raise exception 'regola SQL diversa per %: % invece di %', c->>0, public.hunt_canonical_apply_url(c->>0), c->>1;
    end if;
  end loop;
end $$;
\echo 'OK G0: la regola SQL dà gli stessi risultati attesi dagli scanner (canonical_cases.json)'

insert into public.companies values ('00000000-0000-0000-0000-0000000000c9','G') on conflict do nothing;
insert into public.jobs(id,company_id,canonical_title,normalized_title,role_family,seniority,primary_apply_url,state,first_seen_at,metadata) values
 ('90000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000c9','Buyer','buyer','Merchandising','mid_level','https://g.com/j/1/','active_verified','2026-12-01',
  '{"discovered_by":"hunt-radar-import-v1","quality_quarantine":{"reason":"aggregator"},"hard_requirements":{"analyzer_version":"eligibility-v2","min_years_experience":3}}'),
 ('90000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000c9','PR','pr',null,null,'https://g.com/j/2','closed_verified','2026-12-01',
  '{"discovered_by":"hunt-successfactors-public-v1","merged_into":"90000000-0000-0000-0000-000000000001"}');
do $$ declare j public.jobs; begin
  select * into j from public.jobs where id='90000000-0000-0000-0000-000000000001';
  assert j.canonical_apply_url = 'https://g.com/j/1', 'colonna canonical_apply_url non calcolata';
  -- giro del radar: metadata nuovi senza quarantena né analisi, classificazione da titolo
  update public.jobs set metadata='{"discovered_by":"hunt-radar-import-v1","provider_date":"posted"}', role_family='Retail', seniority='entry_level',
         first_seen_at='2026-12-15', state='active_verified' where id=j.id;
  select * into j from public.jobs where id=j.id;
  assert j.metadata ? 'quality_quarantine', 'quarantena cancellata dal radar';
  assert j.metadata ? 'hard_requirements' and j.metadata->>'provider_date'='posted', 'metadata non uniti';
  assert j.role_family='Merchandising' and j.seniority='mid_level', 'classificazione del matcher sovrascritta';
  assert j.first_seen_at='2026-12-01', 'prima osservazione spostata in avanti';
  -- il matcher riclassifica (scrive hard_requirements): la sua classificazione passa
  update public.jobs set role_family='Buying', seniority='senior', metadata=metadata||'{"hard_requirements":{"analyzer_version":"eligibility-v2","min_years_experience":5}}' where id=j.id;
  select * into j from public.jobs where id=j.id;
  assert j.role_family='Buying' and j.seniority='senior' and (j.metadata->'hard_requirements'->>'min_years_experience')='5', 'riclassificazione del matcher bloccata';
  update public.jobs set role_family='Merchandising', seniority='mid_level' where id=j.id;
  -- titolo cambiato: l'analisi non vale più, la classificazione nuova passa
  update public.jobs set canonical_title='Senior Buyer', role_family='Retail', metadata='{"discovered_by":"hunt-radar-import-v1"}' where id=j.id;
  select * into j from public.jobs where id=j.id;
  assert not (j.metadata ? 'hard_requirements') and j.role_family='Retail', 'titolo cambiato: analisi vecchia rimasta';
  assert j.metadata ? 'quality_quarantine', 'quarantena persa al cambio titolo';
  -- uno scanner prova a riattivare un doppione unito
  update public.jobs set state='active_verified', closed_at=null, metadata='{"discovered_by":"hunt-successfactors-public-v1"}' where id='90000000-0000-0000-0000-000000000002';
  select * into j from public.jobs where id='90000000-0000-0000-0000-000000000002';
  assert j.state='closed_verified' and j.metadata->>'merged_into'='90000000-0000-0000-0000-000000000001', 'doppione unito riattivato';
  -- la prima osservazione può andare indietro
  update public.jobs set first_seen_at='2026-11-20' where id=j.id;
  assert (select first_seen_at from public.jobs where id=j.id)='2026-11-20', 'prima osservazione più vecchia rifiutata';
  -- con la guardia sospesa (solo ritorno indietro) i marcatori si possono togliere
  perform set_config('hunt.jobs_guard','off',true);
  update public.jobs set metadata='{}', state='active_verified' where id=j.id;
  assert (select state from public.jobs where id=j.id)='active_verified', 'sospensione della guardia non funziona';
  perform set_config('hunt.jobs_guard','on',true);
end $$;
delete from public.jobs where id::text like '90000000%';
-- Lo scanner (service_role, non amministratore) scrive e chiude come in produzione.
set role service_role;
insert into public.jobs(id,company_id,canonical_title,normalized_title,primary_apply_url,state,metadata)
 select ('91000000-0000-0000-0000-'||lpad(g::text,12,'0'))::uuid,'00000000-0000-0000-0000-0000000000c9','T','t',
        'https://r.com/j/'||g||'/','active_verified','{"discovered_by":"hunt-radar-import-v1"}' from generate_series(1,600) g;
select public.hunt_radar_close_missing(array(select 'https://r.com/j/'||g from generate_series(1,599) g)) as chiuse \gset
reset role;
do $$ begin
  assert (select count(*) from public.jobs where id::text like '91000000%' and state='closed_verified')=1, 'chiusura radar errata';
  assert (select primary_apply_url from public.jobs where id::text like '91000000%' and state='closed_verified')='https://r.com/j/600/', 'chiusa l''offerta sbagliata';
  begin perform public.hunt_radar_close_missing(array['https://r.com/j/1']); assert false, 'file troppo piccolo accettato';
  exception when raise_exception then null; end;
end $$;
delete from public.jobs where id::text like '91000000%';
\echo 'OK G2: lo scanner con privilegi normali scrive; il database chiude solo le offerte radar sparite e rifiuta un file troppo piccolo'
-- hunt-description-repair scrive solo la sua chiave sui righi del radar: il resto dei metadata resta.
insert into public.jobs(id,company_id,canonical_title,normalized_title,primary_apply_url,state,metadata) values
 ('92000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000c9','R','r','https://g.com/r/1','active_verified',
  '{"discovered_by":"hunt-radar-import-v1","radar_source_key":"k","level_source":"title"}');
update public.jobs set description='testo ufficiale', metadata='{"discovered_by":"hunt-radar-import-v1","description_repair":{"status":"repaired"}}' where id='92000000-0000-0000-0000-000000000001';
do $$ begin
  assert (select metadata->>'radar_source_key'='k' and metadata->>'level_source'='title' and metadata->'description_repair'->>'status'='repaired'
          from public.jobs where id='92000000-0000-0000-0000-000000000001'), 'metadata persi con la scrittura leggera della riparazione';
end $$;
delete from public.jobs where id='92000000-0000-0000-0000-000000000001';
\echo 'OK G1: quarantena e fusione non si cancellano, doppioni uniti restano chiusi, analisi del matcher conservata'
