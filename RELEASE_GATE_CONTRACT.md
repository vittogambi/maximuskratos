# RELEASE GATE CONTRACT — Maximus Kratos V11.4

**Fuentes de verdad implementadas:**
- API: `apps/api/src/journey/life/life-slice-gate.ts` (`evaluateLifeGate`, `lifeSliceEnabled`, `lifeLabEnabled`)
- Web (server-only): `apps/web/lib/life-slice-gate.ts` (`evaluateWebLifeGate`, `lifeSliceEnabled`, `lifeLabEnabled`)
- Reloj y variables prohibidas de release: `apps/api/src/journey/journey-clock.ts` (`isReleaseRuntime`, `isTestClockAllowed`, `detectForbiddenReleaseEnvVars`) y `apps/api/src/main.ts`

---

## 1. Principio rector: Fail-Closed sin privilegios extra para Web

- El gate **no se elimina**. Cualquier perfil desconocido, ausente, mal formado, contradictorio o con destino no aprobado devuelve `enabled: false` (`404` en rutas/endpoints de Life).
- **Web no recibe credenciales PostgreSQL en staging.** En el perfil `staging`, el servicio Web valida su habilitación únicamente contra variables server-only y el origen HTTPS exacto de la API (`MK_LIFE_API_ORIGIN === origin(NEXT_PUBLIC_API_URL)`). La validación exacta de host/puerto/base PostgreSQL vive exclusivamente en la API, que además protege todos los endpoints `/api/v1/life/*` con `LifeSliceGuard` + `JwtAuthGuard`.
- `NODE_ENV`, `RAILWAY_ENVIRONMENT`, `MK_LIFE_SLICE=1` o el nombre de una base **nunca** autorizan el módulo por sí solos.
- **No se admiten wildcards (`*`, `?`), regex permisivas ni fallback automático.**
- **`MK_LIFE_LAB=1` está estrictamente prohibido fuera del perfil `isolated`.** Si se solicita en `staging`, el gate cierra completamente (`enabled: false`, `labEnabled: false`) y `main.ts` rechaza el arranque.

---

## 2. Perfiles soportados y variables exactas

### Perfil `isolated` (entorno local de pruebas — por defecto cuando `MK_LIFE_PROFILE` se omite o vale `isolated`)
| Servicio | Variables requeridas | Condiciones |
|---|---|---|
| API | `MK_LIFE_SLICE=1`, `MK_LIFE_DATABASE` ∈ `{mk_life_phase1, mk_life_phase2c, mk_life_phase3}`, `DATABASE_URL` | `DATABASE_URL` debe apuntar a `127.0.0.1` o `localhost`, puerto `5433`, y coincidir exactamente con `MK_LIFE_DATABASE`. `MK_APP_ENV` no puede ser `staging` ni `production`. Único perfil donde `MK_LIFE_LAB=1` es válido. |
| Web | Mismas variables que el contrato local vigente (`3072`) | Conserva compatibilidad 100% con el entorno aislado local y suites existentes. |

### Perfil `staging` (habilitación controlada para staging autorizado — sin valores reales en código)
| Servicio | Variables requeridas (operador) | Condiciones fail-closed |
|---|---|---|
| **API** | `MK_LIFE_SLICE=1`<br>`MK_LIFE_PROFILE=staging`<br>`MK_APP_ENV=staging`<br>`MK_LIFE_STAGING_ACK=1`<br>`MK_LIFE_ALLOWED_DB_HOST=<HOST_EXACTO>`<br>`MK_LIFE_ALLOWED_DB_PORT=<PUERTO_EXACTO>`<br>`MK_LIFE_DATABASE=<NOMBRE_DB_EXACTO>`<br>`DATABASE_URL=<URL_POSTGRES_STAGING>` | `MK_LIFE_LAB` debe estar ausente o `!= 1`. `MK_LIFE_ALLOWED_DB_HOST` no puede ser localhost, `127.0.0.1`, `::1` ni contener `*`. `parseDatabaseTarget(DATABASE_URL)` debe igualar exactamente host, puerto y nombre. |
| **Web** | `MK_LIFE_SLICE=1`<br>`MK_LIFE_PROFILE=staging`<br>`MK_APP_ENV=staging`<br>`MK_LIFE_STAGING_ACK=1`<br>`MK_LIFE_API_ORIGIN=https://<API_STAGING>`<br>`NEXT_PUBLIC_API_URL=https://<API_STAGING>` | **Sin `DATABASE_URL` en Web.** `MK_LIFE_API_ORIGIN` debe ser `https://`, no local, sin wildcards, e igualar exactamente el origen de `NEXT_PUBLIC_API_URL`. `MK_LIFE_LAB` debe estar ausente o `!= 1`. |

