# Patrones productivos de interfaz

Alcance: controles del ciclo de miembros. Las primitivas viven en `apps/web/components/ui/`. Esta guía no cambia diagnóstico, cobertura, ejecución, resultado, tiempo compartido ni estados de registro.

## Cuándo usar cada control

- **Botón (`Button`)**: ejecuta una acción. El texto nombra la operación. Un `ButtonLink` navega.
- **Fila de selección (`SelectionRow`)**: elige un ítem de una lista o abre el paso siguiente. El clic no persiste datos.
- **Lista de selección (`SelectionList`)**: agrupa filas en una sola superficie, con divisores sutiles. No se construye como una pila de botones secundarios.
- **Selector segmentado (`SegmentedControl`)**: dos a cuatro modos exclusivos. Si el contexto ya está en el título, la etiqueta puede quedar solo como nombre accesible.
- **Chip**: filtro o dato breve. No sustituye una fila de selección ni un botón de guardar.
- **Diálogo u hoja (`BottomSheet`)**: una tarea modal. En móvil sube desde abajo; desde 768 px es un diálogo centrado.
- **Acción secundaria**: cambia el contexto de la misma tarea, por ejemplo cambiar horario o añadir a la rutina. No compite con el CTA de guardar.

## Listas

Una lista de selección muestra icono, título y dato secundario. El chevron aparece cuando la fila abre un detalle. Las filas equivalentes se agrupan solo si coinciden en las condiciones que importan. El conteo dice cuántas ocurrencias elegibles hay. Si las ocurrencias son equivalentes, se elige una con una regla determinista y se conserva su identidad.

La búsqueda aparece cuando la cantidad de filas lo justifica. El orden es alfabético en español, salvo que exista un dato real de prioridad.

## Hojas de Semana

Agendar asigna horario. Registrar anota lo ocurrido. En una fecha futura solo se agenda. En una fecha pasada solo se registra. En hoy pueden existir ambos modos.

El formulario de una actividad nueva aparece después de elegir esa opción. No se muestra debajo de la lista mientras la persona todavía no decidió qué registrar.

Cerrar pide descartar solo si hay un borrador relevante sin persistir, como un nombre escrito o un horario cambiado. Cambiar de modo, buscar, elegir una fila o volver atrás no pide confirmación.

Un registro abierto se puede marcar, mover de día y hora, o eliminar. Eliminar pide confirmación. Un registro libre también puede cambiar de nombre. Si una sesión de rutina se mueve a un día futuro de esa semana, se quita el registro y la sesión queda agendada. Un registro libre no se mueve al futuro.
