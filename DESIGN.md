# Maximus Kratos: contrato de diseño del producto web (Human Mastery)

## Alcance y autoridad

Este contrato define la dirección artística vigente (**Human Mastery**), tokens productivos, roles tipográficos, primitivas, widgets, navegación, motion y criterios de verificación de Maximus Kratos.

Orden para resolver conflictos:
1. Contratos funcionales, permisos y reglas semánticas del dominio de MK.
2. Accesibilidad (WCAG AA verificado) y seguridad.
3. Este documento (`DESIGN.md`), `docs/design/MOTION.md` y `docs/design/WIDGETS.md`.
4. Tokens productivos (`apps/web/styles/human-mastery.css`) y primitivas compartidas (`apps/web/components/ui/`, `apps/web/components/widgets/`).
5. CSS heredado en `apps/web/app/globals.css`, solo como referencia de superficies aún no migradas.

El CSS nunca decide metodología, permisos, cálculos ni persistencia. Una regla visual nunca elimina una capacidad del producto.

---

## Identidad: Human Mastery

Maximus Kratos es un instrumento personal de autoconocimiento, dirección y ejecución. Su identidad visual aprobada (**Human Mastery**) articula **tres registros compositivos** sobre las mismas foundations obsidiana (sin crear temas paralelos):
- **Performance**: widgets de datos reales, métricas con denominador, progreso y cadencia semanal (`Inicio`, `Semana`, seguimiento de planes).
- **Precision**: listas operativas, grupos de configuración, controles táctiles y navegación discreta (`Cuenta`, gestión, navegación y operaciones frecuentes).
- **Reflection**: composición editorial directa sobre el lienzo en `Noto Serif` (`#EFE7DA`) para palabras propias, dirección personal, lectura diagnóstica, memoria e `IKIGAI`.

Usar siempre el componente `Logo` y los assets originales. Conservar proporciones.

---

## Superficies y shells

| Superficie | Shell | Navegación | Estado de migración |
| --- | --- | --- | --- |
| App de miembros | `AppShell` (`data-mk-surface="member"`, `.mk-app-shell`) | Sidebar en escritorio (`244 px`); barra inferior integrada de 4 destinos en móvil (`Inicio`, `Semana`, `Planes`, `Más`) | **Human Mastery completo** (Fases 3–4D): Inicio adaptativo, Semana, Ámbitos, Planes, Diseño guiado, Revisiones, Memoria, Propósito y Cuenta. |
| Cuestionario | `.dk-shell` (`data-mk-surface="questionnaire"`, `PlayerStage`) | Progreso contextual, retroceso y salida (`ProgressRail`) | **Human Mastery completo** (Fase 4B–4C): lienzo obsidiana directo, selección dorada sólida, controles táctiles. Independiente de `AppShell` e `IkigaiShell`. |
| IKIGAI independiente | `IkigaiShell` (`data-mk-surface="ikigai"`, `.ik-app`) | Logo, salida, progreso y acciones | **Human Mastery completo** (Fase 4D): obsidiana `#0C0D10`, pista dorada y controles redondeados. Sin nav ni footer de marketing. |
| Acceso | `AuthShell` (`data-mk-surface="auth"`, `.auth-shell`) | Enlaces contextuales de acceso/recuperación | **Human Mastery completo** (Fase 4D): `/login`, `/register`, `/forgot-password`, `/reset-password`. |
| Bienvenida | `data-mk-surface="welcome"` | Barra superior compartida (Atrás, indicador estable de 4 escenas y Omitir introducción). Sin sidebar ni barra inferior | **Human Mastery Cinematic (M12.1)**: primera entrada opcional en `/bienvenida`. Escultura integrada con fusión de luz (`statue-beam-dark` / `statue-beam-lit` sobre obsidiana `#0C0D10`), escudo MK original, triángulo interactivo con ejemplo ilustrativo y hoja `BottomSheet` de definiciones, dos familias visuales para los 3 pilares y 4 ámbitos (SVGs Nivel 1 vía `MkIcon`), y elección inicial contenida con CTA dinámico en rojo MK. `prefers-reduced-motion` muestra todo inmediato. |
| Marketing público | `PublicLayout` | `PublicNav` y `PublicFooter` | Registro editorial separado; no mezclar con el shell de miembros. |
| Admin operativo | `AdminShell` | Navegación operativa (Lab retirado) | Densidad de trabajo independiente del shell de miembros. |

