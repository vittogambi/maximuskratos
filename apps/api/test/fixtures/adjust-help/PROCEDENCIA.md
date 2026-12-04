# Procedencia del banco de ajuste

Casos sintéticos escritos para este corte. No salen de cuentas, textos ni relatos de miembros.

Los hechos de plantilla (veces, minutos, si la mínima trae otra pregunta) se copiaron a mano de los packs de intervención el 20 nov 2026. El banco no los importa. Si el pack cambia, este archivo no se actualiza solo.

Las fechas efectivas están en `calendar-oracle.ts`, calculadas a mano para noviembre de 2026. Ese archivo no llama a `reviewAppliesFrom`. La prueba compara las dos cosas y, si difieren, no hay que cambiar el oráculo para que el test pase.

Solo se derivan `origin` y `family` (`case-fill.ts`). El resto de cada caso está escrito. No hay otro default.

La expectativa guiada depende de la opción elegida y del estado del plan. El texto libre vive en `interpretation` y no trae la señal resuelta. Esos casos son reserva de lenguaje y reserva guiada. Las invariantes corren sobre desarrollo y reserva. Las variantes de redacción no cuentan como comprensión: la ayuda guiada no lee el texto.

Los casos con `execution` distinto de `PURE` describen una pérdida de decisión pendiente o un cierre de semana. Quedan para HTTP o navegador en el corte B. Aquí no se declaran cubiertos.

Si una expectativa no coincide con `planActionReview`, la prueba registra la relación escrita en el caso (`PRODUCT_GAP` u otra). No se reescribe la expectativa para obtener un verde.
