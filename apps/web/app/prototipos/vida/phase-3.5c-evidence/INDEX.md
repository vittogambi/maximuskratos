# Evidencia 3.5C

Entorno: worktree `maximuskratos-life-progression`, rama `life/foundation-progression`.
API `127.0.0.1:4072`, web `127.0.0.1:3072`, cuentas `@fixtures.mk.invalid`.
Sin push, merge ni deploy.

## C1 | Integridad del borrador y confirmación

HEAD al cerrar el corte: se registra en el commit local de integridad.

### Resultado para la persona

32 no se guarda ni se convierte en 160 h. El campo conserva lo escrito, muestra el error junto a sesiones y bloquea Guardar. Corregir a 3 permite confirmar. Un rechazo posterior no confirma la revisión anterior.

### Pruebas

| Prueba | Resultado |
| --- | --- |
| `apps/web` schedule-contract, foundation-draft-saver, frequency-32-regression, life-foundation-client | verde |
| `apps/api` v4-contract, frequency-32-characterization | verde (el servidor sigue rechazando 32 en evaluate) |
| `e2e/life-foundation-35c-frequency.spec.ts` Chromium contra 3072/4072 | 2 passed |

### Evidencia

- `c1/01-sleep-explicit-clock-390.png`
- `c1/02-recover-32-blocked-390.png`
- `c1/03-week-after-correction-390.png`
- `c1/frequency-32-regression-traffic.json`

Caso original: Dormir 09:00-18:00 los 7 días, Recuperación 3×300 min, Cuidado personal 30 min diarios. Tiempo 81 h 30 min. Agua opcional no aporta horas. Confirmación GET `confirmed: true`.

### 24 diferencias del inventario

| # | Diferencia | Resultado C1 | Prueba o conservación |
| --- | --- | --- | --- |
| 1 | COUNT 1-21 solo servidor | Cliente valida 1-21, conserva 32 en edición, no PUT | schedule-contract, e2e 32, API characterization |
| 2 | Completitud `times>0` vs COUNT≥1 | `inspectSchedule` exige 1-21 y duración | schedule-contract |
| 3 | `times: 0` persistible | Sigue incompleto, no inválido, se recupera como pendiente | schedule-contract times 0 |
| 4 | DurationParts 8 h / 16 h vs 1440 | Selects hasta 24 h (1440 min) | ClockField HOUR_OPTIONS 0-24 |
| 5 | WEEKLY_HOURS decimal | `parseHoursInput`: 1.5 → 90 min; 1.01 inválido | schedule-contract |
| 6 | `finish()` configuraba antes del PUT | Buffer local; configured al aplicar válido; PUT tras validar | ActivitySheet + saver |
| 7 | `clampStep` vs paso persistido | Futuros siguen pending; no se avanza con inválido | frequency-32-regression stepTone |
| 8 | Textos de blockers distintos | Conservado: mismos códigos, copy de UI | justificación: contrato de códigos |
| 9 | Confirm usaba revisión persistida | `canConfirm` exige huella guardada = mostrada | saver + e2e rechazo posterior |
| 10 | `persist()` no rechazaba 400 | Flush discriminado; 400 no reencola; HTTP fallido no es éxito | foundation-draft-saver |
| 11 | 09:00-18:00 al elegir días | Eliminado el relleno; día sin hora se conserva incompleto | frequency-32-regression source assert |
| 12 | WeekPlan `max=21` vs Fundación | Fundación ahora 1-21. WeekPlan no se fusiona | conservación de frontera |
| 13 | `parseV4Schedule` cast | API `inspectV4Schedule` antes del bridge | v4-contract |
| 14 | `dirty()` resetea overload | Conservado: hash de planificación del servidor manda | justificación C4 |
| 15 | `unassignedMinutes` como libre | No se llama libre en C1; C4 etiqueta remanente | conservación de cálculo, copy C4 |
| 16 | `stepTone` completo futuro | Futuro siempre pending | frequency-32-regression |
| 17 | Recuperación `typeKey sleep` / `role life` | Conservado el typeKey histórico | justificación de catálogo |
| 18 | WINDOW no en selector | `modeOf` reconoce window; no se convierte a hours | schedule-contract window |
| 19 | Compromiso no mueve calendario | Conservado | justificación de modelo |
| 20 | Territorio null | Conservado | fuera de Fundación |
| 21 | compatibleWith OR vs AND | Cliente ahora AND bilateral | frequency-32-regression |
| 22 | `modeOf(window)` → hours | Corregido a window | ActivitySheet modeOf |
| 23 | `isTimed` laxo vs parseClock | inspectClock exige HH:MM | schedule-contract |
| 24 | Deseo COUNT dummy 1×60 | Conservado en servidor; UI no lo muestra como hora real | justificación de persistencia histórica |

## C2 | Primera respuesta útil

HEAD: se registra en el commit local de C2.

Una cuenta nueva entra en «¿Qué haces en una semana normal?» sin mini semana falsa. El sueño es una fila pendiente. Hay accesos rápidos reales. Las propuestas del catálogo se aceptan en un toque en el paso 2.

Evidencia: `c2/01-step1-first-viewport-390.png`, `c2/02-sleep-inline-390.png`, `c2/03-setup-proposal-390.png`.

## C3 | Semana manipulable en celular

HEAD: se registra en el commit local de C3.

La agenda del día abre un día con contenido. El sueño nocturno aparece en dos días sin duplicar la duración. Se puede asignar una sesión, poner hora y deshacer. Tres sesiones de una hora siguen sumando 3 h al fijar una. El GET conserva anclas de COUNT.

Evidencia: `c3/01-agenda-390.png`, `c3/02-session-assigned-390.png`, `c3/03-undo-390.png`.

Pruebas: `life-schedule-map`, `frequency-32-regression` (firstBusyDay, assignSessionDay), `e2e/life-foundation-35c-c3-week.spec.ts` 1 passed contra 3072.

## C4 | Tiempo, revisión e Inicio

HEAD: se registra en el commit local de C4.

La carga de la plantilla es unión con horario más estimación sin hora, sobre 10080 min. El remanente se llama «Tiempo sin describir según tu estimación». Un solape compatible cuenta una vez. Paso 4: «Así se reparte tu tiempo». Paso 5: «Revisa tu rutina». Inicio con Life confirmado ofrece «Ver mi semana» hacia `/semana`.

Evidencia: `c4/01-insight-390.png`, `c4/02-review-390.png`.

Pruebas: `analyze-week-load`, `welcome-home` (lifeHomeWeekAction), `e2e/life-foundation-35c-c4-time.spec.ts` y C1 frequency 2 passed.

### Limitaciones C1

- El proceso API en 4072 puede ser anterior a `v4-contract` si no se reinició; el cliente ya bloquea 32.
- El e2e de rechazo usa interceptación de PUT `times===2` (400 controlado). No reencola ni confirma.
- No se reprodujeron 409 ni dos pestañas en este corte; el saver detiene 409 y no carga remoto solo.