---

## Foundations productivas (`apps/web/styles/human-mastery.css`)

Los tokens productivos viven en `apps/web/styles/human-mastery.css` bajo el scope estricto `[data-mk-surface='member']`, `[data-mk-surface='questionnaire']`, `[data-mk-surface='ikigai']`, `[data-mk-surface='auth']` (y `[data-mk-hm='true']` para el showcase), evitando añadir clases nuevas a `apps/web/app/globals.css` y manteniendo aislados marketing y Admin.

### Paleta semántica (contraste de tokens y auditoría automatizada `@axe-core/playwright` WCAG 2.2 AA en 11 rutas; pendiente auditoría manual con lectores de pantalla en hardware físico)

| Rol semántico | Token | Valor | Uso |
| --- | --- | --- | --- |
| Cromo de navegación | `--mk-chrome` | `#090A0D` | Sidebar y barra inferior (más discreto que el lienzo). |
| Lienzo | `--mk-canvas` | `#0C0D10` | Fondo principal con iluminación radial superior tenue. |
| Superficie | `--mk-surface` | `#14161A` | Widgets, filas agrupadas, controles segmentados y campos. |
| Superficie elevada | `--mk-elevated` | `#1C1F25` | Botones secundarios, hojas contextuales, toasts y estado activo. |
| Tinta principal | `--color-text` | `#F3F1ED` | Títulos y texto principal (`>15:1` sobre `#0C0D10`). |
| Tinta secundaria | `--color-text-secondary` | `#A6A9B2` | Contexto, subtítulos y metadatos (`>7:1` sobre `#14161A`). |
| Tinta muted AA | `--color-text-muted` | `#8B909C` | Denominadores, etiquetas auxiliares e iconos secundarios (`≥5,7:1` sobre `#14161A`). |
| Progreso y selección | `--mk-gold` | `#DDB878` | Progreso en curso, selección, día de hoy, indicador activo y foco (`--color-focus: #E8CC98`). |
| Acción principal | `--color-action` | `#C4252E` | Único CTA dominante con tinta `#FFFFFF` (`>5,4:1`). Sin halo rojo neón. |
| Éxito confirmado | `--color-success` | `#62C48C` | Exclusivo para ocasiones completadas o cobertura 100 % confirmada. |
| Atención | `--color-warning` | `#D3A45E` | Avisos recuperables y estados en curso. |
| Error semántico | `--color-error` | `#E87979` | Distinto del rojo de marca; siempre con texto reparable. |
| Tinte editorial | `--mk-editorial-ink` | `#EFE7DA` | Citas propias, criterios escritos y síntesis en `Noto Serif`. |

La tabla de arriba es la especificación escrita. La interfaz pinta hoy los valores de `apps/web/styles/human-mastery.css`. No se recolorea en este cierre. Las diferencias son:

| Token | DESIGN.md | CSS que pinta |
| --- | --- | --- |
| `--mk-chrome` | `#090A0D` | `#0b0c0e` |
| `--mk-canvas` | `#0C0D10` | `#101113` |
| `--mk-surface` | `#14161A` | `#17191c` |
| `--mk-elevated` | `#1C1F25` | `#1d2024` |
| `--color-text` | `#F3F1ED` | `#f3f0ea` |
| `--color-text-secondary` | `#A6A9B2` | `#b8bac0` |
| `--color-text-muted` | `#8B909C` | `#92959d` |
| `--mk-gold` | `#DDB878` | `#d9b87b` |
| `--color-focus` | `#E8CC98` | `#e8cc98` |
| `--color-action` | `#C4252E` | `#be202d` |
| `--color-success` | `#62C48C` | `#80c5a5` |
| `--color-warning` | `#D3A45E` | `#d9b87b` |
| `--color-error` | `#E87979` | `#e87979` |
| `--mk-editorial-ink` | `#EFE7DA` | `#f1eadf` |

`--color-focus` y `--color-error` coinciden. El resto queda pendiente de una decisión de diseño. Hasta entonces manda el CSS montado.

### Tipografía por rol (3 familias, sin duplicidad sans-serif en miembros)

