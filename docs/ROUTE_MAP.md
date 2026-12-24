# Mapa de rutas

Fuente vigente para saber qué está montado. Una ruta de Next.js manda sobre un componente que solo aparece en un import o en un test.

El prefijo HTTP de la API es `/api/v1`. En local, el navegador llama a `/api/v1/*` y Next lo reescribe hacia `http://localhost:4000`.

Flag de vida: `lifeSliceEnabled()` en el servidor. Con `MK_LIFE_SLICE=1`, `MK_LIFE_DATABASE=mk_life_phase3` y `DATABASE_URL` local en el puerto 5433, el ciclo de Fundación y Semana está activo. En el cliente, sin variables `NEXT_PUBLIC_`, esa función no se enciende sola: las páginas de servidor pasan el resultado.

## Recorrido de miembros

| Superficie | URL | Entrada | Componente activo | Flag | Cliente | API | Persistencia | Tests |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Bienvenida | `/bienvenida` | `apps/web/app/bienvenida/page.tsx` | `WelcomeExperience` | Si Fundación está pendiente, `FoundationMemberGate` en `(member)/layout.tsx` manda a `/fundacion`. `AppShell` redirige a `/bienvenida` solo si la introducción sigue `unseen` y Fundación no está confirmada. | `lib/api.ts` | `PATCH /auth/me/welcome` en `AuthController` | Preferencia en `User` | `welcome-home.test.ts`, `welcome-state.test.ts` |
| Fundación | `/fundacion` | `apps/web/app/fundacion/page.tsx` | `FundacionEntry` monta `FoundationV4App` | `?legacy=1` monta `FoundationApp`, en `features/foundation/legacy/` | `features/foundation/foundation-client.ts`, `lib/foundation-access.ts` | `FoundationController`: `GET/PUT/POST /life/foundation` | `LifeFoundation`, `LifeFoundationDraft`, `LifeActivity`, `LifePolicyVersion` | `npm run test:life` (`life-foundation.db.test.ts` en `mk_life_test`), `foundation-draft-saver.test.ts`, `e2e/week/semana-journey.spec.ts` |
| Inicio | `/panel` | `apps/web/app/(member)/panel/page.tsx` | `InicioDashboard` y, con vida activa, `StartDashboard` más `LifeHome` | `lifeEnabled` desde el servidor | `lib/journey-api.ts`, `lib/life/life-client.ts` | `GET /journey/dashboard`, `GET /life/template`, `GET /life/snapshot` | `PersonalPlan`, `LifeActivity`, `LifeOccurrence`, `DailyReflection` | `start-dashboard.test.tsx`, `home-today.test.ts` |
| Semana | `/semana` | `apps/web/app/(member)/semana/page.tsx` | Con el flag: `SemanaApp` y `WeekSurface`. Sin el flag: `CalendarScreen`. La rutina habitual no tiene ruta propia: es `SemanaApp` con `?vista=habitual` (acepta `?vista=rutina`). Exportar calendario abre un sheet en la misma pantalla. | `lifeSliceEnabled()` | `lib/life/life-client.ts`, `lib/life/life-overlay.ts`, `lib/life/calendar-export-api.ts` | `LifeController`: `/life/template`, `/life/week`, `/life/calendar-export`, `/life/calendar-export/preview`, `/life/occurrences/:id/*` | `LifeOccurrence`, `LifeWeekRealization`, `LifeCommand`, `WeekPlan` | `npm run test:life` (`life-persist.db.test.ts` en `mk_life_test`), `life-overlay.test.ts`, `calendar-export.test.ts`, `e2e/week/semana-journey.spec.ts` |
| Sesión | Sheet dentro de `/semana` | `SemanaApp` | `SessionEditor` | Movimiento con revisión CAS. `SemanaApp` escribe `POST /life/occurrences/:id/place`, `unanchor` y `cancel`. | `lib/life/life-client.ts`, `features/week/life-save.ts` | `/place` en la sesión. `/move` queda en `NextWeekAdjustCard`, dentro de la revisión. | `LifeOccurrence.revision` | `npm run test:life` (`life-persist.db.test.ts` en base desechable `mk_life_test`, no usa `mk_life_phase3`). |
| Acciones de plan en el calendario | `/semana/acciones` | `apps/web/app/(member)/semana/acciones/page.tsx` | `CalendarScreen` | Sigue montado con el flag de vida. No es el calendario de Semana. | `lib/journey-api.ts` | `GET /journey/calendar`, `POST /journey/records` | `ActionRecord`, `PlanAction` | `m8-calendar-experience.test.ts` |
| Organizar, ajustar, revisar organización | `/semana/organizar`, `/semana/ajustar`, `/semana/organizacion` | páginas en `app/(member)/semana/` | `WeekOrganizer`, `ConfirmedWeekAdjustScreen`, `OrganizationReviewScreen` | Heredadas y alcanzables | `lib/week-plan-api.ts` | `WeekPlanController` `/journey/week-plans` | `WeekPlan`, `WeekPlanSnapshot` | `week-organizer.test.tsx`, `week-plan.http.test.ts` |
| Revisión | `/semana/revision` | `apps/web/app/(member)/semana/revision/page.tsx` | `WeekReviewScreen` | Lee vida y planes | `lib/journey-api.ts`, `lib/intervention-api.ts`, `lib/life/life-records-api.ts` | `/journey/weeks`, `/journey/intervention/.../week-review`, `/life/week-reviews` | `WeekReview`, `LifeWeekReview`, `ActionRecord` | `week-review-screen.test.tsx`, `e2e/week/week-review-apply.spec.ts` |
| Planes | `/planes`, `/planes/[planId]` | `planes/page.tsx`, `planes/[planId]/page.tsx` | `PlansIndex`, `PlanDetailScreen` | Banco en `PlanLibrarySection` | `lib/plans-cache.ts`, `lib/journey-api.ts` | `GET /journey/plans`, `GET /journey/templates` | `PersonalPlan`, `PlanAction` | `plans-screens.test.tsx`, `plans-cache-isolation.test.ts` |
| Logro y mantenimiento | `/planes/[planId]/logro`, `/planes/[planId]/mantener` | páginas del segmento | Formularios de la propia página | Etapa del plan | `lib/journey-api.ts` | `POST /journey/plans/:id/evidence`, `/achievement`, `/transition` | `PlanEvidence`, `PlanTransition` | `plan-achievement.http.test.ts`, `e2e/plans/design-intervention-activation.spec.ts` |
| Preparar prioridades | `/planes/[planId]/preparar` | `planes/[planId]/preparar/page.tsx` | `MenA1PrioritiesWorkspace` | Query `territorio`, `weekStart` | `lib/intervention-api.ts` | `InterventionController` week-prep | `PlanWeekPreparation` | `men-a1-prep.test.ts`, `e2e/plans/design-intervention-activation.spec.ts` |
| DesignStudio | `/disenar`, `/disenar/[planId]` | `disenar/page.tsx`, `disenar/[planId]/page.tsx` | `DesignStudio` y `PlanDesignFlow` (`StepChange`, `StepResult`, `StepStrategy`, `StepActions`, `StepReview`) | Query `territorio` | `lib/intervention-api.ts` | `POST /journey/intervention/:territory/designs`, `POST .../activate` | `PersonalPlan`, `PlanAction`, `ActionSchedule` | `design-steps.test.tsx`, `plan-design.http.test.ts`, `e2e/plans/design-intervention-activation.spec.ts` |
| Seguimiento | Sheets en Inicio y Semana | `LifeHome`, `SemanaApp`, `PlanDetailScreen` | `ActionRecordSheet`, `QuickCaptureSheet`, `WeekLivedView`, `ActionReviewPanel` | Registro explícito | `lib/life/life-client.ts`, `lib/life/life-records-api.ts`, `lib/journey-api.ts` | `POST /journey/records`, `POST /life/activity-logs`, `POST /life/reflections` | `ActionRecord`, `LifeActivityLog`, `DailyReflection` | `action-record-concurrency.http.test.ts` |
| Ámbitos | `/explorar`, `/ambito/[territory]` | `explorar/page.tsx`, `ambito/[territory]/page.tsx` | `ExplorarClient`, `TerritoryScreen` | Ninguno de vida | `lib/journey-api.ts` | `GET /journey/intelligence`, `GET /journey/territories/:territory` | `Response`, `PersonalPlan`, `CoreReading` | `e2e/cross-feature/dashboard-ambitos.spec.ts` |
| Perfil Maestro | `/perfil`, `/perfil/reevaluar` | `perfil/page.tsx`, `perfil/reevaluar/page.tsx` | `MasterProfileScreen`, `TerritoryReevaluation` | Ninguno | `lib/journey-api.ts` | `GET /journey/intelligence` y `GET /journey/reevaluation/:territory`. `GET /diagnostic/profile` lo usa el panel de fundador en `InicioDashboard`, no el perfil. | `MasterProfile`, `ScoreSnapshot` | `master-profile-compose.test.ts`, `profile-reliability.http.test.ts` |
| Mi recorrido | `/memoria` | `memoria/page.tsx` | `MemoryScreen` | Ninguno | `lib/journey-api.ts`, `lib/life/life-client.ts` | `GET /journey/memory`, `GET /life/routine-snapshots` | `LifeRoutineSnapshot`, `WeekReview`, `PlanEvidence` | `memory-screen.test.tsx` |
| Propósito | `/proposito`, `/proposito/hoja`, `/proposito/respuestas` | páginas en `proposito/` | `DirectionScreen`, `PurposeSheet`, `PurposeAnswersScreen` | Ninguno | `lib/journey-api.ts` | `JourneyController` `/journey/direction`, `/journey/purpose`, `/journey/synthesis` | `DirectionVersion`, `PurposeRevision` | `direction-cycle.http.test.ts`, `purpose-synthesis.test.ts` |
| Cuenta | `/cuenta`, `/cuenta/membresia`, `/cuenta/notificaciones` | páginas en `cuenta/` | `CuentaContent`, `MembershipScreen`, `NotificationPreferencesScreen` | Ninguno | `lib/api.ts`, `features/account/billing-api.ts`, `features/notifications/notifications-api.ts` | `AuthController`, `BillingController`, `NotificationsController` | `User`, `Subscription`, `NotificationPreference` | `auth-session-contract.test.ts`, `notifications.test.ts` |
| Búsqueda y ayuda | Sheet global (`Cmd/Ctrl+K`) y botón Ayuda | `AppShell`, `AppTopBar`, `LifeHome`, `SemanaApp` | `GlobalSearch`, `HelpSheet` en `features/search/` | Gated por acceso Fundación | `lib/foundation-access.ts`, `lib/plans-cache.ts` | Lectura de acceso Fundación y lista de planes | Ninguna nueva | `search-commands.test.ts` |

