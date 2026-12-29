/**
 * Nombre breve de una acción de catálogo, solo si el título guardado
 * sigue siendo el texto sugerido. Un título escrito por la persona se conserva.
 * Debe coincidir con `presentation-copy.ts` (acciones de presentación y canónicas).
 */
const BRIEF_BY_ACTION: Record<string, string> = {
  'Una vez por semana, elige tres prioridades y reserva un momento para cada una.': 'Planificar mis prioridades',
  'Reserva un bloque para algo importante y reduce las interrupciones que puedas evitar.': 'Trabajar en mi prioridad',
  'Haz un primer avance, aunque no esté terminado: escribe un borrador, haz una llamada o consigue un dato.': 'Avanzar en mi proyecto',
  'Anota qué información te falta, cómo puedes conseguirla y cuándo volverás a revisar la decisión.': 'Revisar una decisión pendiente',
  'Elige un pequeño compromiso contigo y llévalo a cabo.': 'Realizar mi compromiso',
  'Si se interrumpe tu rutina, al día siguiente haz una versión más pequeña de lo que estabas haciendo.': 'Retomar mi rutina',
  'Haz un cambio concreto en tu entorno y prepara una alternativa al hábito que quieres cambiar.': 'Ajustar mi entorno',
  'Después de una situación difícil, anota qué sentiste y cómo elegiste responder. Puedes hacerlo a solas, cuando tengas tiempo.':
    'Reflexionar sobre mi respuesta',
  'Elige una decisión para mañana que te acerque a tu visión. Al día siguiente, anota qué cambió.': 'Llevar a cabo mi decisión',
  'Una vez por semana, anota los ingresos del período, los gastos fijos y el dinero que queda.': 'Revisar mis finanzas',
  'El día que elegiste, aparta el monto que definiste para tu ahorro antes de destinarlo a otros gastos.': 'Registrar mi ahorro previsto',
  'Cuando hagas un gasto que no tenías previsto, anota ese mismo día qué fue y cuánto pagaste.': 'Anotar un gasto imprevisto',
  'Anota las deudas que conoces, sus próximos vencimientos y si los pagos están al día.': 'Revisar mis deudas',
  'Anota tus gastos fijos, los variables y el dinero que apartas. Revisa esa información una vez por semana.': 'Revisar mi presupuesto',
  'Prepara lo que quieres decir. Ten la conversación o, si todavía no es posible, deja acordada o anotada una fecha concreta.':
    'Preparar una conversación',
  'Reserva dos momentos de la semana para compartir con esa persona, evitando pantallas si es posible.': 'Compartir un momento juntos',
  'Escribe el límite en una frase y, si te sientes en condiciones de hacerlo, comunícalo a la persona correspondiente.':
    'Preparar y comunicar un límite',
  'Identifica un encuentro que te desgasta y otro que disfrutas. Cambia uno de esos encuentros esta semana.': 'Reorganizar un encuentro',
  'Anota la situación y lo que quieres pedir. Ten la conversación o deja una fecha concreta para hacerlo.': 'Preparar una conversación laboral',
  'Elige una actividad física adecuada para ti y hazla en los días que hayas elegido.': 'Realizar actividad física',
  'Elige una comida del día y prueba la organización que hayas definido para ella.': 'Organizar una comida',
  'A la hora que elegiste, deja las pantallas y acuéstate.': 'Prepararme para descansar',
  'Prepara qué quieres decir y ten esa conversación, o deja escrita la fecha si hoy no se puede.': 'Preparar una conversación',
};

export function briefActionTitle(storedTitle: string): string {
  return BRIEF_BY_ACTION[storedTitle] ?? storedTitle;
}