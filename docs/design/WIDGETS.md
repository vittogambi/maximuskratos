# Sistema productivo de widgets — Maximus Kratos (Human Mastery)

Especificación productiva para `apps/web/components/widgets/` y `apps/web/components/ui/` (`ProgressRing`, `MetricValue`, `StatusDot`).

## Reglas semánticas inviolables

1. **Sin denominadores inventados**: `ProgressRing` retorna `null` cuando `max <= 0`. Nunca se dibuja un anillo vacío ni un `0 %` sin denominador legítimo del dominio (`totalCounted` de `OccasionSummaryPayload`).
2. **Separación estricta de dimensiones**:
   - **Cobertura diagnóstica** (`settled / required`) = cuánto ha explorado la persona, nunca «calificación personal».
   - **Ejecución semanal** (`done / totalCounted`) = ocasiones registradas en la semana civil, nunca prueba automática de haber logrado el resultado del plan.
   - **Resultado del plan** y **aprendizajes declarados** viven en sus propias vistas y contratos.
3. **Niveles progresivos**:
   - **Nivel 1 (Glanceable)**: cifra protagonista (`MetricValue`) + indicador (`ProgressRing` o tira de 7 días).
   - **Nivel 2 (Contextual)**: periodo civil (`Semana del …`), conteos complementarios (`por delante`, `sin registro`) y fecha de revisión.
   - **Nivel 3 (Exploratory)**: enlace o acción hacia `/semana`, ficha de plan o detalle contextual.

## Catálogo productivo activo (Fases 3, 4A, 4B y 4C)

| Widget | Archivo | Fuente real | Estados soportados |
| --- | --- | --- | --- |
| `WeeklyPulseWidget` | `apps/web/components/widgets/WeeklyPulseWidget.tsx` | `OccasionSummaryPayload` + `buildCalendarWeekCadence(CalendarPayload)` + `HomeWeekStripItem[]` | Normal (`2/5`), completo (`5/5` verde con explicación explícita cuando `hasOpenFlexible` sigue abierta), pie compacto integrado para día sin ocasiones (`quietDay` sin CTA rojo dominante y ancho acotado `compactWidth` en escritorio), semana sin denominador (`totalCounted === 0`, sin anillo), tira de 7 días con `isToday` independiente del estado (`done`/`skipped`/`today`/`planned`/`rest`), loading skeleton, stale y error con `Reintentar`. |
| `TodayCommitmentWidget` | `apps/web/components/widgets/TodayCommitmentWidget.tsx` | `HomeOccasion` (`selectHomeOccasions`) | Pendiente hoy / flexible esta semana, criterio `doneWhen` en `Noto Serif`, un único CTA primario (`Marcar como hecha`) con `loading`, enlace secundario (`Ver semana`), enlace a otras ocasiones de hoy y error inline (`role="alert"`). |
| `DiagnosticCoverageWidget` | `apps/web/components/widgets/DiagnosticCoverageWidget.tsx` | `GET /journey/territory/:territory` (`coverage.settled`, `coverage.required`, `coverage.state`, `exceptions`) | Explorado (`11/11` verde), parcial (`en curso` oro + `Seguir respondiendo`), sin empezar, sin denominador (`required <= 0`, suprime anillo y barra). Nunca presenta cobertura como puntaje ni desempeño. |
| `PersonalReadingWidget` | `apps/web/components/widgets/PersonalReadingWidget.tsx` | `fetchDesignContext` (`Reading[]`) + `declaredParts` | Nivel 1: interpretación en `Noto Serif` sin etiquetas repetitivas. Nivel 2: chip de reconocimiento si existe. Nivel 3: divulgación progresiva (`Ver en qué respuesta se basa`) con pregunta original, respuesta declarada y barra segmentada honesta de 5 puntos cuando respalda una escala 1–5. |
| `ActivePlanWidget` | `apps/web/components/widgets/ActivePlanWidget.tsx` | `PlanRow` (`fetchPlansList`) | Diferenciación visual por estado: plan activo/mantenimiento (`Ir a mi semana`), borrador retomable `PREPARING` (`Continuar diseño`), pausado y cerrado (`Consulta lo que quedó guardado`), sin porcentajes inventados. |
| `ReviewSummaryWidget` | `apps/web/components/widgets/ReviewSummaryWidget.tsx` | `OrganizationReview` (`OrganizationReviewScreen`) | Separa decisiones estructuradas (`Resultado`, `Próxima semana`, incluyendo `Todavía no lo sé`) de reflexiones escritas en `Noto Serif`, con acceso directo a `Editar revisión` y sin puntajes artificiales. |

## Próximos widgets (Fase 4D en adelante)

- **Fase 4D (Memoria, Propósito, IKIGAI, Cuenta y acceso)**: narrativa editorial personal, evolución verificada e integración de `IkigaiShell`.
- **`EvolutionWidget`**: diferido hasta que existan registros históricos comparables (`≥2` semanas cerradas) con contrato semántico explícito en backend.
