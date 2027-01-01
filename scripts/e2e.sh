#!/usr/bin/env bash
# Lance le vrai serveur avec l'app compilée, puis joue les tests de bout en bout.
# Usage : scripts/e2e.sh postgres://…/carton_e2e
set -euo pipefail
cd "$(dirname "$0")/.."

export DATABASE_URL="$1" APP_ENV=dev PORT="${E2E_PORT:-8099}" WEB_DIR="$PWD/web/dist"
export BASE_URL="http://localhost:$PORT" E2E_URL="http://localhost:$PORT"

node api/src/main.ts >/tmp/carton-e2e.log 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT

for _ in $(seq 40); do
  curl -fs "$BASE_URL/api/health" >/dev/null 2>&1 && break
  kill -0 "$server" 2>/dev/null || { cat /tmp/carton-e2e.log; exit 1; }
  sleep 0.25
done
(cd web && npx playwright test) || { tail -40 /tmp/carton-e2e.log; exit 1; }
