# DELTA V12.1

Base: aplicación V12 `bcce3f8`, documentación `38bc688`, rama `life/foundation-progression`.
Servidor que ya estaba en marcha: Web `127.0.0.1:3072` (`next start`, commit sellado `38bc688`) y API `127.0.0.1:4072` (`release: bcce3f8`, `civilToday: 2026-12-07`).
Código nuevo revisado en `next dev` `127.0.0.1:3082` contra la misma API. `3072` no se reemplazó.

Sin migraciones, sin merge, sin push, sin staging.

Estados: IMPLEMENTED, VERIFIED_UI, VERIFIED_API, PARTIAL, BLOCKED, NOT_APPLICABLE.

## Inventario breve (A01)

Familias activas de un miembro. No incluye prototipos descartados ni el laboratorio.

| Superficie | Componente | Qué hace | Guardado | Forma | Primitiva |
| --- | --- | --- | --- | --- | --- |
| Bienvenida y Fundación | `FoundationScenes` vía `FoundationV4App` | Arma la rutina | Borrador y confirmación explícita | Wizard de página | `Button`, `DaySelector`, `CompactClock`, `TextField` |
| Descanso | `SleepClockScene` | Tramos, cruce de medianoche | Explícito | Página | `DaySelector`, `CompactClock` |
| Actividades, deseos, indicadores | escenas de Fundación y `LineSheet` | Elige e incorpora | Explícito | Página y sheet | `ChoiceToggle`, campos de `Field` |
| Horarios y duraciones | `AskTime` en Fundación | Reloj, día, semana o sesiones | Explícito | Página | `DaySelector`, `DurationPillsEditor` |
| Trabajo y comidas | panel `work-meal-panel` | Pausa, coexistencia o ajuste | Explícito | Dentro del wizard | tarjetas de selección |
| 168 h | insight de Fundación | Muestra el reparto, no lo edita | No guarda solo | Página | gráficos existentes |
| Semana | `WeekSurface` en `SemanaApp` | Día, agenda, mapa | Movimiento con confirmación | Página | `BottomSheet`, `LivingDateStrip` |
| Ocurrencia | `SessionEditor` | Edita o mueve | Explícito, CAS | Bottom sheet | `TimeField` |
| DesignStudio | `StepChange` a `StepReview` | Diseña y activa | Explícito por paso | Wizard | `TextField`, `NumberField`, `SegmentedControl`, `ChoiceToggle` |
| Registro | `ActionRecordSheet`, `QuickCaptureSheet` | Marca una sesión | Explícito | Sheet | radios existentes |
| Revisión | `WeekReviewScreen`, `PlanOutcomeReview` | Observa y decide | Explícito, por operación | Página | `TextAreaField`, `Button` |
| Propósito, IKIGAI, perfil | shells propios | Respuestas versionadas | El contrato de cada flujo | Página | campos de cada shell |
| Diagnóstico | `ScaleOptions` | Instrumento | El contrato del instrumento | Página | escala protegida, área táctil ya de 44 px o más |
| Cuenta | pantallas de cuenta | Datos y preferencias | Explícito | Página | campos existentes |

## Bloque A

| ID | Estado | Qué quedó |
| --- | --- | --- |
| A01 | IMPLEMENTED | Inventario de arriba. No se reescribió cada formulario. |
| A02 | IMPLEMENTED | Se extendió `Field` (`optional`, `NumberField`) y se añadió `SegmentedControl`. Siguen `ChoiceControl`, `BottomSheet`, `Button`, `DaySelector`, `CompactClock`. |
| A03 | IMPLEMENTED | El control compartido mantiene 16 px, alto 48 px, etiqueta visible, 7 px entre etiqueta y campo, radio y foco de los tokens. «Opcional» va junto a la etiqueta. |
| A04 | PARTIAL | Frecuencia de una acción usa control segmentado. Veces y minutos usan número con unidad y permiten borrar el texto antes de salir del campo. Las opciones con explicación siguen en tarjeta. No se reemplazó el reloj nativo. |
| A05 | PARTIAL | Duración vacía en una acción marcada muestra «Indica cuánto dura cada sesión.» El resto de formularios conserva sus mensajes. No se recorrió un error en cada familia. |
| A06 | PARTIAL | No se convirtió ningún guardado explícito en autosave. El borrador de Fundación y el de DesignStudio siguen como estaban. |
| A07 | PARTIAL | Cabecera de Semana compactada. No se añadió un hack global de `visualViewport`. |
| A08 | PARTIAL | El control segmentado dura 140 ms y se apaga con `prefers-reduced-motion`. No hay animaciones nuevas de desplazamiento. |

