# Maximus Kratos — Guía de aceptación humana V12.1

**Estado: RECHECK_REQUIRED.** Esta hoja no aprueba el producto.

## Qué mirar

- Web de esta entrega, mientras siga en marcha: `http://127.0.0.1:3082`.
- Web anterior, sin estos cambios: `http://127.0.0.1:3072`.
- API: `http://127.0.0.1:4072`, todavía el build `bcce3f8`. Los títulos nuevos de plantilla no salen de esa API hasta recompilarla.
- Reloj de pruebas: `2026-12-07`. Base aislada `127.0.0.1:5433/mk_life_phase3`.
- Cuentas sintéticas. Sin staging ni producción.

## Recorrido

1. Cuenta nueva. En bienvenida debe leerse solo «Así podría verse tu semana».
2. Descanso: días en que empieza, hora de inicio, hora de fin, duración, y si termina al día siguiente. Ejemplo visible: lunes 23:00 hasta el martes 07:00, 8 horas.
3. Trabajo y comida. Elegir «Hago una pausa para comer» debe mostrar jornada, pausa, trabajo efectivo y tiempo ocupado antes de guardar.
4. Confirmar la rutina y entrar a Semana. En un teléfono de 390 px de ancho el calendario de Día tiene que verse mucho antes que en V12. La medición de este pase: y=374 con la fila «Vista previa de tu rutina» y el botón «Preparar». Antes estaba en y=582.
5. Alternar Día, Agenda y Semana. En Agenda, un bloque previsto a esta hora dice «Previsto para ahora» y la duración, sin repetir «En curso». El mapa semanal marca 06, 12 y 18 y una leyenda de categorías.
6. Preparar es explícito. Mirar la semana no la materializa.
7. DesignStudio: la primera pregunta es «¿Qué quieres cambiar?». En acciones, la frecuencia es un control segmentado y la duración lleva la unidad «min».
8. Revisión de resultado: el enlace dice «Anotar lo que ya puedes comprobar».

## Fuera de este pase

No se recorrieron de nuevo el registro de una sesión, el cierre de un plan, Perfil Maestro, un diagnóstico ni Cuenta. El teclado de un iPhone o un Android no se probó.

## Cierre

- Evaluador, dispositivo, sistema, navegador:
- Decisión: PENDIENTE / APROBADA / RECHAZADA

HUMAN_ACCEPTANCE = RECHECK_REQUIRED
MIG_REAL = BLOCKED
STAGING_INTEGRATION_READY = NO
COMMERCIAL_ENABLEMENT = DISABLED
PRODUCTION_RELEASE = NOT_AUTHORIZED
Hardware físico = NOT_RUN
