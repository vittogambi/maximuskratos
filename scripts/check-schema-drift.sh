#!/bin/sh
# Fails when schema.prisma and the migration history disagree.
# Requires a shadow database URL. Does not modify the application database.
set -eu

ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [ -z "${SHADOW_DATABASE_URL:-}" ]; then
  echo "SHADOW_DATABASE_URL is required" >&2
  exit 1
fi

npx prisma migrate diff \
  --from-migrations packages/database/prisma/migrations \
  --to-schema-datamodel packages/database/prisma/schema.prisma \
  --shadow-database-url "$SHADOW_DATABASE_URL" \
  --exit-code
