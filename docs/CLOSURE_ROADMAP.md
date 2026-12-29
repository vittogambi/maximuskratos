# Maximus Kratos: Roadmap Maestro de Cierre de Producto

Fuente única de verdad del cierre de producto en la rama `life/foundation-progression`, sobre el repositorio canónico `/Users/vittoriogambi/maximuskratos`.

Base de apertura: `4422a93` (18 dic 2026). Estado actual: **RC2-E (`ca7d18e`, 22 dic 2026), en cierre hacia Beta 1.0 privada** (meta: 12 ene 2027). El estándar táctil de 44 px de RC1 quedó cerrado en Chromium y WebKit; RC2 sumó refinamiento diario de Inicio/Semana/Player, búsqueda global (`Cmd/Ctrl+K`), ayuda contextual (`HelpSheet`), exportación iCalendar (`.ics`) y recuperación ante errores reales de carga. El contrato vigente de entrega y aceptación de Beta 1.0 vive en `docs/release/BETA_1_ACCEPTANCE.md` y las propuestas metodológicas provisionales en `docs/release/BETA_METHOD_DECISIONS.md`.

---

## 1. Decisiones de producto vigentes

### Aprobadas (18 dic 2026)

- **DEC-07 (Inicio)**: `LifeHome` es la base definitiva de `/panel`, integrando continuidad (`continuidad@0.1`), retorno tras ausencia, borrador pendiente y tarjeta compacta de Autoconocimiento sin duplicar calendario ni matriz 4×3.
- **DEC-08 (Primera entrada)**: `Registro -> Fundación -> Semana -> Inicio`, respetando enlaces profundos `?next=` explícitos al confirmar Fundación. `/bienvenida` ya no forma parte del recorrido.
- **DEC-09 (Evolución controlada de plan activo)**: evolución versionada de acciones, frecuencia y resultado dentro del mismo plan (`replacesActionId`, `effectiveFrom`, migración/cierre de `PlanActionActivityLink`, guardas 409 en `addAction`/`patchAction`). Un cambio completo de estrategia puede cerrar el enfoque anterior y abrir uno nuevo.
- **DEC-10 (Sesiones protegidas `shield`)**: activación automática diferida; protecciones actuales en API y frontend preservadas.
- **DEC-11 (Alcance inicial de acceso anticipado)**: sin cobro real de Mercado Pago ni push/correo productivo; canales externos representados de forma informativa sin prometer envío real.
- **DEC-12 (Tokens visuales)**: tabla semántica de `DESIGN.md` reconciliada con `apps/web/styles/human-mastery.css`.

### Propuestas provisionales de producto para Beta 1.0 (pendientes de ratificación de Rafa)

Detalle completo en `docs/release/BETA_METHOD_DECISIONS.md` (no equivalen a aprobación metodológica definitiva de Rafa ni alteran Matriz v2):

- **DEC-01**: Marco conceptual IKIGAI (García/Miralles como referencia conceptual, diagrama de 4 círculos como apoyo visual no diagnóstico).
- **DEC-02**: `/proposito/hoja` editable y evolutiva, sin firma formal obligatoria, conservando 9 componentes e histórico.
- **DEC-03**: Exposición de «Alineación general» sobre 100 en `/diagnostico/resultado` reservada de forma reversible en presentación (`BETA-05C`); scoring intacto.
- **DEC-04**: Handoff voluntario y confirmado desde IKIGAI hacia Dirección y Diseñar, estado real en Perfil Maestro e hitos en Memoria (`BETA-05C`).
- **DEC-05**: Las 11 reglas provisionales de `DISENA_REDISENO.md` §12 clasificadas individualmente para ratificación de Rafa.
- **DEC-06**: Perfil Maestro progresivo desde Fundación diferenciando información declarada, calculada y acciones registradas; D01/D02 preservados.

---

## 2. Estado final de cierre por superficie

