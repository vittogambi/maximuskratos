#!/bin/sh
# Prepara la base descartable mk_m12 y nada más.
# No imprime la URL. Aborta si el nombre efectivo no es mk_m12.
set -eu
ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
mkdir -p tmp/mk-master/M12
python3 - << 'PY'
from pathlib import Path
from urllib.parse import urlparse, urlunparse

env_path = Path("apps/api/.env")
lines = env_path.read_text().splitlines()
url = None
for line in lines:
    if line.startswith("DATABASE_URL="):
        url = line.split("=", 1)[1].strip().strip('"').strip("'")
        break
if not url:
    raise SystemExit("DATABASE_URL ausente en apps/api/.env")
parsed = urlparse(url)
name = parsed.path.lstrip("/")
if not name or "/" in name:
    raise SystemExit("No pude leer el nombre de la base de origen.")
target = urlunparse(parsed._replace(path="/mk_m12"))
out = []
for line in lines:
    if line.startswith("DATABASE_URL="):
        out.append(f"DATABASE_URL={target}")
    elif line.startswith("PORT="):
        continue
    else:
        out.append(line)
out.append("PORT=4032")
out.append("MK_PRISMA_POOL_SIZE=2")
Path("tmp/mk-master/M12/env.local").write_text("\n".join(out) + "\n")
print(f"origen={name} destino=mk_m12")
PY

set -a
# shellcheck disable=SC1091
. tmp/mk-master/M12/env.local
set +a

EFFECTIVE="$(python3 -c 'from urllib.parse import urlparse; import os; print(urlparse(os.environ["DATABASE_URL"]).path.lstrip("/"))')"
if [ "$EFFECTIVE" != "mk_m12" ]; then
  echo "Rechazado: la URL efectiva no es mk_m12 (es ${EFFECTIVE})." >&2
  exit 1
fi

ADMIN_URL="$(python3 -c 'from urllib.parse import urlparse, urlunparse; import os; u=urlparse(os.environ["DATABASE_URL"]); print(urlunparse(u._replace(path="/postgres")))')"
psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -c "SELECT 1 FROM pg_database WHERE datname = 'mk_m12'" | grep -q 1 \
  || psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -c "CREATE DATABASE mk_m12"

CURRENT="$(psql "$DATABASE_URL" -tAc 'SELECT current_database()')"
CURRENT="$(printf '%s' "$CURRENT" | tr -d '[:space:]')"
if [ "$CURRENT" != "mk_m12" ]; then
  echo "Rechazado antes de migrar: current_database=${CURRENT}." >&2
  exit 1
fi

echo "Migrando ${CURRENT}."
npx prisma migrate deploy --schema packages/database/prisma/schema.prisma
echo "Sembrando catálogo en ${CURRENT}."
npm run seed -w @mk/database >/tmp/mk-m12-seed.log
echo "Base ${CURRENT} lista."
