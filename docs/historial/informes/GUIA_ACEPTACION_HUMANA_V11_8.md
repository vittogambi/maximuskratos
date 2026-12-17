# Maximus Kratos — Guía de aceptación humana V11.8.1

**Estado inicial: RECHECK_REQUIRED.** Hoja de trabajo, no acta de aprobación.
Objetivo: comprobar que MK funciona de principio a fin en uso real, sin una nueva fase de rediseño.

## Identidad a registrar antes de evaluar

- **Build V11.8.1 verificado**: código de aplicación **`987b505`**, `buildId` **`yOuFD6dOFcTtGSv7ru8H2`**, rama `life/foundation-progression`, worktree `/Users/vittoriogambi/maximuskratos-life-progression`. *(No usar un PASS de un build distinto como aprobación de este build.)*
- **Web Mac**: `http://127.0.0.1:3072` · **API**: `http://127.0.0.1:4072`.
- **Verificación previa obligatoria**: confirmar `/api/build-info` y `/api/v1/health/build` → `commit: "987b505"`, `dirty: "clean"/false`, `lifeProfile: "isolated"`, `lifeEnabled: true`, `clockMode: "deterministic"`, `civilToday: "2026-12-07"`, Postgres aislado `127.0.0.1:5433/mk_life_phase3` (54 migraciones).
- Fecha de prueba: __________ · persona: __________ · commit: __________ · buildId: __________
- Dispositivo/OS/navegador/versiones: __________ · origin probado: __________
- Usar cuenta(s) sintética(s), sin datos personales ni envíos externos. **NO usar staging ni producción.** En un teléfono físico, `127.0.0.1` apunta al propio teléfono; el acceso desde teléfono requiere un origin privado autorizado con CORS/auth íntegros y sin exponer DB. Si ese acceso no está configurado, registrar `BLOCKED` para dispositivo físico.

## Hallazgos V11.8.1 ya cerrados en local (reconfirmar en uso humano)
1. **Conflicto prospectivo y cruce de medianoche en Revisión (`0786921`)**: proponer mover Trabajo lun 14 `10:00–17:00` a mar 15 `19:00` muestra explícitamente `Mar 15 → Mié 16 · 19:00 → 02:00 del día siguiente (7 h)` y alerta `Coincide con Descanso nocturno · Mar 15, 23:00–Mié 16, 02:00 · 3 h (proyectado de tu rutina habitual)`. Guardar decisión sin aplicar conserva la próxima semana sin materializar (`FORECAST`).
2. **Coherencia multiacción Diseño → Inicio (`4f22043`)**: un plan con 2 acciones (`4×15 min` + `1×20 min` = `80 min`) muestra en Inicio `5 sesiones previstas esta semana · 2 acciones`, nombra `Revisar mi agenda · 4 veces por semana` sobre sus 4 chips y lista `Preparar mi semana · 1 vez por semana` clicable debajo; Paso 5 ya no repite `Repetir algo cada semana`.
3. **Identidad de tramos de descanso y pulido (`987b505`)**: la agenda de Semana muestra `Descanso nocturno` y `Siesta` (con fallback seguro en cuentas legacy); `BottomSheet` inicia en `scrollTop = 0`; `PurposeSheet` elimina frase duplicada; `HabitualLibrary` muestra `Sin duración flexible indicada` si hay actividades sin duración.

## Orden recomendado

Vitto: primero comprueba semántica, persistencia y casos de borde. Rafa: repite la experiencia como usuario, con una cuenta independiente, sin que Vitto le indique dónde pulsar. Alternar iPhone Safari físico y Android Chrome físico si están disponibles mediante acceso privado autorizado; escritorio al menos un recorrido. Para cada caso registrar `PASS` / `FAIL` / `BLOCKED` / `NOT_RUN`, captura si falla y build/dispositivo.