Clasificación definitiva:
- **Cerrada y verificada**: código en rama, pruebas pertinentes y verificación visual/funcional en `dev:audit`.
- **Implementada con verificación pendiente**: funcional en rama con cobertura parcial o pruebas heredadas por actualizar.
- **Bloqueada por decisión metodológica**: depende de firma de Vitto y Rafa (DEC-01 a DEC-06).
- **Bloqueada por dependencia externa**: depende de credenciales productivas, proveedor externo o hardware físico (DEC-11).

### Recorrido de miembros
- **`/fundacion`** — **Cerrada y verificada** (`FoundationV4App`, `e2e/week/semana-journey.spec.ts` Chromium + WebKit, `npm run test:life` 74/74, continuidad `?next=` corregida).
- **`/panel` (Inicio)** — **Cerrada y verificada** en recorrido, overflow y objetivo táctil (`LifeHome` + `StartDashboard`, capturas 390/1280 en `docs/ui/evidence/fase-7d/`). El barrido de `mobile-ui-standard.spec.ts` pasa en Chromium y WebKit.
- **`/semana` y `?vista=rutina`** — **Cerrada y verificada** en recorrido y objetivo táctil (`SemanaApp`, `WeekSurface`, `WeekPlanPanel`, `PlanWeekStrip`; capturas 390/1280 en `fase-7d/`). El mismo barrido pasa en Chromium y WebKit. La prueba de reloj sigue omitida: exige un segundo servidor con día fijo.
- **`/semana/revision`** — **Cerrada y verificada** (`WeekReviewScreen`, `WeekScreenShell` con navegación de semanas, `week-review-apply.spec.ts` Chromium y WebKit, `vitest` 8/8, capturas `fase-1a-cierre/` y `fase-7a/`).
- **`/planes`, `/disenar`, `/disenar/[planId]`, `/planes/[planId]`** — **Cerrada y verificada** (`PlansIndex`, `DesignStudio`, `PlanDetailScreen`, `PlanLifeBridge`, guardas D9 + linaje `replacesActionId`; `design-intervention-activation.spec.ts` Chromium y WebKit, `vitest` 10/10, capturas `fase-2-after/` y `fase-7a/`).
- **`/planes/[planId]/logro`, `/mantener`, `/preparar`** — **Cerrada y verificada** en el recorrido del plan MEN-A1 (`design-intervention-activation.spec.ts` Chromium y WebKit: borrador de preparación, recarga, texto conservado tras cerrar la semana, formulario de logro sin enviarlo, mantenimiento visible sin confirmarlo).
- **`/explorar`, `/ambito/[territory]`** — **Cerrada y verificada** (`ExplorarClient`, `TerritoryScreen`, capturas `fase-4/`).
- **`/diagnostico/**`** — **Cerrada y verificada** en UI y gate (`DiagnosticAccessGate` -> `/fundacion`, `DiagnosticStoredScreen`, `ModuleOutro`, capturas `fase-4/` y `fase-7a/`). Exposición de «Alineación general» queda **Bloqueada por decisión metodológica** (DEC-03).
- **`/proposito`, `/proposito/hoja`, `/proposito/respuestas`** — **Cerrada y verificada** en edición, persistencia y continuidad (`DirectionScreen`, `PurposeSheet`, `PurposeAnswersScreen`, `purpose-direction.http.test.ts` 8/8, capturas `fase-4/` y `fase-7a/`). Sello formal de hoja queda **Bloqueada por decisión metodológica** (DEC-02).
- **`/ikigai`, `/ikigai/empezar`, `/ikigai/s/[sessionId]`, `/resultado`** — **Bloqueada por decisión metodológica** (DEC-01 y DEC-04). El recorrido de interfaz quedó verificado en Chromium (7C) y en WebKit (7D, 13/13): `e2e/ikigai/ikigai.spec.ts` cubre empezar, guardar, reanudar, persistir y salir.
- **`/perfil`, `/perfil/reevaluar`** — **Cerrada y verificada** (`MasterProfileScreen`, `ProfileEvolution`, `HumanMasteryPortrait`, `TerritoryReevaluation`, comparabilidad `comparableSnapshot`, rutina alineada, capturas `fase-5-after/` y `fase-7a/`; DEC-06 pendiente sin bloquear).
- **`/memoria` (Mi recorrido)** — **Cerrada y verificada** (`MemoryScreen`, `memory-events.ts`, `GET /journey/memory` con `closedAt` desde `PlanTransition` y `directionTotalCount`, fallos parciales honestos, «Consultar rutina» vs «Comparar versiones»; `vitest` 7/7, capturas `fase-5-after/` y `fase-7a/`).
- **`/cuenta`, `/cuenta/membresia`, `/cuenta/notificaciones`** — **Cerrada y verificada** en modo acceso anticipado (navegación activa `/cuenta/*`, canales informativos sin promesas falsas, capturas `fase-6/` y `fase-7a/`). Cobro real Mercado Pago y envío push/email productivo quedan **Bloqueadas por dependencia externa** (DEC-11).
- **Acceso, errores y rutas públicas** (`/login`, `/register`, `/forgot-password`, `/reset-password`, `not-found.tsx`, `error.tsx`, `global-error.tsx`, `(public)/**`) — **Cerrada y verificada** en existencia y renderizado local (todas las rutas públicas y legales devuelven 200). Envío real de correo de recuperación queda **Bloqueada por dependencia externa** (`RESEND_API_KEY`, DEC-11).
- **Admin operativo (`/admin/**`)** — **Implementada con verificación pendiente** (fuera del recorrido de miembros; Lab redirige a `/admin`).
- **Rutas legacy (`/fundacion?legacy=1`, `/semana/{acciones,organizar,ajustar,organizacion}`)** — **Implementada con verificación pendiente** (mantenidas sin retirar hasta cierre de cobertura total en lanzamiento).

