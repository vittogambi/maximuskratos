# Runbook de entorno Beta 1.0 privada

Fecha: 24 dic 2026. Rama: `life/foundation-progression`.
Objetivo: dejar lista una beta privada aislada del entorno diario (`mk_life_phase3`, puertos `3000`/`4000`) y de producción pública.

Esta guía separa lo ya preparado en código de lo que Vitto todavía tiene que ejecutar o configurar. **No desplegar, no crear recursos externos y no invitar personas sin autorización expresa.**

---

## 0. Qué está hecho y qué no

**Preparado en código (BETA-06C.1, revisión estática):**
- Admisión privada fail-closed, invitaciones de un solo uso y panel `/admin/acceso-beta`.
- Bootstrap de la invitación inicial y promoción explícita del primer `SUPER_ADMIN`.
- Correos de invitación, reemisión y recuperación.
- Configuración Railway reproducible para Web y API, con migración en un comando aparte.
- Este runbook.

**Pendiente de ejecutar en local aislado (BETA-06C.2):**
- Aplicar migraciones sobre una base desechable.
- Comprobar drift.
- Typecheck ya previsto al cierre de 06C.1; el resto de suites queda para 06C.2 / BETA-07.

**Pendiente de configurar fuera del repositorio:**
- Proyecto Railway, Postgres 16, dominios HTTPS, Resend y backups.

**Pendiente de validar antes de invitar personas:**
- Health, cookies de sesión, correo real, recuperación, pago desactivado y el alta del primer operador.

Ninguna de esas verificaciones se declara completada aquí.

---

## 1. Prerrequisitos

- Node.js `22.x` (`.nvmrc`).
- PostgreSQL 16 dedicado a la beta. Nunca compartir `mk_life_phase3` ni la base de producción.
- Rama `life/foundation-progression`.
- Autorización de Vitto para crear el entorno externo.
- Un correo de operador elegido por Vitto. El sistema no trae correo ni contraseña predeterminados.
- Dominio HTTPS para Web y API. Recomendación única para beta: dos subdominios del mismo sitio, por ejemplo `https://beta.example.com` y `https://api.beta.example.com`.
- Cuenta Resend con dominio verificado, cuando se vaya a enviar correo real.

No usar `MK_CLOCK_DAY` ni `MK_WEEK_HOOK` en este entorno. La API de release rechaza esos relojes.

---

## 2. Servicios que crear

Crear exactamente tres servicios:

1. **Web** (`@mk/web`)
2. **API** (`@mk/api`)
3. **PostgreSQL 16** dedicado

No crear un worker aparte. `notifications-dispatcher` corre dentro del proceso de la API cada 5 minutos. Si más adelante hay más de una réplica de API, dejar el worker activo en una sola y definir `MK_WORKER_DISABLED=1` en las demás.

En cada servicio de aplicación, fijar el archivo de configuración:

- API: `railway.api.toml`
- Web: `railway.web.toml`

No usar el `railpack.json` de la raíz para el servicio Web: ese archivo describe solo la API. No añadir Dockerfiles: la estrategia vigente es Nixpacks/Railpack del monorepo.

---

## 3. Orden de configuración

1. Crear Postgres 16 y anotar host, puerto y nombre exactos.
2. Crear el servicio API y referenciar `DATABASE_URL` desde Postgres. No pegar la URL a mano si Railway puede referenciarla.
3. Cargar las variables de API de la sección 4.
4. Crear el servicio Web y cargar sus variables de build y runtime.
5. Aplicar migraciones una sola vez (sección 7).
6. Arrancar API y Web.
7. Comprobar health (sección 16).
8. Configurar dominios HTTPS, CORS y cookies (sección 9).
9. Configurar Resend (sección 10).
10. Emitir la invitación inicial y promover al primer `SUPER_ADMIN` (secciones 11 y 12).
11. Recién entonces autorizar al primer miembro.

---

