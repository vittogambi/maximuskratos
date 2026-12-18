# Maximus Kratos: Roadmap Maestro de Cierre de Producto

Fuente única de verdad del cierre de producto en la rama `life/foundation-progression`, sobre el repositorio canónico `/Users/vittoriogambi/maximuskratos`.

Base de apertura: HEAD `4422a93` (18 dic 2026).

---

## 1. Decisiones de producto vigentes

### Aprobadas (18 dic 2026)

- **DEC-07 (Inicio)**: `LifeHome` es la base de `/panel`. Integra continuidad, retornos y acceso a los cuatro ámbitos cuando aportan valor, sin duplicar calendario ni insertar automáticamente la matriz completa de Perfil Maestro.
- **DEC-08 (Primera entrada)**: se mantiene `Registro -> Fundación -> Semana -> Inicio`. `/bienvenida` queda como experiencia opcional (accesible desde Cuenta), sin reiniciar configuraciones ni añadir pasos obligatorios.
- **DEC-09 (Evolución controlada de plan activo)**: evolución versionada de acciones, frecuencia y criterios de resultado dentro del mismo plan. Un cambio completo de estrategia puede cerrar el enfoque anterior y crear otro vinculado, preservando objetivos, versiones, registros, resultados e historia. Antes de bloquear edición in-place, verificar alternativa funcional para cada operación legítima.
- **DEC-10 (Sesiones protegidas `shield`)**: diferir la activación automática de `shield`. Preservar las protecciones actuales en API y frontend sin inventar disparadores automáticos.
- **DEC-11 (Alcance inicial de acceso anticipado)**: sin implementación productiva de Mercado Pago ni push nativo. No prometer capacidades inexistentes. Separar cierre funcional del producto de preparación para lanzamiento público; verificar recuperación de cuenta y registrar requisitos operativos pendientes.
- **DEC-12 (Tokens visuales)**: reconciliar `DESIGN.md` con los tokens productivos de `apps/web/styles/human-mastery.css` al cierre de fases, sin cambiar la paleta ahora.

### Pendientes de revisión metodológica (Vitto y Rafa)

No bloquean mejoras funcionales, visuales ni editoriales independientes. Preservar la semántica de las opciones de respuesta de Diagnóstico y Reevaluación; no unificar opciones que representen conceptos distintos.

- **DEC-01**: Etiquetas de cruces y centro en el mapa de IKIGAI standalone (`apps/web/features/ikigai/ikigai-circles.tsx`).
- **DEC-02**: Firma o sello formal en `/proposito/hoja` frente al estado editable actual.
- **DEC-03**: Exposición de «Alineación general» en `/diagnostico/resultado`.
- **DEC-04**: Vínculo entre sesiones IKIGAI standalone y `journey/synthesis` / cuenta.
- **DEC-05**: Revisión metodológica de las 11 reglas provisionales de Diseñar y Revisión (`DISENA_REDISENO.md` §12).
- **DEC-06**: Confirmación de D01 y D02 en Perfil Maestro (`docs/product/M10-PARA-RAFA.md`).

---

## 2. Estados de seguimiento

Estados permitidos por superficie: `No revisada`, `Auditada`, `Pendiente de decisión`, `Lista para ejecutar`, `En implementación`, `Implementada`, `Verificada`, `Cerrada`.

Una superficie solo pasa a `Cerrada` con tres evidencias diferenciadas: **código** (commit en la implementación montada), **funcional** (pruebas pertinentes y persistencia real) y **visual** (capturas inspeccionadas en móvil 390 px y escritorio 1440 px).

---

## 3. Inventario maestro de superficies

### Acceso, entrada y onboarding

