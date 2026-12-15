# RUNBOOK DE MIGRACIONES — Maximus Kratos V11.3

**Estado del ensayo sobre copia real de staging (`MIG-REAL`):** **BLOCKED** (no existe copia sanitizada ni autorización de acceso a staging en este entorno local).
**Estado verificado localmente en DB aislada (`mk_life_phase3`):** 54 migraciones aplicadas, `0 unfinished`, `0 rolled_back`, `prisma migrate status` → `Database schema is up to date!`. *(Nota: una DB sintética local NO sustituye una copia histórica de staging.)*

---

## 1. Reglas inviolables antes de ejecutar cualquier comando

1. **NUNCA** ejecutar `prisma migrate reset` ni `prisma db push` contra staging, producción ni una copia con datos históricos.
2. **NUNCA** editar archivos de migración ya aplicados ni usar `prisma migrate resolve` para ocultar un fallo real.
3. **NUNCA** ejecutar este ensayo contra la URL viva de staging o producción; usar **exclusivamente** una copia sanitizada y aislada.
4. La copia sanitizada debe carecer de PII real, tokens de sesión, credenciales comerciales vivas, correos/teléfonos reales y jobs en cola enviables; workers apagados (`MK_WORKER_DISABLED=true`) y egreso externo bloqueado.

---

## 2. Guardias de identidad de base de datos (obligatorias antes de tocar nada)

Definir las variables de destino del ensayo únicamente en la terminal del operador:

```bash
export TARGET_DB_URL="<URL_COPIA_SANITIZADA_AISLADA>"
export RESTORE_VERIFY_DB_URL="<URL_SEGUNDA_DB_VACIA_PARA_PRUEBA_RESTORE>"
export ALLOWED_HOST="<HOST_EXACTO_DE_LA_COPIA>"
export ALLOWED_DB="<NOMBRE_EXACTO_DE_LA_COPIA>"
```

Verificar identidad exacta (abortar si no coincide 100%):

```bash
psql "$TARGET_DB_URL" -v ON_ERROR_STOP=1 -c \
  "SELECT current_database() AS db, inet_server_addr() AS host, current_user AS role, version();"
```

Confirmar que `db` coincide exactamente con `$ALLOWED_DB` y que **no** corresponde a staging vivo ni producción.

---

## 3. Backup baseline y verificación real de restauración

1. Generar snapshot completo en formato custom comprimido antes de aplicar migraciones:

```bash
BACKUP_FILE="/tmp/mk-staging-copy-baseline-$(date +%Y%m%d-%H%M%S).dump"
pg_dump --format=custom --no-owner --no-privileges "$TARGET_DB_URL" -f "$BACKUP_FILE"
ls -lh "$BACKUP_FILE"
```

2. **Probar restauración real** sobre `$RESTORE_VERIFY_DB_URL` (base vacía distinta) antes de migrar `$TARGET_DB_URL`:

```bash
pg_restore --clean --if-exists --no-owner --no-privileges -d "$RESTORE_VERIFY_DB_URL" "$BACKUP_FILE"
psql "$RESTORE_VERIFY_DB_URL" -c "SELECT COUNT(*) AS migrations FROM _prisma_migrations;"
```

Si `pg_restore` falla o arroja errores críticos, **ABORTAR** y no continuar con la migración.

---

## 4. Inspección inicial y ejecución segura de migraciones

1. Inspeccionar el estado inicial sin escribir:

```bash
DATABASE_URL="$TARGET_DB_URL" npx prisma migrate status \
  --schema=packages/database/prisma/schema.prisma
```

2. Aplicar migraciones pendientes con la versión pinneada del repositorio:

```bash
DATABASE_URL="$TARGET_DB_URL" npx prisma migrate deploy \
  --schema=packages/database/prisma/schema.prisma
```

3. Re-ejecutar `prisma migrate status` y `prisma migrate deploy` para confirmar que no quedan migraciones pendientes y que el estado queda limpio:

```bash
DATABASE_URL="$TARGET_DB_URL" npx prisma migrate status \
  --schema=packages/database/prisma/schema.prisma
```