---

## 3. Resultados de validación técnica (Paquete 7C)

No se repitieron `test:life`, `test:domain` ni `test:components`. Siguen los resultados de 7B: vida 74/74, dominio 358/358, componentes 75/75. En 7C, `tsc --noEmit` de API y web y `npm run check:deps` volvieron a quedar en 0 (1407 módulos).

### HTTP (`mk_journey_it`, Node 22)

Los cuatro fallos de 7B eran desfase heredado, no una regresión de este paquete. Quedaron en verde tras alinear el contrato y recompilar `dist-test`:

- Concurrencia: 1/1. La clave única pasó a `actionId_day_occurrenceKey` en `2c08928`. El test seguía pidiendo `actionId_day`.
- Diseño de plan: 7/7. El copy visible de V12.1 (`9ebe07b`) ya sustituye la etiqueta canónica. La expectativa HTTP usa «Avanzar en algo pendiente» y la acción presentada de MEN-B2. El test de unidad del pack crudo no se tocó.
- Revisión de acción: 8/8. La pantalla ya mostraba la pregunta visible de MEN-C2 y el error `INDICATOR_COHERENCE` citaba la pregunta canónica. `confirmActionReview` ahora presenta el indicador antes de citarlo.
- Historial de propósito: 5/5. `POST /journey/purpose` actualiza el borrador no confirmado desde `0e72f69`, así que dos envíos dejan una sola fila. Una dirección nueva es `POST /journey/direction`, que crea otra `PurposeRevision`. El test exige al menos dos filas y conserva los dos enunciados. El plan activo sigue vigente.

### Playwright (`dev:audit`, `mk_browser_audit`, Chromium y WebKit)

