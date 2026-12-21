-- Identità delle offerte e fusione dei doppioni (21/12/2026).
--
-- 1. public.hunt_canonical_apply_url: regola prudente per confrontare i link
--    ufficiali (JobID, altri parametri e maiuscole del percorso restano).
-- 2. jobs.canonical_apply_url: colonna calcolata con indice, usata dagli
--    scanner per trovare un'offerta già presente anche se il link differisce
--    solo per la barra finale o per parametri di tracciamento.
-- 3. Guardia su jobs (trigger hunt_jobs_identity_guard): nessuno scanner può
--    cancellare i marcatori di quarantena o di fusione, riattivare un doppione
--    unito o spostare in avanti la prima osservazione; l'import del radar unisce
--    i propri metadata a quelli esistenti invece di sostituirli e non annulla
--    la classificazione del matcher se il titolo non è cambiato.
-- 4. Funzioni di fusione e di ritorno indietro con registro. La fusione NON
--    parte da sola: va chiamata a mano (hunt_ops.merge_duplicate_job_urls(true)).
-- Nessuna riga viene cancellata.

create schema if not exists hunt_ops;

-- 1. Regola di normalizzazione (prudente).
-- Cambia solo ciò che non distingue due offerte:
--   * schema e dominio in minuscolo (i domini non distinguono maiuscole);
--   * barre finali del percorso;
--   * frammento dopo "#";
--   * parametri di tracciamento (utm_*, gclid, fbclid, mc_cid, mc_eid);
--   * ordine dei parametri.
-- Lascia invariati: il percorso con le sue maiuscole, tutti gli altri
-- parametri con nome e valore (JobID, jobId, id, req, gh_jid, ...).
create or replace function public.hunt_canonical_apply_url(p_url text)
returns text language sql immutable parallel safe set search_path = '' as $$
  with m as (
    select regexp_match(btrim(p_url), '^([a-zA-Z][a-zA-Z0-9+.-]*)://([^/?#]+)([^?#]*)(\?[^#]*)?') as p
  )
  select case when p_url is null then null
              when (select p from m) is null then btrim(p_url)
              else (select lower(p[1]) || '://' || lower(p[2])
                        || regexp_replace(coalesce(p[3], ''), '/+$', '')
                        || coalesce((select '?' || string_agg(x, '&' order by x collate "C")
                                       from unnest(string_to_array(substr(p[4], 2), '&')) as x
                                      where x <> ''
                                        and x !~* '^(utm_[a-z_]+|gclid|fbclid|mc_cid|mc_eid)(=|$)'), '')
                    from m)
         end
$$;

-- Colonna calcolata e indice per le ricerche degli scanner.
alter table public.jobs add column if not exists canonical_apply_url text
  generated always as (public.hunt_canonical_apply_url(primary_apply_url)) stored;
create index if not exists jobs_canonical_apply_url_idx on public.jobs (canonical_apply_url);

-- Guardia su jobs.
create or replace function public.hunt_jobs_identity_guard()
returns trigger language plpgsql set search_path = '' as $$
declare
  k text;
  sticky constant text[] := array['quality_quarantine','merged_into','merged_at','merge_reason',
                                  'merge_run_id','merged_from','merge_dates'];
  radar constant text := 'hunt-radar-import-v1';
begin
  if coalesce(current_setting('hunt.jobs_guard', true), 'on') = 'off' then
    return new;
  end if;
  -- L'import del radar riscrive l'intera riga: i suoi metadata si aggiungono a
  -- quelli esistenti (analisi dei requisiti, date, fusione) invece di sostituirli.
  -- Riconosce la riscrittura del radar: metadata del radar senza analisi dei
  -- requisiti (il matcher invece scrive sempre hard_requirements e passa intatto).
  if new.metadata->>'discovered_by' = radar and old.metadata->>'discovered_by' = radar
     and not (new.metadata ? 'hard_requirements')
     and new.metadata is distinct from old.metadata then
    new.metadata := old.metadata || new.metadata;
    if new.canonical_title is not distinct from old.canonical_title
       and old.metadata ? 'hard_requirements' then
      -- Stesso titolo: la classificazione del matcher (che legge anche la
      -- descrizione) resta; il radar classifica solo dal titolo.
      new.role_family := coalesce(old.role_family, new.role_family);
      new.seniority := coalesce(old.seniority, new.seniority);
    elsif new.canonical_title is distinct from old.canonical_title then
      new.metadata := new.metadata - 'hard_requirements';
    end if;
  end if;
  -- Marcatori di quarantena e di fusione: nessuno scanner li cancella.
  foreach k in array sticky loop
    if old.metadata ? k and not (new.metadata ? k) then
      new.metadata := new.metadata || jsonb_build_object(k, old.metadata->k);
    end if;
  end loop;
  -- Un doppione unito resta chiuso.
  if new.metadata ? 'merged_into'
     and new.state in ('active_verified','active_likely','evergreen_possible') then
    new.state := old.state;
    new.closed_at := old.closed_at;
  end if;
  -- La prima osservazione non si sposta mai in avanti.
  if old.first_seen_at is not null and new.first_seen_at > old.first_seen_at then
    new.first_seen_at := old.first_seen_at;
  end if;
  return new;
