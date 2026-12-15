# RELEASE READINESS — Maximus Kratos V11.2 (Release Candidate Local)

Fecha de evaluación: 15 de diciembre de 2026
Worktree: `/Users/vittoriogambi/maximuskratos-life-progression`
Rama: `life/foundation-progression`
Tag de recuperación previo: `recovery/v11-1-baseline` (`b250979`)
Estado: **RC LOCAL LISTO PARA ACEPTACIÓN HUMANA (NO LISTO PARA PRODUCCIÓN SIN VALIDACIÓN HUMANA Y PRUEBA DE MIGRACIÓN EN COPIA DE STAGING)**

---

## 1. Variables de entorno requeridas (solo nombres, sin secretos)

### API (`apps/api`)
- `DATABASE_URL` — Cadena de conexión PostgreSQL del entorno objetivo (nunca usar la base aislada local `mk_life_phase3` en staging/producción).
- `PORT` — Puerto HTTP de NestJS (default `4000`; aislado local `4072`).
- `NODE_ENV` — `production` en staging/producción (habilita protecciones de entorno productivo, cookies seguras y desactiva rutas/hooks no productivos).
- `CORS_ORIGINS` / `CORS_ORIGIN` — Orígenes explícitos permitidos para credenciales del frontend.
- `WEB_URL` / `APP_URL` — URL pública del frontend para enlaces en correos y redirecciones.
- `JWT_SECRET` / claves de autenticación y refresh según configuración de `AuthModule`.
- `MP_WEBHOOK_SECRET` — Verificación de firma de webhooks comerciales de Mercado Pago (obligatoria antes de habilitar cobros reales).
- `MK_LIFE_SLICE` — Flag del módulo de vida (`1` en entornos con Fundación/Semana activas).
- `MK_LIFE_DATABASE` — Identificador esperado del esquema/base de vida en arranque validado.
- `MK_THROTTLE_DEFAULT_LIMIT` — Límite por defecto de rate limiting (default `100`).
- `MK_WORKER_DISABLED` — Control de workers de notificaciones y reconciliación comercial (`true` en entorno aislado sin envíos reales).

### Web (`apps/web`)
- `NEXT_PUBLIC_API_URL` — Origen del backend consumido por el cliente y rewrites de Next.js.
- `NEXT_PUBLIC_SITE_URL` — URL canónica del sitio.

### Variables de prueba PROHIBIDAS en staging y producción
- **`MK_CLOCK_DAY`** — **ELIMINAR / NO DEFINIR en staging ni producción.** En el entorno aislado local se usa `MK_CLOCK_DAY=2026-12-07` para fijar fechas deterministas en pruebas automatizadas. Si permanece definida en release, congelará el calendario civil y la política de ejecución futura/pasada.
- **`MK_WEEK_HOOK`** — **PROHIBIDA en staging/producción** (hook interno para provocar condiciones de carrera en pruebas).
- **`MK_TRACE_HTTP` / `MK_TRACE_FILE`** — Mantener desactivadas en release.
- **`NEXT_PUBLIC_MK_ALLOW_DEMO_CLOCK`** — **PROHIBIDA / `false` en release.**

---

## 2. Estado real de builds y verificación técnica

| Verificación | Comando | Resultado | Notas |
|---|---|---|---|
| Build API | `npm run build -w @mk/api` | **PASS** | `nest build` compila limpio (0 errores). |
| Tests unitarios política de fechas | `npx --workspace=@mk/api vitest run test/execution-date-policy.test.ts` | **PASS** | 5/5 tests en verde (hoy, pasado, futuro `409`, fecha civil inválida `400`). |
| Typecheck Web | `npx --workspace=@mk/web tsc --noEmit` | **PASS** | 0 errores en código productivo (excluyendo prototipos archivados `prototipos/vida/phase-*`). |
| Build Web real | `NEXT_PUBLIC_API_URL=http://127.0.0.1:4072 npm run build -w @mk/web` | **PASS** | Next.js 15.5.18 compilado en 18.1 s, lint + typecheck limpios, 70/70 rutas estáticas generadas. |
| Suite RC Chromium (RC01–RC06) | `npx playwright test e2e/v11-2-release-candidate.spec.ts --project=chromium` | **PASS (6/6)** | Ejecutada contra Postgres aislado real (`127.0.0.1:5433/mk_life_phase3`). |
| Smoke WebKit (RC07) | `npx playwright test e2e/v11-2-webkit-smoke.spec.ts --project=webkit` | **PASS (1/1)** | Motor WebKit de escritorio emulado (`390px` + `320px` + `reducedMotion: reduce`). **No reemplaza pruebas en iPhone Safari ni Android Chrome reales.** |

---

## 3. Migraciones pendientes desde `main` y riesgos de datos legacy

### Migraciones acumuladas en la rama `life/foundation-progression` (carpeta `packages/database/prisma/migrations`)
Entre las más recientes relevantes al ciclo de vida, Fundación, calendario y propiedad IKIGAI:
1. `20261021200000_plan_lifecycle_m1` → `20261028030000_plan_outcome_contract` (aditivas: `stage`, transiciones, contratos de resultado y revisiones de registros).
2. `20261104010000_plan_action_cue_position` → `20261108010000_week_plan_organization` (aditivas: organización semanal y confirmaciones).
3. `20261201190000_m5_commercial_and_notifications` y `20261201200000_m5_notification_delivery` (estado comercial y entregas de notificaciones).
4. `20261210010000_life_phase1` y `20261210190000_life_phase2b_foundation` (incluyen `rollback.sql` documentado).
5. `20261214140000_v7_action_links_and_reflections`, `20261214180000_v8_signature_living`, `20261214200000_v8f_routine_snapshots`.
6. `20261215150000_v92_ikigai_ownership_and_plan_origin` (propiedad autenticada de sesiones IKIGAI y procedencia verificada de planes).

