# Maximus Kratos: Roadmap Maestro de Cierre de Producto

Fuente única de verdad del cierre de producto en la rama `life/foundation-progression`, sobre el repositorio canónico `/Users/vittoriogambi/maximuskratos`.

Base de apertura: `4422a93` (18 dic 2026). Estado actual: cierre de **Paquete 7B (Integración final)** — versión candidata para validación humana en modo acceso anticipado.

---

## 1. Decisiones de producto vigentes

### Aprobadas (18 dic 2026)

- **DEC-07 (Inicio)**: `LifeHome` es la base definitiva de `/panel`, integrando continuidad (`continuidad@0.1`), retorno tras ausencia, borrador pendiente y tarjeta compacta de Autoconocimiento sin duplicar calendario ni matriz 4×3.
- **DEC-08 (Primera entrada)**: `Registro -> Fundación -> Semana -> Inicio`, respetando enlaces profundos `?next=` explícitos al confirmar Fundación. `/bienvenida` queda opcional desde Cuenta.
- **DEC-09 (Evolución controlada de plan activo)**: evolución versionada de acciones, frecuencia y resultado dentro del mismo plan (`replacesActionId`, `effectiveFrom`, migración/cierre de `PlanActionActivityLink`, guardas 409 en `addAction`/`patchAction`). Un cambio completo de estrategia puede cerrar el enfoque anterior y abrir uno nuevo.
- **DEC-10 (Sesiones protegidas `shield`)**: activación automática diferida; protecciones actuales en API y frontend preservadas.
- **DEC-11 (Alcance inicial de acceso anticipado)**: sin cobro real de Mercado Pago ni push/correo productivo; canales externos representados de forma informativa sin prometer envío real.
- **DEC-12 (Tokens visuales)**: tabla semántica de `DESIGN.md` reconciliada con `apps/web/styles/human-mastery.css`.

### Pendientes de revisión metodológica (Vitto y Rafa)

- **DEC-01**: Etiquetas de cruces y centro en el mapa de IKIGAI standalone (`apps/web/features/ikigai/ikigai-circles.tsx`).
- **DEC-02**: Firma o sello formal en `/proposito/hoja` frente al estado editable actual.
- **DEC-03**: Exposición de «Alineación general» en `/diagnostico/resultado`.
- **DEC-04**: Vínculo entre sesiones IKIGAI standalone y `journey/synthesis` / cuenta.
- **DEC-05**: Revisión de las 11 reglas provisionales de Diseñar y Revisión (`DISENA_REDISENO.md` §12).
- **DEC-06**: Confirmación de D01 y D02 en Perfil Maestro (`docs/product/M10-PARA-RAFA.md`).

---

## 2. Estado final de cierre por superficie

Clasificación definitiva:
- **Cerrada y verificada**: código en rama, pruebas pertinentes y verificación visual/funcional en `dev:audit`.
- **Implementada con verificación pendiente**: funcional en rama con cobertura parcial o pruebas heredadas por actualizar.
- **Bloqueada por decisión metodológica**: depende de firma de Vitto y Rafa (DEC-01 a DEC-06).
- **Bloqueada por dependencia externa**: depende de credenciales productivas, proveedor externo o hardware físico (DEC-11).

