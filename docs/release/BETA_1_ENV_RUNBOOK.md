# Runbook de preparación de entorno Beta 1.0 (privado)

Fecha: 23 dic 2026. Rama: `life/foundation-progression`.
Objetivo: preparar un entorno beta privado independiente de desarrollo local (`mk_life_phase3`, puertos `3000`/`4000`) y de producción pública. **No desplegar ni crear recursos externos sin autorización expresa.**

---

## 1. Requisitos de runtime y build

- **Node.js**: `22.x` (`.nvmrc`).
- **Base de datos**: PostgreSQL 16 dedicada a la beta privada (nunca compartir base con `mk_life_phase3` ni con producción).
- **Compilación productiva completa**:
  ```bash
  nvm use 22
  npm ci
  npm run db:generate
  npm run check:build
  ```
  Compila en orden `@mk/database`, `@mk/matrix-engine`, `@mk/experience-engine`, `@mk/ikigai-engine`, `@mk/api` y `@mk/web`.

---

## 2. Migraciones y control de drift (aislado)

- **Aplicar migraciones**: `npm run db:migrate:deploy` sobre la `DATABASE_URL` del entorno beta. Incluye la migración aditiva `20261224190000_beta06b_private_beta_invitations` cuando se autorice `BETA-06C`. Esta entrega no la aplica.
- **Drift histórico**: el esquema declara el default de `daily_reflections.updated_at` y el nombre truncado del unique de `life_occurrences`. La comprobación contra PostgreSQL aislado queda para `BETA-06C`. No se declara drift cero.
- **Rechazar drift antes de liberar**:
  ```bash
  SHADOW_DATABASE_URL="postgresql://<user>:<pass>@<host>:<port>/mk_beta_shadow" npm run db:check-drift
  ```
- Nunca reescribir migraciones ya aplicadas ni ejecutar `prisma migrate reset` sobre datos reales.
- Las tablas históricas `Lab*` permanecen en el esquema sin consumidores de aplicación (`BETA-02A`).

---

## 3. Variables de entorno requeridas (sin secretos)

### API (`apps/api`)

| Variable | Uso en Beta 1.0 | Notas |
| --- | --- | --- |
| `NODE_ENV` | `production` | Activa `secure` en cookie `mk_refresh` y endurecimiento de runtime. |
| `MK_APP_ENV` | `staging` | Requerido por `life-slice-gate.ts` para autorizar el ciclo de vida en beta privada. |
| `PORT` | `4000` (o puerto del host) | Puerto HTTP interno de la API. |
| `DATABASE_URL` | Postgres beta privado | Pool Prisma controlado por `resolvePrismaPoolSize()`. |
| `JWT_ACCESS_SECRET` | Secreto aleatorio ≥32 chars | Firma access token (15 min). Nunca commitear. |
| `JWT_REFRESH_SECRET` | Secreto aleatorio ≥32 chars | Firma refresh token (`mk_refresh` httpOnly). |
| `CORS_ORIGINS` | `https://<dominio-beta>` | Origen exacto del frontend beta (HTTPS). |
| `WEB_URL` | `https://<dominio-beta>` | Usado para enlaces de recuperación de contraseña. |
| `MK_LIFE_SLICE` | `1` | Habilita Fundación y Semana de vida. |
| `MK_LIFE_PROFILE` | `staging` | `production` es fail-closed; nunca usar `isolated` fuera de local. |
| `MK_LIFE_STAGING_ACK` | `1` | Reconocimiento explícito del operador para abrir vida en staging/beta. |
| `MK_LIFE_ALLOWED_DB_HOST` | Host exacto de Postgres beta | No se admiten comodines ni `localhost`/`127.0.0.1`. |
| `MK_LIFE_ALLOWED_DB_PORT` | Puerto exacto de Postgres beta | Debe coincidir con `DATABASE_URL`. |
| `MK_LIFE_DATABASE` | Nombre exacto de DB beta | Debe coincidir con `DATABASE_URL`. |
| `MK_LIFE_LAB` | *No definir* (o `0`) | Prohibido en staging (`LAB_FORBIDDEN_IN_STAGING`). |
| `RESEND_API_KEY` | Clave productiva Resend | Obligatoria para envío real de recuperación de contraseña. |
| `RESEND_FROM` | Remitente con dominio verificado | Ej.: `Maximus Kratos <contacto@maximus-kratos.com>`. |
| `CONTACT_EMAIL` | Buzón operativo | Destino de alertas de contacto/leads si aplica. |
| `MK_THROTTLE_DEFAULT_LIMIT` | `100` | Límite por minuto; auth mantiene 30/min y leads 3/h. |
| `MK_WORKER_DISABLED` | *No definir* | Dejar activo para `notifications-dispatcher` (heartbeat cada 5 min). |
| `MK_PRIVATE_BETA` | `1` | Control de admisión en servidor. `0` solo en desarrollo local. Si falta en staging/producción, el registro queda cerrado. Nunca `NEXT_PUBLIC_*`. |

Prohibidas en beta/release: `MK_CLOCK_DAY`, `MK_WEEK_HOOK` (el arranque de `main.ts` rechaza relojes deterministas en entornos de release).

### Web (`apps/web`)