---

## 5. Verificaciones de invariantes y compatibilidad legacy (sin volcar PII)

Ejecutar únicamente consultas agregadas:

```bash
psql "$TARGET_DB_URL" -v ON_ERROR_STOP=1 <<'SQL'
-- 1. Integridad de tabla de migraciones
SELECT COUNT(*) AS total_migrations,
       SUM(CASE WHEN finished_at IS NULL THEN 1 ELSE 0 END) AS unfinished,
       SUM(CASE WHEN rolled_back_at IS NOT NULL THEN 1 ELSE 0 END) AS rolled_back
FROM _prisma_migrations;

-- 2. Planes legacy con stage nulo o sin procedencia capturada
SELECT COUNT(*) AS total_plans,
       SUM(CASE WHEN stage IS NULL THEN 1 ELSE 0 END) AS legacy_null_stage,
       SUM(CASE WHEN origin_kind IS NULL THEN 1 ELSE 0 END) AS plans_without_origin
FROM personal_plans;

-- 3. Registros de ejecución y snapshots de rutina preservados
SELECT COUNT(*) AS action_records_count FROM action_records;
SELECT COUNT(*) AS life_occurrences_count FROM life_occurrences;
SELECT COUNT(*) AS ikigai_sessions_count,
       SUM(CASE WHEN user_id IS NULL THEN 1 ELSE 0 END) AS anonymous_ikigai_sessions
FROM ikigai_sessions;
SQL
```

4. Levantar un smoke del build RC de API + Web apuntando a `$TARGET_DB_URL` **sin `MK_CLOCK_DAY`** y con `MK_WORKER_DISABLED=true`, usando **cuentas sintéticas**, para verificar:
   - `GET /health` y `GET /api/v1/health/ready` → `200 OK`
   - Lectura de planes legacy, calendario, diagnóstico, revisión semanal y `/memoria` sin errores `500`.

---

## 6. Estrategia de Rollback (separando antes y después de abrir tráfico)

### Escenario A — Fallo durante la ventana de despliegue (ANTES de abrir tráfico)
- **Responsable:** Operador de release (Vitto / responsable de infraestructura).
- **Punto de no retorno:** Apertura del balanceador / tráfico de usuarios hacia la nueva versión.
- **Acción:**
  1. Mantener tráfico cerrado / servicios detenidos.
  2. Restaurar el snapshot `$BACKUP_FILE` verificado en §3 sobre la DB objetivo.
  3. Revertir despliegue de código al commit/tag anterior compatible (`recovery/v11-2-baseline` o release previa en staging).
  4. Verificar `GET /health`, `GET /api/v1/health/ready` y conteos baseline antes de reabrir tráfico.

### Escenario B — Defecto detectado DESPUÉS de abrir tráfico y recibir nuevas escrituras de usuarios
- **Regla crítica:** **NO restaurar ciegamente el dump baseline** ni ejecutar scripts `rollback.sql` destructivos automáticamente, porque eso **destruye permanentemente todas las escrituras legítimas de usuarios realizadas tras la apertura**.
- **Acción:**
  1. Congelar nuevas escrituras si hay riesgo de corrupción de datos (modo mantenimiento o mitigación por feature flag).
  2. Evaluar si el build anterior de código es **compatible con el esquema aditivo ya migrado** (la mayoría de las migraciones recientes de V11.x son aditivas); si lo es, hacer rollback solo de código sin perder datos.
  3. Si el problema es de datos o lógica de escritura, aplicar **forward-fix** (migración correctiva aditiva + parche de código) o evaluar **PITR (Point-in-Time Recovery)** con reconciliación operativa explícitamente aprobada por Vitto y Rafa.

### Criterios de aborto inmediato
- `prisma migrate deploy` termina con código distinto de `0` o deja una fila con `finished_at IS NULL`.
- Pérdida de conteo en `personal_plans`, `action_records`, `diagnostic_sessions` o `ikigai_sessions`.
- Errores `500` al abrir `/panel`, `/semana`, `/planes`, `/diagnostico` o `/memoria` con cuentas sintéticas.