- **`/login`, `/register`, `/forgot-password`, `/reset-password`** (A · Fase 6) — `AuthShell` y páginas en `apps/web/app/{login,register,forgot-password,reset-password}/`. Estado: `Auditada`. Evidencia: código. Pendiente: verificación real de recuperación de cuenta y requisitos operativos de correo (`RESEND_API_KEY`).
- **`/bienvenida`** (B · Fase 6) — `WelcomeExperience`. Estado: `Auditada`. Decisión aplicada: DEC-08 (opcional desde Cuenta).
- **`/fundacion`** (B · Fase 1/7) — `FundacionEntry` -> `FoundationV4App`. Estado: `Verificada`. Evidencia: código + `e2e/week/semana-journey.spec.ts` + capturas V12.1. Pendiente: verificación final integrada en Fase 7.
- **`/fundacion?legacy=1`** (C · Fase 6/7) — `FoundationApp`. Estado: `Auditada`. Pendiente: retiro tras validar cobertura total.
- **Redirects** (`/app`, `/bienvenido`, `/vida`, `/calendario`, `/mente`, `/cuerpo`, `/espiritu`, `/asesores`, `/ruta`, marketing legacy) (E · Fase 6) — Estado: `Auditada`. Pendiente: retirar enlaces internos a `/vida`.
- **`/prototipos/vida`, `/prototipos/experiencia`** (E · fuera de alcance) — Estado: `Cerrada` (404 sin `MK_LIFE_LAB`).

### Miembros: Inicio y Semana

- **`/panel`** (A · Fase 3) — `InicioDashboard` -> `StartDashboard` -> `LifeHome`. Estado: `Cerrada` (recorrido principal verificado; integración multi-recorrido pendiente en Fase 7). Evidencia: código (DEC-07: `LifeHome` base definitiva con continuidad, retorno, borradores y acceso a ámbitos, tokens CSS y copy `UX-WRITING.md`) + `vitest` (`start-dashboard`, `welcome-home`, `dashboard-next`: 31/31) + `tsc` + `depcruise` + 8 capturas inspeccionadas en `docs/ui/evidence/fase-3-after/` (390 y 1440 px, sin desborde horizontal).
- **`/semana` y `?vista=rutina`** (A · Fase 1) — `SemanaApp`, `WeekSurface`, `WeekPlanPanel`, `SessionEditor`, `ActionRecordSheet`, `WeekLivedView`. Estado: `Cerrada` (pendiente solo regresión final integrada en Fase 7). Evidencia: código (Paquete 1A) + `vitest` (`semana-identity`, `life-overlay`, `week-review-screen`: 26/26) + Playwright Chromium y WebKit (`e2e/week/semana-journey.spec.ts`) + capturas en `docs/ui/evidence/fase-1a/` (incluye `m-390-tres-dias.png`) y `docs/ui/evidence/fase-1a-cierre/d-1440-week-plan-panel-error.png`.
- **`/semana/revision`** (A · Fase 1) — `WeekReviewScreen`, `WeekScreenShell`. Estado: `Cerrada` (pendiente solo regresión final integrada en Fase 7). Evidencia: código (Paquete 1A) + `vitest` (`week-review-screen.test.tsx`) + Playwright Chromium (`e2e/week/week-review-apply.spec.ts`) + capturas en `docs/ui/evidence/fase-1a-cierre/{m-390-revision.png,d-1440-revision.png}`.
- **`/semana/acciones`** (C · Fase 2/6) — `CalendarScreen`. Estado: `Auditada`. Pendiente: unificar destino principal desde Planes y verificar cobertura antes de retirar.
- **`/semana/organizar`, `/semana/ajustar`, `/semana/organizacion`** (C · Fase 6) — `WeekOrganizer`, `ConfirmedWeekAdjustScreen`, `OrganizationReviewScreen`. Estado: `Auditada`.

### Miembros: Planes y DesignStudio

