# RUNBOOK DE MIGRACIONES — Maximus Kratos V11.4 (Hardened)

**Estado `MIG-REAL` (ensayo sobre copia histórica sanitizada de staging):** **BLOCKED** (no existe copia sanitizada ni autorización de acceso a staging en este entorno).
**Estado local verificado (`mk_life_phase3`):** 54 migraciones aplicadas, `0 unfinished`, `0 rolled_back`, `prisma migrate status` → `Database schema is up to date!`. *(Base sintética local NO sustituye `MIG-REAL`.)*

---

## 1. Reglas inviolables

1. **PROHIBIDO:** `prisma migrate reset`, `prisma db push`, `prisma migrate resolve` para ocultar fallos, editar migraciones ya aplicadas o ejecutar comandos de escritura contra staging vivo o producción.
2. Separar estrictamente **`MODE=check`** (solo lectura y validación de guardias) de **`MODE=apply`** (requiere confirmación manual explícita del operador).
3. Nunca pasar credenciales en argumentos CLI visibles ni imprimir URLs con contraseña en logs; usar variables de entorno y directorio privado `chmod 700`.

---

## 2. Variables parametrizadas (solo en terminal privada del operador)

```bash
export TARGET_DB_URL="<URL_COPIA_SANITIZADA_AISLADA>"
export RESTORE_VERIFY_DB_URL="<URL_BASE_VACIA_DESECHABLE_DISTINTA>"

# Identidades esperadas (OBLIGATORIAS; sin wildcards)
export ALLOWED_TARGET_HOST="<HOST_EXACTO_COPIA>"
export ALLOWED_TARGET_PORT="<PUERTO_EXACTO_COPIA>"
export ALLOWED_TARGET_DB="<NOMBRE_EXACTO_COPIA>"

export ALLOWED_RESTORE_HOST="<HOST_EXACTO_RESTORE>"
export ALLOWED_RESTORE_PORT="<PUERTO_EXACTO_RESTORE>"
export ALLOWED_RESTORE_DB="<NOMBRE_EXACTO_RESTORE>"

# Lista negra explícita de bases vivas que JAMÁS pueden coincidir
export FORBIDDEN_DB_NAMES="maximuskratos,mk_production,mk_staging_live"
```

---

## 3. Preflight automático de identidad y aislamiento (`MODE=check` — 0 escrituras)

Ejecutar este bloque completo. **Aborta automáticamente (`set -euo pipefail`)** si cualquier host, puerto, nombre o aislamiento falla:

```bash
set -euo pipefail

node - <<'NODE'
function checkUrl(envName, expHost, expPort, expDb) {
  const raw = process.env[envName];
  if (!raw) throw new Error(`Missing ${envName}`);
  const u = new URL(raw);
  const host = u.hostname.toLowerCase();
  const port = u.port || '5432';
  const db = decodeURIComponent(u.pathname.replace(/^\//, '')).split('/')[0];
  const forbidden = (process.env.FORBIDDEN_DB_NAMES || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (forbidden.includes(db)) throw new Error(`ABORT: ${envName} points to forbidden DB name`);
  if (host !== expHost.toLowerCase()) throw new Error(`ABORT: ${envName} host mismatch (expected ${expHost}, got ${host})`);
  if (port !== expPort) throw new Error(`ABORT: ${envName} port mismatch (expected ${expPort}, got ${port})`);
  if (db !== expDb) throw new Error(`ABORT: ${envName} db mismatch (expected ${expDb}, got ${db})`);
  return { host, port, db };
}

const t = checkUrl('TARGET_DB_URL', process.env.ALLOWED_TARGET_HOST, process.env.ALLOWED_TARGET_PORT, process.env.ALLOWED_TARGET_DB);
const r = checkUrl('RESTORE_VERIFY_DB_URL', process.env.ALLOWED_RESTORE_HOST, process.env.ALLOWED_RESTORE_PORT, process.env.ALLOWED_RESTORE_DB);
if (t.host === r.host && t.port === r.port && t.db === r.db) {
  throw new Error('ABORT: TARGET_DB_URL and RESTORE_VERIFY_DB_URL must point to distinct databases');
}
console.log(`PREFLIGHT_URL_OK target=${t.host}:${t.port}/${t.db} restore=${r.host}:${r.port}/${r.db}`);
NODE

# Verificar identidad real en PostgreSQL para AMBAS bases
TARGET_ACTUAL_DB=$(psql "$TARGET_DB_URL" -v ON_ERROR_STOP=1 -tAc "SELECT current_database();")
test "$TARGET_ACTUAL_DB" = "$ALLOWED_TARGET_DB" || { echo "ABORT: TARGET actual DB mismatch"; exit 1; }

RESTORE_ACTUAL_DB=$(psql "$RESTORE_VERIFY_DB_URL" -v ON_ERROR_STOP=1 -tAc "SELECT current_database();")
test "$RESTORE_ACTUAL_DB" = "$ALLOWED_RESTORE_DB" || { echo "ABORT: RESTORE actual DB mismatch"; exit 1; }

# Verificar que RESTORE_VERIFY_DB_URL esté COMPLETAMENTE VACÍA (0 tablas en schema public)
RESTORE_TABLES=$(psql "$RESTORE_VERIFY_DB_URL" -v ON_ERROR_STOP=1 -tAc \
  "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';")
test "$RESTORE_TABLES" = "0" || { echo "ABORT: RESTORE_VERIFY_DB_URL is NOT empty ($RESTORE_TABLES tables)"; exit 1; }

echo "PREFLIGHT_DB_ISOLATION_OK (workers must be OFF: MK_WORKER_DISABLED=true)"
```

