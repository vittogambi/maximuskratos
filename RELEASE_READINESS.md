# RELEASE READINESS — Maximus Kratos V11.3 (Final Acceptance & Pre-Staging)

Fecha de evaluación: 15 de diciembre de 2026
Worktree: `/Users/vittoriogambi/maximuskratos-life-progression`
Rama: `life/foundation-progression`
Tags de recuperación: `recovery/v11-1-baseline` (`b250979`), `recovery/v11-2-baseline` (`685dc47`)
Ruta canónica de *Mi recorrido*: **`/memoria`** (referencias heredadas a `/ruta` corregidas).

---

## 1. Variables de entorno requeridas (solo nombres, sin secretos)

### API (`apps/api`)
- `DATABASE_URL` — Cadena PostgreSQL del entorno objetivo.
- `JWT_ACCESS_SECRET` — Secreto de firma para access tokens JWT (obligatorio en arranque; `ConfigService.getOrThrow`).
- `JWT_REFRESH_SECRET` — Secreto de firma para refresh tokens JWT.
- `PORT` — Puerto HTTP NestJS (default `4000`; aislado local `4072`).
- `NODE_ENV` — `production` en staging/producción (desactiva Swagger `/api/v1/docs` y activa guardias de reloj).
- `CORS_ORIGINS` — Lista separada por comas de orígenes permitidos para credenciales del frontend (ej. `https://staging.maximuskratos.com`).
- `WEB_URL` / `APP_URL` — URL pública del frontend para enlaces de correo.
- `MP_WEBHOOK_SECRET` — Secreto de firma de webhooks Mercado Pago (obligatorio antes de habilitar cobros).
- `MK_LIFE_SLICE` — `1` para activar el bloque de Fundación/Semana.
- `MK_LIFE_DATABASE` — Nombre esperado de la base autorizada por el gate de vida (ver bloqueo P0 en §4).
- `MK_THROTTLE_DEFAULT_LIMIT` — Límite de rate limiting (default `100`).
- `MK_WORKER_DISABLED` — `true` para desactivar workers de notificaciones y reconciliación comercial en ensayos aislados.

### Web (`apps/web`)
- **`NEXT_PUBLIC_API_URL`** *(incorporada en tiempo de build)* — Origen del backend para el bundle cliente y rewrites. **Nunca debe apuntar a `localhost` ni `127.0.0.1` en un build publicado de staging/producción.**
- **`NEXT_PUBLIC_SITE_URL`** *(incorporada en tiempo de build)* — URL canónica del sitio.
- **`MK_LIFE_SLICE`**, **`MK_LIFE_DATABASE`**, **`DATABASE_URL`** *(leídas en tiempo de ejecución por `apps/web/lib/life-slice-gate.ts`)* — Sin estas variables alineadas, `/fundacion` y `/semana` responden `404` por diseño del gate de aislamiento.

### Variables de prueba PROHIBIDAS en staging y producción (con guardia de arranque verificada)
- **`MK_CLOCK_DAY`** — Fija fecha civil en `JourneyClock`. En V11.3, `apps/api/src/main.ts` **rechaza arrancar (fail-fast)** y `JourneyClock` ignora la variable si detecta `RAILWAY_ENVIRONMENT`, `RAILWAY_PROJECT_ID` o `NODE_ENV=production` sin `MK_ISOLATED_TEST_CLOCK=1`.
- **`MK_WEEK_HOOK`** — Hook de carrera para pruebas; protegido por el mismo fail-fast de arranque.
- **`NEXT_PUBLIC_MK_ALLOW_DEMO_CLOCK`** — Debe permanecer ausente o `false` al compilar el bundle Web de release.
- **`MK_TRACE_HTTP` / `MK_TRACE_FILE`** — Mantener desactivadas en staging/producción.

---

## 2. Endpoints de salud canónicos (verificados en vivo)

`apps/api/src/main.ts` aplica el prefijo global `api/v1` excluyendo únicamente `health`:
- **`GET /health`** → `200 OK` (`status`, `service`, `release`, `catalog`, `methods`)
- **`GET /api/v1/health/live`** → `200 OK` (`status`, `timestamp`)
- **`GET /api/v1/health/ready`** → `200 OK` (`status: "ready"`, `db: "ok"`, estado de `worker` y conteos de colas)

---

## 3. Estado real de builds y verificación técnica V11.3

