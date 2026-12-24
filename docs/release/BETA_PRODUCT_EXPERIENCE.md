# Maximus Kratos — Diagnóstico de Experiencia de Producto y Contraste con SimpleHora

Auditoría estática de código sobre `life/foundation-progression` (`537d287`) en `/Users/vittoriogambi/maximuskratos`, contrastada con `/Users/vittoriogambi/simplehora` (`portal-simple-hora` y `local-simple-hora`).

Etiquetas de evidencia: `CONFIRMADO_EN_CODIGO`, `REPORTADO_POR_USUARIO`, `IMPLEMENTADO_PENDIENTE_REVISION`, `INFERENCIA`, `PENDIENTE_DE_CONTRATO`.

---

## 1. Diagnóstico ejecutivo

Maximus Kratos tiene su funcionalidad central construida (Fundación, Inicio, Semana, Planes/Diseñar, Autoconocimiento, Perfil Maestro, Propósito/Dirección, IKIGAI, Mi recorrido y Admin/Superadmin). Las fricciones que reducían la sensación de app cotidiana provenían de cuatro causas técnicas ya verificadas en código:

1. **Desmontajes y saltos visuales en transiciones** (`CONFIRMADO_EN_CODIGO`): `DirectionalStage` y `diagnostic-motion.ts` animaban `opacity: 1` con `AnimatePresence mode="wait"`, y Login encadenaba múltiples `router.replace` + spinners distintos. Corregido en código (`IMPLEMENTADO_PENDIENTE_REVISION`).
2. **Scroll del calendario gobernado por JS por frame** (`CONFIRMADO_EN_CODIGO`): `TimeGrid` escribía `--label-shift` con `requestAnimationFrame` en cada scroll. Reemplazado por `position: sticky` + `overflow: clip` (`IMPLEMENTADO_PENDIENTE_REVISION`).
3. **Selectores de horario crudos sin contexto de disponibilidad** (`CONFIRMADO_EN_CODIGO`): reemplazados por `ActionSlotPicker` y huecos sugeridos en `SessionEditor` (`IMPLEMENTADO_PENDIENTE_REVISION`).
4. **Falta de integración voluntaria de la capa de sentido** (`CONFIRMADO_EN_CODIGO`): `DEC-03` (reserva de puntuación global sobre 100), `DEC-04` (incorporación guiada IKIGAI -> Dirección y Diseñar, estado IKIGAI en Perfil y Memoria) y `DEC-06` (Perfil Maestro progresivo desde Fundación) siguen pendientes para `BETA-05C`.

---

## 2. Comparación técnica: SimpleHora vs Maximus Kratos

### 2.1 Patrones clave identificados