Prueba de primitivas: `apps/web/test/form-fields.test.tsx` (14 pruebas con `design-step-change`, en verde).

## Bloque B

| ID | Estado | Qué quedó |
| --- | --- | --- |
| B01 | VERIFIED_UI | Una sola línea: «Así podría verse tu semana». Captura `docs/historial/evidencias/phase-v12-1-evidence/01-bienvenida-390.png`. |
| B02 | VERIFIED_UI | El descanso muestra 8 h, el cruce «23:00 → día siguiente 07:00» y «Lunes 23:00 a martes 07:00 (8 h)». Captura `02-descanso-390.png`. Las reglas de tramo no se cambiaron. |
| B03 | PARTIAL | La selección de actividades sigue operable. Captura `03-actividades-390.png`. No se rehízo el alta de deseos en este pase. |
| B04 | PARTIAL | El horario sugerido de Trabajo sigue rotulado como editable. Captura `04-trabajo-390.png`. |
| B05 | VERIFIED_UI | Al elegir la pausa se ven jornada, pausa, trabajo efectivo y tiempo ocupado antes de aplicar. Captura `05-pausa-comida-390.png`. El cálculo sigue en `work-meal-schedule.ts`. |
| B06 | PARTIAL | Se quitó «aproximadamente un tercio» y el porcentaje de descanso más trabajo. La cuenta de 168 h no se tocó. Captura `06-168h-390.png`. |
| B07 | PARTIAL | Fundación y la edición posterior siguen compartiendo horario, días y duración. No se unificó cada variante en un solo componente. |

## Bloque C

| ID | Estado | Qué quedó |
| --- | --- | --- |
| C01 | VERIFIED_UI | En 390×844, con la semana aún sin preparar, el calendario pasa de y=582 a y=374. Se recuperan 208 px. `docs/historial/evidencias/phase-v12-1-evidence/calendar-y.json`, `07b-semana-dia-antes-390.png`, `07-semana-dia-390.png`. |
| C02 | VERIFIED_UI | Fecha y Añadir, Calendario o Rutina más Filtrar, navegación de días, Día Agenda Semana, y la vista previa solo si la semana no está preparada. |
| C03 | VERIFIED_UI | La tarjeta grande pasó a una fila: «Vista previa de tu rutina», «Prepara estas fechas para hacer cambios.», botón «Preparar». No prepara al mirar. |
| C04 | PARTIAL | La vista Día de 24 h se mantiene y se ve en la captura. El arrastre no se volvió a ejecutar en este pase. |
| C05 | VERIFIED_UI | Agenda: nombre, horario, duración. Si el reloj cae dentro del bloque previsto dice «Previsto para ahora» y la duración queda en el extremo, sin repetir «En curso». Captura `08-semana-agenda-390.png`. |
| C06 | VERIFIED_UI | Mapa de siete días con marcas 06, 12 y 18, leyenda de categorías y «Por organizar» cuando hay sesiones flexibles. Captura `09-semana-mapa-390.png`. |
| C07 | PARTIAL | Escritorio 1280: captura `11-semana-desktop-1280.png`. El arrastre de escritorio no se reejecutó. |
| C08 | PARTIAL | `SessionEditor` y el CAS no se reescribieron. |
| C09 | PARTIAL | `SemanaApp` sigue siendo el calendario. `PlanWeekStrip` sigue para filtrar un plan. No se crearon actividades ficticias. |

A 320 px el recorrido no desborda en horizontal (`10-semana-320.png`).

## Bloque D

Plantillas activas contadas en código: Mentalidad 9, Finanzas 5, Relaciones 5, Salud física 3. Total 22.