| Verificación | Comando | Resultado | Notas |
|---|---|---|---|
| Build API | `npm run build -w @mk/api` | **PASS** | `nest build` limpio (0 errores). |
| Política de fechas (unit) | `npx --workspace=@mk/api vitest run test/execution-date-policy.test.ts` | **PASS** | 5/5 tests en verde. |
| Typecheck Web | `npx --workspace=@mk/web tsc --noEmit` | **PASS** | 0 errores en código productivo (excluidos prototipos archivados `prototipos/vida/phase-*`). |
| Build Web real (`next build`) | `NEXT_PUBLIC_API_URL=http://127.0.0.1:4072 npm run build -w @mk/web` | **PASS** | Next.js 15.5.18 compilado en 6.9 s, lint/typecheck limpios, 70/70 rutas estáticas generadas; servido con `next start` en `3072`. |
| Guardia fail-fast `MK_CLOCK_DAY` | `NODE_ENV=production MK_CLOCK_DAY=2026-12-07 node apps/api/dist/main.js` | **PASS** | Rechazó el arranque con `Error: Refusing to boot release API with test-only env vars set: MK_CLOCK_DAY`. |
| Ensayo reloj real (`America/Santiago`) | API temporal en `:4079` sin `MK_CLOCK_DAY` (`2026-12-15`) | **PASS** | Ayer (`2026-12-14`) → `201`, Hoy (`2026-12-15`) → `201`, Mañana (`2026-12-16`) → `409`. |
| Suite RC-DELTA Chromium | `npx playwright test e2e/v11-3-rc-delta.spec.ts --project=chromium` | **PASS (5/5)** | A1–A5 y R01–R05 verificados contra `next start` + `dist/main.js` + Postgres aislado. |
| Smoke WebKit RC07 (re-ejecutado en V11.3) | `npx playwright test e2e/v11-2-webkit-smoke.spec.ts --project=webkit` | **PASS (1/1)** | 9.7 s sobre build productivo (`390px` + `320px` + `reducedMotion: reduce`). **No equivale a iPhone Safari ni Android Chrome físicos.** |

---

## 4. Hallazgo crítico P0 de pre-staging: `life-slice-gate.ts`

Durante la verificación de `next start` en V11.3 se comprobó directamente en `apps/web/lib/life-slice-gate.ts` (y su contraparte de API) que `lifeSliceEnabled()` restringe explícitamente el acceso al módulo de vida a:
- `host ∈ {'127.0.0.1', 'localhost'}`
- `port === '5433'`
- `database ∈ {'mk_life_phase1', 'mk_life_phase2c', 'mk_life_phase3'}`

**Impacto real:** Este gate de seguridad evita activar el módulo accidentalmente fuera del entorno aislado local, pero **impedirá que `/fundacion` y `/semana` respondan 200 en staging** mientras no se apruebe e implemente el contrato de habilitación para staging/producción. **No se relajó en silencio por respeto a la política de no alterar controles de entorno sin autorización.**

---

## 5. Estado de migraciones y riesgos legacy

- **Ubicación canónica del esquema:** `packages/database/prisma/schema.prisma`
- **Migraciones verificadas en DB aislada (`mk_life_phase3`):** **54 migraciones aplicadas**, `0 unfinished`, `0 rolled_back`, `prisma migrate status` → `Database schema is up to date!`.
- **Ensayo sobre copia real sanitizada de staging (`MIG-REAL`):** **BLOCKED** (no existe copia sanitizada autorizada de staging en este entorno local). Ver procedimiento parametrizado completo en `RUNBOOK_MIGRACIONES_V11_3.md`.
- **Riesgos legacy a validar en copia de staging:** planes legacy con `stage = NULL` (compatibilidad vía `fromLegacy`), planes previos sin `origin` capturado, sesiones IKIGAI anónimas anteriores a V9.2 y completitud de `outcomeContract`.

---

## 6. Diferencias entre entorno aislado local y staging

| Dimensión | Entorno aislado local (`3072` / `4072` / `5433`) | Staging / Pre-producción |
|---|---|---|
| Base de datos | PostgreSQL aislado `127.0.0.1:5433/mk_life_phase3` | PostgreSQL gestionado de staging (no inspeccionado en esta fase) |
| Build Web | `next start` compilado con `NEXT_PUBLIC_API_URL=http://127.0.0.1:4072` | Debe recompilarse con `NEXT_PUBLIC_API_URL` público de staging |
| Reloj civil | `MK_CLOCK_DAY=2026-12-07` en RC determinista (y reloj real verificado en `:4079`) | Reloj real del servidor en zona `America/Santiago`; `MK_CLOCK_DAY` prohibido (fail-fast) |
| Gate `MK_LIFE_SLICE` | Activo en `127.0.0.1:5433/mk_life_phase3` | Requiere decisión y actualización autorizada de `life-slice-gate` antes de desplegar |
| Pagos / Notificaciones | Deshabilitados / sin envíos reales | Requieren corrida sandbox autorizada antes de habilitarse (ver `GUION_ACEPTACION_V11_3.md`) |

---

## 7. Bloqueos reales antes de staging y producción

1. **[P0 — Pre-staging]** **Aceptación humana de Vitto y Rafa** (`GUION_ACEPTACION_V11_3.md`), incluyendo prueba física en iPhone Safari y Android Chrome.
2. **[P0 — Pre-staging]** **Actualización autorizada del gate `life-slice-gate`** para permitir el host/DB de staging de forma controlada sin abrir `MK_LIFE_LAB`.
3. **[P0 — Pre-staging]** **Ensayo `MIG-REAL`** ejecutando `RUNBOOK_MIGRACIONES_V11_3.md` sobre una copia sanitizada y autorizada de staging con verificación de backup y restore.
4. **[P1 — Pre-lanzamiento comercial]** **Validación sandbox de Mercado Pago y notificaciones** si ambos servicios estarán activos al lanzamiento (si quedarán apagados tras gating de acceso anticipado, documentar aprobación formal).