| Patrón | SimpleHora (archivo real) | Mecanismo técnico | Equivalente MK | Estado MK y brecha | Prioridad Beta |
| --- | --- | --- | --- | --- | --- |
| Scroll calendario sin parpadeo | `portal-simple-hora/src/components/schedule/ScheduleDayViewDesktop.tsx` | Un scroll root (`.schedule-scroll`, `scrollbar-gutter: stable`), header/gutter sticky fuera de `AnimatePresence`, bloques con `position: sticky` nativo | `apps/web/features/week/calendar/WeekSurface.tsx`, `WeekLive.module.css` | `IMPLEMENTADO_PENDIENTE_REVISION`: JS `rAF` eliminado, `overflow: clip` + `position: sticky` nativo | Cerrado en código |
| Selección de franja vacía | `portal-simple-hora/src/components/schedule/ScheduleDayViewDesktop.tsx` (`handleSlotMouseDown`, `onCreateSlot`) | Click/tap en columna libre prellena `date` y `startTime` en `CreateBookingDrawer` | `WeekSurface.tsx` (`onPickEmptySlot`) + `SemanaApp.tsx` (`slotTarget`) | `IMPLEMENTADO_PENDIENTE_REVISION` para sesiones de rutina; falta incluir acciones de plan desde el mismo sheet (`BETA-05D`) | Media (`BETA-05D`) |
| Selector de fecha + huecos libres | `local-simple-hora/src/components/booking/UpcomingDateStrip.tsx` + `SlotGrid.tsx` | Tira de 7 días con indicador de disponibilidad + grilla táctil de horas libres + auto-salto al primer día con espacio | `apps/web/components/time/ActionSlotPicker.tsx` + `plan-slot-suggestions.ts` | `IMPLEMENTADO_PENDIENTE_REVISION`: tira 7 días, Mañana/Tarde/Noche, exclusión de horas pasadas `America/Santiago`, conflicto no bloqueante | Cerrado en código |
| Barra inferior persistente en flujos | `local-simple-hora/src/components/booking/StickyContinueBar.tsx` | Barra fija con resumen acumulado y `isContinuation` para evitar que el chrome vuelva a animarse al cambiar de paso | `apps/web/features/plans/design/PlanDesignFlow.tsx`, `PlayerStage.tsx` | `IMPLEMENTADO_PENDIENTE_REVISION`: footer sticky estable en Diseñar y fijo en `PlayerStage` | Cerrado en código |
| Curvas y presupuestos de motion | `portal-simple-hora/src/lib/motionTokens.ts` (`PREMIUM`, `FAST`, `SWAP`, `INSTANT`) | Transiciones cortas (180–280 ms), `transitionEnd: { transform: 'none' }`, `useReducedMotion` | `apps/web/components/motion/MkMotion.tsx`, `tokens.ts`, `docs/design/MOTION.md` | `IMPLEMENTADO_PENDIENTE_REVISION`: `DirectionalStage` y `diagnostic-motion.ts` corregidos; falta auditar `RevealBlock` en Perfil/Dirección (`BETA-05C.4`) | Baja (`BETA-05C.4`) |
| Drawer de edición con conflictos en vivo | `portal-simple-hora/src/components/schedule/CreateBookingDrawer.tsx` | `SideDrawer` con `.schedule-scroll`, aviso no bloqueante de disponibilidad y edición sin desmontar la agenda | `apps/web/components/ui/BottomSheet.tsx`, `SessionEditor.tsx` | `IMPLEMENTADO_PENDIENTE_REVISION`: `SessionEditor` muestra huecos libres + avisos de coincidencia + CAS `revision` | Cerrado en código |

**Qué NO trasladar de SimpleHora**: lógica comercial de reservas/profesionales/pagos, PrimeReact, Tailwind utilities sobre controles MK (violan `.cursor/rules/mk-ui-architecture.mdc`) ni la paleta clara de SimpleHora.

### 2.2 Limitaciones de calendario clasificadas

- **A. Solo frontend (`BETA-05D`)**: exponer acciones de planes sin hora fija dentro del sheet de franja vacía de `TimeGrid` (leyendo `fetchPlanPlacements` desde `SemanaApp` o elevando el estado de `PlanWeekStrip`).
- **B. Requiere extensión de API (Post-Beta 1.0)**: crear una actividad puntual de un solo día sin crear una `LifeActivity` habitual previa (actualmente `POST /life/occurrences/:id/place` opera sobre sesiones derivadas de rutina).
- **C. Requiere cambio de dominio (Post-Beta 1.0)**: unificar `LifeOccurrence` y `WeekPlan` placements en una sola entidad de calendario.
- **D. Post-Beta 1.0**: drag-and-drop avanzado multi-día con redimensionado de duración y sincronización bidireccional Google/Apple Calendar.

---

## 3. Librerías e infraestructura frontend disponible (`apps/web/package.json`)

- **Instaladas y activas**: `next@15.3.2`, `react@19.1.0`, `motion@12.40.0`, `@base-ui/react@1.5.0`, `lucide-react@1.17.0`, `recharts@3.9.0`, `clsx`, `class-variance-authority`.
- **Infrautilizadas o por consolidar**:
  - `@base-ui/react`: ya potencia `BottomSheet`, `ChoiceGroup`, `ActionMenu`, `Checkbox`; conviene mantenerlo como única base accesible (no mezclar `<select>`/`<dialog>` crudos con estilos inline).
  - `motion` v12: usar únicamente en `DirectionalStage`, `CollapseMotion` y transiciones de pregunta/sheet; evitar `RevealBlock` apilado en listas largas.
  - Componentes duplicados a vigilar: `WeekTimeGrid.tsx` (legacy `week-plan/`) vs `TimeGrid` en `WeekSurface.tsx` (vigente); `FoundationApp` (`legacy/`) vs `FoundationV4App` (vigente). No editar las variantes legacy.

