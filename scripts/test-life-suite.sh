#!/bin/sh
# Persistence suites for life and foundation.
# Creates mk_life_test on the local Postgres if needed, migrates it, and runs the life vitest config.
# Never reads or writes mk_life_phase3, maximuskratos, staging or production.
set -eu

ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

DB_NAME="mk_life_test"
case "$DB_NAME" in
  mk_life_phase1|mk_life_phase2c|mk_life_phase3|maximuskratos|postgres|*staging*|*production*|*railway*)
    echo "Refusing life suite database ${DB_NAME}." >&2
    exit 1
    ;;
esac

DB_URL="postgresql://mk:mk_local_dev@127.0.0.1:5433/${DB_NAME}"

if ! PGPASSWORD=mk_local_dev psql -h 127.0.0.1 -p 5433 -U mk -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '${DB_NAME}'" | grep -q 1; then
  PGPASSWORD=mk_local_dev createdb -h 127.0.0.1 -p 5433 -U mk "$DB_NAME"
fi

DATABASE_URL="$DB_URL" npx prisma migrate deploy --schema packages/database/prisma/schema.prisma

export MK_LIFE_SUITE=1
export MK_LIFE_SUITE_URL="$DB_URL"
export MK_LIFE_DATABASE="$DB_NAME"
export DATABASE_URL="$DB_URL"

npm exec -w @mk/api -- vitest run --config vitest.life.config.ts