- **`/planes`** (A · Fase 2) — `PlansIndex`, `PlanLibrarySection`. Estado: `Cerrada` (pendiente solo regresión final integrada en Fase 7). Evidencia: código (Paquete 2A/2B) + `vitest` (`plans-screens`, `plans-cache-isolation`) + Playwright (`e2e/plans/design-intervention-activation.spec.ts`) + capturas antes/después en `docs/ui/evidence/fase-2-{before,after}/`.
- **`/disenar`, `/disenar/[planId]`** (A · Fase 2) — `DesignStudio`, `PlanDesignFlow` (pasos 1–5). Estado: `Cerrada` (pendiente solo regresión final integrada en Fase 7). Evidencia: código + `vitest` (`design-steps`) + Playwright 5 pasos + activación + capturas en `docs/ui/evidence/fase-2-before/m-390-disenar-p{1..5}.png` y `m-390-activado.png`.
- **`/planes/[planId]`** (A · Fase 2) — `PlanDetailScreen`, `PlanOutcomeContractEditor`, `PlanLifeBridge`. Estado: `Cerrada` (pendiente solo regresión final integrada en Fase 7). Evidencia: código (D9 guard + linaje `replacesActionId` + CTA único + puente unificado a `/semana?planId=`) + `vitest` + Playwright + capturas antes/después 390/1440 en `docs/ui/evidence/fase-2-{before,after}/`.
- **`/planes/[planId]/logro`, `/mantener`, `/preparar`** (B · Fase 2) — páginas y `MenA1PrioritiesWorkspace`. Estado: `Verificada` (redirección y copy de `/mantener` corregidos; verificación E2E de logro/preparar pendiente en Fase 7). Evidencia: código + captura `docs/ui/evidence/fase-2-before/m-390-mantener.png`.

### Miembros: Autoconocimiento, Diagnóstico, Propósito e IKIGAI

- **`/explorar`, `/ambito/[territory]`** (A · Fase 4) — `ExplorarClient`, `TerritoryScreen`. Estado: `Verificada` (capturas 390/1440 en `docs/ui/evidence/fase-4/`, sin desborde; integración final en Fase 7).
- **`/diagnostico/**`** (A · Fase 4) — `DiagnosticEntry`, `DiagnosticWelcome`, `DiagnosticPlayer`, `ModuleOutro`, `DiagnosticStoredScreen`, `DiagnosticAccessGate`. Estado: `Verificada` (gate a `/fundacion`, puente a `/disenar`, tokens CSS, copy sin mención técnica «Matriz v2» y estado visible en `ModuleOutro`; DEC-03 pendiente de método).
- **`/proposito`, `/proposito/hoja`, `/proposito/respuestas`** (A · Fase 4) — `DirectionScreen`, `PurposeSheet`, `PurposeAnswersScreen` (`PurposeIkigaiCross`). Estado: `Verificada` (puente a `/disenar` en `/proposito/respuestas`; capturas en `docs/ui/evidence/fase-4/`; DEC-02 pendiente).
- **`/ikigai`, `/ikigai/empezar`, `/ikigai/s/[sessionId]`, `/resultado`** (A · Fase 4) — `IkigaiContent`, `StartView`, `IkigaiPlayer`, `ResultPage`. Estado: `Auditada` (protegido sin cambios hasta DEC-01 y DEC-04).

### Miembros: Perfil Maestro y Mi recorrido

- **`/perfil`, `/perfil/reevaluar`** (A · Fase 5) — `MasterProfileScreen`, `ProfileEvolution`, `HumanMasteryPortrait`, `TerritoryReevaluation`. Estado: `Cerrada` (recorrido principal verificado; DEC-06 pendiente de método e integración final en Fase 7). Evidencia: código (comparabilidad `comparableSnapshot` en hero, contador real sin suma heterogénea en `ProfileEvolution`, alineación de conteo y horas de rutina habitual, enlace `/explorar`, copy «Mi recorrido») + `vitest` (`master-profile-compose`: 7/7) + capturas 390/1440 en `docs/ui/evidence/fase-5-after/`.
- **`/memoria`** (A · Fase 5) — `MemoryScreen`, `memory-events.ts`, `RoutineEvolutionDiff`, `GET /journey/memory`. Estado: `Cerrada` (recorrido principal verificado; integración final en Fase 7). Evidencia: código (`TERRITORY_CUT` y planes cerrados sin logro en timeline, tope de 25 revisiones de dirección, aviso honesto ante fallo parcial sin falsear vacío, copy «Mi recorrido») + `vitest` (`memory-screen`: 6/6) + capturas 390/1440 (incluye fallo parcial) en `docs/ui/evidence/fase-5-after/`.

