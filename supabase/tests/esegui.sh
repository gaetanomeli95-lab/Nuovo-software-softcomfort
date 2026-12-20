#!/usr/bin/env bash
# Prova le migrazioni e le regole dei livelli su un PostgreSQL locale usa-e-getta.
# Uso: PGHOST=... PGPORT=... PGUSER=postgres supabase/tests/esegui.sh
set -euo pipefail
cd "$(dirname "$0")/../.."

DB="softcomfort_prova_$$"
PSQL=(psql -v ON_ERROR_STOP=1 -q -X)

"${PSQL[@]}" -d postgres -c "create database $DB" >/dev/null
trap '"${PSQL[@]}" -d postgres -c "drop database if exists $DB" >/dev/null' EXIT

"${PSQL[@]}" -d "$DB" -f supabase/tests/supabase_stub.sql >/dev/null
for f in supabase/migrations/*.sql; do
  "${PSQL[@]}" -d "$DB" -f "$f" >/dev/null
done
"${PSQL[@]}" -d "$DB" -f supabase/tests/feedback_bagheria_preflight.sql >/dev/null
"${PSQL[@]}" -d "$DB" -f supabase/tests/regole_livelli.test.sql -t
