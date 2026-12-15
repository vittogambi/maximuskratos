# RELEASE READINESS — Maximus Kratos V11.4 (Release Integration Gate)

Fecha: 15 de diciembre de 2026 · Worktree: `/Users/vittoriogambi/maximuskratos-life-progression` · Rama: `life/foundation-progression`
Tags de recuperación: `recovery/v11-1-baseline` (`b250979`), `recovery/v11-2-baseline` (`685dc47`), `recovery/v11-3-baseline` (`07d3464`)

---

## 1. Contrato de Release Gate (`RELEASE_GATE_CONTRACT.md`)

Resuelto a nivel de código y verificado localmente en V11.4:
- **API (`apps/api/src/journey/life/life-slice-gate.ts`)**: política fail-closed con perfiles `isolated` (local), `staging` (autorización explícita + coincidencia exacta de host/puerto/DB sin wildcards + `MK_LIFE_LAB` prohibido) y `production` (cerrado por defecto).
- **Web (`apps/web/lib/life-slice-gate.ts`)**: en `staging` **no requiere `DATABASE_URL` ni credenciales PostgreSQL**; valida variables server-only y coincidencia exacta de origen HTTPS (`MK_LIFE_API_ORIGIN === origin(NEXT_PUBLIC_API_URL)`).
- **Reloj y variables prohibidas (`journey-clock.ts` + `main.ts`)**: en cualquier entorno de release (`RAILWAY_ENVIRONMENT`, `RAILWAY_PROJECT_ID`, `MK_APP_ENV ∈ {staging, production}`, `MK_LIFE_PROFILE ∈ {staging, production}` o `NODE_ENV=production`), `MK_CLOCK_DAY`, `MK_WEEK_HOOK`, `MK_ISOLATED_TEST_CLOCK`, `MK_LIFE_LAB=1`, `MK_TRACE_HTTP=1` y `MK_TRACE_FILE` provocan **aborto inmediato en arranque (fail-fast)** sin ningún override posible.

---

## 2. Matriz comercial real (verificada en código, para decisión de Vitto y Rafa)

**Propuesta operativa para aceptación privada:** Acceso anticipado (`EARLY_ACCESS`) **sin cobros ni envíos externos**. *(Decisión final corresponde a Vitto y Rafa; no modificados precios ni entitlements.)*

| Capacidad | Flag(s) reales verificados en código | Estado por defecto | Nota operativa |
|---|---|---|---|
| **Membresía informativa (`/cuenta`, `/cuenta/membresia`)** | `isEarlyAccessMode()` (`product-phase.ts`) | Activa en modo `EARLY_ACCESS` | Muestra estado honesto sin cobros. |
| **Checkout / Cobros reales Mercado Pago** | `MK_BILLING_ENABLED`, `MK_COMMERCIAL_DECISION_APPROVED`, `MK_BILLING_REAL_ENABLED` (`billing-flags.ts`) | **Bloqueado (`false`)** | `REAL_PROVIDER_STATUS = 'NOT_IMPLEMENTED'`; activar `MK_BILLING_REAL_ENABLED=true` falla cerrado (`billingEnabled: false`). |
| **Checkout Sandbox** | `MK_BILLING_SANDBOX_ENABLED=true` **Y** `MK_BILLING_SANDBOX_ACK=true` (`billing-flags.ts`) | **Bloqueado (`false`)** | Prohibido automáticamente en `production`. |
| **Webhooks Mercado Pago** | `MK_BILLING_WEBHOOK_ENABLED=true` **Y** `MP_WEBHOOK_SECRET` no vacío (`billing-flags.ts`) | **Bloqueado (`false`)** | Apagar workers **no** apaga webhooks; controlar explícitamente con `MK_BILLING_WEBHOOK_ENABLED=false` y sin `MP_WEBHOOK_SECRET`. |
| **Workers de reconciliación y despacho** | `MK_WORKER_DISABLED=true` (`billing-reconcile.worker.ts`, `notifications.worker.ts`) | Activos si no se fija `true` | Fijar `MK_WORKER_DISABLED=true` durante aceptación privada y ensayos de migración. |
| **Envío externo real Push / Email** | `MK_NOTIFICATIONS_REAL_SEND=true` (`notifications.providers.ts`) | **Bloqueado (`false`)** | Por defecto solo proveedores sandbox simulados; nunca envía correos/push reales. |

---

## 3. Endpoints de salud y verificaciones ejecutadas en V11.4

- **Salud canónica:** `GET /health`, `GET /api/v1/health/live`, `GET /api/v1/health/ready` (todos `200 OK` verificados).
- **Ruta canónica Mi recorrido:** `/memoria`.
- **Builds y pruebas V11.4:**
  - `npm run build -w @mk/api` → **PASS** (0 errores)
  - `npx --workspace=@mk/api vitest run test/release-gate-and-clock.test.ts test/execution-date-policy.test.ts` → **PASS (14/14)** (incl. fronteras de medianoche y cambios de offset DST `America/Santiago`)
  - `npx --workspace=@mk/web vitest run test/life-slice-gate.test.ts test/plans-cache-isolation.test.ts` → **PASS (5/5)**
  - `npx --workspace=@mk/web tsc --noEmit` (excl. `prototipos/vida/phase-*`) → **PASS** (0 errores)
  - `NEXT_PUBLIC_API_URL=http://127.0.0.1:4072 npm run build -w @mk/web` → **PASS** (70/70 rutas)
  - Pruebas vivas negativas de gate: `RAILWAY_ENVIRONMENT=staging MK_ISOLATED_TEST_CLOCK=1 MK_CLOCK_DAY=2026-12-07` → **fail-fast boot abort**; `MK_LIFE_PROFILE=production` → `/api/v1/life/snapshot` **HTTP 404**
  - `e2e/v11-4-release-gate-deltas.spec.ts` (B1, B2, B3) → **PASS (3/3)**

---

## 4. Migraciones y bloqueos reales restantes

- **DB aislada local (`mk_life_phase3`):** 54 migraciones aplicadas, `0 unfinished`, `0 rolled_back`.
- **Bloqueos reales antes de staging:**
  1. **`HUMAN_ACCEPTANCE` (`NOT RUN`)**: ejecución de `GUION_ACEPTACION_V11_4.md` por Vitto y Rafa (incluyendo iPhone Safari y Android Chrome reales).
  2. **`MIG_REAL` (`BLOCKED`)**: ejecución de `RUNBOOK_MIGRACIONES_V11_4.md` sobre una copia histórica sanitizada y autorizada de staging.
  3. **Variables reales de staging (operador)**: definir destino exacto aprobado (`MK_LIFE_ALLOWED_DB_HOST`, `MK_LIFE_ALLOWED_DB_PORT`, `MK_LIFE_DATABASE`, `MK_LIFE_API_ORIGIN`, `NEXT_PUBLIC_API_URL`, `CORS_ORIGINS`) y confirmar política comercial.
