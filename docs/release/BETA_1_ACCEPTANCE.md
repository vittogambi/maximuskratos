# Maximus Kratos: Criterios de aceptación de Beta 1.0 (privada)

Fecha objetivo de entrega: **martes 12 de enero de 2027**.
Rama: `life/foundation-progression`. Base de apertura: `ca7d18e` (RC2-E).
Alcance: **beta privada usable** por miembros (`USER`), administradores (`ADMIN`) y superadministradores (`SUPER_ADMIN`). No constituye lanzamiento comercial público.

---

## 1. Funcionalidades disponibles en la base actual (`ca7d18e`)

Verificadas en código y en paquetes previos (RC1 / RC2-E), pendientes de revalidación integral en `BETA-07`:

- **Identidad**: registro, login, refresh httpOnly (`mk_refresh`), logout, logout-all, forgot/reset password (correo condicionado a `RESEND_API_KEY`).
- **Fundación (`/fundacion`)**: `FoundationV4App` con borrador autosave, resolución de conflictos 409 y confirmación de rutina base.
- **Inicio (`/panel`)**: `LifeHome` + `StartDashboard` con agenda del día, registro rápido, continuidad (`continuidad@0.1`), borrador de plan y acceso a ámbitos.
- **Semana (`/semana`)**: `SemanaApp` + `WeekSurface` (Día, Agenda, Semana, rutina `?vista=habitual`), `SessionEditor` con CAS (`revision`), exportación iCalendar (`.ics`) y ayuda contextual (`HelpSheet`).
- **Revisión (`/semana/revision`)**: `WeekReviewScreen` combinando vida y planes de intervención.
- **Planes y Diseñar (`/planes`, `/disenar`)**: 5 pasos de diseño, catálogo de 22 plantillas y estrategia propia, activación explícita, evolución versionada (DEC-09), logro, mantener y preparar.
- **Autoconocimiento, Diagnóstico, Perfil, Propósito, Memoria, IKIGAI**: `/explorar`, `/ambito/[territory]`, `/diagnostico/**`, `/perfil`, `/perfil/reevaluar`, `/proposito/**`, `/memoria`, `/ikigai/**`.
- **Utilidades de miembro**: `GlobalSearch` (`Cmd/Ctrl+K`), `NotificationBell` in-app (sandbox), `/cuenta`, `/cuenta/membresia` (acceso anticipado informativo), `/cuenta/notificaciones` (sandbox), PWA básica (`sw.js`).
- **Admin MVP actual**: `/admin`, `/admin/users`, `/admin/users/[userId]/recorrido` (solo diagnóstico), `/admin/alertas`, `/admin/planes` (edición catálogo), `/admin/leads` (CSV).

---

## 2. Funcionalidades pendientes para cerrar Beta 1.0