- `e2e/ikigai/ikigai.spec.ts`: verde en Chromium, incluido guardar, reanudar, persistir y salir. El titular vigente es «Descubre conexiones.»
- `e2e/plans/design-intervention-activation.spec.ts`: verde en Chromium y WebKit. Incluye preparación, logro y mantenimiento sin enviar el cierre ni el cambio de etapa.
- `e2e/week/week-review-apply.spec.ts`: verde en Chromium y WebKit.
- `e2e/cross-feature/mobile-ui-standard.spec.ts`: la cuenta entra con Fundación confirmada. Diseñar, la referencia visual del menú, el barrido público y el de cuestionario e IKIGAI quedan en verde en los motores que los ejecutan. Inicio y el barrido de miembros fallan en Chromium y WebKit: el primer control de Inicio mide 40 px y el barrido lista controles bajo 44 px en Inicio, Semana, ficha, Propósito, Memoria y Ámbitos. El navegador de días ya declara `min-width` y `min-height` de 40 px en `LivingDateStrip.module.css`. No se redimensionó. La prueba de reloj queda omitida: el stack de `MK_CLOCK_WEB` no estaba levantado.
- `e2e/week/semana-journey.spec.ts` no se repitió. Sigue el verde de 7B.

### Semántica de cumplimiento

`PlanWeekStrip` cuenta como realizada solo la sesión `DONE`. `PARTIAL` y `SKIPPED` se muestran aparte y no disparan «Realizada esta semana». Programar depende de las ubicaciones frente a `occasionsPerWeek`, no de que existan registros. Una ubicación repetida en el mismo día y hora se rechaza. El recorrido D9 comprobó «1 de 1» tras marcar la sesión de hoy. No hubo un caso de navegador para parcial o no realizada.

### Cobertura que 7C no cerró

- UI: el estándar de 44 px del barrido de miembros. Lo cierra 7D.
- Funcional de navegador: parcial y no realizada en la franja del plan. Lo cubre el test de unidad de 7D. El stack de reloj sigue fuera.
- HTTP: la suite completa no se repitió. Los cuatro archivos antes rojos sí.
- Operativa: hardware real, `RESEND_API_KEY`, Mercado Pago, VAPID/SMTP y lanzamiento público siguen fuera.

---

## 3b. Resultados de validación técnica (Paquete 7D)

Partió de `b73d47d`. No se repitieron `test:life`, `test:domain`, `test:components` ni la suite HTTP. Siguen los verdes de 7B y 7C.

### Objetivo táctil

El barrido de 7C medía controles bajo 44 px en Inicio, Semana, ficha, Propósito, Memoria y Ámbitos. La corrección agranda la superficie de pulsación y deja el glifo, el chip y el texto en su tamaño. No se subió el espaciado global ni se relajó la aserción.

- Navegación de días, «Hoy», «Mes» y «Añadir»: mínimo 44 × 44 en `LivingDateStrip` y `WeekLive`. En Semana compacta el botón «Hoy» visible es el del encabezado. El de la franja está oculto con `display: none` y no es un objetivo.
- Mapa semanal: por debajo de 375 px, siete columnas más el riel de horas no caben a 44 px dentro del margen de página sin desbordar ni solaparse. Ahí el ancho sigue exento y la altura no. Desde 375 px cada columna es `minmax(44px, 1fr)` con 2 px de separación. Medido: 44 px a 375 y 52 px a 430.
- Ficha: la franja de días usa el ancho del contenido de la página (`margin-inline: -18px`) para llegar a 44 px desde 375 sin `min-width` que desborde a 320.
- Inicio, filtros de Memoria, enlaces de Memoria y Ámbitos, y el resumen de Propósito: alto de pulsación 44 px. El único resto del segundo barrido fue «1 actividad anterior», que pasó de 40 px a 44 px.
- Semana deja de anidar un segundo `<main>` dentro del shell. El contenedor conserva la clase de layout.

A 375 y 430, Inicio, Semana, ficha, Propósito, Memoria y Ámbitos no desbordan y no dejan controles bajo 44 px. Capturas de esas superficies en 390 y 1280: `docs/ui/evidence/fase-7d/`.