Layout de miembros: `apps/web/app/(member)/layout.tsx` monta `AppShell` y `FoundationMemberGate`. Si la Fundación no está confirmada, las rutas de miembros vuelven a `/fundacion`.

`e2e/cross-feature/mobile-ui-standard.spec.ts` entra con Fundación confirmada. Inicio, Semana, Diseñar y los barridos público, de miembros y de cuestionario pasan en Chromium y WebKit. La prueba de reloj sigue omitida: pide un segundo servidor con `MK_CLOCK_DAY`. `e2e/ikigai/ikigai.spec.ts` pasa también en WebKit.

## Diagnóstico, IKIGAI, acceso, marketing y admin

| Superficie | URL | Entrada | Componente activo | API | Persistencia | Tests |
| --- | --- | --- | --- | --- | --- | --- |
| Diagnóstico | `/diagnostico`, `/diagnostico/bienvenida`, `/diagnostico/modulo/[moduleSlug]/pregunta`, `/diagnostico/outro/[moduleSlug]`, `/diagnostico/resultado` | `apps/web/app/diagnostico/` | `DiagnosticEntry`, `DiagnosticWelcome`, `DiagnosticPlayer`, `QuestionCard`, `DiagnosticStoredScreen` | `DiagnosticController` `/diagnostic/*` | `DiagnosticSession`, `Response`, `ScoreSnapshot`, `MasterProfile` | `diagnostic-welcome.test.tsx`, `diagnostic-stored.test.tsx`, `player-rail.test.tsx`, `e2e/diagnostic/phase52-question-matrix.spec.ts` |
| IKIGAI público | `/ikigai` | `apps/web/app/(public)/ikigai/page.tsx` | Contenido de marketing | Ninguno de sesión | Ninguno | Barrido público `mobile-ui-standard.spec.ts` |
| IKIGAI sesión | `/ikigai/empezar`, `/ikigai/s/[sessionId]`, `/ikigai/s/[sessionId]/resultado` | `apps/web/app/ikigai/` | `StartView`, `IkigaiPlayer`, `ResultPage` | `IkigaiController` `/ikigai/*` | `IkigaiSession`, `IkigaiResultSnapshot`, `IkigaiExperiment` | `e2e/ikigai/ikigai.spec.ts` (Chromium + WebKit), `ikigai-ui.test.ts` |
| Acceso | `/login`, `/register`, `/invitar`, `/forgot-password`, `/reset-password` | `apps/web/app/login` y hermanos | Formularios con `AuthShell`. `/invitar` no consume el token; lo pasa a `sessionStorage` y lo retira de la URL antes de `/register`. | `GET /auth/admission`, `POST /auth/login`, `/auth/register`, `/auth/refresh` | `User`, `RefreshToken`, `BetaInvitation` | `auth-session-contract.test.ts`, `foundation-access.test.ts`, barrido público |
| Marketing | `/`, `/sistema`, `/manifiesto`, `/marco-central`, `/precios`, `/eventos`, `/contacto`, `/privacidad`, `/terminos` | `apps/web/app/(public)/` | Contenido en `components/pages` (HTTP 200 verificado; `/contacto` usa `POST /leads`, `/precios` lee `/billing/plans`) | `POST /leads` en contacto | `Lead` | Barrido público `mobile-ui-standard.spec.ts` |
| Errores globales | `404` y errores inesperados | `apps/web/app/not-found.tsx`, `error.tsx`, `global-error.tsx` | Pantallas recuperables Human Mastery | Ninguno | Ninguno | `phase6b-hardening.test.tsx` |
| Admin y Superadmin | `/admin`, `/admin/users`, `/admin/users/[userId]/recorrido`, `/admin/leads`, `/admin/planes`, `/admin/alertas`, `/admin/acceso-beta`, `/admin/operadores`, `/admin/auditoria`, `/admin/sistema` | `apps/web/app/admin/` | `AdminDashboardPage`, `AdminUsersPage`, `MemberDossierScreen` + `RecorridoScreen`, `AdminLeadsPage`, `AdminPlanesPage`, `AlertasPage`, `AdminAccesoBetaPage`, `AdminOperadoresPage`, `AdminAuditoriaPage`, `AdminSistemaPage` | `AdminController` (stats, users/leads, overview/life/plans/timeline/notes/password-reset, beta-invitations, operators/candidates/role, audit-logs, system), `MemberJourneyController`, `AdminBillingController` | `User`, `Lead`, `Plan`, `QuestionnaireAlert`, `AdminAccessLog`, `AdminAccountNote`, `BetaInvitation` | `admin-rbac.test.ts`, `admin-operational.test.ts`, `admin-operational-ui.test.tsx`, `admin-recorrido.test.tsx`, `admin-rbac.http.test.ts`, `admin-journey.http.test.ts`, `e2e/admin/beta-03-admin.spec.ts`, `e2e/admin/beta-04-admin.spec.ts` |