| Paquete | Alcance pendiente | Estado |
| --- | --- | --- |
| `BETA-01` | Alinear docs vigentes, crear aceptación y `BETA_METHOD_DECISIONS.md` | Implementado (`38dfcb5`) |
| `BETA-02A` | Retiro definitivo de Lab (web, API, tests, scripts, CSS huérfano) conservando tablas `Lab*` y `matrix-engine` | Implementado (`e9bade9`) |
| `BETA-02B` | Roles `USER` / `ADMIN` / `SUPER_ADMIN` con autorización en BD, `MemberOnlyGuard` en todas las superficies personales, gestión de operadores, auditoría y bootstrap explícito | Cerrado y verificado en Postgres aislado (`912a139`, `dc5dbe2`, `BETA-03D`: 56/56 migraciones, `admin-rbac.http.test.ts` + `admin-journey.http.test.ts` 4/4) |
| `BETA-03` | Admin operativo: resumen verificable, Miembros/Contactos paginados en servidor, ficha con 6 pestañas en solo lectura, `AdminAccountNote`, reset honesto, sin copy MVP | Cerrado y verificado en Postgres aislado y Playwright Chromium 1440/390/320 + WebKit 390 (`1d7c29d`, `a075d08`, `816d3df`, `BETA-03D`; 18 capturas + vídeo + contact sheet en `docs/ui/evidence/beta-03/`) |
| `BETA-04` | Superadmin: refinamiento visual administrativo (`BETA-04A`), Operadores (`BETA-04B`), Auditoría filtrable con whitelist y Sistema solo lectura (`BETA-04C`), Catálogo con creación para `SUPER_ADMIN` (`BETA-04D`) | Cerrado y verificado en Postgres aislado y Playwright Chromium 320/390/768/1440 + WebKit 390 (`935192e`, `e2a486c`, `149a8b4`, `BETA-04D`; 18 capturas + contact sheet en `docs/ui/evidence/beta-04/`) |
| `BETA-05A` | Pulido UX diario móvil/desktop: Inicio, Semana 320/390, tab bar, `LeaveGuard`, deep links, campana y errores honestos | Pendiente |
| `BETA-05B` | Unificación de motion y microinteracciones mobile-first bajo `MOTION.md` sin librerías nuevas | Pendiente |
| `BETA-05C` | Integración localizada de DEC-01 a DEC-06 (reserva reversible de alineación general, handoff IKIGAI -> Dirección/Diseñar, estado IKIGAI en Perfil Maestro y Memoria) | Pendiente |
| `BETA-06` | Preparación reproducible de entorno beta privado (builds, migraciones aisladas, runbook env/HTTPS/correo/backups/operador) | `BETA-06A` verificado. `BETA-06B` implementado en código: admisión por invitación, panel `/admin/acceso-beta`, alineación declarativa de drift histórico. `BETA-06C.1` deja en código el bootstrap de la invitación inicial, el endurecimiento de tokens, los correos transaccionales, la configuración Railway y el runbook. Pendiente `BETA-06C.2`: aplicar migraciones en base aislada, comprobar drift, Resend, HTTPS, cookies y alta real del primer `SUPER_ADMIN`. Ninguna de esas ejecuciones se declara hecha. |
| `BETA-07` | Integración final, suites `test:life` + `test:acceptance` + Playwright Chromium/WebKit + evidencias visuales 320–1440 px | Pendiente |

---

## 3. Criterios de aceptación por rol

### Miembro (`USER`)

- En beta privada, el registro solo se completa con una invitación vigente. Completa Invitación → Fundación → Semana → Inicio sin quedar atrapado ni perder deep links válidos (`/panel`, `/semana`, `/perfil`, `/diagnostico`, `/ikigai`, `/planes`, `/disenar`, `/proposito`, `/memoria`, `/cuenta`).
- Puede registrar actividades (`DONE`, `PARTIAL`, `SKIPPED`), escribir reflexiones, agendar y mover sesiones (CAS 409), diseñar y activar un plan, revisar la semana y exportar `.ics`.
- En móvil (`320`, `390`, `430` px) no hay desborde horizontal, los objetivos táctiles miden `≥44 × 44 px`, ningún CTA queda tapado por la barra inferior y los fallos de red muestran error recuperable con reintento (nunca falso vacío).
- Cualquier acción de escritura en editores/sheets protege cambios sin guardar.
- No puede acceder a `/api/v1/admin/*` (403) ni ver notas internas ni alertas internas.

### Administrador (`ADMIN`)

- Accede a `/admin` con rol verificado en base de datos (degradarlo revoca acceso en la siguiente petición HTTP).
- Busca y pagina usuarios y leads en servidor, consulta alertas y abre la ficha y recorrido en **solo lectura** (diagnóstico, Fundación/rutina, Semana, planes y revisiones), dejando trazabilidad en `AdminAccessLog`.
- Crea y lee notas internas de soporte y dispara solicitud de recuperación de contraseña con reporte honesto del resultado de correo.
- Recibe 403 en rutas exclusivas de `SUPER_ADMIN` (roles, auditoría global, sistema/flags, gestión comercial restringida). Nunca edita respuestas, scoring ni planes del miembro, ni impersona cuentas.

### Superadministrador (`SUPER_ADMIN`)

- Tiene todas las capacidades de `ADMIN` más gestión de operadores (`USER` ↔ `ADMIN`), auditoría filtrable de `AdminAccessLog`, estado real del sistema (`/health/ready`, Postgres, workers, colas, versión), flags operativos en solo lectura (sin secretos) y control de catálogo comercial.
- El sistema impide autodegradación y pérdida del último `SUPER_ADMIN` incluso bajo concurrencia.
- Lab no existe en UI ni API (`/api/v1/admin/lab/*` devuelve 404).

---

## 4. Recorridos críticos a acreditar en `BETA-07`

