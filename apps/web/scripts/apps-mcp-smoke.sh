#!/usr/bin/env bash
# Bounded smoke test for the folded-in /apps/mcp route.
# Starts the app, waits for readiness, exercises the endpoint, shuts down.
set -uo pipefail

cd "$(dirname "$0")/.." || exit 1

PORT="${PORT:-3111}"
LOG=/tmp/apps-mcp-smoke.log
: > "$LOG"

npx next dev -p "$PORT" >>"$LOG" 2>&1 &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null' EXIT

ready=0
for _ in $(seq 1 60); do
  if curl -sf -o /dev/null "http://127.0.0.1:$PORT/apps/mcp" 2>/dev/null; then ready=1; break; fi
  if ! kill -0 "$SERVER_PID" 2>/dev/null; then break; fi
  sleep 2
done

if [ "$ready" != "1" ]; then
  echo "SERVER NOT READY after ~120s. Last log lines:"
  tail -25 "$LOG"
  exit 1
fi

echo "===== GET /apps/mcp"
curl -s -w '\nHTTP %{http_code}\n' "http://127.0.0.1:$PORT/apps/mcp"

echo
echo "===== initialize"
curl -s -X POST "http://127.0.0.1:$PORT/apps/mcp" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}' | head -c 700
echo

echo
echo "===== resources/list"
curl -s -X POST "http://127.0.0.1:$PORT/apps/mcp" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":2,"method":"resources/list"}' | head -c 400
echo

echo
echo "===== tools/call without an account (expects the challenge)"
curl -sD- -o /tmp/apps-call.json -X POST "http://127.0.0.1:$PORT/apps/mcp" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"list_stories","arguments":{}}}' \
  | grep -iE '^(HTTP/|www-authenticate|x-mcp-server)' || true
head -c 500 /tmp/apps-call.json
echo

echo
echo "===== tools/list (first 400 chars)"
curl -s -X POST "http://127.0.0.1:$PORT/apps/mcp" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":4,"method":"tools/list"}' | head -c 400
echo
