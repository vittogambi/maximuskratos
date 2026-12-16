# RELEASE DECISION — Maximus Kratos V11.7 (Native Interaction & Product Clarity)

Fecha: 16 de diciembre de 2026 · Rama: `life/foundation-progression` · Tag previo: `recovery/v11-6-baseline` (`6d80f01`)

---

## Matriz de decisiones separadas

| Decisión | Estado | Justificación verificable |
|---|---|---|
| **`BUILD_IDENTITY_VERIFIED`** | **YES** | Web (`/api/build-info`) y API (`/api/v1/health/build`) sirven la misma versión compilada `6fcbc75` (`BUILD_ID: mgUa6i2FSPels_1_rvxny`, `dirty: clean/false`, `civilToday: 2026-12-07`, cero secretos). |
| **`ROUTINE_SEMANTICS`** | **YES** | Números discretos exactos (`56 h` / `63 h`, eliminada interpolación `56 h 7 min`), conflictos trazados por tramo específico (`Siesta` sí, `Descanso nocturno` no), `unquantified` sin `0 h` falso, edición granular enfocada en el tramo elegido y paridad API/Web (`18/18` + `7/7` unit tests + E2E). |
| **`FORM_INTERACTIONS_VERIFIED`** | **PARTIAL / YES (operativos críticos)** | Controles compartidos corregidos (`ClockField`, `DurationParts` por portal; `LineSheet` inline para `Compromiso`, `Seguimiento`, `Días posibles` y stepper `Sesiones`) y verificados en Chromium + WebKit; hardware físico iOS/Android y edición profunda de los 9 componentes de Propósito permanecen pendientes de pasada humana (`FORM_INTERACTION_MATRIX_V11_7.md`). |
| **`WEEK_EXPERIENCE`** | **YES (local)** | Editor de actividad habitual sin dropdowns desanclados, resumen derivado `3 × 1 h = 3 h`, alcance habitual visible antes de guardar, revisión semanal vacía sin 3 ceros y «Semana en curso». |
| **`DESIGN_CLARITY`** | **YES (local)** | `/disenar` mantiene `Planes` activo en el dock, ayuda secundaria plegada, scroll al tope por paso y cero creación involuntaria de borradores. |
| **`MOBILE_NAV`** | **YES (emulado; hardware físico pendiente)** | Dock cápsula flotante único, ocultamiento limpio ante `BottomSheet`, compactación sutil al scroll, `reduced-motion` respetado, rutas anidadas correctas y 0 desborde a `320px`. |
| **`HUMAN_ACCEPTANCE`** | **RECHECK REQUIRED** | Pendiente de validación real de Vitto y Rafa (desktop + iPhone Safari y Android Chrome físicos). |
| **`MIG_REAL`** | **BLOCKED** | Sin copia histórica sanitizada y autorizada de staging (`RUNBOOK_MIGRACIONES_V11_4.md` listo). |
| **`STAGING_INTEGRATION_READY`** | **NO** | Bloqueado hasta completar `HUMAN_ACCEPTANCE`, `MIG_REAL` y configuración real de staging. |
| **`COMMERCIAL_ENABLEMENT`** | **DISABLED** | Cobros reales (`NOT_IMPLEMENTED`), checkout, webhooks y envíos externos de notificaciones cerrados por defecto (`false`). |
| **`PRODUCTION_RELEASE`** | **NOT AUTHORIZED** | Producción deshabilitada por defecto en el gate (`PRODUCTION_NOT_AUTHORIZED`) y sin autorización humana. |