## 4. Variables exactas por servicio

Usar placeholders. No escribir secretos reales en el repositorio ni en tickets.

### API: runtime

| Variable | Valor de beta | Notas |
| --- | --- | --- |
| `NODE_ENV` | `production` | Cookie `mk_refresh` con `Secure`. |
| `MK_APP_ENV` | `staging` | Contrato del ciclo de vida en beta privada. |
| `PORT` | el que inyecte Railway | La API escucha `0.0.0.0`. |
| `DATABASE_URL` | referencia a Postgres beta | Solo API y migraciones. |
| `JWT_ACCESS_SECRET` | aleatorio ≥32 caracteres | Nunca commitear. |
| `JWT_REFRESH_SECRET` | aleatorio ≥32 caracteres | Nunca commitear. |
| `CORS_ORIGINS` | `https://<dominio-web-beta>` | Origen exacto, HTTPS. |
| `WEB_URL` | `https://<dominio-web-beta>` | Enlaces de invitación y recuperación. |
| `MK_PRIVATE_BETA` | `1` | Cualquier valor distinto de `0` cierra el registro. `0` solo abre en desarrollo local. |
| `MK_LIFE_SLICE` | `1` | Abre Fundación y Semana si el resto del contrato cierra. |
| `MK_LIFE_PROFILE` | `staging` | `production` e `isolated` quedan cerrados en este host. |
| `MK_LIFE_STAGING_ACK` | `1` | Reconocimiento explícito del operador. |
| `MK_LIFE_ALLOWED_DB_HOST` | host exacto de Postgres beta | Sin comodines ni localhost. |
| `MK_LIFE_ALLOWED_DB_PORT` | puerto exacto | Debe coincidir con `DATABASE_URL`. |
| `MK_LIFE_DATABASE` | nombre exacto | Debe coincidir con `DATABASE_URL`. |
| `MK_LIFE_LAB` | no definir | Prohibido en staging. |
| `RESEND_API_KEY` | clave Resend | Necesaria para correo real. |
| `RESEND_FROM` | remitente del dominio verificado | Ejemplo: `Maximus Kratos <contacto@example.com>`. |
| `CONTACT_EMAIL` | buzón operativo | Alertas internas. |
| `MK_THROTTLE_DEFAULT_LIMIT` | `100` | Auth sigue en 30/min. |
| `MK_WORKER_DISABLED` | no definir | El worker vive en la API. |

`EARLY_ACCESS_MODE` no es variable de entorno: permanece `true` en código. `MK_BILLING_REAL_ENABLED` permanece apagado.

### API: migraciones y bootstrap

Además de `DATABASE_URL`:

| Variable | Uso |
| --- | --- |
| `MK_BOOTSTRAP_DATABASE` | Nombre exacto de la base beta. Obligatorio en migración de release y bootstrap. |
| `MK_BOOTSTRAP_ENV` | `beta` |
| `MK_SUPER_ADMIN_EMAIL` | Correo del operador. Obligatorio. Sin valor por defecto. |
| `MK_BOOTSTRAP_REISSUE` | `1` solo para rotar una invitación inicial pendiente, vencida o con envío fallido. |
| `WEB_URL` | Origen Web para el enlace del correo. |
| `RESEND_API_KEY` / `RESEND_FROM` | Envío de la invitación inicial. |

### Web: build

`NEXT_PUBLIC_*` entra en el artefacto. Definirlas antes de compilar:

| Variable | Valor |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | `https://<dominio-api-beta>` |
| `NEXT_PUBLIC_SITE_URL` | `https://<dominio-web-beta>` |

No poner secretos, `DATABASE_URL` ni `MK_PRIVATE_BETA` en `NEXT_PUBLIC_*`.

### Web: runtime

