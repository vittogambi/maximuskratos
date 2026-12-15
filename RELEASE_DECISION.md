# RELEASE DECISION — Maximus Kratos V11.4

Fecha: 15 de diciembre de 2026 · Rama: `life/foundation-progression` · Tag previo: `recovery/v11-3-baseline` (`07d3464`)

---

## Matriz de decisiones separadas

| Decisión | Estado | Justificación verificable |
|---|---|---|
| **`ACCEPTANCE_LOCAL_READY`** | **YES (Candidato navegable local)** | Builds productivos de API (`4072`) y Web (`3072`) activos sobre DB aislada `mk_life_phase3`, con todas las verificaciones locales RC + DELTA + V11.4 en verde. *(No equivale a aceptación humana firmada.)* |
| **`RELEASE_GATE_CODE_READY`** | **YES (Código y pruebas locales en verde)** | `life-slice-gate.ts` (API y Web sin DB en Web), fail-fast de variables de prueba y matriz A2/A3 verificados con 19 unit tests + 2 pruebas HTTP/boot en vivo. *(No autoriza ni modifica entornos remotos.)* |
| **`HUMAN_ACCEPTANCE`** | **NOT RUN** | Pendiente de ejecución y firma de Vitto y Rafa en `GUION_ACEPTACION_V11_4.md` (incluyendo iPhone Safari y Android Chrome físicos). |
| **`MIG_REAL`** | **BLOCKED** | Sin copia histórica sanitizada y autorizada de staging en este entorno. Runbook endurecido listo en `RUNBOOK_MIGRACIONES_V11_4.md`. |
| **`STAGING_INTEGRATION_READY`** | **NO** | Bloqueado hasta completar `HUMAN_ACCEPTANCE`, ejecutar `MIG_REAL` sobre copia autorizada y configurar las variables reales de staging aprobadas por el operador. |
| **`COMMERCIAL_ENABLEMENT`** | **DISABLED / BLOCKED (por defecto seguro)** | Cobros reales (`NOT_IMPLEMENTED`), checkout, webhooks y envíos externos de notificaciones están cerrados por defecto (`false`). Habilitarlos requiere decisión explícita de Vitto/Rafa y corrida sandbox completa. |
| **`PRODUCTION_RELEASE`** | **NOT AUTHORIZED** | Producción permanece deshabilitada por defecto en el gate (`PRODUCTION_NOT_AUTHORIZED`) y sin autorización humana. |

---

## Próximo paso concreto

No se requiere otra ronda de desarrollo especulativo ni V12. El siguiente paso es **operativo humano**, siguiendo en orden `OPERADOR_PRE_STAGING.md`.