| Variable | Uso en Beta 1.0 | Notas |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `https://<dominio-api-beta>` (o origen proxy) | Origen de la API. |
| `NEXT_PUBLIC_SITE_URL` | `https://<dominio-beta>` | Origen canónico para metadata y sitemap. |
| `MK_LIFE_SLICE` | `1` | Sincronizado con API para que el servidor pase `lifeEnabled=true`. |
| `MK_LIFE_PROFILE` | `staging` | Sincronizado con API. |
| `MK_APP_ENV` | `staging` | Sincronizado con API. |
| `MK_LIFE_STAGING_ACK` | `1` | Sincronizado con API. |
| `MK_LIFE_ALLOWED_DB_HOST` / `_PORT` / `MK_LIFE_DATABASE` | Mismos valores exactos que API | `lifeSliceEnabled()` evalúa el mismo contrato fail-closed en servidor web. |

---

## 4. Protecciones que NO se deben desactivar

- `EARLY_ACCESS_MODE = true` permanece sincronizado en `apps/api/src/product-phase.ts` y `apps/web/lib/product-phase.ts` durante toda la beta privada (sin cobros reales de Mercado Pago ni envío productivo push/SMTP).
- `MK_BILLING_REAL_ENABLED` permanece desactivado (`FakeMercadoPagoAdapter` / `NOT_IMPLEMENTED`).
- `life-slice-gate.ts` no se relaja: nunca pasar a `isolated` en un host público ni desactivar la coincidencia exacta de host/puerto/DB.
- Cookies de sesión en HTTPS: `httpOnly`, `secure: true` con `NODE_ENV=production`, y `CORS_ORIGINS` acotado al dominio HTTPS de la beta.

---

## 5. Control de acceso, operador inicial y catálogo

- **Acceso a la beta privada**: `MK_PRIVATE_BETA=1`. Un `SUPER_ADMIN` autoriza correos en `/admin/acceso-beta`. El servidor envía un enlace de un solo uso (`/invitar?token=…`). La visita GET no crea la cuenta: la persona confirma correo y contraseña en `/register`. El token se guarda solo como hash, caduca a los 7 días y se invalida al revocar o reemitir. `EARLY_ACCESS_MODE` no sustituye este control. Las cuentas ya existentes no se bloquean ni se degradan. La población inicial de una base beta dedicada se forma solo con invitaciones aceptadas más el `SUPER_ADMIN` creado de forma explícita.
- **Correo de invitación**: requiere `RESEND_API_KEY` y dominio verificado. Si el proveedor no está configurado, la autorización queda registrada y el panel informa envío pendiente. No se declara entrega al buzón.
- Superficies de miembro siguen con `robots: noindex`.
- **Alta del primer `SUPER_ADMIN` (`BETA-02B`)**: se definirá mediante comando/script explícito e idempotente sobre un correo autorizado por Vitto, **nunca** promoviendo en silencio cuentas existentes ni ejecutando seeds destructivos en la base de beta.
- **Catálogo inicial**: sembrar planes de referencia con `npm run db:seed:plans` (no destructivo) únicamente si la tabla está vacía; las pantallas muestran estado de acceso anticipado sin cobrar.
- **Separación de datos**: las cuentas sintéticas de QA (`*@fixtures.mk.invalid` o cuentas `sim.*`) solo se siembran en bases aisladas (`mk_browser_audit`, `mk_journey_it`, `mk_life_test`), nunca en la base con personas reales de la beta.

---

## 6. Dependencias externas y degradación honesta

- **Resend (`RESEND_API_KEY` + dominio verificado)**: necesario antes de invitar personas reales para que «Olvidé mi contraseña» y el reset desde Admin envíen correo real. Si falta la clave, `MailService` registra aviso y devuelve `false` (en `BETA-03` la UI de Admin informará honestamente que el correo no salió).
- **Mercado Pago / VAPID / SMTP productivo**: fuera de Beta 1.0 (lanzamiento comercial posterior); las pantallas mantienen copy informativo sin promesas falsas.

---

## 7. Salud, backups, restauración y rollback

- **Endpoints de salud**:
  - `GET /api/v1/health/live`: proceso vivo.
  - `GET /api/v1/health/ready`: Postgres, `WorkerHeartbeat` (`notifications-dispatcher`), cola de notificaciones y webhooks.
  - `GET /api/v1/health/build`: commit estampado, rama, modo de reloj y decisión de `lifeSlice` (sin secretos).
- **Backup diario mínimo**:
  ```bash
  pg_dump --format=custom --no-owner --no-privileges "$DATABASE_URL" > "mk_beta_$(date +%Y%m%d_%H%M%S).dump"
  ```
- **Prueba de restauración**: restaurar el `.dump` en una base temporal vacía (`pg_restore --clean --if-exists --dbname "$RESTORE_TEST_URL"`) y verificar conteo de `users`, `personal_plans` y `life_activities`.
- **Rollback de release**:
  1. Detener tráfico o evaluar compatibilidad del artefacto anterior frente al estado real de la base de datos antes de revertir.
  2. **No asumir compatibilidad automática de rollback solo porque una migración sea aditiva**: por ejemplo, una vez existan filas con `Role = 'SUPER_ADMIN'` o datos que solo entiende la versión nueva, código anterior que solo conoce `USER`/`ADMIN` puede rechazar o desalinear permisos.
  3. Validar explícitamente compatibilidad de aplicación y datos antes de revertir binario; ante incidente de esquema o datos, restaurar el backup previo a la ventana de despliegue sobre base aislada y promover.
