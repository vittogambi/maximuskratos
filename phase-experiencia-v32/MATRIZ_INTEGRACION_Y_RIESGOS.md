# Matriz de integración y riesgos pendientes (Bloque B)

## 1. Arquitectura de promoción sin duplicación (`apps/web/app/prototipos/experiencia/foundation-adapter.ts`)

| Capa | Responsabilidad | Implementación actual en V3.2 | Estado para integración real |
|---|---|---|---|
| Presentación | Escenas visuales de Fundación (`WelcomeScene`, `SleepClockScene`, `PickScene`, `ActivityScene`, `MapScene`, `InsightScene`, `ReviewScene`) | `FoundationScenes.tsx` + `TimeControls.tsx` + `Visualizations.tsx` | Listo para reutilizar sin duplicar componentes. |
| Estado de interacción | Navegación entre escenas, borrador reversible de patrones de descanso, cola de edición | `experience-model.ts` (`Draft`, `Scene`) | Listo; sin dependencia de `sessionStorage` en la capa de escenas. |
| Adaptador de persistencia | Conversión bidireccional `Draft <-> PrototypeState <-> DraftPayload` | `foundation-adapter.ts` (`draftToPrototypeState`, `prototypeStateToDraft`) | Implementado y verificado (3/3 pruebas en `foundation-integration-adapter.test.ts`). |
| Revisión, autosave y conflicto `409` | Cola de guardado, `expectedRevision`, `planningHash`, `canConfirm`, resolución explícita de conflicto | `FoundationDraftSaver` (`apps/web/app/prototipos/vida/foundation-draft-saver.ts`) envuelto por `createFoundationIntegrationAdapter` | Reutiliza el mismo motor ya verificado en Postgres (`life-v32-real-postgres.spec.ts`). |
| Confirmación final y navegación | `POST /api/v1/life/foundation/confirm` + redirección a `/semana` o `/panel` | Permanece en `FundacionEntry.tsx` / `FoundationApp.tsx` | Pendiente de activación tras aceptación humana. |

## 2. Incompatibilidades auditadas entre prototipo y persistencia real

| Aspecto | Modelo del prototipo (`Draft`) | Modelo real (`DraftPayload` / Postgres) | Cómo lo resuelve `foundation-adapter.ts` |
|---|---|---|---|
| Pasos vs escenas | 8 escenas granulares (`welcome`, `sleep-mode`, `sleep-clock`, `sleep-flex`, `pick`, `activity`, `map`, `insight`, `review`) | `step: 0..5` | `sceneToStep` y `stepToScene` mapean sin pérdida según actividades configuradas. |
| Grupos omitidos (`skippedGroups`) y `view` | No visibles en estado local de `Draft` | Persistidos en `DraftPayload` | El adaptador preserva `skippedGroups` y `view` en memoria al hidratar para no borrar borradores existentes al guardar. |
| Indicadores (`role: 'metric'`) y Deseos (`ASPIRATIONAL`) | Separados en UI | `metrics[]` y `activities[]` con `incorporation: 'ASPIRATIONAL'` | `stateToPayload` y `payloadToState` mantienen separación íntegra; verificado con prueba unitaria de roundtrip. |
| Descanso flexible | `sleepMode: 'flex'` + `sleepFlexMinutes` diarios | `schedule: { kind: 'weekly_hours', minutes: daily * 7 }` | `prototypeStateToDraft` hidrata `sleepMode = 'flex'` y `Math.round(minutes / 7)` sin perder minutos. |
| Almacenamiento temporal | `sessionStorage` en `/prototipos/experiencia` | `PUT /api/v1/life/foundation/draft` en Postgres | `sessionStorage` queda confinado a `Experience.tsx` (prototipo); el adaptador usa exclusivamente `PersistTransport` real. |

## 3. Auditoría de componentes compartidos (Sección 22)

| Componente | Consumidores reales | Props opcionales de prototipo | Resultado de auditoría real |
|---|---|---|---|
| `WeekSurface` | `/semana` (`SemanaApp.tsx`) | `onShiftWeek`, `nowMinutes` | **Corregido en `dc21a17`**: `SemanaApp` ahora pasa `onShiftWeek` en modo `dated`, habilitando cambio de semana directo desde la semana actual sin duplicar controles. |
| `SessionEditor` | `/semana` (`SemanaApp.tsx`) | `overlapFor`, `previewNote` | Retrocompatible sin props opcionales; conserva `Guardar horario`, `Quitar hora`, `Quitar día`, `Omitir esta sesión`, `before`/`previewFor` y recuperación de conflictos (`409`). |
| `WeekFigures` | `/semana`, `/panel` (`LifeHome`) | Ninguna | Retrocompatible; verificado visualmente en `pg-01`, `pg-02` y `pg-03`. |
| `LifeHome` | `/panel` (`StartDashboard.tsx`) | Ninguna | **Regresión real detectada y corregida en `cb223ab`**: `.row` en `WeekLive.module.css` usaba 4 columnas (pensado para `WeekSurface`), colisionando `.when` y `.name` en las filas de 3 columnas de `LifeHome`. Corregido con regla acotada `.home .row` y verificado en `pg-03-panel-real.png`. |
| `MemberSideNav` | `AppShell.tsx` (todas las rutas de miembros) | `links`, `activePath`, `onSelect` | Sin props opcionales usa `LINKS` reales, `usePathname()` y navegación estándar de Next.js `<Link>`. |

## 4. Lista de control para activación controlada (después de aceptación humana)

1. Aprobar el recorrido con personas reales usando `GUION_ACEPTACION_HUMANA.md`.
2. Conectar `FoundationScenes` dentro de `/fundacion` detrás de una bandera reversible (`MK_FOUNDATION_V32=1`) usando `createFoundationIntegrationAdapter` conectado a `putFoundationDraft`.
3. Ejecutar `e2e/life-v32-real-postgres.spec.ts` adaptado a la bandera activa verificando borradores legacy existentes de 3.5D (recuperación sin migración destructiva).
4. Mantener `/fundacion` 3.5D como respaldo inmediato durante el primer ciclo controlado.