---

## 4. Auditoría por superficie de Maximus Kratos

| Superficie | Tarea principal / CTA dominante | Estado actual y fricciones clave | Clasificación | Paquete destino |
| --- | --- | --- | --- | --- |
| **Acceso (`/login`, `/register`)** | Entrar o crear cuenta -> destino directo | Redirect único y caché 15 s implementados; falta gate de registro por invitación para beta privada | `IMPLEMENTADO_PENDIENTE_REVISION` / `PENDIENTE_DE_CONTRATO` | `BETA-06B` |
| **Fundación (`/fundacion`)** | Confirmar rutina habitual sin rellenar 168 h | Pila de `Atrás`, salto directo a reloj y defaults editables implementados; revisar visualmente edición desde mapa | `IMPLEMENTADO_PENDIENTE_REVISION` | Validación manual |
| **Inicio (`/panel`)** | Ver hoy y registrar (`Registrar actividad`) | Grid responsive 320 px, ocultación de `Agendar sesión` sin pendientes y deduplicación de borrador hechos | `IMPLEMENTADO_PENDIENTE_REVISION` | Validación manual |
| **Semana (`/semana`)** | Organizar semana y ubicar sesiones/acciones | Sticky CSS nativo, franja vacía interactiva, `ActionSlotPicker` y `PlanWeekStrip` en panel lateral desktop hechos; falta agendar acción de plan desde franja vacía | `IMPLEMENTADO_PENDIENTE_REVISION` / `CONFIRMADO_EN_CODIGO` | `BETA-05D` |
| **Planes y Diseñar (`/planes`, `/disenar`)** | Diseñar cambio y seguir planes en marcha | Header sticky opaco, footer fijo, Paso 3/4/5 y `ActionSlotPicker` hechos; `PlanDetailScreen.tsx` aún tiene bloques secundarios densos y texto explicativo extenso | `CONFIRMADO_EN_CODIGO` | `BETA-05C.4` |
| **Autoconocimiento (`/diagnostico`)** | Responder cuestionario y ver respuestas | Clipping y transición de `PlayerStage` corregidos; `DiagnosticStoredScreen.tsx:271-273` todavía expone «Alineación general: X de 100» (`DEC-03`) | `CONFIRMADO_EN_CODIGO` | `BETA-05C.1` |
| **Perfil Maestro (`/perfil`)** | Entender estado real desde Fundación | Muestra rutina + inteligencia, pero aún expone `alignment.general` sobre 100 (`MasterProfileScreen.tsx:96`, `master-profile-compose.ts:137`, `HumanMasteryPortrait.tsx:364`) y no muestra estado real de IKIGAI (`DEC-04`/`DEC-06`) | `CONFIRMADO_EN_CODIGO` | `BETA-05C.1` |
| **IKIGAI (`/ikigai/**`)** | Explorar sentido y llevar conclusiones voluntariamente | `result-view.tsx:566-585` ofrece enlaces genéricos sin selector explícito de conclusión ni vista previa editable/comparativa contra Dirección vigente (`DEC-01`/`DEC-04`) | `CONFIRMADO_EN_CODIGO` | `BETA-05C.2` |
| **Propósito y Dirección (`/proposito/**`)** | Definir/evolucionar Dirección y Hoja (9 componentes) | Flujo base funcional; debe recibir handoff editable de IKIGAI con vista previa comparativa sin sobrescribir borradores ni versiones previas (`DEC-02`/`DEC-04`) | `CONFIRMADO_EN_CODIGO` | `BETA-05C.2` / `05C.3` |
| **Mi recorrido (`/memoria`)** | Consultar hitos cronológicos reales | `memory-events.ts` aún no incluye hito de IKIGAI completado (`IKIGAI_COMPLETED`) y `MemoryScreen.tsx:686,710` expone `alineación X de 100` (`DEC-03`/`DEC-04`) | `CONFIRMADO_EN_CODIGO` | `BETA-05C.1` / `05C.3` |
| **Cuenta y utilidades** | Gestionar sesión, avisos y ayuda | Acceso anticipado unificado, reintento en `NotificationBell` y `/offline.html` en `sw.js` hechos | `IMPLEMENTADO_PENDIENTE_REVISION` | Validación manual |

