# Informe V3.2: Product Excellence e Integration Readiness

## 1. Resumen ejecutivo

V3.2 resuelve los defectos concretos detectados en la auditoría de V3.1 sin reiniciar la dirección visual Human Mastery ni reconstruir el dominio temporal. El trabajo se ejecutó sobre `life/foundation-progression` a partir del punto de recuperación verificable `7f516d7` (etiqueta `recovery/v3.1-baseline`) y se organizó en commits independientes por bloque, sin merge, push, deploy ni activación en producción.

### Commits independientes entregados

| Commit | Bloque | Alcance |
|---|---|---|
| `7f516d7` (`recovery/v3.1-baseline`) | Punto de recuperación | Base íntegra de V3.1 preservada antes de cambios V3.2. |
| `ec32993` | Bloque A | Bienvenida específica, barra persistente de CTA, relojes 24 h sin AM/PM, patrones de descanso reversibles, mapa flexible adaptativo, observaciones relacionales de 168 h, Inicio sin duplicidad con colapso de bloques anteriores, Semana legible a 1024 px, escenarios complejos y SessionEditor con aviso completo antes del CTA. |
| `6a546de` | Bloque B1 | Adaptador desacoplado de integración (`foundation-adapter.ts`), pruebas unitarias de roundtrip/conflictos y perfilador reproducible de `GET /life/snapshot`. |
| `4a3cf52` | Bloque B (Rendimiento) | Corrección acotada en `apps/api/src/journey/life/time.ts` (caché de `Intl.DateTimeFormat` y resolución O(1) de instantes civiles con prueba exhaustiva de 4.320 minutos en normal y DST Chile): `GET /life/snapshot` bajó de `21.083 ms` a `14,03 ms` (`1.503x`). |
| `dc21a17` | Bloque B2 | Suite E2E real contra Postgres aislado (`e2e/life-v32-real-postgres.spec.ts`) sobre `/fundacion`, `/semana` y `/panel`, más conexión de `onShiftWeek` en `SemanaApp.tsx`. |
| `cb223ab` | Bloque B (Auditoría compartida) | Corrección de regresión visual heredada en `WeekLive.module.css` detectada al inspeccionar `/panel` real (`LifeHome` superponía hora y nombre en filas de 3 columnas). |

## 2. Hallazgos resueltos del Bloque A

1. **Bienvenida específica**: se incorporó el subtítulo metodológico directo («Antes de decidir qué quieres transformar, vamos a comprender cómo utilizas tu tiempo y qué forma parte de tu vida hoy») y tres claves concisas manteniendo el CTA `Construir mi semana` visible sobre el pliegue a `390 x 844 px` (`bottom = 427 px`) y composición equilibrada en dos columnas en escritorio.
2. **Acción persistente en editores largos**: `.actionDock` fija el CTA principal en la zona inferior en móvil con `env(safe-area-inset-bottom)` y espacio inferior reservado en `.main`, colapsando a flujo normal con teclado virtual (`max-height <= 520 px`) y escritorio (`>= 1024 px`). Verificado a `390 x 844` en Descanso horario, Selección y Gimnasio (`bottom = 832 px`).
3. **Controles temporales 24 h coherentes**: se sustituyó `<input type="time">` (dependiente del locale del sistema operativo con AM/PM en Chromium macOS) por un control unificado de 24 h (`00` a `23` y minutos en pasos de 5) accesible por teclado y lector de pantalla, verificado en Chromium y WebKit.
4. **Patrones de descanso reversibles**: la edición usa un borrador temporal aislado; reasignar noches de otro patrón muestra vista previa explícita del desplazamiento y pulsar «Cancelar sin cambios» descarta el borrador sin alterar patrones confirmados ni permitir pérdida de datos al añadir un segundo horario.
5. **Mapa semanal adaptativo**: en rutinas 100 % flexibles (`clockedMinutes === 0`), la vista prioriza la distribución agregada de horas y actividades flexibles, dejando la cuadrícula horaria vacía como consulta opcional desplegable.
6. **Análisis de las 168 horas**: se añadieron observaciones relacionales (`buildTimeInsights`) y dos tarjetas descriptivas respaldadas por datos reales («Tu descanso y tu trabajo», protegida ante solapamientos, y «Tus días no son iguales» con barras diarias de ocupación).
7. **Inicio sin duplicidad y agenda contextual**: se eliminó el bloque duplicado de `Por organizar` en móvil, reorganizando la pantalla en tres bloques claros (hoy, esta semana, construye con propósito), con contadores sin ambigüedad entre actividades y sesiones, colapso de bloques anteriores sin marcarlos realizados y reloj determinista compartido.
8. **Semana legible a 1024 px y escenarios complejos**: entre `768` y `1339 px` la cuadrícula semanal recibe el ancho completo y los paneles contextuales se disponen en dos columnas debajo, eliminando el truncado a «Do...», «Tra...» y «Gi...». El diseño completo de tres regiones se activa desde `1340 px`. Se añadió y verificó el fixture `complex` (cruce de año `2026-12-28`, turnos, bloques cortos de 30 min, solape permitido y nombres largos).
9. **SessionEditor sin recorte**: la alerta de solapamiento con nombre real de la actividad coincidente se renderiza inmediatamente bajo el intervalo horario y antes de la tabla de impacto y del CTA, visible íntegramente en móvil y escritorio (`1440 px`).
10. **Política unificada de nomenclatura**: mapa de presentación consistente (`Dormir` → `Descanso`, `Trabajar` → `Trabajo`, `Alimentarme` → `Comidas`, `Trasladarme` → `Traslados`, `Mantener mi hogar` → `Hogar`) sin modificar IDs ni claves de catálogo.

