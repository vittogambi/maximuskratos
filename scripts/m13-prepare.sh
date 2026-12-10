#!/bin/sh
# Prepara la base descartable mk_m13 y nada más.
# No imprime la URL. Aborta si el nombre efectivo no es mk_m13.
set -eu
ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
mkdir -p tmp/mk-master/M13
python3 - << 'PY'
from pathlib import Path
from urllib.parse import urlparse, urlunparse

env_path = Path("apps/api/.env")
lines = env_path.read_text().splitlines()
url = None
cors_existing = None
for line in lines:
    if line.startswith("DATABASE_URL="):
        url = line.split("=", 1)[1].strip().strip('"').strip("'")
    elif line.startswith("CORS_ORIGINS="):
        cors_existing = line.split("=", 1)[1].strip().strip('"').strip("'")
if not url:
    raise SystemExit("DATABASE_URL ausente en apps/api/.env")
parsed = urlparse(url)
name = parsed.path.lstrip("/")
if not name or "/" in name:
    raise SystemExit("No pude leer el nombre de la base de origen.")
target = urlunparse(parsed._replace(path="/mk_m13"))
extra_origins = ["http://localhost:3047", "http://127.0.0.1:3047"]
base_origins = [o.strip() for o in (cors_existing or "http://localhost:3000,http://127.0.0.1:3000").split(",") if o.strip()]
for o in extra_origins:
    if o not in base_origins:
        base_origins.append(o)
out = []
for line in lines:
    if line.startswith("DATABASE_URL="):
        out.append(f"DATABASE_URL={target}")
    elif line.startswith("PORT=") or line.startswith("CORS_ORIGINS=") or line.startswith("PUBLIC_WEB_URL="):
        continue
    else:
        out.append(line)
out.append("PORT=4047")
out.append(f"CORS_ORIGINS={','.join(base_origins)}")
out.append("PUBLIC_WEB_URL=http://127.0.0.1:3047")
out.append("MK_PRISMA_POOL_SIZE=2")
Path("tmp/mk-master/M13/env.local").write_text("\n".join(out) + "\n")
print(f"origen={name} destino=mk_m13")
PY

set -a
# shellcheck disable=SC1091
. tmp/mk-master/M13/env.local
set +a

EFFECTIVE="$(python3 -c 'from urllib.parse import urlparse; import os; print(urlparse(os.environ["DATABASE_URL"]).path.lstrip("/"))')"
if [ "$EFFECTIVE" != "mk_m13" ]; then
  echo "Rechazado: la URL efectiva no es mk_m13 (es ${EFFECTIVE})." >&2
  exit 1
fi

ADMIN_URL="$(python3 -c 'from urllib.parse import urlparse, urlunparse; import os; u=urlparse(os.environ["DATABASE_URL"]); print(urlunparse(u._replace(path="/postgres")))')"
psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -c "SELECT 1 FROM pg_database WHERE datname = 'mk_m13'" | grep -q 1 \
  || psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -c "CREATE DATABASE mk_m13"

CURRENT="$(psql "$DATABASE_URL" -tAc 'SELECT current_database()')"
CURRENT="$(printf '%s' "$CURRENT" | tr -d '[:space:]')"
if [ "$CURRENT" != "mk_m13" ]; then
  echo "Rechazado antes de migrar: current_database=${CURRENT}." >&2
  exit 1
fi

echo "Migrando ${CURRENT}."
npx prisma migrate deploy --schema packages/database/prisma/schema.prisma
echo "Sembrando catálogo en ${CURRENT}."
npm run seed -w @mk/database >/tmp/mk-m13-seed.log
echo "Base ${CURRENT} lista."
