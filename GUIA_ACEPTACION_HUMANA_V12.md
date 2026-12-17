# Maximus Kratos — Guía de aceptación humana V12

**Estado inicial: RECHECK_REQUIRED.** Hoja de evaluación humana independiente, no acta de aprobación.

## Identidad del build a verificar antes de empezar

- **Build V12 verificado**: commit **`bcce3f8`**, `buildId` **`obQYH9oO1TCVZ6a1fPXAx`**, rama `life/foundation-progression`, worktree `/Users/vittoriogambi/maximuskratos-life-progression`.
- **Web aislada**: `http://127.0.0.1:3072` · **API aislada**: `http://127.0.0.1:4072`.
- **Comprobación previa**: `GET /api/build-info` y `GET /api/v1/health/build` -> `commit: "bcce3f8"`, `lifeProfile: "isolated"`, `lifeEnabled: true`, `clockMode: "deterministic"`, `civilToday: "2026-12-07"`, Postgres aislado `127.0.0.1:5433/mk_life_phase3` (54 migraciones, 0 migraciones nuevas).
- Usar cuentas sintéticas limpias; no usar staging ni producción.

## Recorrido integral de aceptación (sin guía de botones)

| ID | Recorrido | Qué comprobar |
|---|---|---|
| **V12-01** | **Bienvenida y Descanso** (cuenta nueva, móvil 390/412 px) | Lectura vertical natural, ejemplo rotulado como ilustrativo, sin bullets repetitivos, sin «fecha civil» ni «Propuesta inicial», ayuda contextual con ejemplo `Lunes 23:00 a martes 07:00 (8 h)`. |
| **V12-02** | **Deseos, Indicadores, Trabajo y Comidas** | Elegir Trabajo, Comidas y Hogar; añadir 1 deseo y activar 1 indicador. Trabajo sugiere `09:00–17:00 L–V` editable. Con Comidas `13:00–14:00 L–V`, probar «Hago una pausa para comer» (preview 7 h + 1 h = 40 h) o «Como mientras trabajo» (autorizar coincidencia). |
| **V12-03** | **Comprensión 168 h y confirmación** | H1 «Así se distribuye tu semana», sin «Marco descriptivo» ni insight del tercio; desglose bajo «Ver distribución detallada»; sin alerta falsa por Trabajo+Comidas autorizados. Confirmar rutina. |
| **V12-04** | **Primera entrada a Semana (P0)** | Desde Inicio pulsar «Consultar semana» (`/semana?vista=reloj&dia=...`). Debe cargar el calendario real a la primera (nunca vacío). Alternar `Calendario` / `Rutina habitual` y `Día` (24 h vertical) / `Agenda` (`En curso`) / `Semana` (mapa 7 días) sin saltos horizontales ni overflow en 320–412 px. |
| **V12-05** | **Compatibilidad y movimiento móvil/escritorio** | En `Rutina habitual` no debe aparecer alerta de conflicto para Trabajo+Comidas autorizados. Preparar la semana, mover una sesión por long-press en `Día` y/o por `SessionEditor`, cancelar y confirmar sin alterar la rutina habitual. |
| **V12-06** | **DesignStudio e integración con Semana** | Diseñar plan de Mentalidad («Responder con más calma»). Paso 3 sin duplicados y sin subpaso vacío en `MEN-E1`; footer «Continuar» siempre visible. Editar desde Paso 5 y volver a revisión. Usar «Hazle espacio en tu semana» para ubicar 1 sesión y dejar el resto flexible. Activar. |
| **V12-07** | **Seguimiento `/semana?planId=...` y Revisión** | Abrir el plan en Semana: mismo calendario con chip de plan y rutina debajo. Registrar 1 sesión como hecha hoy, recargar y abrir Revisión: debe decir `Registraste 1 de 4 sesiones previstas...` (nunca «Hiciste lo previsto»), pregunta única y resultado «Aún sin comprobar · 28 dic». Probar guardar decisión sin aplicar (semana siguiente permanece `FORECAST`). |
| **V12-08** | **Perfil Maestro, Mi recorrido y cambio de cuenta** | `/perfil` muestra «Sin explorar, 1 plan activo» y enlace «Ver rutina habitual →». `/memoria` separa historia y estado vigente sin duplicar rutina. Cerrar sesión, entrar con otra cuenta sintética y confirmar cero fuga de caché. |

## Cierre humano (completar por Vitto y Rafa)

- Evaluador / dispositivo físico / OS / navegador: ______________________________
- [ ] iPhone Safari físico verificado (teclado, safe-area, long-press, bfcache).
- [ ] Android Chrome físico verificado.
- [ ] Escritorio verificado.
- Decisión: `PENDIENTE` / `APROBADA` / `RECHAZADA`: __________
