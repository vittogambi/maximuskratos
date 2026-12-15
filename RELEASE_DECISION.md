# RELEASE DECISION — Maximus Kratos V11.6 (Form, Routine & Interaction Studio)

Fecha: 15 de diciembre de 2026 · Rama: `life/foundation-progression` · Tag previo: `recovery/v11-5-baseline` (`05b0431`)

---

## Matriz de decisiones separadas

| Decisión | Estado | Justificación verificable |
|---|---|---|
| **`BUILD_IDENTITY_VERIFIED`** | **YES** | Web (`/api/build-info`) y API (`/api/v1/health/build`) exponen commit compilado, `BUILD_ID`, `builtAt`, perfil de gate y modo de reloj sin secretos. |
| **`ROUTINE_SEMANTICS_P0_FIXED`** | **YES** | Eliminada la sustitución destructiva implícita al añadir tramos de descanso (56 h + 7 h = 63 h preservados en borrador, preview y Postgres `scheduleJson`); motor de intervalos semiabiertos `[inicio, fin)` unificado entre API y Web (incl. cruce domingo→lunes y contiguos); nombres por tramo persistidos sin migración; conflictos concretos agrupados (`5 coincidencias de 1 h`) con acciones de recuperación; coherencia paso 5 (`5 de 5 · Comprensión`). |
| **`ACCEPTANCE_LOCAL_READY`** | **YES** | Builds productivos de API (`4072`) y Web (`3072`) en vivo sobre `mk_life_phase3`, 25/25 unit tests + `v11-6-form-interaction.spec.ts` (Chromium) + `v11-2-webkit-smoke.spec.ts` (WebKit) en verde y capturas reales inspeccionadas. *(No sustituye aceptación humana firmada.)* |
| **`HUMAN_ACCEPTANCE`** | **RECHECK REQUIRED** | Pendiente de re-validación de Vitto y Rafa (desktop + iPhone Safari y Android Chrome físicos). |
| **`MIG_REAL`** | **BLOCKED** | Sin copia histórica sanitizada y autorizada de staging (`RUNBOOK_MIGRACIONES_V11_4.md` listo). |
| **`STAGING_INTEGRATION_READY`** | **NO** | Bloqueado hasta completar `HUMAN_ACCEPTANCE`, `MIG_REAL` y configuración real de staging. |
| **`COMMERCIAL_ENABLEMENT`** | **DISABLED** | Cobros reales (`NOT_IMPLEMENTED`), checkout, webhooks y envíos externos de notificaciones cerrados por defecto (`false`). |
| **`PRODUCTION_RELEASE`** | **NOT AUTHORIZED** | Producción deshabilitada por defecto en el gate (`PRODUCTION_NOT_AUTHORIZED`) y sin autorización humana. |
