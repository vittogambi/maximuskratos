# Maximus Kratos — Masterplan de Implementación Beta 1.0

Plan ejecutable de cierre desde `537d287` (`life/foundation-progression`) hasta Beta 1.0 privada (objetivo interno: **12 de enero de 2027**).

---

## 1. Mapa de conexiones funcionales voluntarias (`DEC-01` a `DEC-06`)

Recorrido orientativo (nunca secuencia obligatoria):
`Fundación -> Perfil Maestro -> Autoconocimiento -> IKIGAI -> Mi dirección -> Diseñar un cambio -> Mis planes -> Semana -> Inicio -> Revisión -> Mi recorrido -> Reevaluación`.

| Conexión | CTA exacta | Condición | Datos transferidos / Contrato | Persistencia y seguridad |
| --- | --- | --- | --- | --- |
| IKIGAI -> Mi dirección | `Incorporar a mi dirección` | Sesión IKIGAI completada por miembro autenticado con ≥1 conclusión real (`hypotheses` o síntesis guardada) | Conclusión seleccionada + edición local en `sessionStorage` (`writeDirectionExploreHandoff`, nunca query string). Destino `/proposito` usando `saveDirection` (`DirectionVersion`) | Exige vista previa comparativa con Dirección vigente y confirmación explícita; nunca sobrescribe borradores ni versiones previas; cancelar no altera nada |
| IKIGAI -> Diseñar un cambio | `Diseñar un cambio` | Sesión IKIGAI completada con ≥1 conclusión real | Conclusión elegida en `writeDirectionExploreHandoff` con `origin: { kind: 'IKIGAI_SESSION', sourceId }` -> `/disenar` (`createDesign`) | Entra al Paso 1 editable; nunca crea planes activos, actividades ni horarios en automático; cancelar no toca IKIGAI ni planes existentes |
| Perfil Maestro -> IKIGAI | `Explorar mi IKIGAI` / `Continuar IKIGAI` / `Ver resultado IKIGAI` | Siempre visible en Perfil Maestro | Lectura de sesión IKIGAI del miembro (estado real: `Sin comenzar`, `En curso`, `Completado`) + conclusión seleccionada si existe | Sin puntuación de IKIGAI; si falla la lectura muestra estado recuperable sin inventar datos |
| Mi recorrido -> IKIGAI / Dirección / Planes | `Ver resultado` / `Ver dirección` / `Ver plan` | Solo cuando existe hito persistido con fecha real comprobable | `memory-events.ts`: agregar `IKIGAI_COMPLETED` desde snapshot/sesión persistida + hitos existentes (`DIRECTION_VERSION`, `TERRITORY_CUT`, `ROUTINE_SNAPSHOT`, `WEEK_DECISION`, `PLAN_CLOSED`) | Sin eventos sintéticos ni duplicados; sin estados actuales sin fecha |
| Semana franja vacía -> Rutina / Plan | `Agendar sesión` / `Agendar acción de plan` | Semana aplicada y editable (`!absent && !readOnly`) | `SessionEditor` (`POST /life/occurrences/:id/place`) y `ActionSlotPicker` (`savePlanPlacements`) | Conserva CAS `revision`, `409` y separación entre rutina habitual y semana concreta |

---

## 2. Paquetes de implementación ordenados

### Paquete 1 — `BETA-05C.1` (Imprescindible Beta 1.0 · Tamaño M)
**Objetivo**: Reservar reversiblemente «Alineación general sobre 100» (`DEC-03`) y consolidar Perfil Maestro progresivo desde Fundación con estado real de IKIGAI (`DEC-06`, `DEC-04`).

