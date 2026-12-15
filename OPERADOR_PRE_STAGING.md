# OPERADOR PRE-STAGING — Maximus Kratos V11.4

Guía secuencial de acciones concretas para **Vitto y Rafa**. No saltar dependencias ni ejecutar pasos de staging sin completar el paso anterior. *(Todos los valores entre `<...>` son placeholders; nunca guardar secretos en Git.)*

---

## Paso 1 — Aceptación humana local y en teléfonos físicos (`GUION_ACEPTACION_V11_4.md`)

1. Confirmar que el entorno local RC sigue activo:
   ```bash
   curl -sf http://127.0.0.1:4072/health && echo ""
   curl -sf -o /dev/null -w "WEB:%{http_code}\n" http://127.0.0.1:3072/login
   ```
2. Ejecutar primero la **Hoja de exploración libre (10 min)** y luego **H01–H16** en desktop + **iPhone Safari** y **Android Chrome** reales (usando acceso HTTPS privado autenticado según §2 de `GUION_ACEPTACION_V11_4.md`, sin abrir Postgres `5433`).
3. Firmar resultado en `GUION_ACEPTACION_V11_4.md`. Si aparece cualquier defecto **P0**, corregirlo antes del Paso 2.

---

## Paso 2 — Decisiones explícitas de Vitto y Rafa

- [ ] **Decisión comercial staging/lanzamiento:** Confirmar si staging sale en **Acceso anticipado sin cobros ni envíos externos** (`MK_BILLING_ENABLED=false`, `MK_BILLING_WEBHOOK_ENABLED=false`, `MK_NOTIFICATIONS_REAL_SEND=false`, `MK_WORKER_DISABLED=true`) o si se ejecutará primero la validación sandbox de Mercado Pago + notificaciones.
- [ ] **Decisión copy diagnóstico:** Confirmar con Rafa si se conserva «Auditoría inicial».

---

## Paso 3 — Ensayo `MIG-REAL` sobre copia histórica sanitizada (`RUNBOOK_MIGRACIONES_V11_4.md`)

1. Obtener una copia **sanitizada y aislada** de staging (sin PII, tokens ni jobs enviables) y una **segunda base vacía desechable** para probar `pg_restore`.
2. Exportar las variables parametrizadas del §2 de `RUNBOOK_MIGRACIONES_V11_4.md` y ejecutar:
   - §3 Preflight automático de identidad y aislamiento (`MODE=check`)
   - §4 `pg_dump` privado + `sha256` + `pg_restore --exit-on-error` sobre la base vacía
   - §5 Captura de invariantes *antes*
   - §6 `prisma migrate deploy` (doble ejecución) + captura de invariantes *después*
   - Smoke con build RC **sin `MK_CLOCK_DAY`** y con `MK_WORKER_DISABLED=true`.

---

## Paso 4 — Preflight de variables y build de staging (solo tras Pasos 1–3 en verde)

### Variables obligatorias en API de staging
```bash
NODE_ENV=production
MK_APP_ENV=staging
MK_LIFE_SLICE=1
MK_LIFE_PROFILE=staging
MK_LIFE_STAGING_ACK=1
MK_LIFE_ALLOWED_DB_HOST=<HOST_EXACTO_DB_STAGING>
MK_LIFE_ALLOWED_DB_PORT=<PUERTO_EXACTO_DB_STAGING>
MK_LIFE_DATABASE=<NOMBRE_EXACTO_DB_STAGING>
DATABASE_URL=<URL_POSTGRES_STAGING>
CORS_ORIGINS=https://<DOMINIO_WEB_STAGING>
WEB_URL=https://<DOMINIO_WEB_STAGING>
JWT_ACCESS_SECRET=<SECRETO_STAGING>
JWT_REFRESH_SECRET=<SECRETO_STAGING>

# Mantener cerrado hasta aprobación comercial explícita:
MK_BILLING_ENABLED=false
MK_BILLING_WEBHOOK_ENABLED=false
MK_NOTIFICATIONS_REAL_SEND=false
MK_WORKER_DISABLED=true

# PROHIBIDAS (NO DEFINIR — API abortará arranque si existen):
# MK_CLOCK_DAY, MK_WEEK_HOOK, MK_ISOLATED_TEST_CLOCK, MK_LIFE_LAB, MK_TRACE_HTTP, MK_TRACE_FILE
```

### Variables obligatorias en Web de staging (SIN `DATABASE_URL`)
```bash
NODE_ENV=production
MK_APP_ENV=staging
MK_LIFE_SLICE=1
MK_LIFE_PROFILE=staging
MK_LIFE_STAGING_ACK=1
MK_LIFE_API_ORIGIN=https://<DOMINIO_API_STAGING>
NEXT_PUBLIC_API_URL=https://<DOMINIO_API_STAGING>
NEXT_PUBLIC_SITE_URL=https://<DOMINIO_WEB_STAGING>

# PROHIBIDAS (NO DEFINIR):
# NEXT_PUBLIC_MK_ALLOW_DEMO_CLOCK, MK_LIFE_LAB, DATABASE_URL
```

### Verificación post-despliegue en staging (cuando se autorice)
```bash
curl -sf https://<DOMINIO_API_STAGING>/health
curl -sf https://<DOMINIO_API_STAGING>/api/v1/health/ready
curl -sf -o /dev/null -w "WEB_LOGIN:%{http_code}\n" https://<DOMINIO_WEB_STAGING>/login
```
