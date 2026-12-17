#!/bin/sh
set -e

node_major=$(node -p "process.versions.node.split('.')[0]")
if [ "$node_major" != "22" ]; then
  echo ""
  echo "npm run dev requires Node 22 (see .nvmrc and package.json engines)."
  echo "This shell is Node $(node -v)."
  echo "From this repository run: nvm use 22"
  echo "The global Node version was not changed."
  echo ""
  exit 1
fi

if ! docker info >/dev/null 2>&1; then
  echo ""
  echo "Docker is not running."
  echo "  1. Open Docker Desktop and wait until it says \"Running\""
  echo "  2. Run: npm run dev"
  echo ""
  exit 1
fi

if [ -n "${MK_CLOCK_DAY:-}" ] || [ -n "${MK_WEEK_HOOK:-}" ]; then
  echo ""
  echo "MK_CLOCK_DAY or MK_WEEK_HOOK is set in this terminal."
  echo "npm run dev uses the real America/Santiago clock."
  echo "Unset those variables here. Deterministic tests set them in their own process and database."
  echo ""
  exit 1
fi

if [ -f apps/api/.env ] && grep -q '^MK_CLOCK_DAY=' apps/api/.env; then
  echo ""
  echo "apps/api/.env sets MK_CLOCK_DAY."
  echo "Remove it for daily development. Do not use the deterministic clock on mk_life_phase3."
  echo ""
  exit 1
fi

refuse_occupied() {
  port="$1"
  pids=$(lsof -tiTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)
  if [ -z "$pids" ]; then
    return 0
  fi
  echo ""
  echo "Port $port is already in use. This project does not move to another port."
  for pid in $pids; do
    echo "  pid $pid: $(ps -p "$pid" -o command= 2>/dev/null || echo unknown)"
  done
  echo "Stop that process if it is a stale Maximus Kratos server, then run npm run dev again."
  echo ""
  exit 1
}

refuse_occupied 3000
refuse_occupied 4000

DB_URL="${DATABASE_URL:-}"
if [ -z "$DB_URL" ] && [ -f packages/database/.env ]; then
  DB_URL=$(grep '^DATABASE_URL=' packages/database/.env | cut -d= -f2- | tr -d '"')
fi

case "$DB_URL" in
  *127.0.0.1:5433/mk_life_phase3|*localhost:5433/mk_life_phase3)
    ;;
  *)
    echo ""
    echo "Daily development must use the local database mk_life_phase3 on port 5433."
    echo "Run: npm run setup:env"
    echo ""
    exit 1
    ;;
esac

require_assignment() {
  file="$1"
  key="$2"
  value="$3"
  if ! grep -q "^${key}=${value}$" "$file" && ! grep -q "^${key}=\"${value}\"$" "$file"; then
    echo ""
    echo "$file must set $key=$value"
    echo "Run: npm run setup:env"
    echo ""
    exit 1
  fi
}

require_assignment apps/api/.env MK_LIFE_SLICE 1
require_assignment apps/api/.env MK_LIFE_DATABASE mk_life_phase3
require_assignment apps/web/.env.local MK_LIFE_SLICE 1
require_assignment apps/web/.env.local MK_LIFE_DATABASE mk_life_phase3

echo "Local dev prerequisites OK."