### Perfil `production`
- **DESHABILITADO POR DEFECTO (`PRODUCTION_NOT_AUTHORIZED`).** Incluso con `MK_LIFE_SLICE=1`, `MK_LIFE_PROFILE=production`, `MK_APP_ENV=production` y `MK_LIFE_STAGING_ACK=1`, tanto API como Web responden `enabled: false` (`404` en `/api/v1/life/*` y `/fundacion`).

---

## 3. Guardia de reloj y variables de prueba en release (`main.ts` + `journey-clock.ts`)

Cuando el proceso corre con cualquiera de:
`RAILWAY_ENVIRONMENT`, `RAILWAY_PROJECT_ID`, `MK_APP_ENV ∈ {staging, production}`, `MK_LIFE_PROFILE ∈ {staging, production}`, o `NODE_ENV=production`:
- `isTestClockAllowed()` devuelve siempre `false` (**ningún flag como `MK_ISOLATED_TEST_CLOCK=1` puede saltárselo**).
- `main.ts` ejecuta `detectForbiddenReleaseEnvVars()` y **aborta el arranque (fail-fast)** si detecta cualquiera de:
  `MK_CLOCK_DAY`, `MK_WEEK_HOOK`, `MK_ISOLATED_TEST_CLOCK`, `MK_LIFE_LAB=1`, `MK_TRACE_HTTP=1`, `MK_TRACE_FILE`.

---

## 4. Matriz verificada (19 unit tests + 2 pruebas HTTP/boot en vivo)

| Escenario | Resultado API | Resultado Web | Verificación |
|---|---|---|---|
| Aislado local autorizado (`127.0.0.1:5433/mk_life_phase3`) | `enabled: true` | `enabled: true` | **PASS** (unit + stack vivo `3072`/`4072`) |
| `MK_LIFE_SLICE` ausente o `0` | `enabled: false` | `enabled: false` | **PASS** (unit) |
| Staging explícito correcto (sin `DATABASE_URL` en Web) | `enabled: true, lab: false` | `enabled: true, lab: false` | **PASS** (unit) |
| Staging sin `MK_LIFE_STAGING_ACK=1` o sin `MK_APP_ENV=staging` (incl. `RAILWAY_ENVIRONMENT=staging`) | `enabled: false` | `enabled: false` | **PASS** (unit) |
| Staging con host/puerto/DB discordante, wildcard `*`, `http://` o `localhost` | `enabled: false` | `enabled: false` | **PASS** (unit) |
| Staging con `MK_LIFE_LAB=1` | `enabled: false, lab: false` | `enabled: false, lab: false` | **PASS** (unit + fail-fast) |
| Perfil desconocido (`canary` / `beta`) | `enabled: false` | `enabled: false` | **PASS** (unit) |
| Producción (`MK_LIFE_PROFILE=production`) | `enabled: false` → HTTP `404` | `enabled: false` | **PASS** (unit + prueba HTTP viva `:4078` → `404`) |
| `RAILWAY_ENVIRONMENT=staging` + `MK_ISOLATED_TEST_CLOCK=1` + `MK_CLOCK_DAY` | Fail-fast en arranque | N/A | **PASS** (prueba boot viva → abortó) |
| Divergencia Web habilitado / API cerrado | API `404` (`LifeSliceGuard`) | `SemanaApp` muestra estado de desajuste sin filtrar datos | **PASS** (contrato existente verificado) |
