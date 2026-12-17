# RELEASE DECISION — Maximus Kratos V12 (Product Experience & Weekly Execution)

Fecha: 17 de diciembre de 2026 · Rama: `life/foundation-progression` · Build app verificado: **`bcce3f8`** (`BUILD_ID: obQYH9oO1TCVZ6a1fPXAx`) · Tags previos preservados: `recovery/v12-pre-baseline` (`4140357`), `recovery/v11-8-baseline` (`e692291`) · Migraciones: **54** (sin migraciones nuevas).

---

## Matriz de decisiones separadas

| Decisión | Estado | Justificación verificable |
|---|---|---|
| **`BUILD_IDENTITY_VERIFIED`** | **YES** | API (`:4072/api/v1/health/build`) y Web (`:3072/api/build-info`) sirven exactamente el mismo commit compilado `bcce3f8` (`dirty: false/clean`, `lifeProfile: isolated`, `lifeEnabled: true`, `clockMode: deterministic`, `civilToday: 2026-12-07`, `BUILD_ID: obQYH9oO1TCVZ6a1fPXAx`). |
| **`PRODUCT_EXPERIENCE_LOCAL_READY`** | **YES (emulado Chromium + WebKit; pendiente aceptación humana)** | Cerrados P0 de primera entrada a Semana (`semana/page.tsx` unificado + aislamiento de caché por cuenta y generación), persistencia bilateral de compatibilidad (sin migraciones), Fundación (Bienvenida, Descanso, Deseos, Indicadores, Trabajo 09–17 + Comidas pausa/coexistencia, Comprensión 168 h), Semana Mobile Studio (Día 24 h + Agenda `En curso` + Semana mapa 7 días + filtros estables), DesignStudio (dedupe, footer sticky, retorno a Paso 5, «Hazle espacio en tu semana» vía `WeekPlan`), `/semana?planId=...` unificado, Revisión semanal honesta y desduplicación Perfil/Memoria. Verificado: Vitest `27/27`, Playwright Chromium + WebKit `8/8` (`v12-product-closure` + `v11-8-1-focused-closure`) y capturas inspeccionadas. |
| **`FORM_COVERAGE`** | **YES (emulado Chromium + WebKit; hardware físico `NOT_RUN`)** | Formularios operativos, Fundación, DesignStudio, colocación de sesiones, Revisión semanal y notificaciones verificados en Chromium y WebKit sobre Postgres aislado `mk_life_phase3`. |
| **`HUMAN_ACCEPTANCE`** | **RECHECK_REQUIRED** | Pendiente de prueba humana independiente de Vitto y Rafa con `GUIA_ACEPTACION_HUMANA_V12.md` sobre el build `bcce3f8` (`obQYH9oO1TCVZ6a1fPXAx`), incluyendo hardware físico iPhone Safari y Android Chrome. |
| **`MIG_REAL`** | **BLOCKED** | Sin copia histórica sanitizada y autorizada de staging para ejecutar `RUNBOOK_MIGRACIONES_V11_4.md`. (V12 no añadió migraciones nuevas: siguen vigentes las 54 migraciones.) |
| **`STAGING_INTEGRATION_READY`** | **NO** | Bloqueado hasta completar `HUMAN_ACCEPTANCE`, `MIG_REAL` y autorización explícita del operador. |
| **`COMMERCIAL_ENABLEMENT`** | **DISABLED** | Cobros reales, Mercado Pago, checkout, webhooks y envíos externos de notificaciones cerrados por defecto (`sandboxMode = true`). |
| **`PRODUCTION_RELEASE`** | **NOT AUTHORIZED** | Gate fail-closed (`PRODUCTION_NOT_AUTHORIZED`) y sin autorización humana explícita. |
