#!/bin/sh
# Seed only an empty local development database. Never reset mk_life_phase3 when it already has accounts.
set -e

DB_URL=""
if [ -f packages/database/.env ]; then
  DB_URL=$(grep '^DATABASE_URL=' packages/database/.env | cut -d= -f2- | tr -d '"')
fi

case "$DB_URL" in
  *127.0.0.1:5433/mk_life_phase3|*localhost:5433/mk_life_phase3)
    ;;
  *)
    echo "Refusing to seed: the configured database is not local mk_life_phase3."
    exit 1
    ;;
esac

count=$(docker exec maximuskratos-postgres-1 psql -U mk -d mk_life_phase3 -tAc 'SELECT count(*) FROM users')
count=$(printf '%s' "$count" | tr -d '[:space:]')

if [ "$count" -gt 0 ]; then
  echo "mk_life_phase3 already has $count accounts. Skipping seed."
  exit 0
fi

echo "mk_life_phase3 is empty. Seeding local development accounts."
npm run db:seed
