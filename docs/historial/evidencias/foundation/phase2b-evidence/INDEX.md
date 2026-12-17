# Fase 2B: fundación persistente, confirmación transaccional y guard

Rama `life/phase2b-foundation` desde `228d65b` (`life/phase2a-habitual`).
Base local `mk_life_phase1` en `127.0.0.1:5433`. Reloj `MK_CLOCK_DAY=2026-12-07`.
Superficie experimental `/prototipos/vida`. No hay merge del árbol sucio original ni reset de sus 145 rutas.

El candidato reutiliza Fundación V4 y el dominio de Fases 1 y 2A. El borrador no escribe actividades, políticas ni ocurrencias. La confirmación es una transacción. `openWeek` sigue siendo la única materialización de una semana real.

## A. Commit y rama

Tras este cierre: rama `life/phase2b-foundation`. Baseline de Fase 2A intacta en `228d65b`. Fases 1 y 2A conservadas en el historial.

## B. Modelo persistente del borrador

Migración aditiva `20261210190000_life_phase2b_foundation`. No altera columnas existentes.

| Tabla | Responsabilidad |
| --- | --- |
| `life_foundation_drafts` | Un borrador por usuario: JSON versionado, revisión, `schema_version`, `updated_at`. |
| `life_foundations` | Fundación confirmada: `confirmed_at`, revisión del borrador, mapeo provisional → definitivo. |
| `life_metric_configs` | Configuración de indicadores (agua, pasos, cafeína, duración de sueño). No es `LifeActivity`. |

El JSON del borrador (`schemaVersion` 1) guarda paso, vista, día enfocado, actividades con identidades estables, programación V4, deseos, compromiso, seguimiento, ámbito opcional, indicadores, grupos omitidos, aceptación de sobrecarga y el hash de planificación que la invalida.

No es la fuente de verdad del dominio de vida. No usa `ASPIRATIONAL` para una habitual sin configurar. Seleccionar un chip no crea `LifeActivity`. Guardar el borrador no crea políticas ni ocurrencias.

`PUT /life/foundation/draft` exige `expectedRevision`. Una revisión antigua responde `CONFLICT_REVISION`. El autoguardado del cliente coalese peticiones, no marca `data-saved` si el servidor no confirma, y al 409 reintenta el estado local más reciente con la revisión nueva (hasta 5 veces; después recarga el servidor). `go()` persiste el paso actual antes de pintar la siguiente pantalla.

## C. Contrato de confirmación transaccional

`POST /life/foundation/confirm` con `commandKey` y `expectedRevision`.

1. Autentica (`JwtAuthGuard`) y exige el corte experimental.
2. Toma `pg_advisory_xact_lock(life:{userId})`.
3. Si ya existe `LifeFoundation` con la misma clave, devuelve el resultado original.
4. Comprueba la revisión del borrador.
5. Valida el JSON, convierte a `ScheduleDoc` y recalcula suficiencia, conflictos y sobrecarga en el servidor.
6. Crea o reutiliza actividades y políticas abiertas (`existingActivityId` / `catalogKey`).
7. Crea deseos con incorporación `ASPIRATIONAL` y sin expectativas.
8. Persiste `LifeMetricConfig`.
9. Inserta `LifeFoundation` y el `LifeCommand` de idempotencia.
10. Confirma todo en la misma transacción. `failConfirmAfter` fuerza un fallo de prueba a mitad: no queda fundación, ni actividades, ni indicadores.

No llama a `openWeek`. `effectiveFrom` es el día del reloj. Confirmar un miércoles no inventa obligaciones del lunes o martes anteriores.

Criterios duros: descanso incorporado con duración válida, al menos otras dos actividades temporales configuradas, ningún conflicto exclusivo, confirmación explícita. Un deseo no cuenta. Un indicador no ocupa tiempo. Una rutina variable puede confirmar. Los grupos de omisión no bloquean. La sobrecarga exige aceptación consciente; el hash de planificación la invalida si cambia el plan.

## D. Configuración persistente de indicadores

Cuatro claves: `water`, `steps`, `caffeine`, `sleep-log`.

| Clave | Unidad almacenada | Periodicidad | Agregación | Objetivo |
| --- | --- | --- | --- | --- |
| water | ml | daily | sum | at_least (2,5 l → 2500) |
| steps | pasos | daily | replace | at_least |
| caffeine | mg | daily | sum | at_most |
| sleep-log | min | daily | replace | ninguno |

No se convierten en `BLOCK`. No generan ocurrencias, baldes ni `LifeExecution`. El chequeo SQL limita `period` a `daily` porque esos cuatro indicadores de V2.1 son diarios. No hay contradicción nueva que exija otra periodicidad en este corte.

## E. Componentes recuperados de Fundación V4

Copia selectiva. Detalle en `docs/historial/evidencias/foundation/v4-INVENTORY.md`.

Bienvenida, InventoryScreen, ActivitySheet, ClockField, programación por líneas, WeekBoard (agenda, semana compacta, tres días, distribución), InsightScreen, ReviewScreen, Confirmación, ConflictSheet, TypeMark, Fundacion.module.css.