| ID | Recorrido | Resultado esperado |
|---|---|---|
| **H01** | Fundación: noche `23–07` 7 días, añadir Siesta `17–18`, cancelar, añadir otra vez; trabajo `10–19` L–V, gimnasio sin duración. Abrir Comprensión y editar Siesta. Resolver trabajo `10–17`, confirmar explícitamente. | `56 h → 63 h`, delta `+7 h`, cancelar `56 h` exactas; estado borrador/propuesta coherente (`Cambios por aplicar` / `Propuesta de rutina`). Coincidencia Siesta/Trabajo de `5 h`, noche sin falso conflicto, gimnasio sin `0 h`. Tras resolver: `98 h` fijas y `70 h` sin bloques fijos. |
| **H02** | Semana móvil: agenda lunes, cambiar día y semana, volver `Hoy`; habitual, último CTA a scroll máximo, catálogo, cancelar/añadir existente y revisar modo deseo si procede. | Agenda muestra `Descanso nocturno` y `Siesta`; preview distinguida de semana concreta; no escribe al leer pasado o futuro. No duplica existentes; cancelar sin alta. `+ Añadir actividad` visible sobre el dock al final del scroll. |
| **H03** | Deporte: `3×1 h`, editar días/sesiones/duración, abrir picker `0–24 h`, escoger último valor permitido y volver a `1 h`, guardar un cambio, recargar. | Sheet abre en el tope (`Nombre` visible), header y footer sin corte, cálculo derivado `3 × 1 h · 3 h` visible, `Escape` cierra solo el picker sin cerrar la hoja; cancelar no guarda; alcance habitual no altera pasado. |
| **H04** | Semana escritorio y móvil: cuadrícula 24 h, agenda, mover/cancelar una ocurrencia a fecha permitida, caso overnight. | Rango completo 24 h accesible, fecha inicio/fin y tramos (`Descanso nocturno`, `Siesta`) coherentes; consulta no materializa sola; cambio puntual no altera plantilla ni hechos; conflicto/CAS no pisan cambios. |
| **H05** | Diseñar: abrir y salir sin crear borrador accidental, diseñar 2 acciones (`4×15 min` y `1×20 min`), guardar/retomar, revisar y activar. Abrir Inicio, Planes y Semana. | `80 min` declarados por semana, sin duplicar estrategia en revisión. Inicio muestra `5 sesiones previstas esta semana · 2 acciones` y ambas acciones clicables. Nada se marca hecho ni resultado logrado al activar. Registrar una acción y recargar sin duplicar. |
| **H06** | Revisión semanal: semana sin datos y luego con registros. Guardar reflexión y elegir adaptar próxima semana. Proponer mover trabajo lun 14 `10–17` a mar 15 `19–02` con descanso nocturno `23–07`. | Estado vacío honesto. La propuesta muestra `Mar 15 → Mié 16 · 19:00 → 02:00 (7 h)` y la coincidencia de `3 h` con `Descanso nocturno`. **Aplicar sigue habilitado:** es una excepción de esa ocurrencia, no una prohibición. Si se aplica, solo se mueve Trabajo (`19:00–02:00`, cruza al miércoles); el descanso y la rutina habitual no cambian. `Guardar decisión sin aplicar` y `Guardar revisión` no abren la semana ni mueven nada. Una propuesta sin coincidencia (sáb 19 `09:00`) se aplica igual y termina `09:00–16:00`. |
| **H07** | Propósito: entrar en una perspectiva, editar/reflexionar/decidir y guardar; salir y recargar. Cuenta: preferencias internas, guardar y revertir, quiet hours `22–08`. | Datos persistidos, sin frase repetida en `/proposito/hoja`. Push/correo externos apagados (`sandboxMode`); sin notificaciones reales; preferencias se conservan en frío. |
| **H08** | Navegación y móvil físico: `Inicio`/`Semana`/`Planes`/`Más`; volver/adelante, scroll largo, abrir/cerrar modal, teclado virtual, rotación, fondo/retorno y logout/cambio de cuenta sintética. | Dock `inert` detrás de modal, no tapa última acción ni teclado, sección activa correcta (`Planes` en `/disenar`). Sin scroll lateral ni fuga de caché entre cuentas. `prefers-reduced-motion` respetado. |

## Registro individual

| ID | Resultado | Dispositivo/build | Observado / evidencia / severidad |
|---|---|---|---|
| H01 | | | |
| H02 | | | |
| H03 | | | |
| H04 | | | |
| H05 | | | |
| H06 | | | |
| H07 | | | |
| H08 | | | |

## Decisión de aceptación (completar tras pruebas humanas)

Evaluador y build: __________
- [ ] Recorridos críticos completados / no hay P0 ni P1 bloqueantes conocidos.
- [ ] iPhone Safari físico verificado (teclado, safe-area, gestos, historial/bfcache).
- [ ] Android Chrome físico verificado (teclado, safe-area, gestos, historial/bfcache).
- [ ] Escritorio verificado.
- [ ] P2 aceptados expresamente o planificados: __________
- [ ] Vitto aprueba experiencia de este build: __________
- [ ] Rafa aprueba experiencia de este build: __________

Aceptación humana del build: pendiente / aprobada / rechazada: __________
*(Una aprobación de experiencia no autoriza staging, migración real, pagos, envío de notificaciones ni release.)*

## Paso posterior: pre-staging y migración de ensayo

1. Obtener autorización explícita para copia histórica sanitizada de staging conforme a `RUNBOOK_MIGRACIONES_V11_4.md`.
2. Restaurar en entorno de ensayo independiente autorizado y validar `MIG_REAL` (54 migraciones en DB sintético no equivalen a `MIG_REAL`).
3. Solicitar decisión explícita para integrar staging en una fase separada. Mantener `COMMERCIAL_ENABLEMENT = DISABLED` y `PRODUCTION_RELEASE = NOT AUTHORIZED`.