- **Alcance cerrado**:
  - Crear bandera `SHOW_GENERAL_ALIGNMENT = false` en `apps/web/lib/product-phase.ts`.
  - Ocultar en presentación las exposiciones de `alignment.general` / `X de 100` en `DiagnosticStoredScreen.tsx:271-273`, `MasterProfileScreen.tsx:96`, `master-profile-compose.ts:136-137`, `HumanMasteryPortrait.tsx:363-364` y `MemoryScreen.tsx:686,710`, manteniendo intactos API, scoring y `packages/matrix-engine`.
  - Mostrar en `MasterProfileScreen.tsx` bloque de estado real de IKIGAI (`Sin comenzar`, `En curso`, `Completado` y conclusión si existe autorización/persistencia) y distinguir visualmente información declarada (Fundación/respuestas), calculada (lecturas de ámbito) y registrada (planes/acciones).
  - Asegurar utilidad real de Perfil Maestro en cuentas con Fundación completada y sin cuestionario (sin lenguaje negativo de incompletitud).
- **Fuera de alcance**: modificar `packages/matrix-engine`, scoring, preguntas o contratos de diagnóstico.
- **Archivos a leer/modificar**: `apps/web/lib/product-phase.ts`, `apps/web/features/diagnostic/DiagnosticStoredScreen.tsx`, `apps/web/features/profile/MasterProfileScreen.tsx`, `master-profile-compose.ts`, `HumanMasteryPortrait.tsx`, `apps/web/features/memory/MemoryScreen.tsx`, `apps/web/lib/ikigai-api.ts`.
- **Criterios de aceptación**: en ninguna pantalla de miembro aparece «Alineación general: X de 100» con la bandera en `false` (y vuelve a mostrarse si se cambia a `true`); Perfil Maestro funciona desde Fundación sin cuestionario y muestra estado real de IKIGAI sin puntuación; `tsc --noEmit` en 0.
- **Riesgos / alternativa**: si el API actual de IKIGAI no tiene endpoint ligero de «última sesión del miembro» por JWT, verificar `apps/api/src/ikigai/ikigai.controller.ts` y usar el endpoint existente o fallback honesto «Explorar mi IKIGAI» sin inventar estado.
- **Commit sugerido**: `BETA-05C.1: Reserve general alignment score presentation (DEC-03) and upgrade MasterProfile progression (DEC-06)`.

### Paquete 2 — `BETA-05C.2` (Imprescindible Beta 1.0 · Tamaño M)
**Objetivo**: Implementar la experiencia completa de cierre de IKIGAI e incorporación voluntaria y editable hacia Mi dirección y Diseñar (`DEC-01`, `DEC-04`).

- **Alcance cerrado**:
  - En `apps/web/features/ikigai/result-view.tsx`, ofrecer al finalizar (cuando corresponda): `Consultar mi resultado`, `Incorporar a mi dirección`, `Diseñar un cambio` y `Guardar para después`.
  - Flujo `Incorporar a mi dirección` (en `BottomSheet` o paso inline):
    1. Listar conclusiones reales expresadas por la persona en la sesión IKIGAI (`hypotheses` / síntesis).
    2. Permitir elegir cuál incorporar y editar el texto en vista previa.
    3. Consultar y mostrar la Dirección vigente (si existe) para que la persona vea qué cambia antes de confirmar.
    4. Confirmación explícita -> guardar vía `saveDirection` o pasar a `/proposito` con handoff en `sessionStorage` (`writeDirectionExploreHandoff`), sin sobrescribir borradores en silencio ni duplicar al repetir.
  - Flujo `Diseñar un cambio`: elegir conclusión real -> `writeDirectionExploreHandoff` con `origin: { kind: 'IKIGAI_SESSION', sourceId }` -> `/disenar` en Paso 1 editable.
  - Verificar que el diagrama de cuatro círculos (`ikigai-circles.tsx`) no presente el modelo como diagnóstico clínico ni creación de los autores y no exija monetizar el propósito (`DEC-01`).