Separación:

- Visual: pantallas V4 y CSS.
- Estado provisional del editor: `reducer.ts`.
- Contrato del borrador: `draft-map.ts` y `foundation-draft.ts`.
- Dominio definitivo: `ScheduleDoc`, `LifeActivity`, `LifePolicyVersion`, `LifeMetricConfig`.

Tras confirmar, la salida controlada es la superficie 2A (`HabitualWeek` / `RealWeek`). Editar después usa las operaciones de Fase 2A, no reabre el borrador como fuente de verdad.

## F. Evidencia de recuperación del progreso

El recorrido A–H recarga a mitad del inventario y otra vez antes de confirmar. Tras la primera recarga siguen visibles Trabajo principal, Aprender italiano, Cocinar, Gimnasio y Dormir. Tras la segunda, la revisión conserva cifras, conflicto resuelto e indicadores. Fuente de verdad: PostgreSQL, no localStorage.

## G. Evidencia del recorrido A–H

`walkthrough.webm` (Playwright, Chromium, iPhone 12). Capturas 390 px salvo las de viewport:

- `00-welcome.png` entrada, `data-access=blocked`
- `01-inventory.png` seis habituales, agua, deseo
- `02-reload-inventory.png` recarga a mitad
- `03-editor-sleep.png` 7 h 30 min variables
- `04-time-before.png` 42 / 67 / 109 / 126 h
- `05-conflict.png` sesión de gimnasio sobre el trabajo
- `06-resolved.png` conflicto cerrado
- `07-time-after.png` 43 / 66 / 109 / 125 h
- `08-review.png` recarga y revisión
- `09-confirmed.png` cierre V4
- `10-habitual-after.png` plantilla persistida, acceso permitido, 0 realizaciones hasta `openWeek`
- `11-real-week.png` semana del reloj abierta de forma explícita
- `12-320.png`, `13-430.png`, `14-desktop.png`

Antes de confirmar, `GET /life/template` devolvía 0 incorporadas y 0 realizaciones. Después: 6 incorporadas, 1 deseo, 43 h con horario, 66 h flexibles, 0 realizaciones. `openWeek` posterior proyecta la semana real.

## H. Pruebas de transacción e idempotencia

Vitest `apps/api/vitest.life.config.ts`: 69 passed (30 persistencia 1/2A, 20 dominio 1/2A, 3 HTTP, 4 dominio fundación, 12 persistencia fundación).

| Requisito | Prueba |
| --- | --- |
| Crear y recuperar borrador sin escrituras temporales | `creates and recovers a draft without writing activities or occurrences` |
| Revisión concurrente | `rejects a stale revision instead of overwriting` |
| Autorización por propietario | `hides another account draft` |
| Confirmación insuficiente y conflicto que bloquea | `rejects an insufficient confirmation and a blocking conflict` |
| Deseos e indicadores no cuentan; cifras A–H | `life-foundation-domain` y payload de aceptación |
| Rutina variable válida | `confirms a variable rest routine without a fixed clock` |
| Transacción, planes previos, plantilla, sin `openWeek` | `confirms in one transaction, stays idempotent and does not materialize a week` |
| Fallo forzado a mitad | `rolls back a forced failure in the middle of confirm` |
| Reintento idempotente y doble confirmación concurrente | el mismo caso y `serializes two concurrent confirms into one foundation` |
| Cuenta existente sin duplicar | `imports existing activities without duplicating them on confirm` |
| Confirmación a mitad de semana | `does not invent Monday obligations when confirming on Wednesday` |
| Vistas previas sin escrituras | `does not write realizations while evaluating a draft` |
| Recarga A–H en interfaz | `e2e/life-phase2b.spec.ts` |

Regresiones 1/2A conservadas: cancelación, identidad, programación mixta, E10, E13, E18, vigencias, METRIC, horas inexistentes o ambiguas.

## I. Pruebas del guard

Servidor: `FoundationAccessGuard` en journey, week-plan, accompaniment, intervention y diagnostic cuando `MK_LIFE_SLICE=1`. No cubre `LifeController` (laboratorio 2A) ni `FoundationController` (completar fundación). Administrador exento. Sin gracia ni bypass por planes activos.

Cliente: `FoundationMemberGate` en el layout de miembros redirige a `/prototipos/vida` si el servidor niega el acceso. Auth, cierre de sesión y fundación siguen accesibles. `?phase=2a` reserva el laboratorio de Fase 2A.

| Caso | Prueba |
| --- | --- |
| Miembro no confirmado | `allows administrators and blocks unconfirmed members` + e2e `data-access=blocked` y `GET /journey/state` ≥ 400 |
| Miembro confirmado | el mismo test + e2e `data-access=allowed` |
| Administrador exento | el mismo test |
| Saltar onboarding por API | e2e contra `/journey/state` antes de confirmar |

El gate experimental de `/prototipos/vida` sigue aparte. No está activo en el árbol original, staging ni producción.