### Recorrido de miembros
- **`/fundacion`** — **Cerrada y verificada** (`FoundationV4App`, `e2e/week/semana-journey.spec.ts` Chromium + WebKit, `npm run test:life` 74/74, continuidad `?next=` corregida).
- **`/panel` (Inicio)** — **Cerrada y verificada** (`LifeHome` + `StartDashboard`, `vitest` 31/31, capturas 390/1440 en `docs/ui/evidence/fase-3-after/` y `fase-7a/`, WebKit 390 sin overflow).
- **`/semana` y `?vista=rutina`** — **Cerrada y verificada** (`SemanaApp`, `WeekSurface`, `WeekPlanPanel`, `PlanWeekStrip`, `SessionEditor`, `ActionRecordSheet`; `semana-journey.spec.ts` Chromium + WebKit, `test:life` 74/74, capturas `fase-1a-cierre/` y `fase-7a/`).
- **`/semana/revision`** — **Cerrada y verificada** (`WeekReviewScreen`, `WeekScreenShell` con navegación de semanas, `week-review-apply.spec.ts` Chromium, `vitest` 8/8, capturas `fase-1a-cierre/` y `fase-7a/`).
- **`/planes`, `/disenar`, `/disenar/[planId]`, `/planes/[planId]`** — **Cerrada y verificada** (`PlansIndex`, `DesignStudio`, `PlanDetailScreen`, `PlanLifeBridge`, guardas D9 + linaje `replacesActionId`; `design-intervention-activation.spec.ts` Chromium, `vitest` 10/10, WebKit smoke sin overflow, capturas `fase-2-after/` y `fase-7a/`).
- **`/planes/[planId]/logro`, `/mantener`, `/preparar`** — **Implementada con verificación pendiente** (redirección y copy de `/mantener` corregidos y contratos HTTP verificados en `test:http`; falta E2E navegador específico de `/logro` y `/preparar` en WebKit).
- **`/explorar`, `/ambito/[territory]`** — **Cerrada y verificada** (`ExplorarClient`, `TerritoryScreen`, capturas `fase-4/`).
- **`/diagnostico/**`** — **Cerrada y verificada** en UI y gate (`DiagnosticAccessGate` -> `/fundacion`, `DiagnosticStoredScreen`, `ModuleOutro`, capturas `fase-4/` y `fase-7a/`). Exposición de «Alineación general» queda **Bloqueada por decisión metodológica** (DEC-03).
- **`/proposito`, `/proposito/hoja`, `/proposito/respuestas`** — **Cerrada y verificada** en edición, persistencia y continuidad (`DirectionScreen`, `PurposeSheet`, `PurposeAnswersScreen`, `purpose-direction.http.test.ts` 8/8, capturas `fase-4/` y `fase-7a/`). Sello formal de hoja queda **Bloqueada por decisión metodológica** (DEC-02).
- **`/ikigai`, `/ikigai/empezar`, `/ikigai/s/[sessionId]`, `/resultado`** — **Bloqueada por decisión metodológica** (DEC-01 y DEC-04) e **Implementada con verificación pendiente** (rutas HTTP 200 verificadas; `e2e/ikigai/ikigai.spec.ts` requiere alinear selector de titular antiguo `'Empieza por ordenar las piezas.'`).
- **`/perfil`, `/perfil/reevaluar`** — **Cerrada y verificada** (`MasterProfileScreen`, `ProfileEvolution`, `HumanMasteryPortrait`, `TerritoryReevaluation`, comparabilidad `comparableSnapshot`, rutina alineada, capturas `fase-5-after/` y `fase-7a/`; DEC-06 pendiente sin bloquear).
- **`/memoria` (Mi recorrido)** — **Cerrada y verificada** (`MemoryScreen`, `memory-events.ts`, `GET /journey/memory` con `closedAt` desde `PlanTransition` y `directionTotalCount`, fallos parciales honestos, «Consultar rutina» vs «Comparar versiones»; `vitest` 7/7, capturas `fase-5-after/` y `fase-7a/`).
- **`/cuenta`, `/cuenta/membresia`, `/cuenta/notificaciones`** — **Cerrada y verificada** en modo acceso anticipado (navegación activa `/cuenta/*`, canales informativos sin promesas falsas, capturas `fase-6/` y `fase-7a/`). Cobro real Mercado Pago y envío push/email productivo quedan **Bloqueadas por dependencia externa** (DEC-11).
- **Acceso, errores y rutas públicas** (`/login`, `/register`, `/forgot-password`, `/reset-password`, `not-found.tsx`, `error.tsx`, `global-error.tsx`, `(public)/**`) — **Cerrada y verificada** en existencia y renderizado local (todas las rutas públicas y legales devuelven 200). Envío real de correo de recuperación queda **Bloqueada por dependencia externa** (`RESEND_API_KEY`, DEC-11).
- **Admin operativo (`/admin/**`)** — **Implementada con verificación pendiente** (fuera del recorrido de miembros; Lab redirige a `/admin`).
- **Rutas legacy (`/fundacion?legacy=1`, `/semana/{acciones,organizar,ajustar,organizacion}`)** — **Implementada con verificación pendiente** (mantenidas sin retirar hasta cierre de cobertura total en lanzamiento).

---

