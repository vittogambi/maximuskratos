#!/bin/sh
# Arranque local del candidato de UX de fundación. No toca otras bases ni el árbol original.
set -e
ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

export DATABASE_URL="${DATABASE_URL:-postgresql://mk:mk_local_dev@127.0.0.1:5433/mk_life_phase3}"
export MK_LIFE_EXPECT_DB=mk_life_phase3
./scripts/life-phase3-assert-db.sh

export MK_LIFE_SLICE=1
export MK_LIFE_DATABASE=mk_life_phase3
export MK_CLOCK_DAY="${MK_CLOCK_DAY:-2026-12-07}"
export JWT_ACCESS_SECRET="${JWT_ACCESS_SECRET:-life-ux-access-secret-min-32-chars-xx}"
export JWT_REFRESH_SECRET="${JWT_REFRESH_SECRET:-life-ux-refresh-secret-min-32-chars-xx}"
export MK_WORKER_DISABLED=true
export MK_THROTTLE_DEFAULT_LIMIT=100000

echo "life_db host=127.0.0.1 port=5433 name=mk_life_phase3"
echo "API  http://127.0.0.1:4070"
echo "Web  http://127.0.0.1:3070  next dev, NEXT_DIST_DIR=.next-life-ux, flags on, sin MK_LIFE_LAB"
echo "No heredar NODE_ENV. No borrar mk_life_phase1, mk_life_phase2c ni mk_life_phase3."
echo
echo "API:"
echo "  cd apps/api && env -u NODE_ENV -u MK_LIFE_LAB PORT=4070 CORS_ORIGINS=http://127.0.0.1:3070 WEB_URL=http://127.0.0.1:3070 npx nest start"
echo "Web:"
echo "  cd apps/web && env -u NODE_ENV -u MK_LIFE_LAB NEXT_DIST_DIR=.next-life-ux NEXT_PUBLIC_API_URL=http://127.0.0.1:4070 npx next dev -p 3070 -H 127.0.0.1"