## Redirects que siguen activos

Definidos en `apps/web/next.config.ts` o en la propia página:

- `/calendario` hacia `/semana`.
- `/vida` hacia `/semana`.
- `/mente`, `/cuerpo`, `/espiritu`, `/asesores` y `/ruta` hacia `/panel`.
- `/bienvenido` hacia `/panel`.
- `/app` resuelve la sesión y entra al producto o a `/login`.
- `/prestaciones` hacia `/sistema`. `/quienes-somos` y `/porque-mk` hacia `/manifiesto`. `/base-conceptual` hacia `/marco-central`.

## Legacy que todavía se monta

No está muerto. Sigue en un recorrido real, aunque no sea el principal.

- `FoundationApp` y las pantallas `ActivitySheet`, `InventoryScreen`, `ReviewScreen`, `SetupScreen`, `WeekBoard`, todas en `apps/web/features/foundation/legacy/`: solo con `/fundacion?legacy=1`.
- `CalendarScreen`: calendario de `/semana` cuando el flag de vida está apagado, y pantalla de `/semana/acciones` aunque el flag esté encendido.
- `WeekOrganizer` y las pantallas de `/semana/organizar`, `/semana/ajustar` y `/semana/organizacion`: edición de `WeekPlan`, distinta de `WeekSurface`.

## Alcanzable por import o test, no montado en el recorrido

No los trates como la pantalla vigente.

- `PlansScreen`, `PurposeScreen` y `ExcelProfile` se retiraron. El recorrido usa `PlansIndex`, `DirectionScreen` y `MasterProfileScreen`.
- `app/prototipos/vida`: `/prototipos/vida` responde 404 si falta el slice o `MK_LIFE_LAB`.
- `app/prototipos/experiencia`: `/prototipos/experiencia` responde 404 si falta el slice o `MK_LIFE_LAB`, igual que `/prototipos/vida`. Los componentes siguen en disco.
- El producto no importa esos módulos. No son el recorrido.