### Cuenta, navegación, público y administración

- **`/cuenta`, `/cuenta/membresia`, `/cuenta/notificaciones`** (A · Fase 6) — `CuentaContent`, `MembershipScreen`, `NotificationPreferencesScreen`. Estado: `Verificada` (DEC-11: acceso anticipado honesto sin cobro ni push productivo; navegación activa en subrutas corregida; capturas 390/1440 en `docs/ui/evidence/fase-6/`).
- **Shell, navegación y errores globales** (D · Fase 6) — `AppShell`, `MemberSideNav`, `BottomTabBar`, `FoundationMemberGate`, `not-found.tsx`, `error.tsx`, `global-error.tsx`. Estado: `Verificada` (boundaries `error.tsx` y `global-error.tsx` creados; `member-nav.ts` corregido para `/cuenta/*` y `/diagnostico/resultado`).
- **Marketing público `(public)`** (A · Fase 6) — `/`, `/sistema`, `/manifiesto`, `/marco-central`, `/precios`, `/eventos`, `/contacto`, `/privacidad`, `/terminos`, `/ikigai`. Estado: `Auditada` (verificación final en Fase 7).
- **Admin operativo** (`/admin/**`, fuera de recorrido de miembros) (A · Fase 6) — smoke de acceso y lectura para lanzamiento. Estado: `Auditada`.
- **Admin Lab** (`/admin/lab/**`) (E · fuera de alcance) — redirige a `/admin`. Estado: `Cerrada`.

---

## 4. Prioridades activas (P0 y P1)

### P0
- **P0-01 (Fase 1)**: Mensaje histórico de días sin planificación en `WeekSurface.tsx` basado en vigencia real de la rutina y datos disponibles (incluida primera semana aplicada confirmada a mitad de semana).
- **P0-02 (Fase 1)**: Barra de navegación entre semanas en `/semana/revision` (`WeekScreenShell.tsx`).
- **P0-03 (Fase 1)**: Error recuperable en `WeekPlanPanel.tsx` y respeto de restricciones de planes pausados conservando registros históricos.
- **P0-04 (Fase 2)**: Cerrar bypass de D9 en `addAction`/`patchAction` (`journey.service.ts`) verificando alternativa funcional para cada operación legítima antes de restringir.
- **P0-05 (Fase 2)**: Unificar puente real Planes <-> DesignStudio <-> Semana (`/semana?planId=`).
- **P0-06 (Fase 5)**: Corregir veracidad de métricas en Perfil Maestro y Mi recorrido (`comparableSnapshot`, `ProfileEvolution`, tarjeta de rutina, fallos parciales en `/memoria`).
- **P0-07 (Fase 6)**: Agregar `error.tsx` y `global-error.tsx`, y resolver choque de `FoundationAccessGuard` al entrar directo a `/diagnostico`.

