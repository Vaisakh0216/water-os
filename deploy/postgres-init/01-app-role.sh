#!/bin/sh
# Runs once, when the database volume is first created. The API logs in as
# water_app, which row-level security applies to; migrations run as the owner.
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -v pw="$APP_DB_PASSWORD" <<'SQL'
SELECT format('CREATE ROLE water_app LOGIN PASSWORD %L', :'pw')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'water_app') \gexec
SQL
