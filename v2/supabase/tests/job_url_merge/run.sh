#!/usr/bin/env bash
# Simulazione locale della fusione dei doppioni. Non tocca la produzione.
# Uso: run.sh [copia_reale.json]   (PostgreSQL locale tramite variabili PG*)
set -euo pipefail
cd "$(dirname "$0")"
DB=hunt_job_url_merge_test
q(){ psql -v ON_ERROR_STOP=1 -q -X "$@"; }
setup(){ q -d postgres -c "drop database if exists $DB" -c "create database $DB"
  q -d $DB -f schema.sql; q -d $DB -f ../../migrations/20261221120000_hunt_jobs_identity_guard.sql
  q -d $DB -f ../../migrations/20261221120000_hunt_jobs_identity_guard.sql   # idempotente
  q -d $DB -f ../../migrations/20261221130000_hunt_match_light_jobs.sql
  q -d $DB -f ../../migrations/20261222120000_hunt_radar_descriptions.sql; }
SR=../../migrations/20261229100000_hunt_smartrecruiters_identity.sql
srmig(){ q -d $DB -f $SR; q -d $DB -c "create table sr.after1 as select * from public.jobs"
  q -d $DB -f $SR   # idempotente: la seconda esecuzione non riscrive niente
  q -d $DB -c "do \$\$ begin if exists (select * from sr.after1 except select * from public.jobs) then raise exception 'la seconda esecuzione ha cambiato jobs'; end if; end \$\$"; }
echo "== Casi sintetici"; setup
q -d $DB -f $SR
python3 -c "import json;print(json.dumps(json.load(open('canonical_cases.json'))))" | q -d $DB -f guard.sql
q -d $DB -f light_jobs.sql
q -d $DB -f radar_descriptions.sql
q -d $DB -f synthetic.sql; q -d $DB -f merge_checks.sql
echo "== Doppioni SmartRecruiters (migrazione 20261229100000)"; setup
q -d $DB -f sr_load.sql; srmig
q -d $DB -f sr_migrated.sql; q -d $DB -f merge_checks.sql; q -d $DB -f sr_after.sql
if [ "${1:-}" != "" ]; then
  echo "== Copia dei dati reali: $1"; setup
  python3 -c "import json,sys;print(json.dumps(json.load(open(sys.argv[1]))))" "$1" | q -d $DB -f real_load.sql
  q -d $DB -f $SR; q -d $DB -f merge_checks.sql
fi
q -d postgres -c "drop database if exists $DB"
echo "Simulazione fusione doppioni: tutte le verifiche superate"
