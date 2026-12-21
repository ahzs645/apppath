#!/usr/bin/env bash
# The server and tests share a loopback interface even in an isolated CI worker.
set -euo pipefail
python3 -m http.server 4677 --bind 127.0.0.1 --directory dist/pages >dist/lab-http.log 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for i in {1..30}; do
  kill -0 "$pid"
  curl -fsS http://127.0.0.1:4677/lab/available.js >/dev/null 2>&1 && break
  sleep .2
done
export PAGES_URL=http://127.0.0.1:4677/
node scripts/lab/test.js
node scripts/pages/test.js
