# RELEASE DECISION — Maximus Kratos V11.8.1 (Focused Closure & Acceptance Gate)

Fecha: 16 de diciembre de 2026 · Rama: `life/foundation-progression` · Build app verificado: `987b505` (`BUILD_ID: yOuFD6dOFcTtGSv7ru8H2`) · Tag previo: `recovery/v11-8-baseline` (`e692291`).

---

## Matriz de decisiones separadas

| Decisión | Estado | Justificación verificable |
|---|---|---|
| **`BUILD_IDENTITY_VERIFIED`** | **YES** | API (`:4072/api/v1/health/build`) y Web (`:3072/api/build-info`) sirven exactamente el mismo commit compilado `987b505` (`dirty: false/clean`, `lifeProfile: isolated`, `lifeEnabled: true`, `clockMode: deterministic`, `civilToday: 2026-12-07`, `BUILD_ID: yOuFD6dOFcTtGSv7ru8H2`). |
| **`PRODUCT_EXPERIENCE_LOCAL_READY`** | **YES** | Hallazgos de V11.8.1 cerrados en `987b505`. Comprobado después, sin cambio de código: aplicar Trabajo mar 15 `19:00–mié 16 02:00` sobre Descanso `23:00–07:00` es una excepción de ocurrencia permitida (`POST /life/occurrences/:id/move` → 201, `spansNextDay: true`). El descanso, la plantilla, la semana pasada (`VIRTUAL`) y la semana actual no se alteran; la revisión con `appliedScope: NONE` no materializa; un `expectedRevision` viejo responde `409 CONFLICT_REVISION`; sábado `09:00` aplica `09:00–16:00`. El botón habilitado junto a la advertencia de 3 h es el contrato, no un defecto. |
| **`FORM_COVERAGE`** | **YES (emulado Chromium + WebKit; hardware físico `NOT_RUN`)** | Formularios operativos, contemplativos (`/proposito/hoja`) y preferencias (`/cuenta/notificaciones` + prueba expresa de concurrencia `P2002`) verificados con persistencia en Postgres en Chromium y WebKit. Dispositivos físicos iOS/Android pendientes de aceptación humana. |
| **`HUMAN_ACCEPTANCE`** | **RECHECK_REQUIRED** | Pendiente de ejecución humana independiente de Vitto y Rafa con `GUIA_ACEPTACION_HUMANA_V11_8.md` sobre el build `987b505` (`yOuFD6dOFcTtGSv7ru8H2`). |
| **`MIG_REAL`** | **BLOCKED** | Sin copia histórica sanitizada y autorizada de staging para ejecutar `RUNBOOK_MIGRACIONES_V11_4.md` en un objetivo de ensayo independiente. |
| **`STAGING_INTEGRATION_READY`** | **NO** | Bloqueado hasta completar `HUMAN_ACCEPTANCE`, `MIG_REAL` y autorización explícita del operador. |
| **`COMMERCIAL_ENABLEMENT`** | **DISABLED** | Cobros reales, Mercado Pago, checkout, webhooks y envíos externos de notificaciones cerrados por defecto (`sandboxMode = true`). |
| **`PRODUCTION_RELEASE`** | **NOT AUTHORIZED** | Gate fail-closed (`PRODUCTION_NOT_AUTHORIZED`) y sin autorización humana explícita. |
