# GUION DE ACEPTACIÓN HUMANA — Maximus Kratos V11.2 (RC Local)

**Evaluadores:** Vitto y Rafa
**Duración orientativa:** 25 a 40 minutos por persona
**Entorno local:** Web `http://127.0.0.1:3072` · API `http://127.0.0.1:4072` · DB aislada `mk_life_phase3`
**Reloj de entorno aislado:** `2026-12-07` (lunes 7 de diciembre de 2026).

> **Reglas de la sesión:**
> - Usar **cuentas sintéticas nuevas** (por ejemplo `vitto-rc-1@mk.test`, `rafa-rc-1@mk.test`). No ingresar datos personales íntimos ni intentar pagos reales.
> - Para probar en **iPhone (Safari) o Android (Chrome)**, conectar mediante túnel/red local autorizada hacia el Mac del operador (`127.0.0.1` en el teléfono apunta al propio teléfono, no al Mac).
> - Clasificar cada caso como `PASS`, `FAIL`, `NOT RUN` o `BLOCKED`. No aprobar el candidato si existe algún defecto **P0** abierto.

---

## Encabezado de corrida

- Fecha: `____ / ____ / 2026`
- Evaluador: `[ ] Vitto   [ ] Rafa`
- Dispositivo y navegador: `______________________________`
- Cuenta sintética principal / secundaria: `____________________ / ____________________`
- HEAD verificado: `________________`

---

## Recorrido paso a paso (H01–H14)

