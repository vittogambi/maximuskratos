# Cierre técnico: candidato Foundation UX

Worktree `/Users/vittoriogambi/maximuskratos-life-ux`. Rama `life/foundation-ux`. Padre `2fa6455` (Fase 3).

No hay merge con `main`. No hay despliegue. El árbol original `/Users/vittoriogambi/maximuskratos` no se modificó.

Base `mk_life_phase3` en `127.0.0.1:5433`. Reloj `MK_CLOCK_DAY=2026-12-07`. Este cierre no migró otras bases y no destruyó `mk_life_phase1` ni `mk_life_phase2c`.

El candidato queda para aceptación humana de producto. No está aprobado.

## A. Commit final

| Campo | Valor |
| --- | --- |
| Rama | `life/foundation-ux` |
| Worktree | `/Users/vittoriogambi/maximuskratos-life-ux` |
| Padre | `2fa6455` Fase 3 |
| Commit | el de este cierre, en HEAD de la rama |
| Árbol original | `/Users/vittoriogambi/maximuskratos`, `41434f4`, no tocado |
| API | `http://127.0.0.1:4070` |
| Web dev | `http://127.0.0.1:3070` (`next dev`, `NEXT_DIST_DIR=.next-life-ux`, `MK_LIFE_SLICE=1`, sin `MK_LIFE_LAB`) |
| Web compilado con corte | `http://127.0.0.1:3071` (`next start`, `.next-life-ux-gate`, flags encendidos) |
| Web compilado cerrado | el mismo artefacto `.next-life-ux-gate` arrancado sin `MK_LIFE_SLICE` |
| JWT | `life-ux-*-secret-min-32-chars-xx`, TTL de acceso 15 min |

Baselines conservadas: `bb7d274` Fase 1, `228d65b` Fase 2A, `12ff650` Fase 2B, `efcf61d` Fase 2C, `2fa6455` Fase 3.

## B. Archivos incluidos

Código y pruebas (respecto de `2fa6455`):

- Cliente de fundación: `life-foundation-client.ts`, `FoundationApp.tsx`, `FundacionEntry.tsx`, `FoundationMemberGate.tsx`, `draft-map.ts`
- Acceso y semana: `lib/foundation-access.ts`, `lib/welcome.ts`, `WelcomeExperience.tsx`, `SemanaApp.tsx`, `lib/life-schedule-map.ts`
- Superficie V4: `v4/*` (editor, inventario, calendario, análisis, revisión, copy, suficiencia, catálogo, flujo)
- API: `foundation-bridge.ts`, `foundation-sufficiency.ts`, `foundation.service.ts`
- Hoja: `components/ui/BottomSheet.tsx` y su CSS module
- Pruebas: `test/foundation-ux.test.ts`, `test/life-foundation-client.test.ts`, `test/foundation-access.test.ts`, `test/fetch-authed.test.ts`
- Playwright: `e2e/life-foundation-*.spec.ts`, `e2e/life-foundation-flow.ts`, adaptadores de copy en `life-phase2a/2b/2c/3.spec.ts`
- Arranque: `scripts/life-ux-up.sh`
- Evidencia de este cierre: `docs/historial/evidencias/foundation/phase-ux-evidence/`

No se incluyen `tsconfig.tsbuildinfo`, `next-env.d.ts` ni PNG de `phase1-evidence`, `docs/historial/evidencias/foundation/phase2a-evidence`, `docs/historial/evidencias/foundation/phase2b-evidence`, `docs/historial/evidencias/foundation/phase2c-evidence` o `docs/historial/evidencias/foundation/phase3-evidence`. Esos binarios se restauraron a `2fa6455`.

## C. Matriz defecto, corrección, prueba

Las siete capturas originales. Distinción: F = funcional, P = copy o presentación. Una corrección visual no cuenta si el comportamiento sigue mal.