---

## 5. Sistema de interacción y dirección visual (resumen ejecutable)

- **Presupuesto de motion (subordinado a `docs/design/MOTION.md`)**: Press `80–100 ms` (`scale(0.96)`), Hover `120 ms` (solo `@media (hover: hover) and (pointer: fine)`), Selección `140–180 ms`, Cambio de pregunta/paso `160–200 ms`, Expansiones `180–240 ms`, Sheets `220–300 ms`. Siempre respetar `prefers-reduced-motion`.
- **Anti-flash**: nunca `opacity: 0` en el shell completo; nunca desmontar headers/footers/scrollports entre pasos; nunca escribir estilos desde `scroll` JS; nunca tratar `429`/`5xx`/red como vacío.
- **Breakpoints críticos**: `320 px` (1 columna en grids de botones, cero desborde horizontal), `390/430 px` (móvil principal, objetivo táctil `≥44×44 px`, `input ≥16 px`, clearance de `--mk-tabbar-h`), `768 px` (`BottomSheet` -> diálogo centrado), `1024/1280/1440 px` (composición de 2 columnas con panel contextual en Semana, Diseñar, Player y Perfil Maestro).
- **Dirección visual Human Mastery**: mantener obsidiana (`--mk-canvas`, `--mk-surface`, `--mk-elevated`), rojo MK (`--color-action`) para único CTA dominante, oro (`--mk-gold`) para progreso y selección, verde (`--color-success`) solo para completado confirmado, y colores de ámbito de `MkIcon.tsx` (`territoryIdentity`). Reducir tarjetas anidadas y bordes redundantes en `PlanDetailScreen`, `MasterProfileScreen` y `MemoryScreen`.

---

## 6. UX Writing — vocabulario canónico y hallazgos pendientes

**Vocabulario canónico**: `Inicio`, `Semana`, `Mis planes`, `Diseñar un cambio`, `Continuar diseño`, `Registrar actividad`, `Agendar sesión`, `Añadir a mi rutina`, `Editar rutina`, `Aplicar rutina`, `Revisión semanal`, `Mi vida`, `Perfil Maestro`, `Mi dirección`, `Mi recorrido`, `IKIGAI`, `Mentalidad`, `Relaciones`, `Finanzas`, `Salud física`. Regla `voz-y-copy.mdc`: sin guiones `-`/`–`/`—` como puntuación en copy visible.

| Archivo | Texto actual (`CONFIRMADO_EN_CODIGO`) | Propuesta | Razón | Prioridad |
| --- | --- | --- | --- | --- |
| `DiagnosticStoredScreen.tsx:273` | `Alineación general: X de 100` | Reservar detrás de bandera `SHOW_GENERAL_ALIGNMENT = false` | Cumplir `DEC-03` de forma reversible | Alta (`BETA-05C.1`) |
| `master-profile-compose.ts:137`, `HumanMasteryPortrait.tsx:364`, `MasterProfileScreen.tsx:96`, `MemoryScreen.tsx:686,710` | `Tu lectura global marca X de 100` / `Alineación X de 100` | Reservar detrás de `SHOW_GENERAL_ALIGNMENT = false` y mostrar cobertura/estado real por ámbito | Coherencia total de `DEC-03` en toda la app | Alta (`BETA-05C.1`) |
| `ikigai/result-view.tsx:568-578` | `Usar como apoyo en Mi dirección` (enlace directo sin selección) | `Incorporar a mi dirección` (abre flujo con selección + vista previa editable + confirmación) | Cumplir `DEC-04` | Alta (`BETA-05C.2`) |
| `PlanDetailScreen.tsx` | Etiquetas largas y bloques explicativos secundarios en cabecera | Priorizar acciones de la semana, próxima revisión y resultado esperado; plegar detalle secundario | Reducir carga cognitiva | Media (`BETA-05C.4`) |
| `WeekReviewScreen.tsx` (`InterventionReviewDecision.tsx`) | Revisar copy residual que explique lo que el sistema no hace | Simplificar a hecho + decisión + consecuencia breve | Consistencia editorial | Media (`BETA-05C.4`) |