| Rol | Token y familia | Uso |
| --- | --- | --- |
| Interfaz y operación | `--font-body` (`Geist`, `--font-sans`) | Navegación, títulos (`24–29 px`, `-0.025em`, `text-wrap: balance`), cuerpo (`15–16 px`, `text-wrap: pretty`), formularios (`≥16 px` en inputs/textareas móviles), metadatos (`12–13 px`, `tabular-nums`). |
| Métricas protagonistas | `--font-display-metric` (`Barlow Condensed`, `--font-bitte-fallback`) | Exclusivamente grandes cifras con denominador, unidad y periodo real (`40–52 px`, `tabular-nums`). |
| Reflexión y síntesis | `--font-editorial` (`Noto Serif`, `--font-noto-serif`) | Exclusivamente síntesis diagnóstica, criterios escritos, dirección personal y reflexiones guardadas (`15–22 px`, peso `400`). |

### Geometría y elevación

- **Radios concéntricos**: widget `--radius-widget: 18 px`, panel `16 px`, control segmentado exterior `--radius-outer: 14 px` con padding `4 px` → interior `--radius-inner: 10 px`, botones/campos `--radius-control: 12 px`, hojas `--radius-sheet: 22 px`.
- **Elevación declarada una sola vez**: `--mk-elev-1` (bisel superior `inset 0 1px 0 rgba(255,255,255,0.065)` + contorno `0 0 0 1px rgba(255,255,255,0.075)` + sombra obsidiana única desde arriba) y `--mk-elev-2` para hojas, menús y toasts. Prohibidas las tarjetas dentro de tarjetas y las barras de color en un solo borde de cajas redondeadas.
- **Superficies del navegador**: `color-scheme: dark`, `-webkit-tap-highlight-color: transparent`, `caret-color: var(--mk-gold)`, `::selection` en oro translúcido, `:hover` encapsulado en `@media (hover: hover) and (pointer: fine)`.

---

## Primitivas compartidas y sistema de widgets

- **Primitivas UI (`apps/web/components/ui/`)**: `Button`, `ButtonLink`, `Card`, `ActionMenu`, `BottomSheet`, `ChoiceGroup`, `ChoiceOption`, `ChoiceToggle`, `ChoiceSummary`, `TextField`, `TextAreaField`, `SelectField`, `CheckboxField`, `ProgressRing`, `MetricValue`, `StatusDot`, `Toast`, `MkIcon`.
- **Sistema iconográfico (`docs/design/ICONOGRAPHY.md`)**: `MkIcon` preserva estrictamente en Nivel 1 los símbolos originales de MK (pilares, ámbitos, los nueve componentes de la Hoja de propósito, Dirección e IKIGAI), reserva Nivel 2 para iconografía operativa Lucide y Nivel 3 para intención específica de planes.
- **Widgets semánticos (`apps/web/components/widgets/`)**: `WeeklyPulseWidget` (modo compacto `quietDay`, guardia explícita `hasOpenFlexible`, marcador `isToday` independiente en cadencia), `TodayCommitmentWidget`, `DiagnosticCoverageWidget`, `PersonalReadingWidget` (divulgación progresiva y barra segmentada 1–5), `ActivePlanWidget`, `ReviewSummaryWidget` y utilidades puras (`buildCalendarWeekCadence`). Su contrato completo de 3 niveles (*glanceable → contextual → exploratory*) y reglas anti-engaño viven en `docs/design/WIDGETS.md`.
- **Motion e interacción nativa**: curvas, duraciones, tabla de frecuencia (`0 ms` en navegación repetida, `scale(0.96)` en presión, `prefers-reduced-motion`) en `docs/design/MOTION.md`.

---

## Navegación y estrategia responsive

- **Móvil (<1024 px)**: barra superior discreta + barra inferior integrada de 4 destinos (`Inicio`, `Semana`, `Planes`, `Más`). Las rutas de Semana (`/semana/revision`, `/semana/organizar`, `/semana/organizacion`, `/semana/ajustar`) activan `Semana`, nunca `Más`.
- **Responsive guiado por contenedor**: en `StartDashboard` se usa `container-type: inline-size` (`<600 px`: D1 apilado; `≥600 px`: D2 modular de 2 columnas con pulso semanal + compromiso).
- **Mínimos de accesibilidad y mobile-first**: objetivos táctiles `≥44 × 44 px`, `input/textarea/select ≥16 px`, `min-height: 100dvh`, una sola compensación de `env(safe-area-inset-bottom, 0px)` en `--mk-tabbar-h`, nunca `overflow-x: hidden` para ocultar desbordes, foco visible con `:focus-visible`.

