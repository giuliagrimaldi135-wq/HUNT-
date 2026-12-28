-- SmartRecruiters: stesso annuncio, un solo link normalizzato (29/12/2026).
--
-- Il 28/12/2026 c'erano 42 annunci SmartRecruiters attivi due volte: la riga
-- del radar con jobs.smartrecruiters.com/<azienda>/<numero> e la riga di
-- hunt-ats-board-scan con jobs.smartrecruiters.com/<azienda>/<numero>-<titolo>?oga=true.
-- La regola del 21/12 lasciava il titolo e ?oga=true, quindi
-- hunt_ops.job_url_merge_plan() non le vedeva come doppioni.
--
-- Questa migrazione:
--   1. normalizza i link SmartRecruiters a jobs.smartrecruiters.com/<azienda>/<numero>;
--   2. ricalcola la colonna salvata jobs.canonical_apply_url (senza trigger:
--      metadata, date e stato delle offerte non cambiano);
--   3. limita la fusione alle righe della stessa azienda, salvo le coppie
--      dichiarate in hunt_ops.job_company_merge_aliases (qui solo
--      Max Mara -> Max Mara Fashion Group, stessa bacheca SmartRecruiters
--      MaxMaraFashionGroup). Le aziende NON vengono unite;
--   4. aggiunge hunt_ops.job_url_cross_company_duplicates() per vedere i
--      doppioni tra aziende diverse che la fusione lascia separati.
-- La fusione delle righe NON parte da sola: va chiamata a mano con
-- hunt_ops.merge_duplicate_job_urls(true) e si annulla con
-- hunt_ops.rollback_job_url_merge(<run_id>). Nessuna riga viene cancellata.

create schema if not exists hunt_ops;

-- 1. Regola di normalizzazione: quella del 21/12 più il caso SmartRecruiters.
-- Per jobs.smartrecruiters.com/<azienda>/<numero>[-<titolo>][?...] restano solo
-- azienda e numero dell'annuncio (il numero identifica l'annuncio; titolo e
-- ?oga=true no). Ogni altro link segue la regola di prima.
create or replace function public.hunt_canonical_apply_url(p_url text)
returns text language sql immutable parallel safe set search_path = '' as $$
  with m as (
    select regexp_match(btrim(p_url), '^([a-zA-Z][a-zA-Z0-9+.-]*)://([^/?#]+)([^?#]*)(\?[^#]*)?') as p
  ), sr as (
    select regexp_match((select p[3] from m), '^/([^/]+)/([0-9]+)(-[^/]*)?/*$') as q
     where (select lower(p[1]) in ('http', 'https') and lower(p[2]) = 'jobs.smartrecruiters.com' from m)
  )
  select case when p_url is null then null
              when (select p from m) is null then btrim(p_url)
              when (select q from sr) is not null
                then 'https://jobs.smartrecruiters.com/' || (select q[1] from sr) || '/' || (select q[2] from sr)
              else (select lower(p[1]) || '://' || lower(p[2])
                        || regexp_replace(coalesce(p[3], ''), '/+$', '')
                        || coalesce((select '?' || string_agg(x, '&' order by x collate "C")
                                       from unnest(string_to_array(substr(p[4], 2), '&')) as x
                                      where x <> ''
                                        and x !~* '^(utm_[a-z_]+|gclid|fbclid|mc_cid|mc_eid)(=|$)'), '')
                    from m)
         end
$$;

-- 2. Ricalcolo della colonna salvata. Una colonna generata non si aggiorna
-- quando cambia la funzione: si ricrea (riscrive la tabella una volta, senza
-- eseguire i trigger di riga) con il suo indice. Solo se la regola nuova cambia
-- davvero qualche valore, così la migrazione ripetuta non riscrive niente.
do $$ begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'jobs' and column_name = 'canonical_apply_url')
     and exists (select 1 from public.jobs
                  where canonical_apply_url is distinct from public.hunt_canonical_apply_url(primary_apply_url)) then
    alter table public.jobs drop column canonical_apply_url;
  end if;