| Captura / hallazgo | Tipo | Causa demostrada | Cambio | Archivo | Prueba | Evidencia |
| --- | --- | --- | --- | --- | --- | --- |
| `Invalid access token` en la agenda | F | JWT de 15 min. Fundación usaba `fetch` crudo y pintaba `body.message` | `foundationFetch` → `fetchAuthed` + `refreshAccessOnce`. Copy humano. Banner de sesión | `life-foundation-client.ts`, `FoundationApp.tsx` | `life-foundation-ux.spec.ts` sesión, refresh, entrada, refresh fallido. `life-foundation-client.test.ts` | `24-session.png` |
| Encabezado «Sin guardar» | F | No había estados de persistencia | `saveKind` y `saveStatusLabel` | `life-foundation-client.ts` | unit + UX spec | `data-save`, `data-saved="1"` |
| Copy «La sección depende de cómo está programada…» | P | Copy pegado al modelo | Paso 2: «¿Cuándo haces cada actividad?» | `v4/copy.ts`, `SetupScreen.tsx` | UX spec caso 1 | `06`–`09` |
| Pendiente con cuatro estados a la vez | F+P | Defaults de catálogo como decisión | Catálogo = sugerencia hasta Guardar (`configured`) | `v4/copy.ts`, `ActivitySheet.tsx` | `foundation-ux.test.ts` | `15-pending-separated.png` |
| No configuradas en «Tiempo flexible de hoy» | F | `isUnplaced` incluía `unset` | `isPendingConfig` separado de `isFlexibleKnown` | `v4/copy.ts`, `WeekBoard.tsx` | UX spec caso 1 | `15-calendar.png` |
| 45 h como organización completa | F | Insight sumaba solo lo configurado | Banner de tiempo parcial | `InsightScreen.tsx` | UX spec caso 1 | `18-analysis-partial.png` |
| Descanso descubierto al final | F | Validador solo en el paso 5 | Callout, autoapertura, bloqueadores con acción | `FoundationApp.tsx`, `sufficiency.ts` | UX spec caso 1 | `03`, `20-review-incomplete.png` |
| Custom «descanso» en Traslados | F | Requisito por nombre | Requisito `role === 'rest'` | `sufficiency.ts` (cliente y API) | domain + UX | inventario |
| Chip «Actividad personalizada» | P | Alta sin nombre | Buscar + crear con nombre y tipo | `InventoryScreen.tsx` | UX spec, twenty | `05-custom-named.png` |
| Grupos «No aplica» / incluido con pendientes | F | Grupo representado con cualquier INCORPORATED | Representado solo si hay actividad configurada | `sufficiency.ts` | `foundation-ux.test.ts` | `20`, `21` |
| Avance visual con 401 | F | Error debajo del pliegue, confirmar no bloqueaba | Banner. Confirmar exige sesión | `FoundationApp.tsx` | UX spec confirm + sesión | `24-session.png` |
| 409 reintentaba y pisaba | F | Cliente reenviaba con revisión nueva | 409 recarga el borrador del servidor | `FoundationApp.tsx` | UX spec dos pestañas | conflicto `data-save="conflict"` |

Auth y guardado (cierre):

| Caso | Resultado | Prueba |
| --- | --- | --- |
| Token expirado antes de entrar, refresh válido | Abre fundación, sin inglés técnico | `an expired access token still opens fundacion after refresh` |
| Token expirado, refresh fallido | Login, sin dump técnico | `a failed refresh before entering fundacion goes to login` |
| Token expirado durante autoguardado | Refresh único, sigue Guardado | `an expired access token refreshes once for overlapping saves` |
| Token expirado antes de confirmar | No confirma, «Tu sesión ha expirado» | `confirm with an expired session` |
| Peticiones concurrentes que piden refresh | Un solo POST `/auth/refresh` | unit `fetch-authed` + e2e overlapping saves |
| Fallo de renovación | 401 original, sesión bloqueada | unit + e2e |
| Pérdida temporal de conexión | `data-save="offline"`, recupera al reconectar | `offline autosave` |
| Autoguardados fuera de orden | Cola serial, queda el snapshot más reciente | `queued autosaves keep the latest snapshot` |
| Dos pestañas | 409, recarga servidor, no last-write-wins | ver E |
| Confirmar con autoguardado pendiente | Espera la cola, luego POST confirm | `confirm waits for the pending autosave` |

`Guardado` es `saveKind === 'saved'` y `pending.current === null`: la última PUT 2xx del servidor. Un 409 no pinta Guardado.

## D. Resultados exactos de regresiones

Medidos después de los cambios UX. Las aserciones de cifras, identidades, 409 de servidor y guard no se relajaron.

