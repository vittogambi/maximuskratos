# Fase 2C: candidato integrado de producto y fundación persistente

Rama `life/phase2c-integration` desde `12ff650` (`life/phase2b-foundation`).
Worktree `/Users/vittoriogambi/maximuskratos-life-phase2c`.
Base local `mk_life_phase2c` en `127.0.0.1:5433`. Reloj `MK_CLOCK_DAY=2026-12-07`.
Ruta real de fundación `/fundacion`. Semana habitual de vida `/vida`. Laboratorio `/prototipos/vida`.

No hay merge del árbol original, ni de `main`, ni de una rama de despliegue. El árbol original sigue en `41434f4` con 145 rutas sucias. Fases 1, 2A y 2B permanecen en el historial.

## A. Rama, worktree y commit

| Campo | Valor |
| --- | --- |
| Rama | `life/phase2c-integration` |
| Punto de partida | `12ff650` Fase 2B |
| Worktree | `/Users/vittoriogambi/maximuskratos-life-phase2c` |
| Árbol original | `/Users/vittoriogambi/maximuskratos`, rama `pilot/domain-f1-m1-gate`, `41434f4`, 145 rutas sucias |
| Respaldo | `~/mk-preserve-2026-12-09-v4` |
| API local | `http://127.0.0.1:4030` |
| Web candidato | `http://127.0.0.1:3030` (`next dev`, flags encendidos) |
| Compilado cerrado | `http://127.0.0.1:3031` |
| Compilado abierto | `http://127.0.0.1:3032` |

El commit de este cierre vive en esta rama. No sobrescribe `bb7d274`, `228d65b` ni `12ff650`.

## B. Matriz de reconciliación del árbol original

Tres estados comparados:

- A. Commit base `41434f4`.
- B. Árbol original actual (sucio, sin commit).
- C. HEAD de Fase 2B `12ff650`, luego este candidato.

El `git status --porcelain` del original coincide con el respaldo del 9 de diciembre. Recuperación comprobada: `apps/web/lib/temporal-range.ts` extraído del tarball `untracked-needed.tgz` coincide con la copia de trabajo original. `apply-week.ts` sigue mostrando el diff M13 sobre `41434f4`. No se reseteó, limpió ni commiteó el original.

Clasificación de los cambios significativos del árbol B (76 modificados + 69 untracked):

| Cambio | Clase | Destino en 2C |
| --- | --- | --- |
| Calendario M13: `week-plan.ts`, `apply-week.ts`, `continuity.ts`, `TimeField`, `DayTimeline`, `WeekOrganizer`, `BlockInspectorSheet`, `temporal-range.ts` | Corrección de comportamiento | Conservado |
| Widgets y Hoy: `StartDashboard`, `TodayCommitmentWidget`, `WeeklyHistoryWidget`, `home-today.ts`, `week-agenda.ts` | Funcionalidad existente / componente visual útil | Conservado |
| Copy y CSS de bienvenida, reglas `mk-ui-*` | Corrección / contrato de UI | Conservado |
| Pruebas M13, e2e `m12*` / `m13`, `playwright.m13.config.ts`, `PRIMERA_SEMANA.md` | Prueba o evidencia | Conservado (scripts de preparación M12.1–M12.6 no todos) |
| `ci.yml` drift check | Prueba | Conservado |
| Fundación V4 en `prototipos/fundacion` (Lab, fixtures, gate `MK_PROTOTYPE_FOUNDATION`) | Sustituido por la nueva arquitectura | Experiencia útil ya está en `prototipos/vida/v4`; Lab no entra al producto |
| `art-direction/**` | Exploración que no debe entrar | Descartado |
| Skills de agente, `skills-lock.json`, `nest-cli.m12*`, scripts Rafa / captura | Artefacto o herramienta local | Descartado |
| `apps/web/tsconfig.json` y `tsconfig.tsbuildinfo` del original | Artefacto generado / rewrite de Next | Descartado |
| Schema Prisma del original | Sin cambio en B | Las tablas life vienen de 1/2A/2B, aditivas |
| Manifest PWA, service worker | Identidad existente | Sin tocar |

No se copiaron las 145 rutas. No se descartó untracked solo por ser untracked: `temporal-range.ts`, e2e M12/M13 y `mk-ui-architecture.mdc` entraron.

## C. Archivos recuperados y descartados

### Recuperados del original (selectivo)