end $$;
alter table public.jobs add column if not exists canonical_apply_url text
  generated always as (public.hunt_canonical_apply_url(primary_apply_url)) stored;
create index if not exists jobs_canonical_apply_url_idx on public.jobs (canonical_apply_url);

-- 3. Coppie di aziende le cui offerte possono essere unite (sopravvive la riga
-- scelta dal piano, con la sua azienda). Ogni coppia va dichiarata con una prova.
create table if not exists hunt_ops.job_company_merge_aliases (
  company_id uuid not null,
  alias_of uuid not null,
  reason text not null,
  added_at timestamptz not null default now(),
  primary key (company_id, alias_of),
  check (company_id <> alias_of)
);
revoke all on table hunt_ops.job_company_merge_aliases from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on table hunt_ops.job_company_merge_aliases from anon, authenticated';
  end if;
end $$;
-- Max Mara e Max Mara Fashion Group: due righe della stessa bacheca ufficiale
-- (jobs.smartrecruiters.com/MaxMaraFashionGroup), cercate per slug, non per id.
insert into hunt_ops.job_company_merge_aliases (company_id, alias_of, reason)
select a.id, b.id,
       'same official SmartRecruiters board MaxMaraFashionGroup (34 duplicate postings on 2026-12-28)'
  from public.companies a, public.companies b
 where a.slug = 'max-mara' and b.slug = 'max-mara-fashion-group'
on conflict do nothing;

create or replace function hunt_ops.job_companies_mergeable(a uuid, b uuid)
returns boolean language sql stable set search_path = '' as $$
  select a = b or exists (select 1 from hunt_ops.job_company_merge_aliases x
                           where (x.company_id = a and x.alias_of = b) or (x.company_id = b and x.alias_of = a))
$$;

-- Piano: come il 21/12 (sopravvive la riga del radar, poi la prima vista, poi
-- l'id minore), ma un doppione si unisce solo se la sua azienda è la stessa del
-- sopravvissuto o una coppia dichiarata. Sola lettura.
create or replace function hunt_ops.job_url_merge_plan()
returns table (canonical_url text, survivor_id uuid, loser_id uuid)
language sql stable set search_path = '' as $$
  with active as (
    select j.id, j.company_id, j.first_seen_at, j.metadata->>'discovered_by' as discovered_by,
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
     and hunt_ops.job_companies_mergeable(l.company_id, s.company_id)
   order by l.k, l.id
$$;

-- 4. Doppioni lasciati separati perché le aziende sono diverse e non dichiarate.
create or replace function hunt_ops.job_url_cross_company_duplicates()
returns table (canonical_url text, job_id uuid, company_id uuid, company_name text)
language sql stable set search_path = '' as $$
  with active as (
    select j.id, j.company_id, public.hunt_canonical_apply_url(j.primary_apply_url) as k
      from public.jobs j
     where j.state in ('active_verified', 'active_likely', 'evergreen_possible')
       and j.primary_apply_url is not null
  ), groups as (
    select k from active group by k having count(*) > 1 and count(distinct company_id) > 1
  )
  select a.k, a.id, a.company_id, c.name
    from active a join groups g using (k) left join public.companies c on c.id = a.company_id
   where exists (select 1 from active o where o.k = a.k and o.id <> a.id
                    and not hunt_ops.job_companies_mergeable(o.company_id, a.company_id))
   order by a.k, a.id
$$;

revoke all on function hunt_ops.job_url_merge_plan() from public;
revoke all on function hunt_ops.job_companies_mergeable(uuid, uuid) from public;
revoke all on function hunt_ops.job_url_cross_company_duplicates() from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    -- funzione pura usata dalla colonna calcolata: chi scrive in jobs deve poterla eseguire
    execute 'grant execute on function public.hunt_canonical_apply_url(text) to anon, authenticated, service_role';
  end if;
end $$;