| ID | Estado | Qué quedó |
| --- | --- | --- |
| D01 | PARTIAL | Las tarjetas muestran `seeks` (el propósito), no la instrucción completa de `action`. Títulos ajustados: MEN-E1 «Responder con más calma», SAL-A1 «Moverte en la semana», REL-C1 «Elige con quién compartir tu tiempo», FIN-C1 «Ver los gastos imprevistos». IDs, indicadores y acciones no se tocaron. La API en `4072` sigue siendo el build `bcce3f8`: los títulos nuevos no se ven ahí hasta recompilar la API. |
| D02 | IMPLEMENTED | Pregunta «¿Qué quieres cambiar?» y etiqueta visible «El cambio que buscas». Prueba de componente en verde. Sin captura nueva del paso. |
| D03 | PARTIAL | El título «¿Qué quieres que sea distinto?» ya estaba. No se rediseñó el paso. |
| D04 | PARTIAL | El título «Elige cómo empezar» ya estaba. La deduplicación de V12 se mantiene. |
| D05 | IMPLEMENTED | Frecuencia segmentada, veces (1 a 21, el máximo del contrato) y minutos (1 a 600) con unidad, resumen «N sesiones × M min = … por semana». Sin captura del paso. |
| D06 | PARTIAL | La revisión y la vuelta entre pasos quedan como en V12. |
| D07 | PARTIAL | El contrato de activación no se modificó. |

## Bloque E

| ID | Estado | Qué quedó |
| --- | --- | --- |
| E01 | PARTIAL | Los registros existentes no se reestructuraron. |
| E02 | PARTIAL | No se ejecutó el caso de cuatro sesiones, dos el mismo día, un registro y cierre. El puente `WeekPlan` no se cambió. |
| E03 | PARTIAL | «Registrar evidencia anticipada» pasó a «Anotar lo que ya puedes comprobar». El resto de la revisión queda como en V12. |
| E04 | PARTIAL | `TextAreaField` ya crece hasta 256 px. No se recorrió cada reflexión. |
| E05 | PARTIAL | No se reescribieron Propósito, IKIGAI ni Perfil. |
| E06 | PARTIAL | No se tocaron preguntas, escalas ni Matriz v2. Los puntos de la escala ya tienen alto táctil de 44 px o más. Sin captura nueva. |
| E07 | PARTIAL | Cuenta y preferencias no se reestilizaron en este pase. |

## Bloque F

| ID | Estado | Qué quedó |
| --- | --- | --- |
| F01 | PARTIAL | Primitivas: vacío durante la edición, número válido, error que aparece y desaparece, opción segmentada. No hay una prueba por cada formulario de la app. |
| F02 | PARTIAL | 390×844, 320 sin overflow horizontal y 1280 capturados en Chromium. No se recorrieron 375, 412 ni tablet. `prefers-reduced-motion` no se volvió a filmar. El teclado real de un teléfono no se probó. |
| F03 | PARTIAL | Recorrido sintético: Fundación, descanso, trabajo, comida, 168 h, confirmación, Semana en Día, Agenda y mapa. No se llegó a diseñar un plan, registrar, revisar ni abrir Perfil en este pase. |
| F04 | PARTIAL | Capturas reales en `docs/historial/evidencias/phase-v12-1-evidence/`. Faltan DesignStudio, registro, revisión, diagnóstico, cuenta y el editor de ocurrencia. |
| F05 | IMPLEMENTED | Este archivo y `GUIA_ACEPTACION_HUMANA_V12_1.md`. |

## Puertas

- HUMAN_ACCEPTANCE = RECHECK_REQUIRED
- MIG_REAL = BLOCKED
- STAGING_INTEGRATION_READY = NO
- COMMERCIAL_ENABLEMENT = DISABLED
- PRODUCTION_RELEASE = NOT_AUTHORIZED
- Hardware físico = NOT_RUN

## Limitaciones

- `127.0.0.1:3072` sigue sirviendo el build anterior. El código de esta entrega está en el árbol y en `127.0.0.1:3082` mientras ese proceso siga vivo.
- Los títulos de plantilla viven en la API. Hace falta recompilar `4072` para verlos.
- El calendario a y=374 incluye la fila de vista previa. Esa fila solo está cuando la semana no se ha preparado.
