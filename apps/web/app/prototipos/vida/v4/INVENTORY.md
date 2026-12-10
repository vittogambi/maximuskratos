# Componentes recuperados de Fundación V4

Copia selectiva desde el árbol original (`apps/web/app/prototipos/fundacion/`) y el respaldo `~/mk-preserve-2026-12-09-v4`. No se trajo PrototypeState, el reducer, fixtures, nextId ni el flujo de cinco pasos.

| Archivo | Uso en 2A |
| --- | --- |
| InventoryScreen.tsx | Inventario compacto. Sin indicadores. |
| ActivitySheet.tsx | Referencia de copy y editores. El editor persistente es LineSheet. |
| ClockField.tsx | Horas y duraciones. |
| WeekBoard.tsx | Agenda diaria, semana compacta y bandeja flexible. |
| TypeMark.tsx | Marca de tipo. |
| Fundacion.module.css | Tokens Human Mastery e interacción validada. |
| catalog.ts | Sugerencias, compromiso y seguimiento. INDICATORS no se ofrecen. |
| copy.ts | Titulares y chips. |
| schedule-edit.ts | Referencia de colocación. La persistencia usa schedule.lines. |
| time.ts | Reloj de plantilla 168 h y recortes de noche. |
| lanes.ts | Solapes visuales. |
| blocks.ts | Bloques de agenda. |
| model.ts | Tipos de presentación V4, no identidad persistida. |
| ConflictSheet.tsx | Hoja de conflicto visual. |

No se copió: reducer.ts, fixtures.ts, flow.ts, FundacionApp.tsx, SetupScreen, ReviewScreen, InsightScreen, page/layout/gate de Fundación.
