# Fase 2A: semana habitual persistente

Rama `life/phase2a-habitual` desde `bb7d274` (`life/phase1-slice`).
Base local `mk_life_phase1` en `127.0.0.1:5433`. Reloj `MK_CLOCK_DAY=2026-12-07`.
Superficie experimental `/prototipos/vida`. No hay merge del árbol sucio original ni reset de sus 145 rutas.

## A. Commit y rama

Tras este cierre: rama `life/phase2a-habitual`. Baseline de Fase 1 intacta en `bb7d274`.

## B. Componentes recuperados de V4

Copia selectiva. Detalle en `docs/historial/evidencias/foundation/v4-INVENTORY.md`.

| Archivo | Uso |
| --- | --- |
| InventoryScreen.tsx | Inventario compacto. Sin indicadores. |
| ActivitySheet.tsx | Referencia de copy. El editor persistente es LineSheet. |
| ClockField.tsx | Horas y duraciones. |
| WeekBoard.tsx | Agenda diaria, semana compacta y bandeja flexible. |
| TypeMark.tsx | Marca de tipo. |
| Fundacion.module.css | Tokens Human Mastery e interacción validada. |
| catalog.ts, copy.ts, model.ts, time.ts, lanes.ts, blocks.ts, schedule-edit.ts | Presentación. INDICATORS no se ofrecen. |
| ConflictSheet.tsx | Hoja de conflicto visual. |

No se portó PrototypeState, el reducer, fixtures, nextId, releaseSession ni el flujo de cinco pasos.

Adaptadores nuevos: `present.ts`, `life-types.ts`, `LineSheet.tsx`, `HabitualWeek.tsx`, `RealWeek.tsx`, `VidaApp.tsx`.

## C. Contratos y adaptaciones

- `GET /life/template`: plantilla cíclica de 168 h desde políticas abiertas. No escribe `LifeWeekRealization`.
- Crear o editar una actividad no materializa la semana del reloj si aún no existe. Si ya existe, reconcilia.
- `openWeek` materializa o reconcilia de forma explícita.
- `POST /life/occurrences/:id/cancel`: excepción `WEEK` + `CANCELLED`. Ocupa el cupo habitual. Reconcile no la recrea. No toca la política.
- `ASPIRATIONAL` es un deseo. No genera expectativas ni entra en las cifras. El laboratorio puede incorporar directo. No hay borrador persistente.
- Tipos no soportados (`kind` METRIC, `typeKey` metric, línea METRIC): `METRIC_NOT_IN_PHASE`. No se convierten en BLOCK.
- Horas locales inexistentes o ambiguas: `NONEXISTENT_TIME` / `AMBIGUOUS_TIME`. Sin escritura parcial ni `LifeCommand`.
- Un `pg_advisory_xact_lock` por usuario serializa las escrituras. No se añadió `FOR UPDATE` ni reintentos. E10, revisión concurrente y `commandKey` duplicado cubren los invariantes.
- El editor trabaja con `schedule.lines` (CLOCK, DAY, COUNT, WEEKLY_HOURS, WINDOW). Las claves de línea se conservan al editar.

## D. Brechas de Fase 1

Vitest `apps/api/vitest.life.config.ts`: 53 passed (30 persistencia, 20 dominio, 3 HTTP).

| Caso | Resultado |
| --- | --- |
| E10 crear + `openWeek` concurrentes | 1 actividad, 3 ocurrencias, sin duplicar |
| E13 mismo `commandKey` en otra operación | `COMMAND_MISMATCH`, sin segundo efecto |
| E18 mover ocurrencia real | política, líneas y previsión de la semana siguiente intactas |
| Tiempo API | 00:00 inexistente el 2026-09-06 y 23:00 ambigua el 2026-04-04, sin comando |
| METRIC | rechazo, 0 actividades |
| Cancelar sesión | no recrea, líneas habituales iguales |

## E. Persistencia de la programación habitual

Crear Dormir, Trabajo principal, Gimnasio mixto y el deseo no inserta realizaciones. `readTemplate` deja `realizationCount = 0`. `openWeek` posterior proyecta el gimnasio con CLOCK el lunes 19:00.

Cifras de plantilla (168 h, no una semana civil):

- 3 incorporadas, 1 deseo
- 97 h con horario (5820 min)
- 2 h flexibles (120 min)
- 99 h totales (5940 min)
- 71 h sin bloque nominal
- 69 h de resto aritmético

Esas cifras no representan capacidad disponible. El deseo no suma.

## F. Separación habitual / real

Copy distinto: Guardar horario habitual, Guardar deseo, Incorporar a mi semana, Abrir la semana del reloj, Mover solo esta sesión, Asignar hora a esta sesión, Quitar horario de esta sesión, Cancelar esta sesión.

Tras mover el gimnasio del lunes al martes, recargar y volver a la plantilla, el lunes 19:00 sigue en el hábito. Misma actividad, misma ocurrencia, mismo slot. La política no cambia.

## G. Identidades y cifras en interfaz

E2E contra el artefacto compilado en `:3028`, API `:4023`, cuenta experimental nueva por `sessionStorage`.

Tras recarga real, `data-activity-ids`, `data-policy-ids` y `data-line-keys` coinciden. `data-realization-count` sigue en 0 hasta `openWeek`. Gimnasio mixto: líneas `gym`, `l1`, `l2` (CLOCK, DAY, COUNT).

Vigencia: actividades creadas el 2026-12-07 (lunes del reloj). No se fabricó un turno previo.

## H. Recorrido grabado

`walkthrough.webm` (Playwright, Chromium, iPhone 12, 1.9 min). Capturas:

- `mixed-gym.png` creación mixta
- `inventory-created.png` tres incorporadas y un deseo
- `habitual-390.png` plantilla 390 px
- `habitual-reload.png` tras recarga
- `real-week.png` semana del reloj abierta
- `exception.png` sesión movida al martes
- `real-reload.png` excepción persistida
- `habitual-after-exception.png` lunes 19:00 intacto
- `habitual-320.png`, `habitual-430.png`, `habitual-1280.png`

## I. Build y gates

`env -u NODE_ENV` `npx next build` con `NEXT_DIST_DIR=.next-life-phase2a-gate`. Compiló. `/prototipos/vida` es dinámica. `/prototipos/fundacion` no está en esta rama: 404 en el artefacto porque la ruta no existe, no porque se haya aislado un gate de Fundación.

| Origen | Flags | `/prototipos/vida` |
| --- | --- | --- |
| `:3027` `next start` | apagados | 404 |
| `:3028` `next start` | `MK_LIFE_SLICE=1`, `MK_LIFE_DATABASE=mk_life_phase1`, `DATABASE_URL` local 5433 | 200 |
| `:3026` `next dev` | encendidos | 200 |
| `:3022` `next dev` | apagados | 404 |

No se desplegó. No se migró otra base.

## J. Limitaciones

Fuera de alcance, sin implementar: fundación obligatoria, borrador persistente, guard, backfill, LifeExecution, baldes de métrica, planes, revisión semanal, navegación de miembro, staging y producción.

Fase 2B queda para la confirmación transaccional del onboarding.
