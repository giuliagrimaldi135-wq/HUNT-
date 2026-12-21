#!/usr/bin/env bash
# Simulazione locale della fusione dei doppioni. Non tocca la produzione.
# Uso: run.sh [copia_reale.json]   (PostgreSQL locale tramite variabili PG*)
set -euo pipefail
cd "$(dirname "$0")"
DB=hunt_job_url_merge_test
q(){ psql -v ON_ERROR_STOP=1 -q -X "$@"; }
setup(){ q -d postgres -c "drop database if exists $DB" -c "create database $DB"
  q -d $DB -f schema.sql; q -d $DB -f ../../sql/proposed/20261221_job_url_merge.sql
  q -d $DB -f ../../sql/proposed/20261221_job_url_merge.sql; }   # idempotente
echo "== Casi sintetici"; setup
q -d $DB -f synthetic.sql; q -d $DB -f merge_checks.sql
if [ "${1:-}" != "" ]; then
  echo "== Copia dei dati reali: $1"; setup
  python3 -c "import json,sys;print(json.dumps(json.load(open(sys.argv[1]))))" "$1" | q -d $DB -f real_load.sql
  q -d $DB -f merge_checks.sql
fi
q -d postgres -c "drop database if exists $DB"
echo "Simulazione fusione doppioni: tutte le verifiche superate"
