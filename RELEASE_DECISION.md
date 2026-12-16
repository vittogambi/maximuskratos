# RELEASE DECISION — Maximus Kratos V11.8 (Product Experience Closure)

Fecha: 16 de diciembre de 2026 · Rama: `life/foundation-progression` · Build app verificado: `162679e` (`BUILD_ID: qAjgwlEBGLtwLb4u8xHUL`) · Tag anterior: `recovery/v11-7-baseline` (`2657630`).

---

## Matriz de decisiones separadas

| Decisión | Estado | Justificación verificable |
|---|---|---|
| **`BUILD_IDENTITY_VERIFIED`** | **YES** | API (`:4072/api/v1/health/build`) y Web (`:3072/api/build-info`) sirven exactamente el mismo commit compilado `162679e` (`dirty: false/clean`, `lifeProfile: isolated`, `lifeEnabled: true`, `clockMode: deterministic`, `civilToday: 2026-12-07`, `BUILD_ID: qAjgwlEBGLtwLb4u8xHUL`). |
| **`PRODUCT_EXPERIENCE_LOCAL_READY`** | **YES** | Superficies primarias cerradas y verificadas en Chromium + WebKit (`6/6` `v11-8-product-closure.spec.ts`, `3/3` `v11-4-release-gate-deltas.spec.ts`, `1/1` `v11-2-webkit-smoke.spec.ts`, `10/10` Vitest, 15 capturas reales inspeccionadas): Semana móvil agenda + Biblioteca habitual + Catálogo contextual + Grid escritorio 24 h, `BottomSheet`/`LineSheet`/`DurationParts` sin clipping ni dropdowns desanclados, Fundación coherente (`Borrador guardado` / `Cambios por aplicar` / `Propuesta de rutina`), Inicio adaptativo, Revisión semanal honesta, DesignStudio 5 pasos completos sin `<select>` nativos y dock flotante `inert`. |
| **`FORM_COVERAGE`** | **YES (emulado; hardware físico pendiente)** | Todos los formularios críticos y previamente `INSPECTED_ONLY` (`/proposito/hoja` 9 componentes y `/cuenta/notificaciones` en `sandboxMode` con corrección real de carrera `P2002`) verificados con persistencia real en Postgres en Chromium y WebKit (`DELTA_V11_8.md`). Hardware físico iOS/Android queda `NOT_RUN`. |
| **`HUMAN_ACCEPTANCE`** | **RECHECK_REQUIRED** | Pendiente de recorrido real por Vitto y Rafa en escritorio y dispositivos físicos (iPhone Safari y Android Chrome). |
| **`MIG_REAL`** | **BLOCKED** | No existe copia histórica sanitizada y autorizada de staging para ejecutar el ensayo real de `RUNBOOK_MIGRACIONES_V11_4.md`. |
| **`STAGING_INTEGRATION_READY`** | **NO** | Requiere completar `HUMAN_ACCEPTANCE`, `MIG_REAL` y credenciales/orígenes reales de staging. |
| **`COMMERCIAL_ENABLEMENT`** | **DISABLED** | Cobros reales, Mercado Pago, checkout, webhooks y envíos externos de notificaciones cerrados por defecto (`sandboxMode = true`). |
| **`PRODUCTION_RELEASE`** | **NOT AUTHORIZED** | Gate fail-closed (`PRODUCTION_NOT_AUTHORIZED`) y sin autorización humana explícita. |