end $$;
drop trigger if exists hunt_jobs_identity_guard on public.jobs;
create trigger hunt_jobs_identity_guard before update on public.jobs
  for each row execute function public.hunt_jobs_identity_guard();

-- Chiusura delle offerte del radar sparite dal file, fatta nel database:
-- la funzione riceve i link normalizzati del file e restituisce solo il numero
-- di offerte chiuse (prima tornavano alla funzione tutte le righe del radar).
create or replace function public.hunt_radar_close_missing(p_canonical_urls text[])
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  -- Un file quasi vuoto non deve chiudere tutto il radar.
  if coalesce(cardinality(p_canonical_urls), 0) < 500 then
    raise exception 'radar file too small to close offers (% urls)', coalesce(cardinality(p_canonical_urls), 0);
  end if;
  with keep as (select distinct u as k from unnest(p_canonical_urls) u where u is not null),
  closed as (
    update public.jobs j set state = 'closed_verified', closed_at = now()
     where j.metadata->>'discovered_by' = 'hunt-radar-import-v1'
       and j.state in ('active_verified', 'active_likely')
       and j.canonical_apply_url is not null
       and not exists (select 1 from keep where keep.k = j.canonical_apply_url)
    returning 1)
  select count(*)::int into n from closed;
  return n;
end $$;

-- 2. Registro: una riga per ogni doppione unito, con le immagini "prima".
create table if not exists hunt_ops.job_url_merge_log (
  seq bigserial,                    -- ordine di fusione (il ritorno indietro va al contrario)
  run_id uuid not null,
  merged_at timestamptz not null default now(),
  canonical_url text not null,
  survivor_id uuid not null,
  loser_id uuid not null,
  survivor_before jsonb not null,   -- riga jobs completa del sopravvissuto prima della fusione
  loser_before jsonb not null,      -- riga jobs completa del doppione prima della fusione
  moved jsonb not null,             -- id delle righe collegate spostate, con il job_id originale
  kept_on_loser jsonb not null,     -- righe complete rimaste sul doppione (conflitti di chiave)
  rolled_back_at timestamptz,
  primary key (run_id, loser_id)
);
revoke all on table hunt_ops.job_url_merge_log from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on table hunt_ops.job_url_merge_log from anon, authenticated';
  end if;
end $$;

-- 3. Piano: chi sopravvive e chi viene unito. Sola lettura.
-- Sopravvive la riga del radar (hunt-radar-import-v1), che oggi ha azienda e
-- città corrette; in mancanza, la prima vista; a parità, l'id minore.
create or replace function hunt_ops.job_url_merge_plan()
returns table (canonical_url text, survivor_id uuid, loser_id uuid)
language sql stable set search_path = '' as $$
  with active as (
    select j.id, j.first_seen_at, j.metadata->>'discovered_by' as discovered_by,
           public.hunt_canonical_apply_url(j.primary_apply_url) as k
      from public.jobs j
     where j.state in ('active_verified', 'active_likely', 'evergreen_possible')
       and j.primary_apply_url is not null
  ), ranked as (
    select a.*, row_number() over (
             partition by a.k
             order by (a.discovered_by = 'hunt-radar-import-v1') desc nulls last,
                      a.first_seen_at, a.id) as rn,
           count(*) over (partition by a.k) as n
      from active a
  )
  select l.k, s.id, l.id
    from ranked l join ranked s on s.k = l.k and s.rn = 1
   where l.n > 1 and l.rn > 1
   order by l.k, l.id
$$;