Calendario y semana M13, widgets de Hoy, copy de bienvenida, pruebas asociadas, `PRIMERA_SEMANA.md`, `.cursor/rules/mk-ui-architecture.mdc`, snapshots de `mobile-ui-standard`, `scripts/m12-prepare.sh`, `scripts/m13-prepare.sh`, `scripts/mk-playwright-member-login.mjs`.

### Añadidos en 2C (no estaban en B ni en C)

- `apps/web/app/fundacion/` ruta real.
- `apps/web/app/vida/` semana habitual de producto, fuera de `(member)` para que el gate compile a 404.
- `apps/web/lib/foundation-access.ts`, `apps/web/lib/life-slice-gate.ts`.
- `e2e/life-phase2c.spec.ts`, `scripts/life-phase2c-assert-db.sh`.
- Esta evidencia.

### Descartados, con justificación

| Ruta original | Motivo |
| --- | --- |
| `apps/web/app/art-direction/**` | Exploración artística. El encargo lo prohíbe. |
| `apps/web/app/prototipos/fundacion/**` | Laboratorio y fixtures. Las pantallas útiles viven en `v4/`. |
| `apps/web/test/fundacion-prototype.test.ts`, `fundacion-ui.test.tsx`, `e2e/fundacion-v4.spec.ts` | Pruebas del prototipo, no del producto. |
| `.agents/skills/**` salvo el skill de superficie ya versionado | Herramientas de agente, no producto. |
| `apps/api/nest-cli.m12*.json`, `tsconfig.m12*.json` | Arranques aislados de hitos M12, no el servidor del candidato. |
| `scripts/rafa-*`, `mk-ui-composicion-capture*`, `reconcile-m5-pushed-schema.sql` | Operación local / staging. |
| `skills-lock.json`, rewrite de `tsconfig.json` | Artefacto. Next vuelve a reescribir el tsconfig en cada build. |

## D. Funcionalidades existentes preservadas

- Diagnóstico: catálogo, módulos, instrumentos, puntuación determinista, contratos. Matriz v2 sin cambios de scoring (118 tests del motor en verde; un fallo preexistente por `docs/` gitignored).
- Perfil Maestro, Mi recorrido, Memoria, cuatro ámbitos, Propósito, IKIGAI, cruce 4×3.
- Planes: creación, diseño, pausa, reanudación, retirada, historial, vigencias, `ReviewAppliesFrom`. Modelos `WeekPlan`, `PersonalPlan`, `PlanAction`, `ActionRecord` intactos.
- M12/M13: intervalos que cruzan medianoche, conflictos, frecuencia flexible, visibilidad tras el primer registro, guard de ocasiones futuras, contratos temporales.
- Administración, autorización, PWA de miembros (`manifest.ts`: `start_url` `/panel`, `scope` `/`). Sin PWA administrativa nueva.
- Fundación V4 visual y contratos 1/2A/2B: borrador ≠ dominio, confirmación transaccional, indicadores configurados, semana habitual vs real.

## E. Funcionalidades todavía pendientes de recuperar o de construir

Fuera de este corte, a propósito:

- LifeExecution, Hoy definitivo, MetricBucket / MetricEntry, PlanActivityLink, integración planes ↔ actividades, revisión semanal nueva, navegación definitiva (Hoy / Semana / Planes / Mi vida), PWA administrativa, backfill masivo.
- Scripts `m121-prepare` … `m126-prepare` y `nest-cli.m12*`: el producto M12.6 ya está en `41434f4`; esos arranques aislados no hacen falta para el candidato.
- Inicio sigue leyendo el journey legado. Confirmar la fundación no crea un `WeekPlan`. La plantilla de vida se consulta en `/vida`. El CTA «Organizar mi semana» de Inicio apunta a `/semana/organizar` (WeekPlan). Fase 3 debe decidir el recambio, no mezclar las dos fuentes.

## F. Conflictos técnicos resueltos