### Cumplimiento de la franja

No existe un registro `NOT_DONE`. La no realizada persiste como `SKIPPED` y se lee «no realizada». `apps/web/test/plan-week-strip.test.tsx` (4/4) cubre `SKIPPED`, `PARTIAL` y `DONE`: solo `DONE` muestra «Realizada esta semana»; parcial y no realizada dejan el conteo en 0/1 y permiten marcar hoy; programar sigue disponible mientras queden ubicaciones libres y desaparece cuando la acción ya tiene las suyas.

### Stack de reloj

`Semana con reloj` no es un defecto de producto. El test solo corre si `MK_CLOCK_WEB` (por defecto `http://127.0.0.1:3011`) responde. Hace falta una segunda API (`PORT=4011`, `MK_CLOCK_DAY=2026-11-23`, base `mk_browser_audit`) y un segundo Next en 3011, y después resembrar, porque marca una ocasión como hecha. La API de auditoría usa el reloj real de Santiago. No se levantó ese stack ni se refactorizó el reloj. El camino de marcar la sesión de hoy con reloj real ya queda en `design-intervention-activation` («1 de 1»). En esta corrida la prueba queda omitida en Chromium y WebKit.

### Playwright, tipos y dependencias (este árbol)

- `mobile-ui-standard.spec.ts`, ambos motores, 11,9 min: 10 en verde, 3 omitidas (menú visual solo Chromium, reloj en ambos). El único fallo de esa pasada fue Diseñar en Chromium: la primera compilación de `/disenar/[planId]` tardó 165,6 s y la navegación 261 s, por encima de los 180 s del test. WebKit pasó el mismo caso en 13,7 s. Repetición aislada en Chromium, con la ruta ya compilada: 15,4 s, verde.
- Barrido de miembros: 1,8 min en Chromium y 1,5 min en WebKit, sin controles bajo 44 px.
- `e2e/ikigai/ikigai.spec.ts` en WebKit: 13/13 en 52,5 s. Incluye guardar, reanudar, persistir y salir.
- Vitest en `apps/web`: `plan-week-strip` 4/4, `direction-continuity` 3/3, `memory-screen` 7/7.
- `tsc --noEmit` de API y web: 0. `npm run check:deps`: 0 (1408 módulos, 4462 dependencias).

### Lo que 7D no cierra

- DEC-01 a DEC-06.
- Hardware físico.
- `RESEND_API_KEY`, Mercado Pago productivo, VAPID/SMTP y lanzamiento público.
- El stack de reloj descrito arriba.

---

## 4. Separación: cierre en acceso anticipado vs preparación para lanzamiento público

### Listo para validación humana (RC1, acceso anticipado)
- Recorrido completo de miembro: Registro, Fundación, Semana, Inicio, Planes, DesignStudio, Revisión semanal, Autoconocimiento, Dirección, Perfil Maestro, Mi recorrido y Cuenta.
- El barrido móvil de 44 px pasa en Chromium y WebKit. IKIGAI pasa en WebKit.
- Sin cobros ficticios, sin promesas falsas de push o correo, sin métricas ni comparaciones inventadas, y con fronteras metodológicas intactas.

### Requisitos para lanzamiento público (fuera del cierre actual)
- Configurar `RESEND_API_KEY` productivo y dominio verificado para correos de recuperación de contraseña y bienvenida.
- Implementar adaptador productivo de Mercado Pago (hoy `FakeMercadoPagoAdapter`, `NOT_IMPLEMENTED`) y validar ciclo comercial/prueba de 30 días.
- Configurar credenciales VAPID/SMTP productivas para envío real de notificaciones (hoy `sandboxMode: true`).
- El stack de reloj de `mobile-ui-standard.spec.ts` sigue sin ejecutarse: requiere un segundo proceso con `MK_CLOCK_DAY=2026-11-23` y una resiembra posterior. No es un defecto de la pantalla.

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