| Suite | Entorno | Resultado exacto |
| --- | --- | --- |
| `apps/web` vitest foundation-ux, access, client, fetch-authed, schedule-map, slice-gate | local | **22 passed** |
| `apps/api` `vitest.life.config.ts` | `DATABASE_URL=.../mk_life_phase3` | **73 passed** (32 persist, 20 dominio, 14 foundation db, 3 HTTP, 4 foundation domain) |
| `e2e/life-foundation-ux.spec.ts` | 3070/4070 | **12 passed** |
| `e2e/life-foundation-evidence.spec.ts` | 3070/4070 | guiado **passed** (14.8 s). Incompleto **passed**. Selección densa **passed**. Sesión **passed**. El caso incompleto colgó 6 min en una pasada previa por una hoja abierta tras crear; se cerró con `dismissSheet` y volvió a pasar en 4.4 s |
| `e2e/life-foundation-twenty.spec.ts` | 3070/4070 | **1 passed** (21.4 s) |
| Fundación V4 (copy, suficiencia, payload vacío CLOCK) | vitest + UX spec | **passed** |
| Fase 1 `life-gym-slice` recorrido Lab | 3071 flags on, Lab off | **failed**: `/prototipos/vida` es 404, no aparece «Gimnasio, tres sesiones». No se marcó skipped |
| Fase 1 closed compile | `MK_LIFE_CLOSED_WEB=http://127.0.0.1:3071` sin flags | **passed** (404) |
| Fase 2A recorrido Lab | 3071, Lab off | **skipped** por `beforeAll` (lab 404). No se cuenta como aprobado |
| Fase 2A closed compile | 3071 cerrado | **passed** (404) |
| Fase 2B recorrido | 3071, Lab off | **failed**: el spec abre `/prototipos/vida` y espera `[data-ready="1"]`. Lab off ⇒ 404. No se marcó skipped |
| Fase 2B closed compile | 3071 cerrado | **passed** (404) |
| Fase 2C A | 3070/3071 | **failed**: espera tab «Semana habitual». El producto muestra «Rutina habitual» (nombre de Fase 3). El flujo había confirmado y abierto `/semana` |
| Fase 2C B | 3071 | **failed** (timeout 240 s): `confirmMinimal` no confirma el catálogo de Gimnasio. Revisión: «Gimnasio está seleccionada y todavía no tiene tiempo.» Es el contrato `configured`, no un skipped |
| Fase 2C C admin | 3071 | **passed** |
| Fase 2C D aislamiento | 3071 | **passed** |
| Fase 2C closed compile | 3071 cerrado | **passed** (404) |
| Fase 3 A–H | `next start` 3071, flags on | **passed** (4.2 min). Cifras 43 h / 66 h / 109 h / 125 h, openWeek, identidad de ocurrencia, historial, previsión, WeekPlan |
| Fase 3 guard miembro | 3071 | **passed** |
| Fase 3 admin | 3071 | **passed** |
| Fase 3 lab 404 y `/vida` | 3071 | **passed** |
| Fase 3 sesión | 3071 | **passed** |
| Fase 3 closed compile | 3071 sin flags | **passed**: `/fundacion` 404, `/vida` 404, `/prototipos/vida` 404 |

Sobre `next dev` :3070, A–H falló dos veces en `/semana?vista=reloj` con HTML «Cargando tu semana». El log de Next mostró `Invariant: Expected clientReferenceManifest` y `GET /semana?vista=reloj 500`. El mismo spec pasó en `next start`. No se cambiaron aserciones para ocultarlo.

`/semana` en compilado cerrado responde 200: es el calendario WeekPlan de siempre cuando el corte está apagado, no la superficie Life.

## E. Concurrencia entre pestañas

`e2e/life-foundation-ux.spec.ts` `two tabs do not overwrite a newer draft silently`: **passed** (4.7 s).

Pestaña A guarda Dormir. Pestaña B carga ese borrador, añade Gimnasio, guarda. Pestaña A selecciona Trabajar. A ve «El borrador cambió en otra sesión», `data-save="conflict"`, Gimnasio habitual, Trabajar no habitual. B recargada conserva Gimnasio. Sin `Invalid access token`. Sin last-write-wins.

## F. Recorrido de 20 actividades