-- Provenienza delle date di una riga: cosa sappiamo, da chi, con quale fonte.
create or replace function hunt_ops.job_date_evidence(j public.jobs)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'job_id', j.id::text,
    'discovered_by', j.metadata->>'discovered_by',
    'published_at', j.published_at,
    'published_at_source', coalesce(j.metadata->>'date_posted_source',
                                    case j.metadata->>'provider_date' when 'posted' then 'official_posted'
                                                                      when 'unknown' then 'unknown' end),
    'first_seen_at', j.first_seen_at,
    'apply_url', j.primary_apply_url))
$$;

-- 4. Fusione. p_apply=false (predefinito) restituisce il piano e non scrive.
create or replace function hunt_ops.merge_duplicate_job_urls(p_apply boolean default false)
returns table (run_id uuid, canonical_url text, survivor_id uuid, loser_id uuid,
               job_sources_moved int, observations_moved int, feedback_moved int,
               matches_moved int, matches_kept_on_loser int,
               applications_moved int, applications_kept_on_loser int,
               dossiers_moved int, dossiers_kept_on_loser int, reposts_moved int)
language plpgsql set search_path = '' as $$
declare
  v_run uuid := gen_random_uuid();
  r record;
  s public.jobs%rowtype;
  l public.jobs%rowtype;
  v_moved jsonb; v_kept jsonb;
  c_src int; c_obs int; c_fb int; c_m int; c_mk int; c_a int; c_ak int; c_d int; c_dk int; c_rp int;
