#!/usr/bin/env bash
# Checks a running self-hosted copy: every migration applied, the owner account
# ready, the pages answering and the job endpoints locked. Read-only: it starts
# no scan, calls no model and sends no email. CI runs it on every pull request.
#
#   bash self-host/smoke-test.sh
set -euo pipefail

cd "$(dirname "$0")"
export COMPOSE_FILE=docker-compose.yml
base=http://127.0.0.1:${APP_PORT:-3000}

fail() {
  echo "FAIL $1" >&2
  exit 1
}

expect() {
  [ "$2" = "$3" ] || fail "$1: expected '$2', got '$3'"
  echo "ok   $1"
}

status() {
  curl -s -o /dev/null -w '%{http_code}' --max-time 30 "$base$1" || true
}

sql() {
  docker compose exec -T db psql -U postgres -d postgres -tAc "$1" </dev/null
}

for _ in $(seq 60); do
  [ "$(status /api/health)" = 200 ] && break
  sleep 2
done
expect 'health check answers' 200 "$(status /api/health)"

files=$(find ../supabase/migrations -name '*.sql' | wc -l | tr -d ' ')
expect 'every migration applied' "$files" \
  "$(sql 'select count(*) from supabase_migrations.schema_migrations')"

owner=$(grep '^OWNER_EMAIL=' .env | tail -1 | cut -d= -f2-)
expect 'owner is the only account' "$owner" "$(sql 'select email from auth.users')"
expect 'owner is on the unlimited plan' 'agency active' \
  "$(sql "select tier || ' ' || status from public.subscriptions")"

for page in / /signin /briefings; do
  expect "$page loads" 200 "$(status "$page")"
done

for job in engine/scan cron/briefings/refresh cron/briefings/send; do
  expect "$job refuses a call without the secret" 401 "$(status "/api/$job")"
done