---

## 4. Backup privado, checksum, manifest y verificación real de restore

```bash
set -euo pipefail
WORK_DIR=$(mktemp -d -t mk-mig-v114-XXXXXX)
chmod 700 "$WORK_DIR"
BACKUP_FILE="$WORK_DIR/baseline.dump"

pg_dump --format=custom --no-owner --no-privileges "$TARGET_DB_URL" -f "$BACKUP_FILE"
chmod 600 "$BACKUP_FILE"
shasum -a 256 "$BACKUP_FILE" > "$WORK_DIR/baseline.sha256"

{
  echo "timestamp=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "git_head=$(git rev-parse HEAD)"
  echo "prisma_version=$(npx prisma --version | head -n 2 | tr '\n' ' ')"
  echo "pg_version=$(psql "$TARGET_DB_URL" -tAc 'SHOW server_version;')"
} > "$WORK_DIR/manifest.txt"

# Restaurar en la base VACÍA verificada con --exit-on-error (sin --clean destructivo)
pg_restore --exit-on-error --no-owner --no-privileges -d "$RESTORE_VERIFY_DB_URL" "$BACKUP_FILE"
echo "RESTORE_VERIFY_OK dir=$WORK_DIR"
```

---

## 5. Captura de invariantes ANTES y DESPUÉS (segura ante tablas aún inexistentes, sin PII)

Ejecutar esta función agregada **antes** (`baseline_before.txt`) y **después** (`baseline_after.txt`) de `prisma migrate deploy`:

```bash
psql "$TARGET_DB_URL" -v ON_ERROR_STOP=1 <<'SQL'
DO $$
DECLARE
  tbl text;
  cnt bigint;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    '_prisma_migrations', 'users', 'personal_plans', 'action_records',
    'diagnostic_sessions', 'ikigai_sessions', 'life_activities', 'life_occurrences',
    'daily_reflections', 'notification_items', 'billing_webhook_events'
  ] LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('SELECT COUNT(*) FROM public.%I', tbl) INTO cnt;
      RAISE NOTICE 'TABLE % = %', tbl, cnt;
    ELSE
      RAISE NOTICE 'TABLE % = NOT_YET_PRESENT', tbl;
    END IF;
  END LOOP;
END $$;
SQL
```

---

## 6. Aplicación segura (`MODE=apply` — solo tras confirmación explícita del operador)

```bash
# Confirmación explícita
read -r -p "Escriba EXACTAMENTE 'APPLY-$ALLOWED_TARGET_DB' para migrar la copia sanitizada: " CONFIRM
test "$CONFIRM" = "APPLY-$ALLOWED_TARGET_DB" || { echo "ABORTED"; exit 1; }

DATABASE_URL="$TARGET_DB_URL" npx prisma migrate status --schema=packages/database/prisma/schema.prisma || true
DATABASE_URL="$TARGET_DB_URL" npx prisma migrate deploy --schema=packages/database/prisma/schema.prisma
# Segunda ejecución: debe reportar 0 migraciones pendientes
DATABASE_URL="$TARGET_DB_URL" npx prisma migrate deploy --schema=packages/database/prisma/schema.prisma
DATABASE_URL="$TARGET_DB_URL" npx prisma migrate status --schema=packages/database/prisma/schema.prisma
```

Posteriormente verificar:
1. `_prisma_migrations`: `unfinished = 0`, `rolled_back = 0`.
2. Conteos de tablas históricas (`users`, `personal_plans`, `action_records`, `diagnostic_sessions`, `ikigai_sessions`) **no disminuyen** tras migrar.
3. Planes legacy con `stage IS NULL` y sesiones IKIGAI anónimas (`user_id IS NULL`) se leen sin errores `500` levantando el build RC **sin `MK_CLOCK_DAY`** y con `MK_WORKER_DISABLED=true` sobre cuentas sintéticas.

---

## 7. Recuperación (Rollback pre-tráfico vs post-tráfico)

- **Antes de abrir tráfico (ventana cerrada):** detener servicios, restaurar `$BACKUP_FILE` verificado en §4 sobre la base objetivo, y revertir el código a la **release previa realmente desplegada en staging** (compatible con ese esquema — no asumir por defecto una etiqueta local distinta).
- **Después de abrir tráfico (con escrituras reales de usuarios):** **NO restaurar el dump baseline ni ejecutar `rollback.sql` destructivos**, ya que destruiría escrituras legítimas posteriores. Procedimiento obligatorio: (1) congelar escrituras / mitigar por feature flag si hay riesgo, (2) evaluar rollback solo de código si el esquema aditivo sigue siendo compatible con la release anterior de staging, o (3) ejecutar **forward-fix** aditivo o **PITR con reconciliación aprobada** por Vitto y Rafa.