## 3. Hallazgos resueltos del Bloque B

1. **Adaptador de integración desacoplado**: `foundation-adapter.ts` separa presentación, estado de interacción y persistencia real (`DraftPayload` + `FoundationDraftSaver`), preservando borradores existentes, deseos, indicadores y `skippedGroups`, sin activar todavía el candidato en `/fundacion`.
2. **Auditoría de componentes compartidos**: se validó `WeekSurface`, `WeekFigures`, `SessionEditor`, `MemberSideNav`, `LifeHome` y `SemanaApp` en rutas reales sin props del prototipo. La inspección real de `/semana` y `/panel` detectó y corrigió dos defectos reales:
   - `SemanaApp` no pasaba `onShiftWeek` a `WeekSurface`, impidiendo cambiar de semana directamente desde la semana actual.
   - `WeekLive.module.css` aplicaba una rejilla de 4 columnas a `.row`, rompiendo las filas de 3 columnas de `LifeHome` en `/panel`.
3. **Pruebas contra Postgres aislado**: ejecutadas contra `127.0.0.1:5433/mk_life_phase3` (74/74 pruebas API DB + DST y 2/2 recorridos E2E reales en navegador cubriendo gate `403`, recuperación tras recarga, conflicto `409` en 2 pestañas, error `503` + reintento, confirmación duplicada, preparación de semana, `place`, `Quitar hora`, `Quitar día`, `Omitir esta sesión`, cambio de semana y conservación intacta de la rutina habitual).
4. **Diagnóstico y corrección de `GET /life/snapshot`**: se midió una latencia real de `21.083 ms` (p50 caliente `20.665 ms`) causada por ~299.520 instanciaciones de `Intl.DateTimeFormat` por petición dentro de un bucle minuto a minuto en `time.ts`. Tras la corrección O(1), el mismo endpoint respondió en `14,03 ms` (`p50 = 13,84 ms`) con payload idéntico de `22.526 bytes`.

## 4. Taxonomía de estado de esta entrega

- **Implementado**: todos los requisitos de Bloque A (secciones 5 a 20) y Bloque B (secciones 21 a 25) dentro del alcance autorizado.
- **Verificado visualmente**: capturas originales inspeccionadas en `390 x 844`, `1024`, `1440`, además de `/semana` y `/panel` reales contra Postgres y láminas del PDF visual.
- **Verificado mediante prueba**: 81 pruebas Vitest web, 74 pruebas Vitest API (incluyendo Postgres y 4.320 minutos DST), 7 pruebas Playwright V3.2 en Chromium y WebKit (9 anchos + `390 x 460`) y 2 recorridos E2E reales en Postgres aislado.
- **Pendiente**: aceptación humana presencial con el guion de `GUION_ACEPTACION_HUMANA.md` y posterior activación controlada en `/fundacion`.
- **No verificable en el entorno**: comportamiento táctil y teclado virtual en dispositivos físicos iOS y Android, y lectura en vivo con VoiceOver/TalkBack real.
- **Fuera de alcance**: merge, push, deploy, cambios en staging/producción, activación por defecto de `/fundacion` y fases funcionales C y D.
