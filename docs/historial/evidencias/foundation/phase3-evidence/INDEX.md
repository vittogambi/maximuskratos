# Fase 3: Semana habitual y real en el producto de miembro

Rama `life/phase3-week` desde `efcf61d` (`life/phase2c-integration`).
Worktree `/Users/vittoriogambi/maximuskratos-life-phase3`.
Base local `mk_life_phase3` en `127.0.0.1:5433`. Reloj `MK_CLOCK_DAY=2026-12-07`.

No hay merge del árbol original, ni de `main`, ni despliegue. El árbol original sigue en `41434f4` con 145 rutas sucias. `mk_life_phase1`, `mk_life_phase2c` y `mk_life_phase2c_prelife` permanecen.

## A. Rama, worktree y commit

| Campo | Valor |
| --- | --- |
| Rama | `life/phase3-week` |
| Punto de partida | `efcf61d` Fase 2C |
| Worktree | `/Users/vittoriogambi/maximuskratos-life-phase3` |
| Árbol original | `/Users/vittoriogambi/maximuskratos`, `pilot/domain-f1-m1-gate`, `41434f4`, 145 rutas sucias |
| API local | `http://127.0.0.1:4050` |
| Web candidato | `http://127.0.0.1:3053` (`next dev`, flags encendidos, sin `MK_LIFE_LAB`) |
| Compilado cerrado | `http://127.0.0.1:3051` |
| Compilado abierto | `http://127.0.0.1:3052` |
| distDir | `.next-life-phase3` (dev), `.next-life-phase3-gate` (build) |

Commit de este cierre: `9f4bd30a14c562f2f65c95e0f6f13d877055aa2d`. No sobrescribe `efcf61d`, `12ff650`, `228d65b` ni `bb7d274`.

## B. Ruta de Semana y compatibilidad

Entrada principal: `/semana` dentro de `(member)` (AppShell, PWA, safe area, tab Semana).

Cuando el corte está encendido y no hay `planId`, `dia`, `hora` ni `semana`, `/semana` monta la superficie Life. Si alguno de esos parámetros está presente, se muestra el calendario WeekPlan con una nota hacia la organización personal.

`/semana/acciones` es el acceso explícito a las acciones de planes (WeekPlan). No se mezclan minutos ni se escribe en ambos modelos.

`/vida` queda fuera de `(member)`. Con flags apagados responde 404 real. Con flags encendidos redirige 307 a `/semana`.

Confirmación de fundación termina en `/semana`.

## C. Componentes reutilizados

De Fundación V4 y el laboratorio 2A, en producto:

- `WeekBoard` (día, semana, tres días). En la rutina habitual `sessionEdit={false}`: no ancla COUNT en la política.
- `RealWeek` (distribución, agenda, tres días, ficha de sesión).
- `InsightScreen` (análisis temporal, D11).
- `InventoryScreen`, `ConflictSheet`, `LineSheet`, `ClockField`, `TypeMark`.
- `BottomSheet`, `Button`, `ButtonLink`, `AppShell`.

No se reconstruyó el calendario desde cero. No hay botones sin operación.

## D. Contratos habitual y real

Habitual: `GET /life/template`. No materializa. Cifras de plantilla de 168 h nominales. Políticas CLOCK, DAY, COUNT, WEEKLY_HOURS, WINDOW. Compromiso Irrenunciable, Obligatorio, Deseable, Prescindible. Indicadores en `LifeMetricConfig`, sin ocupación ni ocurrencias.

Real, semana del reloj: `POST /life/weeks/open` (solo la semana actual). `GET /life/snapshot` no escribe. `GET /life/week?weekStart=` para otras semanas: VIRTUAL (pasado no materializado, sin INSERT), FORECAST (futuro, solo lectura), REALIZED (persistida).

Excepciones: `POST .../place|move|unanchor|cancel` con `exception: true`. Identidad `activityId`, `occurrenceId`, `slot`. Día sin hora permitido. Cancelación no se reconstituye ni se muestra como realizada.

`v4ScheduleToDoc` en web coincide con el puente de la API: un ancla horaria de gimnasio es CLOCK más COUNT restante.

## E. Coexistencia con WeekPlan

WeekPlan, PersonalPlan, PlanAction, ActionRecord, historial, revisión anterior, vigencias y M12/M13 se conservan. La fuente de verdad de actividades personales es LifeActivity / LifePolicyVersion / LifeOccurrence / LifeWeekRealization. No hay escritura dual. No hay PlanActivityLink. El tiempo de ambos modelos no se suma. Las acciones de planes se abren en `/semana/acciones`.

## F. Guard, autenticación y laboratorio

`FoundationAccessGuard` (servidor) + `JwtAuthGuard` + `LifeSliceGuard`. Sin gracia ni bypass por planes activos. Administradores exentos. `MK_LIFE_LAB=1` omite fundación solo en procesos autorizados.

`GET /life/foundation/access`: 404 con corte web encendido es `mismatch`, no autorización al producto anterior. Estados: off, blocked, allowed, admin, unauthenticated, error, mismatch. Sin spinner infinito.

Laboratorio `/prototipos/vida`: 404 sin `MK_LIFE_LAB`. El usuario normal no ve Lab, fixtures ni identificadores técnicos. El laboratorio no se eliminó.

