#!/bin/sh
# Arranque local del candidato Fase 3. No toca otras bases ni otros worktrees.
set -e
ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

export DATABASE_URL="${DATABASE_URL:-postgresql://mk:mk_local_dev@127.0.0.1:5433/mk_life_phase3}"
export MK_LIFE_EXPECT_DB=mk_life_phase3
./scripts/life-phase3-assert-db.sh

export MK_LIFE_SLICE=1
export MK_LIFE_DATABASE=mk_life_phase3
export MK_CLOCK_DAY="${MK_CLOCK_DAY:-2026-12-07}"
export JWT_ACCESS_SECRET="${JWT_ACCESS_SECRET:-life-phase3-access-secret-min-32-chars-x}"
export JWT_REFRESH_SECRET="${JWT_REFRESH_SECRET:-life-phase3-refresh-secret-min-32-chars-x}"
export MK_WORKER_DISABLED=true
export MK_THROTTLE_DEFAULT_LIMIT=100000

echo "life_db host=127.0.0.1 port=5433 name=mk_life_phase3"
echo "API  http://127.0.0.1:4050"
echo "Web  http://127.0.0.1:3053  next dev, NEXT_DIST_DIR=.next-life-phase3, flags on, sin MK_LIFE_LAB"
echo "Gate cerrado  http://127.0.0.1:3051  next start, NEXT_DIST_DIR=.next-life-phase3-gate, flags off"
echo "Gate abierto  http://127.0.0.1:3052  next start, flags on, sin MK_LIFE_LAB"
echo "No heredar NODE_ENV. Unset MK_LIFE_LAB en el build. No borrar mk_life_phase1, mk_life_phase2c ni mk_life_phase2c_prelife."
echo
echo "API:"
echo "  cd apps/api && env -u NODE_ENV PORT=4050 CORS_ORIGINS=http://127.0.0.1:3053,http://127.0.0.1:3051,http://127.0.0.1:3052 WEB_URL=http://127.0.0.1:3053 node dist/main.js"
echo "Web dev:"
echo "  cd apps/web && env -u NODE_ENV -u MK_LIFE_LAB NEXT_DIST_DIR=.next-life-phase3 NEXT_PUBLIC_API_URL=http://127.0.0.1:4050 npx next dev -p 3053 -H 127.0.0.1"
