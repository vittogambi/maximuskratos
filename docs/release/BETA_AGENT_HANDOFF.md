# Maximus Kratos — Agent Handoff (Beta 1.0)

Entrada autónoma para el siguiente agente de programación. Léelo antes de tocar código.

- **Fecha objetivo Beta 1.0 privada**: martes 12 de enero de 2027 (lanzamiento privado antes del 13 de enero).
- **Rama activa**: `life/foundation-progression`.
- **Base de partida verificada**: `537d287` (incluye `BETA-01` a `BETA-04`, `BETA-05`, `BETA-05B` y `BETA-05B.1`).
- **Documentos hermanos**:
  - Diagnóstico de experiencia y contraste técnico con SimpleHora: `docs/release/BETA_PRODUCT_EXPERIENCE.md`.
  - Plan maestro de paquetes, contratos y criterios de aceptación: `docs/release/BETA_IMPLEMENTATION_MASTERPLAN.md`.
  - Decisiones metodológicas provisionales (`DEC-01` a `DEC-06`): `docs/release/BETA_METHOD_DECISIONS.md`.
  - Runbook de entorno privado: `docs/release/BETA_1_ENV_RUNBOOK.md`.
  - Criterios de aceptación Beta 1.0: `docs/release/BETA_1_ACCEPTANCE.md`.

---

## 1. Reglas duras e innegociables

1. **Workspace único**: `/Users/vittoriogambi/maximuskratos`, rama `life/foundation-progression`. Nunca abrir worktrees históricos ni modificar `/Users/vittoriogambi/simplehora`.
2. **Entorno diario intocable**: nunca tocar `npm run dev`, puertos `3000`/`4000`, base `mk_life_phase3`, ni túneles/staging/producción.
3. **Motor y datos congelados**: no modificar `packages/matrix-engine`, scoring, preguntas canónicas, esquema Prisma, migraciones ya aplicadas ni contratos públicos, salvo encargo explícito.
4. **Sin dependencias nuevas**: usar solo lo ya instalado en `apps/web/package.json` (`motion` v12, `@base-ui/react`, `lucide-react`, `recharts`, CSS Modules, primitivas en `apps/web/components/ui/`).
5. **CSS**: prohibido añadir clases nuevas a `apps/web/app/globals.css`. Todo estilo nuevo va en CSS Module junto a su componente, usando tokens de `apps/web/styles/human-mastery.css`.
6. **Decisiones `DEC-01` a `DEC-06`**: son propuestas provisionales de Vitto para Beta 1.0 pendientes de ratificación posterior de Rafa. Implementarlas solo de forma localizada y reversible en presentación/handoff.
7. **Git**: commits locales independientes y coherentes; nunca incluir archivos ajenos (existen archivos untracked locales en `docs/` y `scripts/` que deben preservarse). Sin `push`, `merge`, `deploy`, `reset`, `clean` ni `checkout` destructivos.
8. **Verificación y cuota**: Vitto ejecuta el testing funcional y visual manualmente salvo instrucción explícita en contrario. No afirmar validación visual de navegador si no se ejecutó. Una sola verificación TypeScript (`npx tsc --noEmit -p apps/web/tsconfig.json`) al cerrar cada paquete cuando aplique.

---

## 2. Qué ya está resuelto (no rehacer)