`e2e/life-foundation-twenty.spec.ts`: **passed** (21.4 s). No es un estudio con usuarios.

Configurado hasta fundación válida, no solo seleccionado:

- 18 habituales, 1 indicador (agua 2.5 L), 1 deseo (Aprender)
- Dos trabajos personalizados del mismo tipo: Turno noche y Freelance
- Trabajo fijo: Trabajar L–V, 09:00–17:00
- Trabajo flexible: Freelance 8 h, Segundo trabajo 6 h
- Descanso variable: Dormir, «Mi horario cambia»
- Programación mixta: catálogo Guardar + Fútbol domingo 11:00–13:00 + gimnasio con hora si el calendario la pide
- Horario nocturno: Turno noche todos los días 22:00–06:00
- Frecuencias y duraciones de catálogo confirmadas con Guardar
- Indicador y deseo

La revisión llegó con 99 h con horario y 103 h 30 min estimadas. Superaba 168 h. La fundación válida exigió el checkbox «Mantengo esta estimación, aunque supere la semana». No se rebajaron horas para disimular densidad.

Interacciones de interfaz (orden de magnitud): ~20 selecciones, 2 altas con nombre, ~18 hojas de configuración, 1 paso de calendario, 1 análisis, 1 revisión con sobrecarga, 1 confirmación. Más de 50 acciones táctiles.

Dificultades observadas en automatización, no en usuarios reales:

- Al pasar al paso 2, el editor de Dormir se abre solo. Hay que usarlo, no cerrarlo a ciegas.
- Las etiquetas «Desde, hora» / «Hasta, hora» se duplican fuera del diálogo. Hay que acotar al `dialog`.
- Gimnasio 19:00–19:00 lo rechaza el servidor. Hace falta 19:00–20:00.
- El catálogo no cuenta como configurado hasta Guardar.
- Con 18 habituales y un turno nocturno de 7 días, la sobrecarga es el caso normal. El CTA «Revisar la sobrecarga» no configura nada: el checkbox sí.

Capturas: `14-twenty-*.png`, `20-review-incomplete.png`, `21-review-valid-*.png`, `22-success.png`.

## G. Build y aislamiento compilado

`npx tsc --noEmit` web: ok. `npx tsc --noEmit -p tsconfig.build.json` API: ok.

```
env -u NODE_ENV -u MK_LIFE_SLICE -u MK_LIFE_DATABASE -u MK_LIFE_LAB \
  NEXT_DIST_DIR=.next-life-ux-gate NEXT_PUBLIC_API_URL=http://127.0.0.1:4070 \
  npx next build
```

Compiló. 71 páginas. `/fundacion`, `/semana`, `/vida` y `/prototipos/vida` están en el artefacto. El aislamiento es de ejecución, no de omisión de rutas.

| Origen | Flags | `/fundacion` | `/vida` | `/prototipos/vida` | `/semana` |
| --- | --- | --- | --- | --- | --- |
| `:3070` `next dev` | `MK_LIFE_SLICE=1`, `MK_LIFE_DATABASE=mk_life_phase3`, `DATABASE_URL` 5433 | 200 | 307 → semana/fundación | 404 (Lab off) | 200 Life |
| `:3071` `next start` | los mismos | 200 | 307 | 404 | 200 Life |
| `:3071` `next start` | sin `MK_LIFE_SLICE` | **404** | **404** | **404** | 200 WeekPlan |

Las cinco pruebas que antes salían skipped se ejecutaron con `MK_LIFE_CLOSED_WEB=http://127.0.0.1:3071`: **5 passed**. Ningún skipped se presentó como aprobado.

Destino de base en este cierre: `postgresql://mk:mk_local_dev@127.0.0.1:5433/mk_life_phase3`, comprobado por `scripts/life-phase3-assert-db.sh` vía `life-ux-up.sh`. Los tests de API y Playwright crearon usuarios `@fixtures.mk.invalid` y, en persist, actividades de laboratorio en esa misma base. No se hizo `DROP DATABASE`. Los PNG de Fase 3 se restauraron a `2fa6455`.

## H. Limitaciones pendientes