## Patrones reutilizables consolidados (M7A)

Patrones aprobados para reutilizar en superficies restantes (M7B/M7C) sin crear estilos paralelos:

- **Matriz interactiva 3×4 con inspector contextual** (`MasterProfileScreen.tsx`): tabla semántica de 3 pilares × 4 ámbitos. Cada celda es un botón con nombre accesible. `Sin vínculo` no tiene referencias publicadas. `Sin explorar` tiene referencias y ninguna respuesta. `Parcial` y `Con evidencia` muestran solo respuestas reales. Escape cierra el inspector y devuelve el foco. No hay puntajes ni `role="grid"`.
- **Controles táctiles de respuesta y decisión** (`TerritoryReevaluation.tsx`, `PurposeSheet.tsx`): escala 1–5 en 5 botones táctiles (`min-height: 46 px`), multi-selección (`role="checkbox"`) con contador vivo y respeto de `maxSelections`, excepciones y decisiones en píldoras (`min-height: 44 px`) bajo divulgación progresiva cuando son secundarias.
- **Comparación longitudinal honesta e historial adaptativo** (`MasterProfileScreen.tsx`, `MemoryScreen.tsx`): franja resumen solo con categorías que tienen datos reales; comparación de dos cortes compatibles con barras proporcionales, fecha y denominador explícito (`eligible/required`), etiquetada como diferencia puntual y no tendencia; listas largas con expansión progresiva (`Ver N más`).
- **Construcción progresiva en registro Reflection** (`PurposeSheet.tsx`): barra discreta de 9 segmentos por estado (`confirmed` verde, `active` oro, `idle` neutro), lista agrupada única en obsidiana con divisores hairline (sin tarjetas anidadas) y previsualización editorial en `Noto Serif`.
- **Filtros homogéneos y controles segmentados** (`PlanLibrarySection.tsx`, `CalendarScreen.module.css`, `PlanDetailScreen.tsx`): chips de filtro con base obsidiana uniforme y estado activo dorado (`min-height: 44 px`), conmutadores temporales en contenedor segmentado (`--radius-outer: 14 px`, padding `4 px`, `--radius-inner: 10 px`) y diferenciación discreta entre `Resultado` y `Exploración`.

## Patrones reutilizables consolidados (M8–M9.1 — Adaptive Life Calendar)

- **Coherencia de estado en Inicio** (`StartDashboard.tsx`, `dashboard-next.ts`): distingue explícitamente `organized` (semana confirmada sin `PersonalPlan`) de `empty` (cuenta nueva). Cuando `ContinuityCard` encabeza con un conflicto horario, desescala el CTA secundario para conservar una única acción dominante y nunca repetir onboarding.
- **Agenda cronológica vertical con estados temporales y espacios contextuales** (`DayTimeline.tsx`): horarios alineados en `tabular-nums`, colapso progresivo de bloques anteriores del día (`≥2` bloques pasados sin marcarlos como completados), línea dorada de hora actual (`Ahora`) con botón `Ir a Ahora` condicionado por `IntersectionObserver` (solo visible cuando `Ahora` sale del viewport), alcance multi-plan separado de la prioridad semanal, huecos sin bloques (`≥60 min`, nunca etiquetados como «tiempo libre») que prellenan `QuickAddSheet`, y acciones vinculadas con botón hermano de registro rápido (`≥44 px`) + `Toast` con `Deshacer` revision-aware.
- **Inspector, edición puntual vs patrón y reprogramación segura** (`BottomSheet.tsx`, `BlockInspectorSheet.tsx`, `QuickAddSheet.tsx`): `BottomSheet` conserva su ritmo vertical estándar en móvil y activa el layout compacto horizontal bajo `max-height: 540px` (`390×420`, con scroll interno alcanzable hasta el selector de días). Permite elegir alcance (`Solo este día` vía `CommitmentException` vs `Patrón semanal`), duplicar, quitar una ocurrencia o el patrón, proteger borradores sin guardar ante cancelación/cierre y reprogramar colocaciones de acciones sin alterar frecuencia, criterio ni registros históricos.
- **Semana móvil proporcional y cuadrícula desktop madura** (`MobileWeekOverview.tsx`, `WeekTimeGrid.tsx`, `CalendarScreen.tsx`): selector `Mes / Semana / Día` con transición `0 ms` (sin arrastre de estado activo); en móvil, matriz alineada de 7 días sobre escala común `00–24 h`, leyenda completa con `Revisión` y resumen semanal por unión de intervalos (sin doble conteo); en escritorio, cuadrícula con scroll interno, encabezados sticky, etiquetas sticky en bloques altos parcialmente desplazados (`overflow: clip`), creación por clic en franjas vacías, drag & drop con preview/`Escape` y alternativa completa por teclado/inspector lateral.