| Variable | Valor | Notas |
| --- | --- | --- |
| `NODE_ENV` | `production` | |
| `PORT` | el que inyecte Railway | `next start` ya lee `PORT`. |
| `MK_APP_ENV` | `staging` | |
| `MK_LIFE_SLICE` | `1` | |
| `MK_LIFE_PROFILE` | `staging` | |
| `MK_LIFE_STAGING_ACK` | `1` | |
| `MK_LIFE_API_ORIGIN` | `https://<dominio-api-beta>` | Debe igualar el origen de `NEXT_PUBLIC_API_URL`. |
| `NEXT_PUBLIC_API_URL` | igual que en build | |
| `NEXT_PUBLIC_SITE_URL` | igual que en build | |

La Web en perfil `staging` no necesita `DATABASE_URL` ni `MK_LIFE_ALLOWED_DB_*`. Esas comprobaciones viven en la API.

---

## 5. Comandos reales de build

Desde la raíz del monorepo, Node 22:

```bash
nvm use 22
npm ci
npm run db:generate
npm run build -w @mk/database
npm run build -w @mk/matrix-engine
npm run build -w @mk/experience-engine
npm run build -w @mk/ikigai-engine
npm run build -w @mk/api
npm run build -w @mk/web
```

Equivalente documentado: `npm run check:build`, que exige haber generado Prisma antes.

La API estampa commit y rama en el build (`scripts/stamp-build-meta.mjs`). Si el artefacto no tiene `.git`, `/health/build` usa ese sello o `RAILWAY_GIT_COMMIT_SHA`.

---

## 6. Comandos reales de start

- API: `npm run start -w @mk/api` → `node dist/main.js`
- Web: `npm run start -w @mk/web` → `next start -H 0.0.0.0 -p ${PORT:-3000}`

`scripts/start-api.sh` sigue existiendo y aplica migraciones al arrancar. **No usarlo como start de Railway en beta:** cada réplica migraría a la vez. El start de `railway.api.toml` no migra.

---

## 7. Procedimiento de migración

Aplicar una sola vez, desde un único proceso, contra la base beta:

```bash
MK_BOOTSTRAP_DATABASE="<nombre-db-beta>" npm run db:migrate:release
```

Ese comando rechaza `mk_life_phase3` y `maximuskratos`, y exige que `MK_BOOTSTRAP_DATABASE` coincida con el nombre de `DATABASE_URL`.

Incluye, cuando se autorice ejecutarlas:

- `20261224190000_beta06b_private_beta_invitations`
- `20261224210000_beta06c1_bootstrap_invitation_provenance`

No ejecutar `prisma migrate reset`. No sembrar cuentas sintéticas en la base de personas reales. `npm run db:seed:plans` solo si el catálogo está vacío y Vitto lo autoriza.

---

## 8. Comprobación de drift aislada

Sobre una shadow database vacía, nunca sobre la base de miembros:

```bash
SHADOW_DATABASE_URL="postgresql://<user>:<pass>@<host>:<port>/mk_beta_shadow" npm run db:check-drift
```

El esquema declara el default de `daily_reflections.updated_at` y el unique truncado de `life_occurrences`. Esta entrega no ejecuta esa comprobación y no declara drift cero.

---

## 9. Configuración de dominio

Configuración recomendada, una sola:

- Web: `https://beta.<dominio>`
- API: `https://api.beta.<dominio>`
- `CORS_ORIGINS` y `WEB_URL` = origen Web
- `NEXT_PUBLIC_API_URL` y `MK_LIFE_API_ORIGIN` = origen API

Cookies actuales, sin relajarlas:

- `mk_refresh`: `httpOnly`, `Secure` con `NODE_ENV=production`, `SameSite=None` en producción, `Path=/`
- El navegador envía `credentials: 'include'`
- La API acepta CORS con `credentials: true` y orígenes exactos

`SameSite=None` cubre Web y API en hosts distintos. No pasar la cookie a `Lax` ni quitar `Secure` para “arreglar” un dominio temporal `*.up.railway.app`. Si se usan dominios temporales del proveedor, validar el login con refresh real antes de invitar a nadie; si la cookie no viaja, corregir dominio o CORS, no la cookie.

