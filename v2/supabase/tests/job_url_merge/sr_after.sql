-- Import successivi, errori e ritorno indietro dopo una fusione SmartRecruiters.
\set ON_ERROR_STOP 1
create temp table sr_run as select * from hunt_ops.merge_duplicate_job_urls(true);
do $$ declare v_run uuid := (select run_id from sr_run limit 1); bad int; begin
  if (select count(*) from sr_run) <> 2 then raise exception 'unite % coppie, attese 2', (select count(*) from sr_run); end if;
  -- candidature: quella solo sul doppione passa al sopravvissuto; quella in conflitto resta sul doppione (registro)
  if not exists (select 1 from public.applications where user_id = '00000000-0000-0000-0000-0000000000e1' and job_id = 'a1000000-0000-0000-0000-000000000001')
    then raise exception 'candidatura non spostata'; end if;
  if (select count(*) from public.applications where user_id = '00000000-0000-0000-0000-0000000000e2') <> 2
    then raise exception 'candidature della persona e2 perse'; end if;
  if not exists (select 1 from public.user_job_dossiers where job_id = 'a1000000-0000-0000-0000-000000000001')
    then raise exception 'dossier non spostato'; end if;
  -- il sopravvissuto Max Mara tiene la sua azienda (Max Mara Fashion Group); nessuna azienda cambia
  if (select company_id from public.jobs where id = 'a1000000-0000-0000-0000-000000000001') <> '00000000-0000-0000-0000-0000000000d2'
    then raise exception 'azienda del sopravvissuto cambiata'; end if;
  if (select company_id from public.jobs where id = 'a1000000-0000-0000-0000-000000000002') <> '00000000-0000-0000-0000-0000000000d1'
    then raise exception 'azienda del doppione cambiata'; end if;

  -- import successivi
  -- a) la scansione della bacheca ritrova il suo link: ora porta al sopravvissuto
  if (select job_id from public.job_sources where id = 'b1000000-0000-0000-0000-000000000001') <> 'a1000000-0000-0000-0000-000000000001'
    then raise exception 'link della scansione non spostato'; end if;
  update public.jobs set last_verified_at = now(), state = 'active_verified' where id = 'a1000000-0000-0000-0000-000000000001';
  -- b) un annuncio nuovo visto dalla scansione con titolo e ?oga=true trova la riga del radar
  if public.hunt_canonical_apply_url('https://jobs.smartrecruiters.com/MaxMaraFashionGroup/744000168782629-accounting-specialist?oga=true')
     <> (select canonical_apply_url from public.jobs where id = 'a1000000-0000-0000-0000-000000000001')
    then raise exception 'la scansione non ritroverebbe la riga del radar'; end if;
  -- c) il radar riscrive la propria riga (upsert per id con la sua azienda)
  update public.jobs set metadata = '{"discovered_by":"hunt-radar-import-v1","provider_date":"unknown"}', closed_at = null
   where id in ('a1000000-0000-0000-0000-000000000001','a2000000-0000-0000-0000-000000000001');
  -- d) uno scanner prova a riattivare un doppione unito: la guardia lo tiene chiuso
  update public.jobs set state = 'active_verified', closed_at = null, metadata = '{"discovered_by":"hunt-ats-board-v4"}'
   where id = 'a1000000-0000-0000-0000-000000000002';
  if (select state from public.jobs where id = 'a1000000-0000-0000-0000-000000000002') <> 'closed_verified'
    then raise exception 'doppione riattivato'; end if;
  if exists (select 1 from hunt_ops.job_url_merge_plan()) then raise exception 'doppioni ricomparsi dopo gli import'; end if;
  -- e) se una nuova riga con titolo nell'indirizzo entrasse comunque, il piano la vede subito
  insert into public.jobs(id,company_id,canonical_title,normalized_title,primary_apply_url,state,first_seen_at,metadata) values
   ('a7000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000d3','Accounts Payable Coordinator','accounts payable coordinator',
    'https://jobs.smartrecruiters.com/Frette/3743990017378036-accounts-payable-coordinator-?oga=true','active_verified',now(),'{}');
  if (select count(*) from hunt_ops.job_url_merge_plan()) <> 1 then raise exception 'nuovo doppione non visto dal piano'; end if;
  delete from public.jobs where id = 'a7000000-0000-0000-0000-000000000001';

  -- errore: coppia di aziende non dichiarata -> Max Mara non si unisce e compare tra i doppioni tra aziende diverse
  perform hunt_ops.rollback_job_url_merge(v_run);
  delete from hunt_ops.job_company_merge_aliases;
  if exists (select 1 from hunt_ops.job_url_merge_plan() where loser_id = 'a1000000-0000-0000-0000-000000000002')
    then raise exception 'unione tra aziende non dichiarate'; end if;
  if not exists (select 1 from hunt_ops.job_url_cross_company_duplicates() where job_id = 'a1000000-0000-0000-0000-000000000002')
    then raise exception 'doppione tra aziende non segnalato'; end if;
  raise exception 'sr_after_ok';
exception when raise_exception then
  if sqlerrm <> 'sr_after_ok' then raise; end if;
end $$;
\echo 'OK S2: dopo la fusione: candidature, dossier e link spostati; aziende invariate; import successivi senza doppioni; guardia attiva; coppia non dichiarata non unita'