- **Fuera de alcance**: modificar `@mk/ikigai-engine`, preguntas canónicas de IKIGAI, ni crear planes/horarios automáticos.
- **Archivos a leer/modificar**: `apps/web/features/ikigai/result-view.tsx`, `result-page.tsx`, `ikigai-circles.tsx`, `apps/web/lib/direction-explore-handoff.ts`, `apps/web/features/direction/DirectionScreen.tsx`, `apps/web/features/plans/design/StepChange.tsx`.
- **Criterios de aceptación**: nunca pasa contenido privado por URL/query string; cancelar vuelve sin mutar nada; repetir la incorporación no duplica registros; activar un plan desde IKIGAI exige pasar por Diseñar y confirmar explícitamente.
- **Commit sugerido**: `BETA-05C.2: Add guided voluntary IKIGAI handoff to Direction and DesignStudio (DEC-01, DEC-04)`.

### Paquete 3 — `BETA-05C.3` (Imprescindible Beta 1.0 · Tamaño S)
**Objetivo**: Alinear Hoja de propósito (`DEC-02`), recepción de handoff en Dirección, hito de IKIGAI en Mi recorrido (`DEC-04`) y coherencia de Reevaluación.

- **Alcance cerrado**:
  - Verificar `apps/web/features/direction/PurposeSheet.tsx`: 9 componentes editables y evolutivos, sin firma obligatoria ni certificado obligatorio, preservando `PurposeRevision`, borradores e históricos.
  - En `apps/web/features/direction/DirectionScreen.tsx`: consumir handoff de IKIGAI mostrando origen verificable y comparando contra borrador/dirección vigente antes de guardar nueva `DirectionVersion`.
  - En `apps/web/features/memory/memory-events.ts` y `MemoryScreen.tsx`: añadir categoría/hito `IKIGAI_COMPLETED` solo cuando exista fecha persistida real; evitar duplicados.
- **Fuera de alcance**: inventar eventos históricos sin timestamp real o alterar requisitos de completitud de Propósito.
- **Archivos a leer/modificar**: `apps/web/features/direction/PurposeSheet.tsx`, `DirectionScreen.tsx`, `apps/web/features/memory/memory-events.ts`, `MemoryScreen.tsx`.
- **Criterios de aceptación**: Hoja de propósito guarda borrador y crea nueva versión sin perder historia; Mi recorrido muestra hitos cronológicos reales con navegación directa; `tsc --noEmit` en 0.
- **Commit sugerido**: `BETA-05C.3: Align PurposeSheet (DEC-02), Direction IKIGAI reception, and Memory IKIGAI milestones`.

### Paquete 4 — `BETA-05C.4` (Importante si hay margen · Tamaño S)
**Objetivo**: Simplificar `PlanDetailScreen.tsx`, limpiar copy defensivo residual y revisar `RevealBlock` en superficies secundarias.

- **Alcance cerrado**:
  - En `apps/web/features/plans/PlanDetailScreen.tsx`: priorizar acciones de la semana, botón a Semana, próxima revisión y resultado esperado; agrupar evidencia/histórico/metodología en bloques plegables sin tarjetas anidadas.
  - Eliminar copy redundante o defensivo residual en `InterventionReviewDecision.tsx` y `PlanDetailScreen.tsx`.
  - Verificar que `RevealBlock` en `MasterProfileScreen` y `DirectionScreen` no reanime toda la vista al cambiar filtros locales.
- **Commit sugerido**: `BETA-05C.4: Streamline PlanDetailScreen hierarchy and clean remaining review/profile copy`.

### Paquete 5 — `BETA-05D` (Importante si hay margen · Tamaño S)
**Objetivo**: Permitir agendar una acción de plan directamente desde una franja vacía del calendario en `/semana`.

