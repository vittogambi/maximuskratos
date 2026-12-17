# Primera semana organizada

**Cierre funcional (7 nov 2026):** recorrido implementado y verificado en laboratorio (HTTP + Playwright en audit 3010/4010, `mk_modernizacion`, reloj 2026-11-11). No incluye validación de utilidad con personas reales.

Estado por paquete: PS1–PS6 y PS8 verificados. PS7 de contabilización **fuera de alcance** en esta versión (véase D2).

## PS1–PS3

Sin cambio de contrato respecto a entregas previas. Evidencia histórica: HTTP week-plan, `e2e/ps2-week-organizer-verify.spec.ts`, `e2e/ps3-week-confirm-verify.spec.ts`.

## PS4. Agenda en Semana

API `GET .../weeks/:weekStart`. Web: `CalendarScreen`, `WeekOrganizedPanel`, deduplicación de acciones registrables.

Edición: `PUT .../weeks/:weekStart/organization`, `/semana/ajustar`, snapshots `week_plan_snapshots` (`EDIT`).

## PS5. Entradas

`GET .../entry`; Inicio y enlace «Organizar semana» en Semana aunque haya planes activos.

## PS6. Revisión y semana siguiente

`POST .../organization-review`; UI `/semana/organizacion`. Evidencia continuidad: `e2e/ps456-full-journey.spec.ts` (revisión + CONTINUE en A), `e2e/ps456-continuity.spec.ts` (borrador semana siguiente sin nuevo plan), HTTP `organization review saves and seeds next draft`.

## PS7. Alternativa ante obstáculo (D2)

**Decisión v1:** la alternativa escrita en `obstacles` es solo texto de apoyo consultable. **No** existe `MINIMUM_DONE` ni conteo automático como cumplimiento de la acción original. Los registros de Semana conservan sus estados y criterios actuales.

Copy en `ObstacleEditor` acota que la alternativa no equivale a cumplir el criterio.

**Fuera de alcance:** contabilización PS7 (registro con `MINIMUM_DONE`, historial de ocasiones, cobertura).

## PS8. Continuidad con Diseñar

Salidas desde revisión (CONTINUE, NEW_PRIORITY, DESIGN). Evidencia: `e2e/ps456-continuity.spec.ts` (navegación a `/disenar`). Contrato de plan activo: `patchOutcomeContract` con revisión en historial si solo cambia `checkAt` (código + dominio previo).

## Evidencia integrada

| Tramo | Evidencia |
|---|---|
| Recorrido A completo | `e2e/ps456-full-journey.spec.ts`, run `1794017435438` |
| Plan activo + Semana | Mismo spec, test B |
| Preparar siguiente sin duplicar plan | `e2e/ps456-continuity.spec.ts` + HTTP |
| Revisión CONTINUE (UI) | `ps456-full-journey` test A |
| Salida Diseñar | `ps456-continuity` PS8 |
| Snapshots / ajuste | `ps456-full-journey` + HTTP `edit confirmed week` |
| API contratos | `week-plan.http.test.ts` 18/18 |

## Decisiones

| Id | Estado |
|---|---|
| D1 | Resuelta (PS3) |
| D2 | **Resuelta v1:** alternativa solo texto; sin `MINIMUM_DONE` |
| D3 | Resuelta (PS3) |

## Límites que permanecen

- Sin `MINIMUM_DONE` ni reinterpretación retroactiva del historial de registros.
- Validación con usuarios reales no ejecutada en este cierre.
- `week_plan_snapshots` no expone historial completo en UI (solo baseline para revisión).