## J. Build y aislamiento

`env -u NODE_ENV` `npx next build` con `NEXT_DIST_DIR=.next-life-phase2b-gate`. Compiló. `/prototipos/vida` está en el artefacto. `tsconfig.json` y `next-env.d.ts` restaurados después del rewrite de Next.

| Origen | Flags | `/prototipos/vida` |
| --- | --- | --- |
| `:3027` `next start` | apagados | 404 |
| `:3028` `next start` | `MK_LIFE_SLICE=1`, `MK_LIFE_DATABASE=mk_life_phase1`, `DATABASE_URL` local 5433 | 200 |
| `:3026` `next dev` | encendidos | 200 |
| `:3022` `next dev` | apagados | 404 |

No se desplegó. No se migró otra base.

## K. Inventario de integración futura

No resolver copiando el árbol sucio (145 rutas en `pilot/domain-f1-m1-gate`). Candidato selectivo.

### Recuperados de V4 (en este candidato)

InventoryScreen, ActivitySheet, ClockField, WeekBoard, SetupScreen, InsightScreen, ReviewScreen, ConflictSheet, TypeMark, Fundacion.module.css, catalog, copy, flow, sufficiency, time, lanes, blocks, schedule-edit, model, reducer. Hospedados en `apps/web/app/prototipos/vida/v4/`.

### Todavía en el árbol original y ausentes aquí

- Ruta `/prototipos/fundacion` (Lab, fixtures, gate `MK_PROTOTYPE_FOUNDATION`).
- Cambios sucios de calendario y semana de miembro: `WeekOrganizer`, `DayTimeline`, `StartDashboard`, widgets de Hoy, `apply-week.ts`, `continuity.ts`, e2e `m13-calendar-journey`, `PRIMERA_SEMANA.md`.
- Suites y scripts M12.1–M12.6 / M13 (`e2e/m12*.spec.ts`, `scripts/m12*-prepare.sh`, `nest-cli.m12*.json`).
- Dirección artística extra en `apps/web/app/art-direction/`.
- Tests de prototipo `fundacion-prototype.test.ts` y `fundacion-ui.test.tsx`.

### M12 / M13 que hay que preservar

`41434f4` ya trajo la bienvenida M12.6 al historial de este worktree. El árbol original tiene encima trabajo no integrado de calendario M13 (línea de tiempo, inspector de bloque, ajustes de semana confirmada) y retoques de copy o CSS de bienvenida. Hay que reaplicar esos diffs sobre el layout de miembros **después** de este guard, no al revés.

### Dependencias

| Superficie | Relación con fundación |
| --- | --- |
| Navegación de miembros | El guard redirige a `/prototipos/vida`. La navegación definitiva no se toca en 2B. `/panel` sigue. |
| Diagnóstico | `DiagnosticController` queda detrás del guard. El motor de Matriz no cambia. Ámbito opcional y explícito, no inferido del inventario. |
| Perfil Maestro | No se escribe en la confirmación. Hay que mantenerlo al integrar. |
| Propósito / IKIGAI | Fuera de este corte. El guard de journey los cubre mientras el miembro no confirma. |
| Planes y ActionRecord | La confirmación no los borra. Un plan activo no exime del guard. |
| Semana de producto actual | Sigue el modelo de week-plan M8/M13, distinto de `LifeWeekRealization`. Integrar sin mezclar ocurrencias. |

### Migraciones

La migración 2B es aditiva y no aparece en el árbol original (`schema.prisma` de ese working tree no está modificado). Al integrar, aplicarla sobre la base de producto **después** de revisar si el original acumuló otra migración local no commiteada. No hay conflicto de nombre conocido con `20261210190000_life_phase2b_foundation`.

### Archivos que piden reconciliación selectiva

- `apps/web/app/(member)/layout.tsx` (gate de miembro).
- `journey.controller.ts`, `week-plan.controller.ts`, `accompaniment.controller.ts`, `intervention.controller.ts`, `diagnostic.controller.ts`.
- `packages/database/prisma/schema.prisma`.
- Componentes sucios de `components/journey/week-plan/` y `components/member/StartDashboard.tsx` en el original.
- `apps/web/app/prototipos/fundacion/**` del original: no copiar page/Lab; la experiencia útil ya está en `vida/v4`.

## L. Limitaciones pendientes

Fuera de alcance, sin implementar: LifeExecution, registro diario de métricas, baldes, dashboard Hoy nuevo, vinculación con planes, revisión semanal integrada, navegación definitiva de miembros, backfill masivo, PWA administrativa, despliegue, merge con el árbol original.

Queda en el servicio `failConfirmAfter`, gancho de prueba para abortar la transacción. No forma parte del contrato de producto.

El laboratorio 2A (`?phase=2a`) sigue pudiendo crear actividades sin pasar por fundación, porque `LifeController` no lleva el guard de miembro. Eso es deliberado para no romper las regresiones de Fase 2A en este candidato.

La activación en el producto integrado requiere autorización independiente.