## Patrones reutilizables consolidados (M10.2 — Perfil Maestro reconstruido)

- **Arquitectura modular por responsabilidad** (`apps/web/components/member/profile/`): `ProfileHero`, `ExplorationWidget`, `PillarsOverview`, `TerritoryOverview`, `PillarTerritoryMatrix`, `DirectionSummary`, `ActiveChangesSummary`, `ProfileEvolution` y `ProfileMethodology`. Sin contenedor monolítico ni tarjetas anidadas.
- **Primer viewport limpio y sin duplicidad de métricas**: titular personal en `Geist` (`Noto Serif` reservado exclusivamente a dirección escrita, aprendizajes y palabras propias), widget horizontal de exploración (`ProgressRing` + `Barlow Condensed` con denominador + único CTA dominante), y entrada directa a `Tus pilares`.
- **Divulgación progresiva en tres capas**: capa 1 (comprensión y acción), capa 2 (significado de pilares y matriz vía botón `(i)` y `BottomSheet`), capa 3 (`ProfileMethodology` al pie con versiones, comparabilidad e independencia de IKIGAI).
- **Matriz 3×4 ligera y accesible**: cruces sin vínculo representados como guion discreto `—` (nunca «Cruce documentado» ni tarea pendiente); `Por explorar`, `Parcial` (oro) y `Evidencia` (verde); inspector en `BottomSheet` en móvil (`< 768 px`) e integrado en escritorio (`≥ 768 px`).
- **Escritorio asimétrico** (`≥ 1024 px`): grilla `minmax(0, 1.35fr) minmax(300px, 0.85fr)` con `align-items: start` (sin estirar alturas). Columna principal para lectura, exploración, pilares, ámbitos y matriz; columna contextual para dirección, actividad/aprendizajes, recorrido y metodología.

## Diseñar, paso 1 (M11.3, 3 de diciembre de 2026)

Hecho verificado en el candidato `.next-m113` (`BUILD_ID` `nWdOs13xoG-Gevn7M_c80`), web `3099`, a 390 px:

- El ámbito y el enfoque siguen en un selector compacto. La pregunta es «¿Qué te gustaría mejorar?». El apoyo es «Describe una situación concreta que quieras cambiar.»
- El campo crece con el texto, con altura mínima de 112 px, padding inferior de 20 px y tope de 256 px. En Diseñar no queda el tirador nativo de redimensionar: las reglas heredadas lo forzaban.
- «Necesito inspiración» y «¿Por qué es importante para mí?» empiezan plegados. Esta última dice «Opcional». Un ejemplo idéntico al texto escrito no se ofrece. Elegir otro ejemplo no sustituye lo escrito.
- «Continuar» es la acción primaria. «Guardar y salir» queda en la cabecera. No hay enlace permanente al cuestionario.
- En el paso 4, la acción de plantilla se lee como sugerida y editable. El criterio de la acción es «La darás por hecha cuando», distinto del resultado del paso 2.
- En el paso 5, activar exige la confirmación «Quiero activar este plan.»

## Escritura

La guía corta de lo que ve la persona está en `docs/design/UX-WRITING.md`. El titular nombra el hecho. El detalle metodológico se abre después.

## Verificación

No declarar calidad visual solo por `tsc`, `vitest` u `overflow = 0`. Verificar en navegador real (Chromium `320` a `1440` + WebKit móvil), inspeccionar capturas, comprobar persistencia real en Postgres y documentar explícitamente lo pendiente en hardware físico (iPhone Safari / Android Chrome).
