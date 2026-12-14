# Matriz de estado V3.2 (Secciones 5 a 29)

Leyenda de estado:
- **Implementado**: código en la rama `life/foundation-progression`.
- **Verificado visualmente**: captura original inspeccionada por el equipo de ejecución.
- **Verificado mediante prueba**: cubierto por Vitest y/o Playwright (Chromium/WebKit/Postgres).
- **Pendiente**: acción posterior autorizada fuera de esta entrega.
- **No verificable en el entorno**: requiere hardware o lector de pantalla físico.
- **Fuera de alcance**: excluido explícitamente del mandato V3.2.

| Sección | Tema | Implementado | Verificado visualmente | Verificado mediante prueba | Pendiente / Limitación |
|---|---|---|---|---|---|
| 5 | Bienvenida específica + 2 col escritorio | Sí (`ec32993`) | Sí (`01-bienvenida-390-viewport.png`, `01-bienvenida-1440.png`) | Sí (`experiencia-v32.spec.ts` Chromium + WebKit) | — |
| 6 | Barra persistente de CTA en editores largos | Sí (`ec32993`) | Sí (`02`, `05`, `06` a `390x844` y `390x460`) | Sí (`ctaVisible <= 844px`, sin solape) | Teclado virtual real en iOS/Android: No verificable en el entorno |
| 7 | Controles temporales 24 h sin AM/PM | Sí (`ec32993`) | Sí (`02-descanso-cta-persistente-390-viewport.png`) | Sí (0 `input[type="time"]`, Chromium + WebKit) | Dispositivos físicos: No verificable en el entorno |
| 8 | Patrones de descanso reversibles sin pérdida | Sí (`ec32993`) | Sí (`03`, `04`) | Sí (cancelar revierte desplazamiento y conserva 2 patrones) | — |
| 9 | Selección de actividades (3, 8, 20, búsqueda, personalizadas) | Sí (`ec32993`) | Sí (`05-seleccion-cta-persistente-390-viewport.png`, `14-veinte-actividades-indice-390.png`) | Sí (`experiencia-v32.spec.ts` + Vitest) | — |
| 10 | Editores de actividades y `WeeklyTimeBudget` | Sí (`ec32993`) | Sí (`06-gimnasio-cta-persistente-390-viewport.png`) | Sí (previsualización diferenciada de confirmado) | — |
| 11 | Mapa semanal adaptativo para rutinas 100 % flexibles | Sí (`ec32993`) | Sí (`09-mapa-flexible-adaptativo-390.png`) | Sí (`?fixture=flex&scene=map`, cuadrícula opcional) | — |
| 12 | Análisis de 168 h con observaciones relacionales y 4 vistas | Sí (`ec32993`) | Sí (`07-analisis-168h-1440.png`, `08-analisis-168h-390.png`) | Sí (`buildTimeInsights`, protección ante solape, `territory: null`) | Clasificación por ámbitos: Fuera de alcance (diseño documentado en `PARIDAD.md`) |
| 13 | Inicio sin duplicidad de pendientes (3 preguntas) | Sí (`ec32993`) | Sí (`10-inicio-sin-duplicidad-390-full.png`) | Sí (contadores sin mezcla actividad/sesión, 0 duplicación) | — |
| 14 | Inicio: agenda contextual y colapso de anteriores sin marcar realizadas | Sí (`ec32993`) | Sí (`10-inicio-sin-duplicidad-390-full.png`) | Sí (reloj determinista compartido, expansión de anteriores) | — |
| 15 | Inicio: continuidad metodológica real | Sí (`ec32993`) | Sí (`10-inicio-sin-duplicidad-390-full.png`) | Sí (avisos de salida del prototipo, sin estados inventados) | — |
| 16 | Semana responsive legible a 1024 px | Sí (`ec32993`) | Sí (`11-semana-1024-legible.png`) | Sí (9 anchos sin overflow ni truncado a 2 letras) | — |
| 17 | Semana: escenarios complejos (cruce de año, turnos, cortos, solape, nombre largo) | Sí (`ec32993`) | Sí (`12-semana-compleja-cruce-ano-1440.png`) | Sí (`?fixture=complex`, más DST en API `life-domain.test.ts`) | — |
| 18 | SessionEditor: aviso completo con nombre real antes del CTA | Sí (`ec32993`) | Sí (`13-session-editor-solape-movil-390.png`, `13-session-editor-solape-desktop-1440.png`) | Sí (advertencia arriba del CTA, todas las operaciones preservadas) | Lector de pantalla físico VoiceOver/TalkBack: No verificable en el entorno |
| 19 | UX Writing y nomenclatura unificada | Sí (`ec32993`) | Sí (todas las capturas V3.2 y `/semana` real) | Sí (`presentActivityName` / `labelOf`, sin tocar IDs) | — |
| 20 | Identidad visual Human Mastery | Sí (`ec32993`) | Sí (escudo, grafito, carmín, dorado, Geist + Barlow Condensed) | Sí | — |
| 21 | Auditoría de contratos (fuente única de verdad) | Sí | — | Sí (81 Vitest web + 74 Vitest API) | — |
| 22 | Componentes compartidos en rutas reales (`/semana`, `/panel`) | Sí (`dc21a17`, `cb223ab`) | Sí (`pg-01`, `pg-02`, `pg-03`) | Sí (`life-v32-real-postgres.spec.ts`) | — |
| 23 | Adaptador desacoplado de Fundación real | Sí (`6a546de`) | — | Sí (`foundation-integration-adapter.test.ts`, 3/3) | Activación en `/fundacion` real: Pendiente de aceptación humana |
| 24 | Pruebas con Postgres aislado local | Sí (`dc21a17`) | Sí (`pg-01`, `pg-02`, `pg-03`) | Sí (74/74 API + 2/2 E2E real + admin skip) | Tramo UI V3.2 sobre `/fundacion` activa: Pendiente de activación |
| 25 | Diagnóstico y corrección de `GET /life/snapshot` | Sí (`4a3cf52`) | — | Sí (`21.083 ms` → `14,03 ms`, 4.320 min DST verificados) | Deduplicación de query en guard y read-lock: Documentado como opcional |
| 26–28 | Evidencia visual, responsive, PDF y vídeo legible | Sí | Sí (láminas PDF verificadas) | Sí (Chromium + WebKit, 18,4 s vídeo sin acelerar) | — |
| 29 | Preparación de aceptación humana | Sí (`GUION_ACEPTACION_HUMANA.md`) | — | — | Aceptación humana real: Pendiente (no se declara ni se inventan puntajes) |
| 30 | Límites de despliegue (sin merge/push/deploy/staging/prod/fases C y D) | Cumplido | — | — | Fuera de alcance en esta entrega |