`/invitar`, `/register` y `/reset-password` envían `Referrer-Policy: no-referrer` y `Cache-Control: private, no-store`.

---

## 10. Configuración de Resend

1. Verificar el dominio de envío.
2. Definir `RESEND_API_KEY` y `RESEND_FROM` solo en la API.
3. Autorizar un correo de prueba controlado por Vitto.
4. El panel informa `accepted` cuando el proveedor aceptó el mensaje. Eso no acredita entrega al buzón.

Si falta la clave, la invitación queda registrada y el estado es `not_configured`. Reemitir después de configurar Resend.

Los enlaces nuevos usan fragmento (`/invitar#…`, `/reset-password#…`) para que el token no viaje en query ni en logs HTTP. Los enlaces antiguos con `?token=` siguen funcionando: la página guarda el valor en `sessionStorage`, lo retira de la barra y no lo escribe en `localStorage`.

---

## 11. Bootstrap del primer SUPER_ADMIN

Una base nueva no tiene cuentas. El registro está cerrado. Solo un `SUPER_ADMIN` puede invitar. El bootstrap anterior exigía una cuenta ya creada.

Procedimiento:

1. Migraciones aplicadas.
2. Resend configurado, o aceptar que el comando falle el envío y haya que reemitir.
3. Ejecutar, con el correo elegido por Vitto:

```bash
MK_SUPER_ADMIN_EMAIL="<correo-operador>" \
MK_BOOTSTRAP_ENV=beta \
MK_BOOTSTRAP_DATABASE="<nombre-db-beta>" \
DATABASE_URL="<url-beta>" \
WEB_URL="https://<dominio-web-beta>" \
RESEND_API_KEY="<clave>" \
RESEND_FROM="Maximus Kratos <contacto@example.com>" \
npm run admin:bootstrap-invite
```

El comando:

- no crea usuario ni contraseña
- no promueve a nadie
- no imprime el token ni la URL
- guarda solo el hash
- atribuye la auditoría a `system:bootstrap_invite`
- rechaza `mk_life_phase3`, destinos ambiguos y la existencia previa de un `SUPER_ADMIN`
- admite una sola invitación inicial abierta

4. El operador abre el correo, confirma en `/register` y crea su cuenta. Abrir el enlace no consume la invitación.
5. Promoción explícita:

```bash
MK_SUPER_ADMIN_EMAIL="<correo-operador>" \
MK_BOOTSTRAP_ENV=beta \
MK_BOOTSTRAP_DATABASE="<nombre-db-beta>" \
DATABASE_URL="<url-beta>" \
npm run admin:promote-super
```

La promoción exige que esa cuenta exista y, si hubo invitación de bootstrap, que la haya aceptado ella misma. No hay endpoint HTTP de bootstrap.

**Recuperación**

- Envío fallido o Resend ausente: la invitación queda guardada. Configurar correo y repetir con `MK_BOOTSTRAP_REISSUE=1`.
- Invitación vencida a los 7 días: el mismo reissue rota el token y la caducidad.
- Token filtrado: reemitir. El hash anterior deja de servir.
- Cuando ya existe `SUPER_ADMIN`, este comando se cierra. Las invitaciones siguientes salen solo de `/admin/acceso-beta`.

---

## 12. Creación y promoción del primer ADMIN

1. El `SUPER_ADMIN` invita el correo del ADMIN en `/admin/acceso-beta`.
2. Esa persona crea su cuenta con el enlace.
3. El `SUPER_ADMIN` la promueve en `/admin/operadores`.

No promover en silencio ni reutilizar el bootstrap para un segundo operador máximo.

---

## 13. Primera invitación de miembro