### Riesgos de datos legacy identificados
- **Planes legacy con `status` (`DRAFT`/`ACTIVE`/`PAUSED`/`ARCHIVED`) y `stage` nulo**: el dominio resuelve compatibilidad vía `fromLegacy()` en `plan-lifecycle.ts`, pero antes de pasar a producción conviene auditar en una copia de staging que todos los planes activos tengan `outcomeContract` o muestren recuperación transparente sin bloquear navegación.
- **Sesiones IKIGAI anónimas anteriores a V9.2**: requieren `claim` autenticado con token original (`POST /api/v1/ikigai/sessions/:id/claim`); una vez reclamadas quedan aisladas al `userId` propietario.
- **Planes sin `origin` capturado**: muestran fallback honesto a `directionAtCreation` o estado opcional sin inventar procedencia.
- **Migración no probada aún sobre una copia real de staging/producción**: **PENDIENTE OBLIGATORIO DE PRE-RELEASE (P0 antes de producción).** La DB aislada local (`mk_life_phase3`) no equivale a una base con datos históricos reales.

---

## 4. Diferencias entre entorno aislado local y staging

| Dimensión | Entorno aislado local (`3072` / `4072` / `5433`) | Staging / Pre-producción |
|---|---|---|
| Base de datos | PostgreSQL aislado `mk_life_phase3` con cuentas sintéticas | Copia controlada de staging con datos realistas |
| Reloj civil | `MK_CLOCK_DAY=2026-12-07` (solo pruebas) | Reloj real del servidor / zona horaria civil (sin `MK_CLOCK_DAY`) |
| Pagos / Mercado Pago | Sin cobros reales; estado `Acceso anticipado` según contrato | Sandbox controlado con validación manual |
| Notificaciones push / email | Workers deshabilitados o sin envío externo real | Proveedor sandbox / pruebas controladas |
| Dispositivos móviles | Emulación Playwright Chromium + WebKit | Validación física obligatoria en iOS Safari y Android Chrome |

---

## 5. Flags, gates y seguridad de endpoints

- **Gate de Fundación**: miembros sin rutina inicial pasan por `/fundacion`; no exige completar 168 h y admite actividades sin horario/duración.
- **Acceso comercial**: `CuentaContent.tsx` consulta `/api/v1/billing/me` (`fetchMyMembership`) y refleja el contrato vigente (`EARLY_ACCESS` / `TRIAL` / `ACTIVE`).
- **Aislamiento y logout**:
  - `JwtAuthGuard` en todos los endpoints de `/api/v1/journey/*`, `/api/v1/life/*` y `/api/v1/ikigai/sessions` (listado autenticado).
  - `IkigaiAccessGuard` valida propiedad por `userId` y bloquea acceso cruzado (`401`/`403`/`404`).
  - `POST /api/v1/life/occurrences/:id/place` utiliza Compare-And-Swap atómico a nivel de base de datos (`updateMany` con `where: { id, revision: expectedRevision }`) devolviendo `409 CONFLICT_REVISION` ante modificaciones concurrentes.
  - Logout limpia tokens, caché de planes, handoffs, sesión IKIGAI y claves locales `mk-life*`/`mk_foundation*`, y redirige inmediatamente a `/login` desde todas las rutas protegidas (incluyendo `/semana`, `/planes`, `/disenar`, `/mi-vida`, `/proposito`, `/fundacion`, `/ambito`).

---

## 6. Procedimiento de recuperación (Rollback)

1. **Código**: volver al tag verificado `recovery/v11-1-baseline` (`git checkout recovery/v11-1-baseline`) o al commit estable previo de la rama antes de integrar.
2. **Base de datos**:
   - Tomar `pg_dump` completo antes de aplicar cualquier migración en staging/producción.
   - Si una migración reciente falla antes de abrir tráfico, restaurar el snapshot `pg_dump` (preferible a rollbacks manuales parciales). Las migraciones de vida `20261210010000_life_phase1` y `20261210190000_life_phase2b_foundation` incluyen además scripts `rollback.sql` de referencia.
3. **Servicios**: reiniciar primero API con la versión anterior compatible con el esquema y luego Web; verificar `/api/v1/health` y `/login`.

---

## 7. Bloqueos reales antes de liberar a producción

1. **[P0 — Pre-release obligatorio] Aceptación humana de Vitto y Rafa**: completar `GUION_ACEPTACION_V11_2.md` en navegador real y teléfonos físicos (iOS Safari + Android Chrome), incluyendo teclado virtual, gesto long-press de calendario y flujo de cuentas.
2. **[P0 — Pre-release obligatorio] Dry-run de migraciones en copia real de staging**: ejecutar `prisma migrate deploy` sobre una copia sanitizada de staging/producción antes de cualquier despliegue real.
3. **[P0 — Pre-release obligatorio] Verificación de variables de release**: confirmar ausencia total de `MK_CLOCK_DAY`, `MK_WEEK_HOOK` y `NEXT_PUBLIC_MK_ALLOW_DEMO_CLOCK` en staging y producción.
4. **[P1 — Validación comercial en sandbox]**: los flujos de pago real / webhooks de Mercado Pago y envío real de notificaciones push/correo no se ejecutan en entorno aislado y requieren verificación en sandbox autorizado antes de abrir cobros.