begin
  for r in select * from hunt_ops.job_url_merge_plan() loop
    select * into s from public.jobs where id = r.survivor_id for update;
    select * into l from public.jobs where id = r.loser_id for update;

    select count(*) into c_src from public.job_sources where job_id = l.id;
    select count(*) into c_obs from public.job_observations where job_id = l.id;
    select count(*) into c_fb from public.user_job_feedback where job_id = l.id;
    select count(*) filter (where not exists (select 1 from public.user_job_matches x where x.job_id = s.id and x.user_id = m.user_id)),
           count(*) filter (where exists (select 1 from public.user_job_matches x where x.job_id = s.id and x.user_id = m.user_id))
      into c_m, c_mk from public.user_job_matches m where m.job_id = l.id;
    select count(*) filter (where not exists (select 1 from public.applications x where x.job_id = s.id and x.user_id = a.user_id)),
           count(*) filter (where exists (select 1 from public.applications x where x.job_id = s.id and x.user_id = a.user_id))
      into c_a, c_ak from public.applications a where a.job_id = l.id;
    select count(*) filter (where not exists (select 1 from public.user_job_dossiers x where x.job_id = s.id and x.user_id = d.user_id)),
           count(*) filter (where exists (select 1 from public.user_job_dossiers x where x.job_id = s.id and x.user_id = d.user_id))
      into c_d, c_dk from public.user_job_dossiers d where d.job_id = l.id;
    select count(*) into c_rp from public.repost_events where job_id = l.id;

    if p_apply then
      v_moved := jsonb_build_object(
        'job_sources', coalesce((select jsonb_agg(id) from public.job_sources where job_id = l.id), '[]'),
        'job_observations', coalesce((select jsonb_agg(id) from public.job_observations where job_id = l.id), '[]'),
        'user_job_feedback', coalesce((select jsonb_agg(id) from public.user_job_feedback where job_id = l.id), '[]'),
        'repost_events', coalesce((select jsonb_agg(id) from public.repost_events where job_id = l.id), '[]'),
        'user_job_matches', coalesce((select jsonb_agg(m.user_id) from public.user_job_matches m where m.job_id = l.id
            and not exists (select 1 from public.user_job_matches x where x.job_id = s.id and x.user_id = m.user_id)), '[]'),
        'applications', coalesce((select jsonb_agg(a.id) from public.applications a where a.job_id = l.id
            and not exists (select 1 from public.applications x where x.job_id = s.id and x.user_id = a.user_id)), '[]'),
        'user_job_dossiers', coalesce((select jsonb_agg(d.user_id) from public.user_job_dossiers d where d.job_id = l.id
            and not exists (select 1 from public.user_job_dossiers x where x.job_id = s.id and x.user_id = d.user_id)), '[]'));
      -- Righe che non si possono spostare (stessa persona già collegata al sopravvissuto):
      -- copia completa, perché il cron di pulizia cancella i match di offerte chiuse.
      v_kept := jsonb_build_object(
        'user_job_matches', coalesce((select jsonb_agg(to_jsonb(m)) from public.user_job_matches m where m.job_id = l.id
            and exists (select 1 from public.user_job_matches x where x.job_id = s.id and x.user_id = m.user_id)), '[]'),
        'applications', coalesce((select jsonb_agg(to_jsonb(a)) from public.applications a where a.job_id = l.id
            and exists (select 1 from public.applications x where x.job_id = s.id and x.user_id = a.user_id)), '[]'),
        'user_job_dossiers', coalesce((select jsonb_agg(to_jsonb(d)) from public.user_job_dossiers d where d.job_id = l.id
            and exists (select 1 from public.user_job_dossiers x where x.job_id = s.id and x.user_id = d.user_id)), '[]'));

      insert into hunt_ops.job_url_merge_log(run_id, canonical_url, survivor_id, loser_id,
                                             survivor_before, loser_before, moved, kept_on_loser)
      values (v_run, r.canonical_url, s.id, l.id, to_jsonb(s), to_jsonb(l), v_moved, v_kept);

      update public.job_sources set job_id = s.id where job_id = l.id;
      update public.job_observations set job_id = s.id where job_id = l.id;
      update public.user_job_feedback set job_id = s.id where job_id = l.id;
      update public.repost_events set job_id = s.id where job_id = l.id;
      update public.user_job_matches m set job_id = s.id where m.job_id = l.id
        and not exists (select 1 from public.user_job_matches x where x.job_id = s.id and x.user_id = m.user_id);
      update public.applications a set job_id = s.id where a.job_id = l.id
        and not exists (select 1 from public.applications x where x.job_id = s.id and x.user_id = a.user_id);
      update public.user_job_dossiers d set job_id = s.id where d.job_id = l.id
        and not exists (select 1 from public.user_job_dossiers x where x.job_id = s.id and x.user_id = d.user_id);

      -- Il sopravvissuto prende dal doppione solo ciò che a lui manca.
      -- Non tocca city e country_code (trigger hunt_fill_country_from_explicit_city).
      update public.jobs j set
        first_seen_at = least(j.first_seen_at, l.first_seen_at),
        -- Data di pubblicazione: resta quella del sopravvissuto (il radar la rilegge a
        -- ogni giro dalla pagina ufficiale). Solo se manca si prende quella del
        -- doppione, e solo se ha una provenienza ufficiale. Le due date, con la loro
        -- provenienza, restano in metadata.merge_dates.
        published_at = coalesce(j.published_at,
                         case when l.metadata->>'date_posted_source' is not null
                                or l.metadata->>'provider_date' = 'posted'
                              then l.published_at end),
        description = case when coalesce(btrim(j.description), '') = '' then l.description else j.description end,
        requisition_id = coalesce(nullif(btrim(j.requisition_id), ''), l.requisition_id),
        role_family = coalesce(j.role_family, l.role_family),
        metadata = j.metadata || jsonb_build_object(
                     'merged_from', coalesce(j.metadata->'merged_from', '[]'::jsonb) || to_jsonb(l.id::text),
                     'merge_dates', coalesce(j.metadata->'merge_dates', '[]'::jsonb)
                       || case when j.metadata ? 'merge_dates' then '[]'::jsonb
                               else jsonb_build_array(hunt_ops.job_date_evidence(j)) end
                       || jsonb_build_array(hunt_ops.job_date_evidence(l))),
        updated_at = now()
       where j.id = s.id;

      update public.jobs j set
        state = 'closed_verified',
        closed_at = coalesce(j.closed_at, now()),
        metadata = j.metadata || jsonb_build_object('merged_into', s.id::text, 'merged_at', now(),
                     'merge_reason', 'same_official_url_after_normalization', 'merge_run_id', v_run::text),
        updated_at = now()
       where j.id = l.id;
    end if;

    run_id := case when p_apply then v_run end;
    canonical_url := r.canonical_url; survivor_id := s.id; loser_id := l.id;
    job_sources_moved := c_src; observations_moved := c_obs; feedback_moved := c_fb;
    matches_moved := c_m; matches_kept_on_loser := c_mk;
    applications_moved := c_a; applications_kept_on_loser := c_ak;
    dossiers_moved := c_d; dossiers_kept_on_loser := c_dk; reposts_moved := c_rp;
    return next;
  end loop;
