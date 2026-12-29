# Guía editorial de MK

Alcance: el copy visible de las interfaces de miembros. Antecedentes, no normativos: `docs/design-history/` y `docs/copy-audit-player/`.

La personalidad de MK aparece en la marca y, con medida, en la reflexión. El producto y el sistema se escriben para que se entienda qué ocurre y qué se puede hacer.

## Niveles de voz

- **A. Marca.** Inspiradora, sobria y aspiracional. Solo en marketing.
- **B. Producto.** Directa, humana y concreta. Sin metáforas que no ayuden a una decisión.
- **C. Reflexión.** Respetuosa y abierta. No juzga ni afirma lo que no sabemos.
- **D. Sistema.** Transparente y precisa sobre el estado de la operación.

## Glosario

- Ámbito: Mentalidad, Relaciones, Finanzas o Salud física. Son las cuatro áreas de autoconocimiento en Mi vida. No se usan como nombre de los grupos del catálogo de rutina.
- Exploración personal: acceso en Mi vida y Mi dirección a las preguntas del cuestionario completo, incluidas origen, identidad, valores y visión. No es un quinto ámbito.
- Cuestionario completo: el alcance general del cuestionario. Incluye preguntas de los ámbitos y otras perspectivas personales.
- Mi dirección: la declaración de lo que la persona quiere construir, cuidar o aportar. CLEAR se muestra como Confirmada por ti. EXPLORE se muestra como Idea en construcción.
- Categoría: uno de los cinco grupos del catálogo de sugerencias de rutina (Cuerpo y salud, Trabajo y dinero, Aprendizaje y crecimiento, Familia y vida social, Vida cotidiana). En interfaz se dice categoría, no ámbito.
- Tipo de actividad: la clasificación de calendario de una actividad (p. ej. Deporte, Trabajo, Vínculos). Las claves técnicas (`ActivityType`) no cambian.
- Grupo de revisión: agrupación operativa derivada del tipo, solo para la revisión semanal (`REVIEW_GROUPS`). No es una clasificación de autoconocimiento.
- Semana: el calendario con fechas.
- Rutina habitual: lo que se repite cada semana.
- Calendario: fechas concretas.
- Día y Semana: vistas del calendario.
- Actividad: algo de tu vida que ocupa tiempo o lo pide.
- Deseo: una actividad que quieres incorporar y que no ocupa horas.
- Indicador: un dato que observas y que no ocupa horas.
- Plan: un cambio con resultado o exploración.
- Acción: lo que haces dentro de un plan.
- Sesión: una vez concreta, con fecha, de una actividad o una acción.
- Agendar sesión: asignar fecha u horario a una sesión que ya existe. No significa que ya se haya hecho. En el buscador, «programar» encuentra la misma acción.
- Agendar y registrar: ubicar una sesión sin horario y anotar lo ocurrido en la misma operación.
- Registro: lo que la persona indicó que ocurrió.
- Resultado: si se logró lo que se buscaba. Una acción realizada no lo demuestra.
- Fundación: nombre del módulo. En las instrucciones se dice «Configura tu rutina».
- Vincular a un ámbito: enlace opcional entre una actividad de rutina y uno de los cuatro ámbitos. No sustituye la categoría del catálogo ni el tipo de actividad.
- Lectura: una posible interpretación basada en tu exploración; no es un hecho ni una recomendación obligatoria.
- Descubrimiento: una lectura que reconociste como propia o parcialmente propia.

## Taxonomías (funciones distintas)

Los tres pilares (Espíritu, Mente, Cuerpo), los cuatro ámbitos y las categorías del catálogo de rutina responden a preguntas diferentes. No se intercambian en copy ni se presentan como la misma clasificación. Human Mastery es denominación interna de diseño, no copy de producto.

## Tiempo

Estos cuatro conceptos no se intercambian:

- Tiempo indicado: lo que la rutina habitual declara.
- Tiempo programado: lo que una semana concreta tiene programado.
- Tiempo registrado: lo que la persona anotó que ocurrió.
- Tiempo sin información: tiempo del que no hay dato. No es tiempo libre.

El tiempo compartido por actividades que pueden coincidir se cuenta una sola vez.

## Estados de ejecución

Los enums persistidos no cambian. Lo visible es:

- Programada: está en el calendario y la fecha no ha llegado.
- Realizada: `DONE`.
- Parcial: `PARTIAL`.
- No realizada: `SKIPPED`.
- No correspondía: `NOT_APPLICABLE`.
- Sin registro: no hay registro, o está en `PENDING`, en una fecha de hoy o anterior.

Sin registro no se presenta como no realizada. El paso de la hora no marca nada como realizado. Una sesión de la rutina sin registro no recibe un estado de ejecución. El estado de ejecución no describe el resultado del plan.

## Fechas, horas y puntuación

- Día: «Jueves 17 de diciembre».
- Mismo mes, año en curso: «14–20 de diciembre».
- Cruce de mes, año en curso: «28 de septiembre–4 de octubre».
- Cruce de años: «28 dic 2026–3 ene 2027».
- Otro año: «14–20 dic 2025».
- Horas en 24 h. Duraciones: «45 min», «1 h», «1 h 30 min». El reloj es America/Santiago.

No se usan `-`, `–` ni `—` como puntuación de frase, ni `·` para separar frases. El `–` sin espacios vale entre los extremos de un rango. El `·` vale entre datos relacionados que no forman frase.

## Reglas

- Español neutro, comprensible en Chile.
- El botón nombra la operación. Si descarta cambios, dice «Descartar».
- No se repite la misma idea en el título, el texto y el botón.
- No se promete una capacidad que no existe.
- No se muestra el texto de una excepción, un código ni un nombre interno.
- Se distingue el borrador, lo guardado en el dispositivo y lo confirmado por el servidor.
- Toda cifra con sustantivo va en singular o en plural, también en el nombre accesible.
- Un estado neutro no se celebra ni se castiga.
- No se explica lo que no cambia una decisión.
- No se cambian textos que el código compara, ni claves de catálogo, ni lo que escribió la persona.
- Las preguntas, escalas, interpretaciones, scoring y la Matriz v2 no se reescriben con esta guía.
- No se añaden recomendaciones médicas, nutricionales, financieras ni psicológicas.
- Una pantalla tiene un título principal claro.
- Una acción explica qué hace. No justifica su existencia.
- No se deja un párrafo que solo repite lo que ya muestra la interfaz.
- Un estado vacío es breve, natural y honesto. No insinúa un fallo cuando el dato aún no corresponde.
- Una acción alternativa aparece solo cuando sirve para seguir.
- Lo metodológico y el funcionamiento interno van a ayuda contextual si no hacen falta para actuar.
- No se explica de continuo qué no modifica una operación.
- Una consecuencia importante se dice justo antes de una decisión que modifica datos.
- El español es cotidiano, natural y consistente.
- No se sustituye un texto largo por otro texto largo.
