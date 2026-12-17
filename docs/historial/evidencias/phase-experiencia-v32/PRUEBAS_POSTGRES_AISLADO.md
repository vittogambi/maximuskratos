# Pruebas reales contra Postgres aislado (Sección 24)

## 1. Configuración aislada verificada

- **Base de datos**: `postgresql://mk:***@127.0.0.1:5433/mk_life_phase3` (contenedor local Docker `maximuskratos-postgres-1`, Postgres 16).
- **Guardia de autorización**: `assertAuthorizedLifeDatabase` valida que la base autorizada sea exclusivamente `mk_life_phase3` local. No se tocó staging ni producción.
- **Servidores locales**: API NestJS en `http://127.0.0.1:4072` (`MK_LIFE_SLICE=1`, `MK_CLOCK_DAY=2026-12-07`) y Next.js en `http://127.0.0.1:3072`.

## 2. Suites ejecutadas y resultados

| Suite | Comando | Resultado | Duración |
|---|---|---|---|
| API Life DB + HTTP + Dominio (5 archivos) | `npx vitest run --config vitest.life.config.ts` (`apps/api`) | **74/74 PASS** (`life-persist.db` 32, `life-domain` 21, `life-foundation.db` 14, `life-http.db` 3, `life-foundation-domain` 4) | `3,47 s` |
| E2E rutas reales `/fundacion`, `/semana`, `/panel` | `MK_LIFE_WEB=http://127.0.0.1:3072 MK_LIFE_API=http://127.0.0.1:4072 npx playwright test --config playwright.v32-pg.config.ts e2e/life-v32-real-postgres.spec.ts` | **2/2 PASS** | `26,6 s` |
| E2E exención de administrador y sesión expirada | `e2e/life-phase3.spec.ts` (pruebas 3, 4 y 5 contra `3072`/`4072`) | **3/3 PASS** (`admin skips foundation`, `lab 404 / vida -> semana`, `expired session -> login`). *Nota: pruebas 1 y 2 de ese archivo heredado esperan el titular pre-3.5D «Todo cambio necesita un lugar».* | `29,3 s` |

## 3. Cobertura punto por punto de la Sección 24

| Caso requerido | Estado | Evidencia exacta |
|---|---|---|
| Usuario nuevo + Gate de Fundación | **Verificado mediante prueba** | `life-v32-real-postgres.spec.ts`: registro real → `GET /life/template` devuelve `403 FOUNDATION_REQUIRED`; navegar a `/semana` redirige a `/fundacion`. |
| Excepciones y período de gracia vigentes | **Verificado mediante prueba (API/Guard)** | `apps/api/test/life-foundation.db.test.ts` (14/14) y `FoundationAccessGuard` / `life-slice-gate.ts`. |
| Administradores | **Verificado mediante prueba** | `e2e/life-phase3.spec.ts` (`admin skips foundation and enters admin`: PASS) + `life-foundation.db.test.ts`. |
| Borrador existente + Abandono y recuperación + Recarga + Autosave | **Verificado mediante prueba** | `life-v32-real-postgres.spec.ts`: guarda descanso `23:00–07:00`, Trabajo y Gimnasio en Postgres (`revision > 0`), recarga `/fundacion` y recupera íntegramente el borrador. |
| Conflicto de revisión + Dos pestañas concurrentes | **Verificado mediante prueba** | `life-v32-real-postgres.spec.ts` (Test 2): pestaña 1 guarda Gimnasio, pestaña 2 guarda Trabajo sobre revisión obsoleta → recibe `HTTP 409` → diálogo «Tu rutina cambió en otra sesión» → resolución explícita «Cargar la versión guardada». |
| Error de escritura + Reintento | **Verificado mediante prueba** | `life-v32-real-postgres.spec.ts` (Test 2): intercepta primer `PUT /life/foundation/draft` con `503` → muestra «Reintentar» → al pulsar guarda con éxito (`Guardado`). |
| Confirmación duplicada | **Verificado mediante prueba** | `life-v32-real-postgres.spec.ts` + `life-foundation.db.test.ts`: segundo `POST /life/foundation/confirm` permanece seguro sin duplicar actividades en `GET /life/template`. |
| Semana sin preparar → Preparación de semana | **Verificado mediante prueba** | `life-v32-real-postgres.spec.ts`: `/semana` pestaña «Esta semana» inicia `ABSENT` con «Usar mi rutina…»; al pulsar materializa y `GET /life/snapshot` confirma `mode: "REALIZED"`. |
| Modificación de ocurrencia (`place`), `Quitar hora`, `Quitar día`, `Omitir esta sesión` | **Verificado mediante prueba** | `life-v32-real-postgres.spec.ts`: asigna `20:00` a Gimnasio, recarga `/semana` verificando persistencia en Postgres, ejecuta «Quitar hora», «Quitar día» y «Omitir esta sesión» desde `SessionEditor` real. |
| Cambio de semana | **Verificado mediante prueba** | `life-v32-real-postgres.spec.ts`: navega con «Semana siguiente» (`lifeWeek=2026-12-14`, `FORECAST`) y «Semana anterior» (`lifeWeek=2026-11-30`, `VIRTUAL`, solo lectura). |
| Conservación de rutina habitual y de otras semanas | **Verificado mediante prueba** | `GET /life/template` tras todas las ediciones fechadas confirma una única actividad `gym` intacta con `count: 3`. |
| UI candidata V3.2 ejecutando sobre `/fundacion` real | **Pendiente (por mandato)** | V3.2 mantiene `/fundacion` actual activa hasta aceptación humana; el puente de persistencia está implementado y probado unitariamente en `foundation-adapter.ts` (`3/3 PASS`). |

## 4. Capturas reales verificadas visualmente

- `docs/historial/evidencias/phase-experiencia-v32/shots/pg-01-semana-habitual-real.png`: `/semana` real en modo `Rutina habitual` con nomenclatura unificada (`Descanso`, `Trabajo`).
- `docs/historial/evidencias/phase-experiencia-v32/shots/pg-02-semana-preparada-real.png`: `/semana` real en modo `Esta semana` preparada (`REALIZED`) con flechas `<` y `>` de cambio de semana activas.
- `docs/historial/evidencias/phase-experiencia-v32/shots/pg-03-panel-real.png`: `/panel` real tras corregir la regresión de rejilla en `LifeHome` (`07:00 Dormir 7 h`, `09:00 Trabajar 9 h`, `23:00 Dormir 1 h` y resumen de 168 h completamente legibles).