| Solape | Fuente de verdad |
| --- | --- |
| Schema Prisma / migraciones | Aditivo de 1/2A/2B. El original no tenía migración life. Aplicadas sobre `mk_life_phase2c` y `mk_life_phase2c_prelife`. `mk_life_phase1` no se tocó. |
| Fundación visual | `prototipos/vida/v4`, no Lab de `prototipos/fundacion`. |
| Guard de miembro | `FoundationAccessGuard` en API. Cliente solo refleja `GET /life/foundation/access`. |
| Gate experimental vs guard de producto | Gate: `lifeSliceEnabled` (flags + DB local 5433). Guard: fundación confirmada. Flags off ⇒ el guard no corre. |
| `/vida` dentro de `(member)` | `AppShell` cliente emite 200 con spinner y el `notFound()` anidado no llega a HTTP 404. La ruta de producto quedó fuera del grupo, con `AppShell` solo si el gate abre. |
| `GET /journey/state` protegido | Bootstrap `GET /life/foundation/access` (404 = flags off, producto anterior intacto). |
| WeekPlan legado vs `LifeWeekRealization` | Coexisten. No se unifican. Fase 3. |
| `process.env.MK_LIFE_SLICE` en Next 15 | Lectura por corchete `source['MK_LIFE_SLICE']` para no inlinear el flag en el build. |
| Confirmación concurrente | `pg_advisory_xact_lock(life:{userId})` + `LifeCommand`. Sin cambio de contrato 2B. |

Ningún conflicto exigió sustituir una experiencia completa de producto. No se mantuvieron dos implementaciones paralelas de la misma responsabilidad.

## G. Ruta real de fundación y autenticación

Flujo:

1. Login o registro llama `resolvePostAuthPath`.
2. Administrador → `/admin`. Sin fundación.
3. Flags off (compilación ordinaria) → el bootstrap 404 y se sigue el recorrido anterior (`/panel`, `/bienvenida`, etc.).
4. Miembro, flags on, sin fundación → `/fundacion` (o `/bienvenida` primero si aplica; Omitir introduce a fundación).
5. Borrador en PostgreSQL. Recarga recupera. Confirmar es transacción.
6. Tras confirmar, «Ver mi semana» → `/vida`. «Ir a Inicio» → `next` seguro, por defecto `/panel`.
7. El cliente no vuelve a consultar acceso una vez que el asistente está en curso, para no expulsar a `/panel` a mitad.

Autoridad: guard de servidor. `localStorage` no prueba la fundación. Auth, logout, recuperación del borrador y confirmación siguen accesibles. Enlaces profundos a `/panel`, `/planes`, `/diagnostico` redirigen a fundación hasta confirmar. API protegida responde 403 `FOUNDATION_REQUIRED`. El borrador de otra cuenta no se lee.

`/prototipos/vida` queda como laboratorio (`?phase=2a` conserva Fase 2A). El miembro no lo necesita.

## H. Recorridos A–D

Playwright `e2e/life-phase2c.spec.ts` contra `http://127.0.0.1:3030` y API `:4030`. Cuatro passed. Grabación `walkthrough.webm`.

| Recorrido | Resultado |
| --- | --- |
| A miembro nuevo | Registro → `/fundacion` → inventario → recarga conserva → confirmar → `/vida` (plantilla habitual) → Inicio. `GET /journey/state` ≥ 400 antes de confirmar. |
| B miembro con plan | Login → fundación obligatoria → confirmar → `/planes` muestra «Plan previo 2C». El plan no se duplicó ni se borró. |
| C administrador | Login → `/admin`, heading Resumen. Sin fundación. |
| D acceso indebido | `GET /journey/state` 403. Lectura del borrador ajeno vacía. |

Cuentas y datos: fixtures `@fixtures.mk.invalid`. Sin copiar credenciales reales.

## I. Migraciones y conservación de datos

Autorizado solo `127.0.0.1:5433`.

| Base | Uso | Migraciones | Notas |
| --- | --- | --- | --- |
| `mk_life_phase1` | Evidencia 1/2A/2B | 50 | Intacta. No reset. |
| `mk_life_phase2c` | Candidato 2C | 50 | Incluye `20261210010000_life_phase1` y `20261210190000_life_phase2b_foundation`. |
| `mk_life_phase2c_prelife` | Conservación | 50 | Partió de esquema pre-life. Tras aplicar life: 1 `personal_plans` ACTIVE «Plan previo», 0 fundaciones. |

No se migró `maximuskratos`, `mk_browser_audit`, `mk_journey_it`, staging ni producción. No hay `migrate reset` sobre bases existentes.

Restricciones SQL de life y de planes siguen en vigor. Un indicador no es `BLOCK`. Confirmar no llama `openWeek`.

## J. Suites

