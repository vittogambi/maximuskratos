#!/bin/sh
# Apply pending Prisma migrations once against the beta DATABASE_URL.
# Do not run this from every API replica or from the web service.
set -eu

ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

. "$ROOT/scripts/resolve-database-url.sh"

db_name=$(printf '%s' "$DATABASE_URL" | sed -n 's|.*/\([^/?]*\).*|\1|p')
case "$db_name" in
  mk_life_phase3|maximuskratos)
    echo "ERROR: refuse to migrate ${db_name}. Use the dedicated private-beta database."
    exit 1
    ;;
esac

if [ -z "${MK_BOOTSTRAP_DATABASE:-}" ]; then
  echo "ERROR: MK_BOOTSTRAP_DATABASE must name the exact target database."
  exit 1
fi

if [ "$MK_BOOTSTRAP_DATABASE" != "$db_name" ]; then
  echo "ERROR: MK_BOOTSTRAP_DATABASE (${MK_BOOTSTRAP_DATABASE}) does not match DATABASE_URL database (${db_name})."
  exit 1
fi

echo "Applying migrations to ${db_name}..."
npm run db:migrate:deploy