1. Confirmar health, correo y recuperación.
2. Autorizar el correo en `/admin/acceso-beta`.
3. Comprobar que el panel distingue autorización e envío.
4. El miembro abre `/invitar#…`, pasa a `/register` sin el token en la URL, confirma y entra.

La visita de un inspector de correo no crea la cuenta.

---

## 14. Comprobación de pago desactivado

- `EARLY_ACCESS_MODE` sigue `true` en API y Web.
- `MK_BILLING_REAL_ENABLED` no se activa.
- `/cuenta/membresia` informa acceso anticipado, sin cobro.
- Un intento de checkout no debe crear un pago real.

Esta entrega no ejecuta esa comprobación.

---

## 15. Comprobación de recuperación

1. Pedir `/forgot-password` con una cuenta existente.
2. El mensaje público no revela si el correo existe.
3. El enlace caduca en 1 hora, según el código actual.
4. Restablecer, iniciar sesión y confirmar que el enlace usado ya no sirve.

Sin Resend, el flujo no puede acreditarse con correo real.

---

## 16. Health

- Infraestructura / Railway: `GET /api/v1/health/live` (proceso vivo).
- Readiness operativa: `GET /api/v1/health/ready` (Postgres, heartbeat del worker, colas).
- Identidad de build: `GET /api/v1/health/build` (commit, rama, reloj, life slice; sin secretos).
- `GET /health` sigue existiendo para compatibilidad.

El panel `/admin/sistema` permanece para `SUPER_ADMIN`. No usar `ready` como healthcheck de despliegue: un worker aún no ejecutado no debe tumbar el arranque.

---

## 17. Backups

Backup diario mínimo, cuando el entorno exista:

```bash
pg_dump --format=custom --no-owner --no-privileges "$DATABASE_URL" > "mk_beta_$(date +%Y%m%d_%H%M%S).dump"
```

Activar también los backups del Postgres de Railway si el plan lo permite. Esta entrega no crea backups.

---

## 18. Restauración aislada

Restaurar el `.dump` en una base temporal vacía, nunca encima de la beta viva ni de `mk_life_phase3`:

```bash
pg_restore --clean --if-exists --dbname "$RESTORE_TEST_URL" "mk_beta_<stamp>.dump"
```

Verificar conteos de `users`, `personal_plans` y `life_activities`. Esta entrega no restaura nada.

---

## 19. Rollback

1. Detener invitaciones nuevas.
2. No asumir que un binario anterior entiende `SUPER_ADMIN`, `beta_invitations` o `created_by_system`.
3. Si el esquema o los datos ya avanzaron, restaurar el backup previo sobre una base aislada, validar y solo entonces promover.
4. Revertir Web y API como pareja.

---

## 20. Problemas de acceso

| Síntoma | Qué revisar |
| --- | --- |
| `/register` pide invitación y no hay `SUPER_ADMIN` | Ejecutar bootstrap de invitación, no abrir `MK_PRIVATE_BETA=0`. |
| El correo no llega | `lastMailStatus`, Resend, dominio, reemisión. |
| El enlace abre y no deja crear cuenta | Caducidad, revocación, reemisión, correo distinto al invitado. |
| Login entra y la sesión no persiste | HTTPS, `CORS_ORIGINS`, cookie `Secure`/`SameSite=None`, dominio API. |
| Vida cerrada en beta | Contrato `MK_LIFE_*` de API y `MK_LIFE_API_ORIGIN` de Web. |
| Invitación inicial bloqueada | Ya hay `SUPER_ADMIN`, u otra invitación de bootstrap abierta. |

Login, refresh, logout, recuperación, roles, sesiones IKIGAI de invitado y el panel de operadores siguen disponibles con el registro cerrado.

---

## Protecciones que no se relajan

- `life-slice-gate.ts` no pasa a `isolated` en un host público.
- Cookies de producción no bajan de `Secure` + `httpOnly`.
- El registro no se abre por un valor inválido de `MK_PRIVATE_BETA`.
- El frontend no autoriza la admisión.