- **Alcance cerrado**:
  - Elevar o compartir la lectura de acciones de plan sin hora fija entre `PlanWeekStrip.tsx` y el sheet contextual `slotTarget` de `SemanaApp.tsx`, de modo que pulsar una franja libre (`18:30`) ofrezca: (1) sesiones pendientes de rutina, (2) acciones de plan sin horario fijo (guardando vía `savePlanPlacements`), (3) añadir actividad a mi rutina.
  - Asegurar que al cerrar el editor se preserva exactamente el scroll de `TimeGrid`.
- **Fuera de alcance**: endpoint de actividad puntual de 1 solo día sin rutina (requiere extensión de API -> Post-Beta 1.0).
- **Archivos a leer/modificar**: `apps/web/features/week/SemanaApp.tsx`, `apps/web/features/week/PlanWeekStrip.tsx`, `apps/web/features/week/calendar/WeekSurface.tsx`.
- **Commit sugerido**: `BETA-05D: Support scheduling unplaced plan actions directly from empty TimeGrid slots`.

### Paquete 6 — `BETA-06B` y `BETA-06C` (Imprescindible antes de invitar usuarios reales · Tamaño M)
**Objetivo**: Cerrar control de acceso real de beta privada y preparación de entorno staging/beta según `docs/release/BETA_1_ENV_RUNBOOK.md`.

- **`BETA-06B` (código ejecutable por agente, requiere confirmación de contrato si toca API)**:
  - Control real de registro para beta privada (invitación/allowlist en servidor; ocultar enlaces o `noindex` **no** protege `/register`).
  - Documentar o resolver de forma segura los 2 ítems históricos de drift preexistentes en `daily_reflections` y `life_occurrences` (`BETA_1_ACCEPTANCE.md` §2) sin reescribir migraciones ya aplicadas ni ejecutar `migrate reset`.
- **`BETA-06C` (requiere credenciales y autorización externa de Vitto — NO ejecutar por agente sin permiso)**:
  - PostgreSQL 16 dedicado, `npm run db:migrate:deploy` + `npm run db:check-drift`, HTTPS + `CORS_ORIGINS` + cookies `secure`, `RESEND_API_KEY` + dominio verificado para reset de contraseña, worker `notifications-dispatcher`, backup `pg_dump` + prueba real de `pg_restore`, alta explícita del primer `SUPER_ADMIN` y verificación de `EARLY_ACCESS_MODE = true` + `/api/v1/health/ready` + `/api/v1/health/build`.

### Paquete 7 — `BETA-07` (Imprescindible cierre de release · Tamaño M)
**Objetivo**: Aceptación integral final sobre el commit candidato Beta 1.0 (`docs/release/BETA_1_ACCEPTANCE.md` §4 y §7).

- Ejecutar en entorno aislado (nunca `mk_life_phase3` ni puertos `3000`/`4000`): `tsc --noEmit` (API + web), `npm run check:build`, `npm test`, `npm run test:life`, `npm run test:acceptance`, Playwright Chromium + WebKit (`mobile-ui-standard.spec.ts`), capturas 320–1440 px y pruebas manuales de Vitto en iPhone Safari / Android Chrome reales.

---

## 3. Lista explícita de funcionalidades posteriores a Beta 1.0 (Post-Beta)

- Pagos productivos Mercado Pago (reemplazar `FakeMercadoPagoAdapter` y transición de prueba de 30 días).
- OAuth / sincronización bidireccional con Google Calendar y Apple Calendar.
- Creación de eventos puntuales de un solo día en Semana sin crear actividad habitual (extensión de API/dominio).
- Unificación de modelo de datos entre `LifeOccurrence` y `WeekPlan` placements.
- Drag-and-drop avanzado con redimensionado de bloques en calendario.
- Notificaciones push productivas (VAPID) y SMTP transaccional ampliado fuera de recuperación de contraseña.
- IA generativa o motores secundarios de recomendación.
- Aplicaciones móviles nativas.
- Ratificación metodológica definitiva de `DEC-01` a `DEC-06` por Rafa (habilitando o retirando `SHOW_GENERAL_ALIGNMENT`).
