# Fundación: progresión y arquitectura de información

Worktree `/Users/vittoriogambi/maximuskratos-life-progression`. Rama `life/foundation-progression`. Base `d4f8b91` (Foundation UX). Padre `2fa6455` (Fase 3).

No hay merge con `main`. No hay despliegue. El árbol original `/Users/vittoriogambi/maximuskratos` no se modificó. El commit `d4f8b91` permanece recuperable en `life/foundation-ux`.

Base `mk_life_phase3` en `127.0.0.1:5433`. Reloj `MK_CLOCK_DAY=2026-12-07`. No se destruyeron `mk_life_phase1`, `mk_life_phase2c` ni la evidencia de Fase 3.

## A. Rama, worktree, commits

| Campo | Valor |
| --- | --- |
| Rama | `life/foundation-progression` |
| Worktree | `/Users/vittoriogambi/maximuskratos-life-progression` |
| Commit base | `d4f8b91` Foundation UX |
| Commit final | HEAD de esta rama |
| Árbol original | `/Users/vittoriogambi/maximuskratos`, no tocado |
| API | `http://127.0.0.1:4072` |
| Web | `http://127.0.0.1:3072` (`next dev`, `NEXT_DIST_DIR=.next-life-prog`, `MK_LIFE_SLICE=1`, sin Lab) |
| JWT | `life-ux-*-secret-min-32-chars-xx` |

## B. Investigación UX y YouTube