end $$;

-- 5. Ritorno indietro di un'intera esecuzione.
-- Rimette i job_id originali, ripristina le colonne di jobs toccate dalla
-- fusione e reinserisce le righe rimaste sul doppione se nel frattempo il
-- cron di pulizia le ha cancellate.
create or replace function hunt_ops.rollback_job_url_merge(p_run uuid)
returns int language plpgsql set search_path = '' as $$
declare
  g record; n int := 0;
  sb public.jobs; lb public.jobs;
begin
  -- Il ritorno indietro rimette i marcatori come erano: la guardia va sospesa
  -- solo per questa transazione.
  perform set_config('hunt.jobs_guard', 'off', true);
  for g in select * from hunt_ops.job_url_merge_log
            where run_id = p_run and rolled_back_at is null
            order by seq desc loop
    sb := jsonb_populate_record(null::public.jobs, g.survivor_before);
    lb := jsonb_populate_record(null::public.jobs, g.loser_before);

    update public.job_sources set job_id = lb.id
     where id in (select (x #>> '{}')::uuid from jsonb_array_elements(g.moved->'job_sources') x);
    update public.job_observations set job_id = lb.id
     where id in (select (x #>> '{}')::bigint from jsonb_array_elements(g.moved->'job_observations') x);
    update public.user_job_feedback set job_id = lb.id
     where id in (select (x #>> '{}')::bigint from jsonb_array_elements(g.moved->'user_job_feedback') x);
    update public.repost_events set job_id = lb.id
     where id in (select (x #>> '{}')::bigint from jsonb_array_elements(g.moved->'repost_events') x);
    update public.user_job_matches set job_id = lb.id
     where job_id = sb.id
       and user_id in (select (x #>> '{}')::uuid from jsonb_array_elements(g.moved->'user_job_matches') x);
    update public.applications set job_id = lb.id
     where id in (select (x #>> '{}')::uuid from jsonb_array_elements(g.moved->'applications') x);
    update public.user_job_dossiers set job_id = lb.id
     where job_id = sb.id
       and user_id in (select (x #>> '{}')::uuid from jsonb_array_elements(g.moved->'user_job_dossiers') x);

    insert into public.user_job_matches
      select (jsonb_populate_record(null::public.user_job_matches, x)).*
        from jsonb_array_elements(g.kept_on_loser->'user_job_matches') x
      on conflict do nothing;
    insert into public.applications
      select (jsonb_populate_record(null::public.applications, x)).*
        from jsonb_array_elements(g.kept_on_loser->'applications') x
      on conflict do nothing;
    insert into public.user_job_dossiers
      select (jsonb_populate_record(null::public.user_job_dossiers, x)).*
        from jsonb_array_elements(g.kept_on_loser->'user_job_dossiers') x
      on conflict do nothing;

    update public.jobs set first_seen_at = sb.first_seen_at, published_at = sb.published_at,
           description = sb.description, requisition_id = sb.requisition_id,
           role_family = sb.role_family, metadata = sb.metadata, updated_at = sb.updated_at
     where id = sb.id;
    update public.jobs set state = lb.state, closed_at = lb.closed_at,
           metadata = lb.metadata, updated_at = lb.updated_at
     where id = lb.id;

    update hunt_ops.job_url_merge_log set rolled_back_at = now()
     where run_id = g.run_id and loser_id = g.loser_id;
    n := n + 1;
  end loop;
  perform set_config('hunt.jobs_guard', 'on', true);
  return n;
end $$;

revoke all on function public.hunt_radar_close_missing(text[]) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'revoke all on function public.hunt_radar_close_missing(text[]) from anon, authenticated';
    execute 'grant execute on function public.hunt_radar_close_missing(text[]) to service_role';
    -- funzione pura usata dalla colonna calcolata: chi scrive in jobs deve poterla eseguire
    execute 'grant execute on function public.hunt_canonical_apply_url(text) to anon, authenticated, service_role';
  end if;
end $$;
revoke all on function hunt_ops.job_url_merge_plan() from public;
revoke all on function hunt_ops.merge_duplicate_job_urls(boolean) from public;
revoke all on function hunt_ops.rollback_job_url_merge(uuid) from public;
revoke all on function hunt_ops.job_date_evidence(public.jobs) from public;
revoke all on function public.hunt_jobs_identity_guard() from public;