- Aceptación humana de producto: no hecha.
- Fase 1 y 2A/2B de laboratorio no corren en este candidato: `MK_LIFE_LAB` está apagado a propósito.
- Fase 2C A y B no pasan contra el copy y el contrato `configured` actuales. C y D sí.
- A–H en `next dev` es frágil por 500 de HMR. La evidencia de A–H de este cierre es `next start`.
- Capturas a 320/430/1280 cubren inventario denso y revisión válida. Login, intro y editores individuales están a 390.
- El CTA «Revisar la sobrecarga» en revisión no mueve el foco al checkbox.
- No hay LifeExecution, Hoy, ni integración de planes.
- No se debilitó autenticación ni validación de servidor.

## I. URL local y comandos

```sh
# desde /Users/vittoriogambi/maximuskratos-life-ux
./scripts/life-ux-up.sh

# API
cd apps/api && env -u NODE_ENV -u MK_LIFE_LAB \
  PORT=4070 \
  DATABASE_URL=postgresql://mk:mk_local_dev@127.0.0.1:5433/mk_life_phase3 \
  MK_LIFE_SLICE=1 MK_LIFE_DATABASE=mk_life_phase3 \
  MK_CLOCK_DAY=2026-12-07 \
  JWT_ACCESS_SECRET=life-ux-access-secret-min-32-chars-xx \
  JWT_REFRESH_SECRET=life-ux-refresh-secret-min-32-chars-xx \
  CORS_ORIGINS=http://127.0.0.1:3070 WEB_URL=http://127.0.0.1:3070 \
  MK_WORKER_DISABLED=true MK_THROTTLE_DEFAULT_LIMIT=100000 \
  npx nest start

# Web dev
cd apps/web && env -u NODE_ENV -u MK_LIFE_LAB \
  NEXT_DIST_DIR=.next-life-ux \
  NEXT_PUBLIC_API_URL=http://127.0.0.1:4070 \
  MK_LIFE_SLICE=1 MK_LIFE_DATABASE=mk_life_phase3 \
  DATABASE_URL=postgresql://mk:mk_local_dev@127.0.0.1:5433/mk_life_phase3 \
  npx next dev -p 3070 -H 127.0.0.1

# Compilado con corte (A–H)
cd apps/web && env -u NODE_ENV -u MK_LIFE_LAB \
  NEXT_DIST_DIR=.next-life-ux-gate \
  NEXT_PUBLIC_API_URL=http://127.0.0.1:4070 \
  MK_LIFE_SLICE=1 MK_LIFE_DATABASE=mk_life_phase3 \
  DATABASE_URL=postgresql://mk:mk_local_dev@127.0.0.1:5433/mk_life_phase3 \
  npx next start -H 127.0.0.1 -p 3071

# Compilado cerrado
cd apps/web && env -u NODE_ENV -u MK_LIFE_SLICE -u MK_LIFE_DATABASE -u MK_LIFE_LAB \
  NEXT_DIST_DIR=.next-life-ux-gate \
  NEXT_PUBLIC_API_URL=http://127.0.0.1:4070 \
  npx next start -H 127.0.0.1 -p 3071

MK_BROWSER_WEB=http://127.0.0.1:3070 MK_LIFE_WEB=http://127.0.0.1:3070 \
  MK_LIFE_API=http://127.0.0.1:4070 \
  DATABASE_URL=postgresql://mk:mk_local_dev@127.0.0.1:5433/mk_life_phase3 \
  npx playwright test e2e/life-foundation-ux.spec.ts e2e/life-foundation-twenty.spec.ts --project=chromium

MK_LIFE_WEB=http://127.0.0.1:3071 MK_LIFE_API=http://127.0.0.1:4070 \
  DATABASE_URL=postgresql://mk:mk_local_dev@127.0.0.1:5433/mk_life_phase3 \
  npx playwright test e2e/life-phase3.spec.ts --project=chromium --workers=1 --grep-invert "closed compile"

MK_LIFE_CLOSED_WEB=http://127.0.0.1:3071 \
  npx playwright test e2e/life-phase3.spec.ts --project=chromium -g "closed compile"
```

Cuentas de prueba: `*@fixtures.mk.invalid`, contraseña `LifeSlice2026!`.

Listo para evaluación humana. No está aprobado por producto. No se implementó LifeExecution ni Hoy. No se integraron planes. No se modificó la metodología. No se desplegó.