`/vida` ya no depende de un layout cliente para el 404.

## G. Recorrido principal

Cuenta real vía A–H. Plantilla: 6 temporales, 1 indicador, 1 deseo, 43 h con horario, 66 h flexibles, 109 h totales, 125 h sin bloque. `realizationCount` 0 al consultar la plantilla. `openWeek` explícito. Gimnasio 60 / 120 / 180. Mover sesión: mismos activityId, occurrenceId y slot; política habitual intacta. Cancelación persistida. Pasado y previsión sin nuevas realizaciones. Acceso a acciones de planes.

Playwright `e2e/life-phase3.spec.ts`: 6 passed (incluido compilado cerrado).

## H. Persistencia e identidad

Tras recargar, la ocurrencia de gimnasio conservó `data-activity-id`, `data-occurrence-id` y `data-slot`. La plantilla siguió en 43 h. Suites de persistencia cubren ancla, desancla, cancelación, mixto, turno nocturno y plantilla sin materializar.

## I. Historial y previsiones

Semana pasada no materializada: modo VIRTUAL, copia de historial, sin INSERT. Previsión futura: FORECAST, solo lectura. `realizationCount` no aumenta al consultarlas. Semana actual: botón Esta semana.

## J. Pruebas y regresiones

| Suite | Resultado |
| --- | --- |
| `apps/api` `vitest.life.config.ts` | 73 passed |
| `apps/web` foundation-access, life-schedule-map, life-slice-gate | 6 passed |
| `e2e/life-phase3.spec.ts` | 6 passed |
| `apps/web` vitest completo | 607 passed, 2 skipped, 1 fail preexistente `phase6b-hardening.test.tsx` (copy de revisión de semana, fuera de Semana Life) |
| Matriz `legacy-catalog-diff.test.ts` | ENOENT `docs/philosophy/260529-FORMULARIOS-X-PASO.xlsx` porque `docs/` está en `.gitignore`. Reproducido sobre esta baseline. No se tocó scoring. Pendiente de reproducibilidad antes del despliegue. |

Trazabilidad breve: identidad y vigencias (`life-persist`, e2e move/reload), cancelación (`life-persist`, e2e), mixto y gimnasio 60/120/180 (`life-domain`, persist, e2e), lecturas virtuales (`readWeek` + e2e), guard (`life-foundation.db` con `MK_LIFE_LAB` aislado, e2e miembro/admin/sesión), aislamiento de lab y `/vida` (e2e + curl 3051/3053), WeekPlan (`/semana/acciones`).

## K. Grabaciones y capturas

En `docs/historial/evidencias/foundation/phase3-evidence/`, viewports 320, 390, 430 y 1280, no full page salvo donde se indica.

`01` tiempo de fundación, `02` habitual 390, `03` semana real abierta, `04` sesión movida, `05` habitual intacta, `06` cancelación, `07` historial, `08` previsión, `08b` tres días, `08c` cuadrícula semanal, `08d` análisis, `09` acciones de planes, `10` habitual 320/430/1280, `11` miembro bloqueado, `12` admin. `recorrido-ah.webm` cuando el runner lo copió.

## L. Build, gates y URL local

Arranque: `scripts/life-phase3-assert-db.sh` (exige `127.0.0.1:5433` / `mk_life_phase3`) y las variables de `scripts/life-phase3-up.sh`.

| Origen | Flags | `/fundacion` | `/vida` | `/prototipos/vida` | `/semana` |
| --- | --- | --- | --- | --- | --- |
| 3053 dev | on, sin lab | 200 | 307 `/semana` | 404 | 200 Life |
| 3051 compile | off | 404 | 404 | 404 | 200 WeekPlan |
| 3052 compile | on, sin lab | 200 | 307 `/semana` | 404 | 200 Life |

`/semana` con flags apagados no es 404: es el calendario anterior. Un 404 de ruta inexistente no se usó como evidencia de aislamiento.

API `http://127.0.0.1:4050/health` 200. JWT `life-phase3-*-secret-min-32-chars-x`. No se heredó `NODE_ENV=production` en el arranque de desarrollo.

## M. Limitaciones y deudas

- LifeExecution, MetricBucket, MetricEntry, registro diario, PlanActivityLink, revisión semanal nueva, navegación definitiva Hoy / Semana / Planes / Mi vida, PWA administrativa y backfill masivo: fuera de alcance.
- La distribución COUNT en la semana real a veces necesita reconsultar después de un POST si el AppShell navega a `/semana` sin query. El producto reabre con `?vista=reloj`.
- Matriz `legacy-catalog-diff` depende de un xlsx ignorado por Git.
- `phase6b-hardening.test.tsx` falla por copy de revisión de semana, ajeno a este corte.
- No se implementó deshacer cancelación. No hay LifeExecution.

## N. Contrato breve para Fase 4

Hoy y ejecución personal sobre `DiagnosticContract` de vida ya persistida. Una sola fuente Life. Registrar lo hecho sin convertir la cancelación en ejecución. MetricEntry cuando existan operaciones. No devolver el foco a la Matriz. No dual-write con WeekPlan hasta PlanActivityLink. No merge con main en esta fase.