### P1
- **P1-01 (Fase 1)**: Mapa seguro de errores en `WeekReviewScreen`, alineación de `e2e/week/week-review-apply.spec.ts` y pruebas de casos pendientes de Semana (concurrencia, omisión, protección, conflictos, navegación rápida, Tres días, fallos de red).
- **P1-02 (Fase 1)**: Retorno de foco (`finalFocus`) en hojas de Semana y limpieza de copy residual (`UX-WRITING.md`).
- **P1-03 (Fase 2)**: `PlanOutcomeContractEditor` en todo plan abierto con contrato, redirección de `/mantener` a la ficha, copy de carga, política de `PlanActionActivityLink` al sustituir/retirar acciones, auditoría visual y mejora de las pantallas de Planes y DesignStudio.
- **P1-04 (Fase 3)**: Unificación de Inicio (`/panel`) sobre `LifeHome` (DEC-07), limpieza de código muerto, tokens CSS y copy.
- **P1-05 (Fase 4)**: Puentes opcionales a `/disenar` desde `/diagnostico/resultado` y `/proposito/respuestas`, tokens y copy en `DiagnosticStoredScreen`/`ModuleOutro`, preservando semántica de opciones metodológicas.
- **P1-06 (Fase 5)**: Integrar `territoryCuts` y planes cerrados sin logro en `/memoria`, ampliar tope de `PurposeRevision`, unificar nombre «Mi recorrido», corregir enlace `/vida` y ARIA de pestañas.
- **P1-07 (Fase 6)**: Corregir `isMemberNavActive`, `moreActive`, targets `>= 44 px`, verificación de recuperación de cuenta y requisitos operativos.

---

## 5. Paquetes de cierre y registro de evidencias

- **Fase 0 · Inventario y fuente de verdad**: `Completada` (este documento enlazado desde `docs/README.md`).
- **Paquete 1A · Cierre reducido de Semana**: `Cerrada` (código + `vitest` 26/26 + `tsc` + `depcruise` + Playwright Chromium y WebKit + capturas en `docs/ui/evidence/fase-1a-cierre/` y `docs/ui/evidence/fase-1a/m-390-tres-dias.png`). Queda para Fase 7: integración final multi-recorrido y hardware físico.
- **Paquete 2A · Planes: dominio D9 y contratos de ficha**: `Cerrada` (guardas D9 en `addAction`/`patchAction`, migración/cierre de `PlanActionActivityLink` en `closeWeek`, linaje `replacesActionId` en `PlanDetailScreen`, redirección de `/mantener`).
- **Paquete 2B · Planes y DesignStudio: auditoría visual, UX, puente a Semana y recorrido completo**: `Cerrada` (capturas antes/después 390 y 1440 px en `docs/ui/evidence/fase-2-{before,after}/`, CTA primario único en ficha, puente unificado `/semana?planId=`, copy limpio, recorrido completo E2E crear -> activar -> registrar -> bloquear mutación in-place -> ajustar versionado D9).
- **Paquete 3A · Inicio (`/panel`) sobre `LifeHome`**: `Cerrada` (DEC-07 aplicado: `LifeHome` unificado con continuidad, retorno, borrador pendiente y tarjeta compacta de Autoconocimiento; copy natural; tokens CSS; 8 capturas 390/1440 inspeccionadas en `docs/ui/evidence/fase-3-after/`).
- **Paquete 4A · Autoconocimiento, Diagnóstico, Ámbitos y Dirección**: `Cerrada` en alcance independiente de decisiones metodológicas (DEC-01 a DEC-04 respetadas, contenido metodológico y semántica de opciones intactos; gate de Fundación en `/diagnostico`, puentes opcionales a `/disenar` en `/diagnostico/resultado` y `/proposito/respuestas`, tokens y copy en `DiagnosticStoredScreen`, estado de transición en `ModuleOutro`; capturas en `docs/ui/evidence/fase-4/`).
- **Paquete 5A · Perfil Maestro y Mi recorrido**: `Cerrada` (P0-06 y P1-06 resueltos: `comparableSnapshot`, `ProfileEvolution`, rutina habitual, `TERRITORY_CUT` y planes cerrados sin logro en timeline, `take: 25` en `memory()`, manejo de fallo parcial sin vacío falso, copy «Mi recorrido» y enlace `/explorar`; 13/13 vitest + capturas 390/1440 en `docs/ui/evidence/fase-5-after/`).
- **Paquete 6A · Superficies transversales, Cuenta, Navegación y Errores**: `Verificada` en alcance central (`error.tsx`, `global-error.tsx`, `member-nav.ts`, Cuenta/Membresía/Notificaciones, Login/Forgot/404; capturas en `docs/ui/evidence/fase-6/`). Quedan los ajustes visuales residuales listados abajo y validación integrada para Fase 7.
- **Paquete 7A · Validación final integrada y cierre documental**: `Lista para ejecutar` (siguiente paquete).

