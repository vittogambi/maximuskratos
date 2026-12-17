#!/bin/sh
set -e
ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"

cp "$ROOT/.env.example" "$ROOT/apps/api/.env"
grep '^DATABASE_URL=' "$ROOT/.env.example" > "$ROOT/packages/database/.env"
cat > "$ROOT/apps/web/.env.local" << 'EOF'
NEXT_PUBLIC_API_URL=http://localhost:4000
NEXT_PUBLIC_SITE_URL=http://localhost:3000
MK_LIFE_SLICE=1
MK_LIFE_DATABASE=mk_life_phase3
DATABASE_URL=postgresql://mk:mk_local_dev@127.0.0.1:5433/mk_life_phase3
EOF

echo "Created:"
echo "  apps/api/.env"
echo "  packages/database/.env (DATABASE_URL only)"
echo "  apps/web/.env.local"
echo "Database: mk_life_phase3 on 127.0.0.1:5433"
echo "Clock: real America/Santiago. MK_CLOCK_DAY is not set."