| Suite | Resultado | Notas |
| --- | --- | --- |
| `apps/api` vitest life (`vitest.life.config.ts`) | 71 passed | Sobre `mk_life_phase2c`. 1/2A/2B + fundación + gate. |
| API producto seleccionada (planes, propósito, week-plan, intervention) | 73 + 50+ passed | Incluye M13 `week-plan.test.ts`. |
| `apps/web` vitest | 80 passed | Gate, M13 temporal, widgets, acceso. |
| `packages/ikigai-engine` | 28 passed | |
| Matriz v2 | 118 passed, 1 fail preexistente | `legacy-catalog-diff.test.ts` ENOENT `docs/philosophy/...xlsx` porque `docs/` está gitignored. No se parcheó la prueba. |
| Playwright 2A | 1 passed | Laboratorio `?phase=2a`. |
| Playwright 2B | 1 passed | Recarga del prototipo, con reintento si Fast Refresh 404. |
| Playwright 2C A–D | 4 passed | Rutas reales. |
| Playwright compile cerrado | 1 passed | `/prototipos/vida`, `/fundacion`, `/vida` → 404 en `:3031`. |

No se modificaron pruebas para ponerlas verdes. El fallo de Matriz es anterior a la integración.

## K. Build compilado y aislamiento

`env -u NODE_ENV -u MK_LIFE_SLICE -u MK_LIFE_DATABASE npx next build` con `NEXT_DIST_DIR=.next-life-phase2c-gate`. Compiló. `tsconfig.json` y `next-env.d.ts` restaurados después del rewrite de Next.

`next start` avisa `"output: standalone"` y aun así sirve.

| Origen | Flags | `/fundacion` | `/vida` | `/prototipos/vida` |
| --- | --- | --- | --- | --- |
| `:3031` `next start` | `MK_LIFE_SLICE=0` | 404 | 404 | 404 |
| `:3032` `next start` | slice=1, DB `mk_life_phase2c`, `DATABASE_URL` local 5433 | 200 | 200 | 200 |
| `:3030` `next dev` | encendidos | 200 | 200 | 200 |

Con el candidato deshabilitado el guard de fundación no se activa: el bootstrap 404 y `FoundationAccessGuard` retorna true. Login y panel del producto anterior siguen. No se desplegó.

## L. Grabaciones y URL

Archivos en `docs/historial/evidencias/foundation/phase2c-evidence/`:

- `walkthrough.webm` login, fundación, recarga, confirmación, `/vida`, Inicio.
- `00-login-fundacion.png` … `09-desktop.png` (320, 390, 430, escritorio).
- `10-existing-plan.png` recorrido B.
- `11-admin.png` recorrido C.

URL local del candidato: `http://127.0.0.1:3030` (web) + `http://127.0.0.1:4030` (API).

## M. Limitaciones y riesgos restantes

- Laboratorio 2A en `/prototipos/vida?phase=2a` puede crear actividades sin pasar por fundación. Deliberado para no romper 2A. No es la experiencia de miembro.
- `failConfirmAfter` sigue en el servicio como gancho de prueba.
- Inicio y `/semana/organizar` siguen siendo WeekPlan. `/vida` es Life. Dos fuentes hasta Fase 3.
- Next Fast Refresh durante `next build` paralelo al e2e puede 404 `/prototipos/vida` o dejar `/fundacion` en «Preparando…». No correr e2e contra el dev server mientras se compila.
- El candidato no debe activarse en staging ni producción: el gate exige host local, puerto 5433 y nombre `mk_life_phase1` o `mk_life_phase2c`.
- No hay Hoy definitivo ni registro de métricas. Los cuatro indicadores se configuran y persisten; no generan ocurrencias.

## N. Contrato breve para Fase 3: Semana definitiva

Construir sobre `life/phase2c-integration`, no sobre el árbol sucio ni sobre una rama que vuelva a partir de `41434f4`.

1. Una sola fuente de verdad temporal para la actividad de vida: políticas habituales + `LifeWeekRealization` abierta con `openWeek`. WeekPlan deja de ser el calendario de esas actividades.
2. No generar ocurrencias al consultar la plantilla. No mutar la política al mover una ocurrencia real. No duplicar minutos al anclar o desanclar. Conservar cancelación consciente de excepciones.
3. Sustituir `/semana/organizar` y el CTA de Inicio cuando la superficie nueva cubra el mismo trabajo. Hasta entonces no borrar WeekPlan ni ActionRecord.
4. Navegación objetivo: Hoy, Semana, Planes, Mi vida. No introducir botones vacíos. No mostrar Lab.
5. No implementar LifeExecution, métricas diarias, PlanActivityLink ni revisión semanal nueva en el mismo corte que el recambio de Semana, salvo autorización explícita.
6. Misma disciplina de aislamiento: base local nueva o reutilizar `mk_life_phase2c`, sin migrar staging ni producción, sin merge del árbol original.

Al terminar Fase 2C, detenerse aquí.
