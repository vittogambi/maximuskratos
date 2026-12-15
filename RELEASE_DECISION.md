# RELEASE DECISION — Maximus Kratos V11.3

Fecha: 15 de diciembre de 2026
Rama: `life/foundation-progression`
Tag baseline anterior: `recovery/v11-2-baseline` (`685dc47`)

---

## Decisiones separadas

| Decisión | Estado actual | Fundamento verificable |
|---|---|---|
| **1. `ACCEPTANCE_LOCAL_READY`** (Candidato local listo para aceptación humana de Vitto y Rafa) | **YES — LISTO PARA ACEPTACIÓN HUMANA** | Builds productivos de API (`nest build`) y Web (`next build`, 70/70 rutas) en verde; entorno local servido con builds reales en `3072`/`4072` sobre DB aislada `mk_life_phase3`; suites RC01–RC07 + RC-DELTA (A1–A5, R01–R05) + ensayo de reloj real `America/Santiago` + guardia fail-fast `MK_CLOCK_DAY` en verde; 5 capturas R01–R05 inspeccionadas visualmente. *(Esto NO equivale a aceptación humana aprobada.)* |
| **2. `STAGING_INTEGRATION_READY`** (Candidato preparado para integración controlada en staging) | **NO — BLOCKED (3 bloqueos P0 abiertos)** | Bloqueado hasta completar: (1) aceptación humana H01–H16 incluyendo iOS Safari y Android Chrome físicos, (2) actualización explícitamente autorizada del gate `life-slice-gate` (hoy fijado por seguridad a `127.0.0.1:5433/mk_life_phase*`), y (3) ejecución del ensayo `MIG-REAL` (`RUNBOOK_MIGRACIONES_V11_3.md`) sobre copia sanitizada autorizada de staging con prueba de backup/restore. |
| **3. `PRODUCTION_RELEASE`** (Despliegue a producción) | **NOT AUTHORIZED** | Producción permanece estrictamente sin autorización. Requiere cierre previo de aceptación humana, validación en staging, decisión comercial sandbox (Mercado Pago + notificaciones) y aprobación explícita de Vitto y Rafa. |

---

## Orden de acciones del operador (sin saltarse dependencias)

1. **Aceptación humana local (Vitto y Rafa)** — Ejecutar `GUION_ACEPTACION_V11_3.md` (H01–H16) sobre el entorno local activo (`http://127.0.0.1:3072`), incluyendo validación física en iPhone Safari y Android Chrome mediante acceso privado autorizado.
2. **Resolución de defectos P0/P1 humanos** (si aparecen durante H01–H16) y re-verificación focalizada.
3. **Decisión de alcance comercial y de copy** (Vitto y Rafa):
   - Confirmar si Mercado Pago y notificaciones saldrán habilitados en staging/lanzamiento (en cuyo caso completar §4 de `GUION_ACEPTACION_V11_3.md` en sandbox) o si quedarán deshabilitados detrás de gating de acceso anticipado.
   - Confirmar si se conserva el texto «Auditoría inicial» en el encabezado diagnóstico.
4. **Autorización del gate de staging (`life-slice-gate`)**: aprobar la política de activación controlada para el host/DB de staging manteniendo `MK_LIFE_LAB` desactivado.
5. **Ensayo `MIG-REAL`**: obtener copia sanitizada y autorizada de staging y ejecutar `RUNBOOK_MIGRACIONES_V11_3.md` (backup → restore en DB secundaria → `prisma migrate deploy` → verificación de invariantes legacy → smoke sin `MK_CLOCK_DAY`).
6. **Integración controlada en staging** (solo tras autorización explícita de Vitto/Rafa): merge controlado, build Web con `NEXT_PUBLIC_API_URL` de staging, verificación de variables sin `MK_CLOCK_DAY`/`MK_WEEK_HOOK`/`NEXT_PUBLIC_MK_ALLOW_DEMO_CLOCK`, y smoke final.