Video recuperado: [the neuroscience behind apps that feel 10x better than others](https://youtu.be/3FVsOGv_HfA) (Wyatt Feaster, 7:14). Transcripción real, no inventada.

| Principio del video | Traducción a MK |
| --- | --- |
| Percepción cruzada: el detalle pequeño señala calidad | Footer de avance con el requisito concreto. Guardado solo cuando el servidor confirma. Horas como 7 h 30 min |
| Habituación: lo repetido deja de verse | Una sola experiencia de descanso. Deseos e indicadores fuera del objetivo principal |
| Procesamiento predictivo: el patrón esperado calma | El botón principal no avanza si el paso no tiene sentido. Pregunta inicial del editor según la actividad |
| Tiempo ocupado vs vacío | Estados EMPTY e INCOMPLETE con acción, no un gráfico de 0 h |
| Ley de Hick | El editor no muestra a la vez todos los tipos de programación. Confirmación como revisión, no como otra configuración |

NN/g (divulgación progresiva, empty states), Apple HIG onboarding, GOV.UK (estructura de formularios, check answers, error summary), USWDS (progreso de formularios complejos) y WCAG 2.2 informaron las mismas decisiones: gates derivados del borrador, resumen de error junto al CTA, empty states con vía de salida, revisión final tipo check-answers.

## C. Seis capturas: problema y causa

Recorrido humano: cuatro indicadores, cero actividades, pasos 2 a 5 con 0 de 0, rutina variable de 0 h, análisis de 0 h, bloqueo solo al confirmar.

Causa comprobada en `d4f8b91`: `dockAction` devolvía `nextStep: 2|3|4|5` sin gates. `stepWorkDone(1)` no contaba indicadores, pero el CTA avanzaba igual. `WeekBoard` trataba cualquier rutina sin reloj como variable. `InsightScreen` afirmaba que las estimaciones describían una parte importante de la semana con total 0. El servidor ya rechazaba el confirm.

No era un empty state. Era progresión desacoplada del contenido.

## D. Contrato de los cinco pasos

Derivado del borrador, no de cinco booleanos. Persistido `step` se recorta con `clampStep`.

| Paso | Propósito | Completo cuando |
| --- | --- | --- |
| 1 Tu rutina | Reconocer la vida actual | Descanso `role === 'rest'` y al menos dos habituales temporales |
| 2 Tus actividades | Dar duración u horario | Descanso configurado y todas las habituales temporales configuradas o resueltas (configurar, retirar o deseo explícito) |
| 3 Tu semana | Ver y ajustar la distribución | Paso 2 listo y 0 minutos de conflicto exclusivo |
| 4 Tu tiempo | Comprender horario vs flexible | Paso 3 listo. Sobrecarga se comunica, no se esconde |
| 5 Confirmación | Revisar y confirmar | `confirmationBlockers` vacío y sobrecarga aceptada si aplica. Autoridad: servidor |

Estados de punto: `complete`, `current`, `pending`, `needs_review`.

## E. Matriz de avance

| Transición | Camino principal | Si falta |
| --- | --- | --- |
| 1 → 2 | Descanso + 2 temporales. Indicadores y deseos no cuentan | CTA bloqueado. Texto: qué falta |
| 2 → 3 | Descanso con duración. Resto configurado o resuelto | CTA configura la siguiente o explica |
| 3 → 4 | Sin conflictos exclusivos. Variable válida puede seguir | Resolver conflicto |
| 4 → 5 | Datos suficientes. Sobrecarga visible | Vista parcial etiquetada |
| 5 → producto | POST confirm transaccional | No hay acceso al producto |

Atrás siempre permitido. Guardar borrador incompleto y salir, sí.

## F. EMPTY, INCOMPLETE, VARIABLE

`routineKind()` deriva EMPTY (cero temporales), INCOMPLETE (selecciones sin resolver), VARIABLE (duraciones sin reloj), FIXED, MIXED.

EMPTY no se titula «Tu rutina variable». No hay gráfico de 0 h como experiencia principal.

Prueba: `foundation-progression.test.ts`. Evidencia: `docs/historial/evidencias/foundation/phase-ux-evidence/15-pending-separated.png`, `18-analysis-partial.png`.

## G. Inventario, configuración, editor

Inventario: título «¿Cómo es una semana normal para ti?». Descanso único (héroe sincronizado con Dormir). Indicadores opcionales. Deseos en selector subordinado. CTA «Configurar mis actividades» solo si el gate 1 se cumple.

Configuración: lista compacta por configurar / configuradas. Descanso primero. Recuperación si 0 temporales. Indicadores en sección aparte, una sola vez.

Editor: pregunta inicial por tipo. No inventa horario al elegir modo. Al elegir días, propone 09:00 a 18:00 editable. Guardar actividad. Compromiso y seguimiento conservados. Ámbito en opciones adicionales.

## H. Recuperación de borradores

Si el JSON trae paso 5 y cero temporales: `clampStep` lleva a 1, banner de recuperación, indicadores y deseos intactos. Sin migración destructiva.

Prueba unitaria: métricas en paso 5 → `clampStep` 1 y `recoveryCopy`.

## I. Revisión y confirmación

Resumen derivado. Checklist compacto. Grupos en «¿Quieres comprobar si olvidaste algo?». «Revisado, sin añadir» no aplica al descanso. CTA «Confirmar mi semana». Éxito: «Tu punto de partida está listo».

## J. Escenarios

| Caso | Resultado |
| --- | --- |
| A Solo indicadores | `life-foundation-ux` metrics alone. CTA bloqueado. Sin rutina variable de 0 h. **passed** |
| B Descanso solo | unit `asks for two other habituals`. **passed** |
| C Deseos e indicadores | unit `does not count wishes or metrics`. **passed** |
| D Configuración incompleta | evidence incomplete. No aparece «Ver mi semana». **passed** |
| E Variable completa | `a fully variable routine can confirm`. **passed** |
| F A–H | evidence guided + phase2c/3 adaptados. Confirmación con contratos existentes. **passed** en 3072 |
| G Borrador inválido | unit clamp + recovery copy. **passed**. E2E de siembra API no se añadió en este corte |
| H Retroceso | `dirty()` ya invalida overload; dots `needs_review` si hay datos y el paso deja de estar completo |
| I Veinte | `life-foundation-twenty` **passed** (20.4 s) |
| J Sobrecarga | checkbox e invalidación al editar, sin cambio de criterio matemático |
| K Auth y guardado | 12 tests UX **passed**, incluidos 401, 409, dos pestañas, cola |
| L Bypass | servidor `confirmationBlockers` intacto. Cliente no es autoridad |

## K. Pruebas exactas

| Suite | Resultado |
| --- | --- |
| `apps/web` foundation-progression + foundation-ux + client + access | **21 passed** |
| `apps/api` life-foundation-domain | **4 passed** |
| `e2e/life-foundation-ux.spec.ts` :3072 | **12 passed** |
| `e2e/life-foundation-twenty.spec.ts` | **1 passed** |
| `e2e/life-foundation-evidence.spec.ts` | **4 passed** (tras ajustar coinciden, register y `/semana`) |
| Fase 2A/2B/2C/3 | selectores de copy actualizados. No reejecutados en este corte sobre 3072 |
| Lab | no abierto. No se usó para poner tests en verde |
| Compilado cerrado | no repetido aquí. El corte anterior en `d4f8b91` sigue siendo la referencia de compile gate |

No se eliminaron aserciones funcionales. Se actualizaron porque el camino principal ya no recorre 2–5 con datos insuficientes.

## L. Build e aislamiento

Servidores de esta rama: API 4072, web 3072, `NEXT_DIST_DIR=.next-life-prog`. Base `mk_life_phase3` comprobada por `scripts/life-phase3-assert-db.sh`. 3070/4070 del candidato `d4f8b91` no se apagaron.

Build `next build` de este corte: no ejecutado en el cierre para no mezclar artefactos. Typecheck de los tests y recorrido e2e sí.

## M. Grabaciones

`docs/historial/evidencias/foundation/phase-ux-evidence/00-recorrido.webm`: inventario, editor, conflicto, análisis, confirmación. Interacción real, no estado precargado.

## N. Capturas de viewport

`02-welcome.png`, `03-inventory-empty.png`, `15-pending-separated.png`, `18-analysis-partial.png`, `19-analysis-complete.png`, `21-review-valid.png`, `22-success.png`, `14-twenty-320/430/1280.png`. Viewport 390 salvo las de densidad.

## O. URL y comandos

```
DATABASE_URL=postgresql://mk:mk_local_dev@127.0.0.1:5433/mk_life_phase3
MK_LIFE_SLICE=1 MK_LIFE_DATABASE=mk_life_phase3
API 4072, web 3072, NEXT_PUBLIC_API_URL=http://127.0.0.1:4072

MK_LIFE_WEB=http://127.0.0.1:3072 MK_LIFE_API=http://127.0.0.1:4072 \
  npx playwright test e2e/life-foundation-ux.spec.ts
```

## P. Limitaciones

- Caso G no tiene e2e de siembra de JSON antiguo. La función pura y la hidratación sí recortan el paso.
- `/semana` en `next dev` puede mostrar error de cliente (HMR), igual que en el cierre de `d4f8b91`. La confirmación de fundación ya había terminado.
- Fase 2C A sigue esperando el tab «Semana habitual» vs «Rutina habitual» de Fase 3 si se reejecuta sin ajustar ese nombre.
- No hay investigación con usuarios reales. Esta es evaluación simulada.
- LifeExecution, Hoy, métricas de registro y PlanActivityLink no se implementaron.

## Q. Decisiones

1. Reutilizar `confirmationBlockers` y `configured`. No hay una segunda definición de fundación válida.
2. El CTA del paso 2, si faltan datos, configura la siguiente actividad. No avanza a la semana.
3. El descanso no se autoabre en una hoja. Aparece como primera fila.
4. Empty clock al elegir horario. Propuesta 09:00–18:00 solo al elegir días.
5. Confirmación plegable para omisiones. El estado válido no es una lista de advertencias amarillas.