| Área | Estado real en `537d287` | Archivos clave |
| --- | --- | --- |
| Admin / Superadmin / Retiro Lab | Cerrado (`BETA-02A`, `BETA-02B`, `BETA-03`, `BETA-04`) | `apps/web/features/admin/`, `apps/api/src/admin/` |
| Login -> Fundación + `DirectionalStage` | Resuelto en código (`adff853`): redirect único, caché 15 s por token, `429`/`5xx` como error, lienzo oscuro unificado, entrada directa 160 ms sin `opacity: 1` hard-cut | `apps/web/lib/foundation-access.ts`, `apps/web/app/login/page.tsx`, `apps/web/features/foundation/FundacionEntry.tsx`, `apps/web/components/motion/MkMotion.tsx` |
| Navegación y defaults de Fundación | Resuelto en código (`e6be4ba`, `8cd56c8`): pila real de `Atrás`, salto directo «Definir horarios habituales» -> reloj preservando sesiones/duración, defaults editables (`suggestedClockAsk`) | `apps/web/features/foundation/FoundationV4App.tsx`, `FoundationScenes.tsx`, `apps/web/lib/life/experience-model.ts` |
| Scroll Semana + Inicio CTA | Resuelto en código (`d495f70`): CSS `position: sticky` + `overflow: clip` sin listener JS por frame, `scrollbar-gutter: stable`, botón `Agendar sesión` en Inicio solo con `pending.length > 0` | `apps/web/features/week/calendar/WeekSurface.tsx`, `WeekLive.module.css`, `apps/web/features/home/LifeHome.tsx` |
| Franja vacía en `TimeGrid` + Sidebar escritorio | Resuelto en código (`bcbcc92`, `537d287`): hover 30 min + tap vs scroll + sheet contextual; `PlanWeekStrip` movido a `contextContent` lateral en desktop | `WeekSurface.tsx`, `SemanaApp.tsx`, `PlanWeekStrip.tsx` |
| `ActionSlotPicker` estilo SimpleHora | Resuelto en código (`4c9acbc`, `7cf9281`): tira 7 días + grilla Mañana/Tarde/Noche + exclusión de horas pasadas en `America/Santiago` + advertencia de conflicto; integrado en `StepReview`, `PlanWeekStrip` y huecos de `SessionEditor` | `apps/web/components/time/ActionSlotPicker.tsx`, `apps/web/features/plans/plan-slot-suggestions.ts`, `StepReview.tsx`, `SessionEditor.tsx` |
| Diseñar (`/disenar`) | Resuelto en código (`f03fbcf`, `59a7871`): header sticky opaco y compacto, `Mentalidad`/`Mis planes` fuera de sticky, footer `Continuar` fijo, resumen contextual desktop, Paso 3 sin «Explorar ideas», Paso 5 reestructurado | `PlanDesignFlow.tsx`, `StepStrategy.tsx`, `StepActions.tsx`, `StepReview.tsx`, `human-mastery.css` |
| Player Diagnóstico | Resuelto en código (`54b3996`): `overflow-x: clip`, transición suave `opacity: 0.01 -> 1`, spinner en CTA primario | `PlayerStage.tsx`, `PlayerStage.module.css`, `diagnostic-motion.ts`, `DiagnosticPlayer.tsx` |
| Cuenta, Membresía, Notificaciones, SW | Resuelto en código (`6d4b378`, `4f40abf`): acceso anticipado sin prometer prueba 30 días, reintento ante error en `NotificationBell`, fallback `/offline.html` sin cachear datos privados | `CuentaContent.tsx`, `MembershipScreen.tsx`, `NotificationBell.tsx`, `apps/web/public/sw.js` |

*(Nota: todas las entregas de `BETA-05`, `BETA-05B` y `BETA-05B.1` están implementadas en código y con `tsc --noEmit` en 0; quedan pendientes de validación manual/visual por Vitto.)*

---

## 3. Orden de ejecución para el siguiente agente

1. **`BETA-05C.1` (Ejecutar PRIMERO)** — Perfil Maestro progresivo (`DEC-06`), estado real de IKIGAI en Perfil y reserva reversible de «Alineación general sobre 100» (`DEC-03`).
2. **`BETA-05C.2`** — IKIGAI resultado e incorporación voluntaria y editable hacia Mi dirección y Diseñar (`DEC-01`, `DEC-04`).
3. **`BETA-05C.3`** — Propósito (`DEC-02`), Dirección, Mi recorrido (hito IKIGAI persistido) y Reevaluación.
4. **`BETA-05C.4`** — Copy residual de producto, detalle de plan (`/planes/[planId]`) y coherencia transversal pendiente.
5. **`BETA-05D`** — Cierre operativo Semana: agendar acción de plan desde franja vacía + cohesión de disponibilidad.
6. **`BETA-06B` / `BETA-06C`** — Preparación de drift/control de acceso beta privada (requiere decisión/credenciales humanas para `BETA-06C`).
7. **`BETA-07`** — Aceptación integral final y evidencias de release.

### Qué leer para arrancar `BETA-05C.1` inmediatamente

1. `docs/release/BETA_IMPLEMENTATION_MASTERPLAN.md` (§3 paquete `BETA-05C.1`).
2. `apps/web/lib/product-phase.ts` (bandera reversible `SHOW_GENERAL_ALIGNMENT`).
3. `apps/web/features/diagnostic/DiagnosticStoredScreen.tsx` (líneas 85–100 y 265–290).
4. `apps/web/features/profile/MasterProfileScreen.tsx` y `master-profile-compose.ts`.
5. `apps/web/features/profile/HumanMasteryPortrait.tsx` (líneas 350–380).
6. `apps/web/features/memory/MemoryScreen.tsx` (líneas 680–720).

---

## 4. Convención de trabajo, commits y cierre por paquete

- **Un paquete = un commit local** (o commits atómicos por sub-bloque con prefijo `BETA-05C.1: ...`, `BETA-05C.2: ...`).
- **Condición de paquete implementado**:
  1. Todos los criterios funcionales del paquete cubiertos usando contratos existentes.
  2. Cero clases nuevas en `apps/web/app/globals.css`.
  3. Cero errores en `npx tsc --noEmit -p apps/web/tsconfig.json`.
  4. Reporte breve (≤ 300 palabras) distinguiendo **implementado en código** vs **pendiente de validación visual manual**, commits creados y cualquier restricción de contrato encontrada.
- **Si cambia de agente**: leer `git log -n 10 --oneline`, cruzar contra el orden de §3 de este documento y retomar desde el siguiente paquete sin repetir los ya commiteados.