## 3. Resultados de validación técnica (Paquete 7B)

- `tsc --noEmit` (`apps/api` y `apps/web`): **0 errores**.
- `npm run check:deps` (Node 22): **0 violaciones** (1407 módulos).
- `npm run test:life` (`mk_life_test`): **5/5 archivos, 74/74 pruebas en verde**.
- `npm run test:acceptance`:
  - `test:domain` (API): **42/42 archivos, 358/358 en verde**.
  - `test:components` (Web): **8/8 archivos, 75/75 en verde**.
  - `test:http` (`mk_journey_it`): **18/22 archivos, 129/133 en verde**. 4 fallos preexistentes por desfase de pruebas heredadas (sin regresiones de esta serie): `action-record-concurrency.http.test.ts:171` (clave Prisma vieja `actionId_day` en vez de `actionId_day_occurrenceKey`), `action-review.http.test.ts:383` (copy viejo de MEN-C2), `plan-design.http.test.ts:178` (copy viejo de meta), `m6-longitudinal.http.test.ts:80` (`/journey/purpose/history` devolvió 1 revisión).
- Playwright (`dev:audit`, `mk_browser_audit`):
  - `e2e/week/semana-journey.spec.ts`: **verde en Chromium y WebKit**.
  - `e2e/week/week-review-apply.spec.ts`: **verde en Chromium**.
  - `e2e/plans/design-intervention-activation.spec.ts`: **verde en Chromium**.
  - Smoke integrado de Recorridos A–F + 11 rutas públicas/legales + WebKit 390 px (0 overflow): **verde**.
  - Pendientes de alineación de fixtures E2E heredados: `e2e/cross-feature/mobile-ui-standard.spec.ts` (cuentas semilla sin Fundación confirmada bajo `MK_LIFE_SLICE=1`) y `e2e/ikigai/ikigai.spec.ts` (titular heredado en `/ikigai/empezar`).

---

## 4. Separación: cierre en acceso anticipado vs preparación para lanzamiento público

### Listo para validación humana (acceso anticipado)
- Recorrido completo de miembro: Registro -> Fundación -> Semana -> Inicio -> Planes/DesignStudio/D9 -> Revisión semanal -> Autoconocimiento/Dirección -> Perfil Maestro -> Mi recorrido -> Cuenta.
- Sin cobros ficticios, sin promesas falsas de push/correo, sin métricas ni comparaciones inventadas, y con fronteras metodológicas intactas.

### Requisitos para lanzamiento público (fuera del cierre actual)
- Configurar `RESEND_API_KEY` productivo y dominio verificado para correos de recuperación de contraseña y bienvenida.
- Implementar adaptador productivo de Mercado Pago (hoy `FakeMercadoPagoAdapter`, `NOT_IMPLEMENTED`) y validar ciclo comercial/prueba de 30 días.
- Configurar credenciales VAPID/SMTP productivas para envío real de notificaciones (hoy `sandboxMode: true`).
- Alinear los 4 tests HTTP heredados y los fixtures de `mobile-ui-standard.spec.ts` / `ikigai.spec.ts`.

---

## 5. Lista breve de validación manual (Vitto y Rafa)

1. **Hardware físico**: recorrer Inicio, Semana (Día, Agenda, Tres días, Semana, edición de sesión), DesignStudio (5 pasos), Ficha de plan y Perfil Maestro en iPhone Safari y Android Chrome reales (teclado móvil, safe areas, VoiceOver/TalkBack).
2. **Decisiones metodológicas (DEC-01 a DEC-06)**:
   - DEC-01: nombres de cruces y centro del mapa IKIGAI.
   - DEC-02: firma o permanencia editable de `/proposito/hoja`.
   - DEC-03: visibilidad de «Alineación general» en `/diagnostico/resultado`.
   - DEC-04: vínculo manual vs integrado de sesiones IKIGAI standalone.
   - DEC-05: validación de las 11 reglas provisionales de `DISENA_REDISENO.md` §12.
   - DEC-06: confirmación de D01 y D02 en Perfil Maestro.
3. **Requisitos operativos (DEC-11)**: definir fecha de activación de `RESEND_API_KEY`, Mercado Pago productivo, VAPID/SMTP y alcance de gestión de cuenta (cambio de contraseña/baja).
