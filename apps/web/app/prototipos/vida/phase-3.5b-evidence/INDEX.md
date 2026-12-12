# Fase 3.5B: continuidad, descanso y móvil

Worktree `/Users/vittoriogambi/maximuskratos-life-progression`. Rama `life/foundation-progression`. Base `e2c3e36`. Árbol original no tocado.

Producción local: [http://127.0.0.1:3073](http://127.0.0.1:3073) (`next start`, `.next-life-prog-gate`).
Desarrollo: [http://127.0.0.1:3072](http://127.0.0.1:3072).
API: [http://127.0.0.1:4072](http://127.0.0.1:4072). Base `mk_life_phase3`.

Esta fase implementa el corte. No es una auditoría nueva. No hay aceptación humana declarada.

## Recorrido para probar

1. Abre [http://127.0.0.1:3073/register](http://127.0.0.1:3073/register) con un correo `*.@fixtures.mk.invalid`.
2. Si aparece la bienvenida cinematográfica, omite. Debes llegar a Fundación.
3. Agrega descanso, Trabajo y Entrenamiento. Configura. Confirma.
4. Semana debe mostrar la rutina, con un solo Dormir, sin «Falta completar algunas actividades».
5. Inicio no debe reabrir la bienvenida. Repaso explícito: `/bienvenida?repaso=1`.
6. Cierra sesión, entra de nuevo, abre Inicio y Semana. Los datos siguen ahí.

Grabación: [rec-recorrido-principal.webm](rec-recorrido-principal.webm)

## Antes y después

| Superficie | Antes (3.5A) | Después | Evidencia |
| --- | --- | --- | --- |
| Descanso 390 | «Incluir Dormir» en varias líneas | Hero Descanso, «Agregar descanso», sin chip Dormir duplicado | [rest-390-first](rest-390-first.png), [02-rest-on-390](02-rest-on-390.png) |
| Inventario | CTA al final del scroll | Dock persistente visible en el primer viewport | [01-inventory-390-first](01-inventory-390-first.png) |
| Dock con scroll | El CTA se perdía | El dock permanece | [03-inventory-dock-scroll-390](03-inventory-dock-scroll-390.png), [03-setup-dock-scrolled-390](03-setup-dock-scrolled-390.png) |
| Semana confirmada | Falso incompleto, descanso como `life` | Rutina reconocida, un descanso | [05-semana-confirmada-390](05-semana-confirmada-390.png) |
| Inicio | Bienvenida cinematográfica | Inicio operativo, sin Omitir | [06-inicio-sin-bienvenida-390](06-inicio-sin-bienvenida-390.png) |
| Rutina variable | Riesgo de falso incompleto | «Tu rutina variable» | [07-rutina-variable-390](07-rutina-variable-390.png) |
| Veinte actividades | Fuera de este corte | Configurable y confirmable | [08-twenty-setup-390](08-twenty-setup-390.png) |
| 320 | Texto partido | Hero vertical, CTA visible | [rest-320-first](rest-320-first.png) |

Otros viewports: [360](rest-360-first.png), [430](rest-430-first.png), [768](rest-768-first.png), [1280](rest-1280-first.png), [1440](rest-1440-first.png). Docks: `inventory-dock-*.png`.

## Esfuerzo, siete actividades

Misma receta de 3.5A. Automatizado, no tiempo humano observado.

| | 3.5A | 3.5B |
| --- | --- | --- |
| Taps | 47 | 46 |
| Hojas | 7 | 7 |
| Inputs | 7 | 7 |
| ms automatizados | 20022 | 7562 |

Detalle: [effort-persona-a.json](effort-persona-a.json). La reducción de hojas no forma parte de este corte.

## Causas técnicas

1. `WeekBoard.tsx` usaba `clocked` sin declararlo. Build de producción fallaba. Ahora `occupiedMinutes > 0`.
2. `toInventoryActivity` marcaba el descanso como `role: 'life'`. Semana creía que faltaba configurar. Identidad canónica: `catalogKey === 'sleep'` o `typeKey === 'sleep'` salvo `recover`.
3. Tras confirmar, `user.welcome` seguía `unseen` si la persona nunca omitió la intro (el slice manda a Fundación). Login y AppShell reabrían `/bienvenida`. La confirmación ahora omite la intro cinematográfica (`skipped`, no `completed`) usando `welcome_state`.
4. `lifeSliceEnabled()` en el cliente es falso. AppShell consulta `/life/foundation/access` con el token, no con ese flag.

## Limitaciones que quedan

- Inicio sigue siendo Journey. Tras confirmar puede mostrar «Organizar mi semana» como primer paso. No hay datos Life en Inicio. Eso es 3.5C o más adelante.
- Configurar siete actividades sigue pidiendo siete hojas.
- `next start` avisa `output: standalone` y igual sirve.
- Compile cerrado (`MK_LIFE_CLOSED_WEB`) no se ejecutó: no hay origen sin flags en este entorno.
- Fase 2A y 2B Lab (`/prototipos/vida`) son 404 sin `MK_LIFE_LAB`. El producto usa `/fundacion`.
- «Cargando tu semana» indefinido en `next dev` no se reprodujo en `next start` 3073. Semana ahora distingue error y permite reintentar.
- Capturas en emulación Playwright, no dispositivo físico.

## Pruebas

Ejecutadas contra 3073 + 4072, workers 1.

Pasaron: unit (present, welcome, access, progression, foundation domain + db), continuidad rutas 1 a 3 y 5 a 10, visual 320 a 1440, retry de Semana, UX (12, una reejecutada), recovery JSON antiguo, twenty, 2C A a D, 3 A a H más permisos, prod-semana, grabación.

No ejecutadas: 2A Lab, compile cerrado, 2B Lab (`/prototipos/vida`).

Suite UX «confirm with an expired session» falló una vez por `waitSaved` y pasó al repetirla.