1. Registro → Fundación (con recarga y reanudación) → confirmación → Semana → Inicio.
2. Inicio: registro rápido (`DONE`/`PARTIAL`/`SKIPPED`), deshacer (`Toast`), reflexión diaria.
3. Semana: Día, Agenda, Semana, rutina habitual, edición de sesión con CAS 409, exportación `.ics`.
4. Planes y Diseñar: 5 pasos, activación explícita, evolución D9, revisión semanal aplicada.
5. Diagnóstico (player, atrás, reanudación, resultado sin puntuación global expuesta) y Perfil Maestro.
6. IKIGAI standalone y handoff voluntario hacia Dirección y Diseñar (`BETA-05C`).
7. Búsqueda global (`Cmd/Ctrl+K`), campana ante error y recuperación, cambio de cuenta y aislamiento de caché.
8. Soporte `ADMIN`: lista paginada, ficha, lectura de vida/planes, nota interna, reset, 403 en rutas de superadmin.
9. Operación `SUPER_ADMIN`: promover/degradar `ADMIN`, revocación inmediata, auditoría filtrable y estado del sistema.

---

## 5. Estado de decisiones metodológicas (DEC-01 a DEC-06)

Detalle completo en [docs/release/BETA_METHOD_DECISIONS.md](BETA_METHOD_DECISIONS.md).
Todas figuran como **propuestas provisionales de producto (Vitto) para Beta 1.0**, pendientes de **ratificación posterior de Rafa**:

- **DEC-01 (IKIGAI)**: referencia conceptual definida; diagrama de 4 círculos como apoyo visual no diagnóstico.
- **DEC-02 (Hoja de propósito)**: editable y evolutiva, sin firma formal obligatoria, conservando 9 componentes e histórico.
- **DEC-03 (Alineación general)**: exposición de puntuación sobre 100 reservada de forma reversible en presentación (`BETA-05C`); motor intacto.
- **DEC-04 (Conexión IKIGAI ↔ producto)**: handoff voluntario y confirmado hacia Dirección y Diseñar, estado real en Perfil Maestro e hitos persistidos en Memoria (`BETA-05C`).
- **DEC-05 (11 reglas de Diseñar y Revisión)**: clasificadas una por una en `BETA_METHOD_DECISIONS.md`; parámetros intactos.
- **DEC-06 (Perfil Maestro)**: construcción progresiva desde Fundación diferenciando dato declarado, calculado y acción registrada.

---

## 6. Dependencias humanas, externas y requisitos de entorno beta

- **Validación humana en hardware físico**: iPhone Safari y Android Chrome reales (teclado móvil, safe areas, VoiceOver/TalkBack).
- **Ratificación metodológica**: sesión Vitto + Rafa sobre DEC-01 a DEC-06.
- **Externos de beta privada**: dominio HTTPS, `RESEND_API_KEY` + dominio verificado para recuperación e invitaciones, `MK_PRIVATE_BETA=1`, base Postgres dedicada con backups automáticos, migraciones `beta_invitations` y procedencia de bootstrap, invitación inicial por comando y promoción explícita del primer `SUPER_ADMIN`. Pendiente de ejecutar y validar en `BETA-06C.2`.
- **Fuera de Beta 1.0 (lanzamiento comercial posterior)**: adaptador productivo de Mercado Pago (hoy `FakeMercadoPagoAdapter`, `NOT_IMPLEMENTED`), transición de prueba de 30 días, y credenciales VAPID/SMTP productivas (hoy `sandboxMode: true`).

---

## 7. Registro de evidencias del commit final

*Completar únicamente al cerrar `BETA-07` con resultados ejecutados sobre el commit final.*

- Commit candidato Beta 1.0: `PENDIENTE`
- `tsc --noEmit` (API + web): `PENDIENTE`
- `npm run check:deps` / `npm run check:deadcode`: `PENDIENTE`
- `npm run build`: `PENDIENTE`
- `npm test` / `npm run test:life` / `npm run test:acceptance`: `PENDIENTE`
- Playwright Chromium + WebKit + `mobile-ui-standard`: `PENDIENTE`
- Capturas 320 / 390 / 430 / 768 / 1024 / 1280 / 1440 (`docs/ui/evidence/beta-1/`): `PENDIENTE`
- Casos omitidos y causa real: `PENDIENTE`
