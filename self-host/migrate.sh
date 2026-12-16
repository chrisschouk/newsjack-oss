#!/bin/sh
# One-shot job that runs after Auth is up and before the app starts.
#
# 1. Applies every file in supabase/migrations that has not been applied yet,
#    each in its own transaction, recording it in
#    supabase_migrations.schema_migrations (the table the Supabase CLI uses, so
#    `supabase db push` and this script agree on what has run).
# 2. Creates the owner's account from OWNER_EMAIL through the Auth admin API,
#    if it does not exist, and puts it on the unlimited plan so the morning
#    email, custom voice and every limit work without Stripe.
#
# Safe to run again: applied migrations and an existing owner are skipped.
set -eu

export PGHOST=db PGUSER=postgres PGDATABASE=postgres PGPASSWORD="$POSTGRES_PASSWORD"
export PGOPTIONS="-c client_min_messages=warning"
psql_q() { psql -v ON_ERROR_STOP=1 -X -q "$@"; }

psql_q <<'SQL'
create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (
  version text primary key,
  statements text[],
  name text
);
SQL

applied=0
for file in /migrations/*.sql; do
  base=$(basename "$file" .sql)
  version=${base%%_*}
  name=${base#*_}
  done_already=$(psql_q -tA -v version="$version" <<'SQL'
select 1 from supabase_migrations.schema_migrations where version = :'version';
SQL
)
  [ "$done_already" = "1" ] && continue
  echo "[migrate] applying $base"
  {
    cat "$file"
    printf '\n;\ninsert into supabase_migrations.schema_migrations (version, name) values (:%s, :%s);\n' "'version'" "'name'"
  } | psql_q --single-transaction -v version="$version" -v name="$name"
  applied=$((applied + 1))
done
echo "[migrate] $applied new migration(s) applied"

# PostgREST caches the schema; tell it to read the new tables.
psql_q -c "notify pgrst, 'reload schema';"

if [ -z "${OWNER_EMAIL:-}" ]; then
  echo "[migrate] OWNER_EMAIL is not set, so no account was created. Set it in self-host/.env."
  exit 0
fi

owner_exists=$(psql_q -tA -v owner="$OWNER_EMAIL" <<'SQL'
select 1 from auth.users where lower(email) = lower(:'owner');
SQL
)
if [ "$owner_exists" != "1" ]; then
  echo "[migrate] creating the owner account for $OWNER_EMAIL"
  body=$(printf '{"email":"%s","email_confirm":true}' "$OWNER_EMAIL")
  wget -q -O /dev/null \
    --header="Authorization: Bearer $SERVICE_ROLE_KEY" \
    --header="apikey: $SERVICE_ROLE_KEY" \
    --header="Content-Type: application/json" \
    --post-data="$body" \
    http://auth:9999/admin/users
fi

psql_q -v owner="$OWNER_EMAIL" <<'SQL'
update public.subscriptions set tier = 'agency', status = 'active'
where user_id in (select id from auth.users where lower(email) = lower(:'owner'));
SQL
echo "[migrate] $OWNER_EMAIL is on the unlimited plan"