| Caso | Ruta / URL | Acción a realizar | Resultado esperado | Observado | Decisión |
|---|---|---|---|---|---|
| **H01 — Fundación sin 168 h** | `/register` → `/fundacion` | Crear cuenta nueva. En paso 1 (*Tu descanso*) revisar mensaje final, elegir *Mi descanso es irregular*, elegir 2 actividades (p. ej. Trabajo y Gimnasio) marcando *Sin horario ni duración por ahora*, revisar resumen y entrar a Inicio. | Aparece *«Puedes añadir o ajustar tus horarios cuando quieras.»* sin mencionar 168 h. `Guardado` refleja persistencia real. Cierre muestra actividades reconocidas y *Sin duración indicada* (nunca `0 h`). | | |
| **H02 — Registro pasado y reflexión de hoy** | `/panel` | Seleccionar ayer (`domingo 6 dic`), leer el aviso de pasado sin planificación, registrar una actividad espontánea (p. ej. caminata 30 min). Volver a `Hoy` (`lunes 7 dic`), guardar una reflexión y recargar la página (`F5`). | La fecha civil y los marcadores se conservan tras recargar. Consultar una semana pasada no crea una semana planificada ni proyecta la rutina actual hacia atrás. | | |
| **H03 — Bloqueo de ejecución futura** | `/panel`, `/semana`, `/planes/[id]` | Seleccionar mañana (`martes 8 dic`) en Inicio, Semana y el detalle de un plan activo. Intentar registrar ejecución o reflexión en fecha futura. | Solo se permite organización/planificación. Los controles de registrar ejecución o reflexión futura están deshabilitados o explican que podrás registrar cuando llegue ese día. | | |
| **H04 — Calendario mensual y leyenda** | `/panel`, `/semana` | Abrir *Mes*, cambiar a otra fecha, abrir *Más* / *Más marcadores* en la leyenda y volver a `Hoy`. | Día seleccionado y `Hoy` se distinguen visualmente. Leyenda clara y accesible sin depender solo del color. En `320–390 px` el mes se muestra compacto (`DIC 2026`) sin partirse en dos líneas. | | |
| **H05 — Calendario escritorio y movimiento seguro** | `/semana` (1280/1440 px) | Abrir vista *Semana · Cuadrícula*. Probar abrir/cerrar *Panel*. Arrastrar una sesión y presionar `Escape` (o Cancelar). Repetir el arrastre y confirmar en el modal *Antes → Propuesta*. Probar también abrir el editor haciendo clic (sin arrastrar). | Una sola cabecera sticky con fechas y marcadores, scroll 24 h fluido. Cancelar no guarda nada. Confirmar solo mueve esa fecha concreta; plantilla habitual e historial no cambian. | | |
| **H06 — Conflicto de concurrencia al deshacer** | `/semana` (2 pestañas A y B) | Con la misma cuenta abierta en pestaña A y pestaña B: en A mover una sesión (aparece *Deshacer*). Antes de pulsar *Deshacer*, en B mover esa misma sesión a otro horario distinto. Luego pulsar *Deshacer* en A. | Aparece el diálogo *«Cambio posterior detectado · No pudimos deshacer este movimiento.»* mostrando el horario vigente de B. El cambio más reciente de B **nunca** se sobrescribe. | | |
| **H07 — Táctil real en teléfono (iOS/Android)** | `/semana` (móvil físico) | Hacer scroll vertical normal en la lista/cuadrícula; probar toque simple para abrir el editor accesible; probar pulsación sostenida para mover una sesión. | El scroll normal no dispara arrastres falsos. El editor alternativo funciona limpio con pulgar sin depender de arrastrar. | | |
| **H08 — Ciclo completo de un plan** | `/proposito` → `/disenar` → `/planes/[id]` | Guardar una dirección, diseñar un borrador, salir y retomarlo, activarlo explícitamente. Luego editar la dirección para comprobar procedencia inmutable. Desde *Opciones del plan*: **Pausar**, verificar Inicio/Semana, **Retomar**, y finalmente **Cerrar el plan** con nota de aprendizaje. | Todas las transiciones funcionan según contrato. Durante pausa no aparecen pendientes falsos. Al cerrar se conservan acciones, registros, nota de aprendizaje y cita original inmutable. Resultado siempre aparece separado de la ejecución (*Resultado aún sin comprobar*). | | |
| **H09 — Múltiples ocurrencias el mismo día** | `/planes/[id]` | En un plan con acción recurrente (p. ej. 3 por semana), registrar la sesión 1 como *Parcial* hoy y la sesión 2 como *Realizada* hoy. Recargar. | Ambos chips conservan estados independientes sin pisarse ni duplicar conteos. | | |
| **H10 — Diagnóstico y resultados fieles** | `/diagnostico` → `/diagnostico/resultado` | Abrir diagnóstico, revisar barra superior (*Pregunta 1 de 5* y *0 de 5 respondidas* sin contador duplicado). Comprobar que *Continuar* parte deshabilitado. Responder preguntas con escala y al menos una excepción (*No puedo responder ahora*). Salir, volver y consultar `/diagnostico/resultado`. | Selección inicial neutra; recuperación intacta tras recarga; resultado muestra literalmente lo declarado con sus anclas y estado honesto (*Lectura integral aún no disponible*) sin inventar puntajes. | | |
| **H11 — Revisión semanal sin plan y multi-plan** | `/semana/revision` | Probar revisión con 0 planes y con 2 planes activos + 1 actividad espontánea no vinculada. Guardar revisión en *03 · Cómo quieres seguir* sin modificar actividades. | *01 · Lo que ocurrió* separa *Acciones de tus planes* de *Otras experiencias registradas* sin duplicar. Guardar sin cambios muestra *Decisión guardada* sin alterar rutina ni calendario. | | |
| **H12 — Ajuste opcional y Mi recorrido** | `/semana/revision` → `/ruta` | En *03* elegir *Adaptar la próxima semana* y aplicar un ajuste concreto en *04 · Ajuste opcional*. Luego visitar `/ruta` (*Mi recorrido*). | Se distingue *Decisión guardada* de *Ajuste aplicado*. *Mi recorrido* muestra hechos reales con fecha civil correcta y sin eventos duplicados. | | |
| **H13 — Perfil Maestro, escultura e IKIGAI** | `/perfil`, `/proposito/hoja`, `/ikigai` | Revisar escultura original de Human Mastery y los 3 pilares (*Espíritu*, *Mente*, *Cuerpo*) en móvil y escritorio. Guardar avance en IKIGAI, abrir una ventana incógnito, iniciar sesión con la misma cuenta y verificar recuperación. | Escultura íntegra con transparencia y pilares interactivos; IKIGAI autenticado se recupera entre contextos independientes. | | |
| **H14 — Cuenta, aislamiento, teclado virtual y accesibilidad** | `/cuenta`, `/cuenta/notificaciones` | Revisar estado comercial (*Acceso anticipado*), abrir campana de notificaciones y cerrarla con `Escape`/tocar fuera. Cerrar sesión y entrar con una **segunda cuenta sintética** en el mismo navegador. Probar escritura con teclado virtual en móvil (reflexión, nota de cierre) y `prefers-reduced-motion`. | Al cambiar de cuenta no aparece ningún dato, plan ni borrador de la cuenta anterior. En móvil el teclado virtual no tapa el campo enfocado ni el botón de guardar; foco y cierre de diálogos funcionan limpios. | | |

---

## Cómo reportar un defecto

Por cada fallo encontrado, registrar:
1. **Gravedad**:
   - **P0 (Bloquea release)**: pérdida o duplicación de datos, fuga de privacidad entre cuentas, ejecución futura permitida, rotura de ciclo de vida de planes o revisión, conflicto concurrente que pisa datos.
   - **P1 (Importante / compatibilidad)**: fallo de navegación, layout móvil/iOS/Android que impide completar un flujo cómodo, inconsistencia visual relevante.
   - **P2 (Polish)**: ajuste menor de copy, espaciado o detalle estético.
2. **Ruta exacta** (ej. `/semana/revision`) y **fecha seleccionada** en el calendario.
3. **Dispositivo, navegador y tamaño de pantalla** (ej. iPhone 15 Safari 390×844).
4. **Cuenta sintética utilizada** (sin datos privados).
5. **Pasos para reproducir**, **estado esperado**, **estado observado** y **captura de pantalla sin PII**.

---

## Cierre de aceptación humana

- Firma Vitto: `______________________` · Resultado: `[ ] Aceptado para staging  [ ] Requiere correcciones`
- Firma Rafa: `______________________` · Resultado: `[ ] Aceptado para staging  [ ] Requiere correcciones`
- Notas finales / decisiones P1:
  `__________________________________________________________________________________`