### Pendientes explícitos para Fase 7 / preparación de lanzamiento público
- Verificación en hardware físico (iPhone Safari, Android Chrome, VoiceOver, TalkBack).
- Requisitos operativos de lanzamiento público: `RESEND_API_KEY` productivo para correos de recuperación de contraseña, integración real de Mercado Pago y credenciales VAPID/SMTP cuando se apruebe salir de acceso anticipado (DEC-11).
- Reconciliación final de tabla de tokens en `DESIGN.md` (DEC-12) y actualización final de `docs/ROUTE_MAP.md`.

### Observaciones visuales residuales (ajustes localizados, sin reabrir fases)
- Semana filtrada por plan (`PlanWeekStrip`): reducir altura del panel de contexto para mantener visible el calendario debajo.
- Semana filtrada por plan: no ofrecer un nuevo CTA de registro como pendiente cuando la ocurrencia ya quedó registrada.
- Ficha de plan: diferenciar duración vigente y futura en acciones ajustadas mediante D9.
- `/planes`: simplificar introducciones redundantes y conservar un único CTA principal claro.
- `/planes/[planId]`: revisar duplicidad entre «Organizar mis acciones» (cabecera) y «Organizar en Semana» (`PlanLifeBridge`).
- `/semana/revision`: simplificar títulos filosóficos, numeración decorativa (`01.`, `02.`, etc.), fechas repetidas y opciones aparentemente redundantes.
- Inicio (`/panel`): evitar duplicidad entre la acción destacada de plan y su representación en agenda; distinguir acciones semanales sin día asignado de acciones previstas para hoy; eliminar accesos equivalentes y explicaciones redundantes; simplificar copy de `QuickCaptureSheet`; verificar que «Deshacer» revierte el registro y actualiza todas sus representaciones.
- Mi vida (`/explorar`) y Ámbitos (`/ambito/[territory]`): reducir altura introductoria del diagrama en móvil (o volverlo navegación funcional sin cambiar su significado metodológico) y reducir textos redundantes o protagonismo decorativo excesivo.
- Diagnóstico (`/diagnostico/resultado`): no duplicar el CTA de Perfil Maestro; diferenciar respuestas guardadas, ámbitos explorados y lectura general disponible; verificar continuidad del parámetro `next` tras completar Fundación.
- Mi dirección (`/proposito`) y `/proposito/respuestas`: reducir altura inicial y copy repetido; ofrecer una siguiente acción coherente cuando aún no existen respuestas sin presentar «Diseñar un cambio» como sustituto obligatorio.
- IKIGAI: conservar pendiente de evidencia visual y funcional lo no probado.
- Resolución prevista: paquete transversal (Fase 6) salvo cuando afecten directamente a la fase en curso.

### Verificaciones técnicas pendientes (Fase 7 o paquete de integración)
- Vigencia temporal de acciones añadidas a planes activos.
- Integridad de mutaciones sobre acciones pasadas sin registros.
- Restricciones de planes pausados (contrato temporal completo en API y UI).
- Versionado del criterio de resultado (`outcome-contract`).
- Cobertura real de `PlanOutcomeContractEditor`.
- WebKit del recorrido completo de Planes y revisión semanal.
- Verificaciones excepcionales de Semana aún no ejecutadas en navegador.
