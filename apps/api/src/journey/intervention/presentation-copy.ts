import type { Indicator, Modifiers, Template } from './engine';
import { PACK as FINANZAS } from './finanzas';
import { PACK as MENTALIDAD } from './mentalidad';
import { PACK as RELACIONES } from './relaciones';
import { PACK as SALUD } from './salud';

/**
 * Copy visible de V12.1. No altera el catálogo canónico, las firmas,
 * los snapshots ni las preguntas de instrumento. Solo se aplica al responder
 * o al sembrar una acción nueva que la persona todavía no editó.
 */

type IndicatorCopy = {
  question: string;
  notApplicable?: string;
  options?: Record<string, string>;
};

type TemplateCopy = {
  title: string;
  seeks: string;
  shortActionTitle: string;
  action: string;
  minimumText: string;
  doneWhen: string;
  notes: string[];
  focusPrompt?: string;
  stagePrompt?: string;
};

type ReadingCopy = {
  interpretation: string;
  /** Solo lecturas con pregunta propia (p. ej. coherencia). El resto usa READING_CONFIRM_QUESTION. */
  question?: string;
  asksFocus?: string;
};

const REL_NOTE = 'Tú decides si quieres abordar esa situación y cuándo hacerlo. Este ejercicio no determina cómo debe responder la otra persona ni si debes continuar o terminar un vínculo.';
const REL_SAFE = 'Elige un momento y un contexto en los que te sientas seguro. No tienes que tener esa conversación si no te sientes en condiciones de hacerlo.';
const REL_LIMIT = 'Un límite expresa lo que necesitas proteger; no exige controlar la respuesta de otra persona.';
const CARE = 'Si tienes molestias o indicaciones de un profesional de salud, respétalas. Este ejercicio es organizativo y no reemplaza orientación médica.';

/** Pregunta de confirmación para lecturas con respaldo en respuestas declaradas (no conclusiones de personalidad). */
export const READING_CONFIRM_QUESTION = '¿Te reconoces en esta lectura?';

const GOAL_LABELS: Record<string, string> = {
  organizar: 'Organizar mejor mi semana',
  avanzar: 'Avanzar en algo pendiente',
  sostener: 'Cumplir lo que me propongo',
  habito: 'Cambiar un hábito',
  responder: 'Responder con más calma',
  rumbo: 'Tomar decisiones que me acerquen a mi visión',
  margen: 'Saber cuánto me queda al mes',
  ahorro: 'Reservar dinero para mis objetivos',
  gastos: 'Entender en qué gasto mi dinero',
  deudas: 'Tener claras mis deudas',
  plan: 'Organizar mi presupuesto',
  pareja: 'Cuidar mi relación de pareja',
  familia: 'Mejorar un vínculo familiar',
  circulo: 'Elegir cómo comparto mi tiempo',
  trabajo: 'Abordar una situación laboral',
  entrenar: 'Moverme con más regularidad',
  comer: 'Organizar una comida de mi día',
  dormir: 'Cuidar mi hora de descanso',
};

const READING_COPY: Record<string, ReadingCopy> = {
  planificacion: { interpretation: 'Puede que necesites una forma más clara de organizar tus prioridades durante la semana.' },
  desplazamiento: { interpretation: 'Las tareas del día a día podrían estar dejando poco espacio para lo que consideras importante.' },
  postergacion: {
    interpretation: 'Tal vez haya algo que quieras empezar, pero que todavía no has logrado llevar a la práctica.',
    asksFocus: '¿Qué decisión o proyecto tienes pendiente?',
  },
  sostener: { interpretation: 'Puede haber una distancia entre lo que te propones y lo que consigues mantener en el tiempo.' },
  retomar: { interpretation: 'Recuperar el ritmo después de una interrupción podría ser uno de tus principales desafíos.' },
  distraccion: { interpretation: 'Algunas interrupciones podrían estar dificultando que mantengas el foco en lo que eliges hacer.' },
  evitacion: {
    interpretation: 'Puede que algunos hábitos te ayuden a evitar situaciones que todavía te resultan difíciles de afrontar.',
    asksFocus: '¿Qué hábito te gustaría cambiar?',
  },
  energia: {
    interpretation: 'Algunos hábitos podrían estar consumiendo más energía de la que te gustaría dedicarles.',
    asksFocus: '¿Qué hábito te gustaría cambiar?',
  },
  respuesta: { interpretation: 'En situaciones de presión, quizás te gustaría disponer de más espacio para elegir cómo responder.' },
  contencion: { interpretation: 'Puede que haya cosas que necesitas expresar, pero que todavía no has encontrado cómo comunicar.' },
  coherencia: {
    interpretation: 'Podría haber una distancia entre algunas de tus decisiones cotidianas y la vida que quieres construir.',
    question: '¿Sigue siendo esa la dirección que quieres darle a tu vida?',
  },
  margen: { interpretation: 'Puede que te esté quedando menos margen del que necesitas después de cubrir tus gastos fijos.' },
  ahorro: { interpretation: 'Tal vez te cuesta reservar dinero para tus objetivos antes de destinarlo a otros gastos.' },
  gastos: { interpretation: 'Puede que algunos gastos aparezcan sin que los hayas previsto.', asksFocus: '¿Qué tipo de gastos te gustaría observar?' },
  deudas: { interpretation: 'Tus deudas podrían estar ocupando más espacio en tus finanzas del que quisieras.' },
  presupuesto: { interpretation: 'Puede que todavía no tengas un presupuesto escrito que uses como referencia al decidir gastos.' },
  pareja: {
    interpretation: 'Quizás haya algún aspecto de tu relación que quieras cuidar o conversar.',
    asksFocus: '¿Con quién te gustaría trabajar este cambio?',
  },
  familia: {
    interpretation: 'Puede que haya una situación familiar que te pesa o un límite que quieras expresar.',
    asksFocus: '¿Con quién y sobre qué situación?',
  },
  circulo: {
    interpretation: 'Quizás quieras revisar con quién compartes tu tiempo y en qué encuentros te sientes bien.',
    asksFocus: '¿Qué encuentro te gustaría cambiar?',
  },
  trabajo: {
    interpretation: 'Puede que haya una situación de trabajo que quieras abordar con más claridad.',
    asksFocus: '¿Qué situación laboral te gustaría abordar?',
  },
  entrenamiento: { interpretation: 'Encontrar un espacio para moverte dentro de tu semana podría ser un buen punto de partida.' },
  alimentacion: { interpretation: 'Organizar una comida de tu día podría ayudarte a sostener el cambio que buscas.', asksFocus: '¿Qué comida te gustaría organizar?' },
  sueno: {
    interpretation: 'Puede que una mayor regularidad en tus horarios de descanso te ayude a organizar mejor tu día.',
    asksFocus: '¿A qué hora te gustaría acostarte?',
  },
};

const INDICATOR_COPY: Record<string, IndicatorCopy> = {
  'ind-men-prioridades@0.1': { question: '¿En cuántas de tus tres prioridades avanzaste esta semana?' },
  'ind-men-prioridad-unica@0.1': { question: '¿Avanzaste en tu prioridad esta semana?' },
  'ind-men-avance-bloque@0.1': { question: '¿Qué pudiste hacer, decidir o avanzar gracias a ese tiempo esta semana?' },
  'ind-men-etapa@0.1': { question: '¿Llegaste a la etapa que habías definido?' },
  'ind-men-decision@0.1': {
    question: '¿En qué punto quedó tu decisión esta semana?',
    options: { RESUELTA: 'Ya tomé una decisión', FALTA_INFORMACION: 'Me falta información importante', PENDIENTE: 'Sigue pendiente' },
  },
  'ind-men-termine@0.1': { question: '¿Terminaste esta semana algo que habías empezado?' },
  'ind-men-confianza@0.1': { question: 'Esta semana, ¿cuánta confianza sentiste en tu capacidad de terminar lo que empiezas?' },
  'ind-men-dias-retomar@0.1': { question: 'Si interrumpiste tu rutina esta semana, ¿cuántos días tardaste en retomarla?', notApplicable: 'No hubo interrupciones.' },
  'ind-men-habito-veces@0.1': { question: '¿Cuántas veces repetiste el hábito que quieres cambiar esta semana?' },
  'ind-men-energia@0.1': { question: '¿Cómo estuvo tu energía esta semana?' },
  'ind-men-respuestas-elegidas@0.1': { question: 'Esta semana, ¿en cuántas situaciones difíciles pudiste elegir cómo responder?' },
  'ind-men-calma@0.1': { question: '¿Cuánta calma sentiste al responder esta semana?' },
  'ind-men-cambio-concreto@0.1': { question: '¿Qué cambio concreto hiciste esta semana que te acerca a tu visión?' },
  'ind-men-coherencia@0.1': { question: 'Esta semana, ¿en qué medida tus decisiones estuvieron alineadas con tu visión?' },
  'ind-fin-margen@0.1': { question: '¿Tus ingresos alcanzaron a cubrir los gastos fijos de este período?' },
  'ind-fin-ahorro@0.1': { question: '¿Apartaste esta semana el monto que elegiste antes de otros gastos?' },
  'ind-fin-gastos@0.1': { question: '¿Cuántos gastos imprevistos anotaste esta semana?' },
  'ind-fin-deuda@0.1': { question: '¿Tienes claro cuál es tu próximo pago y a qué deuda corresponde?' },
  'ind-fin-presupuesto@0.1': { question: '¿Consultaste tu presupuesto para decidir un gasto esta semana?' },
  'ind-rel-conversacion@0.1': { question: '¿Pudiste tener la conversación que habías definido?' },
  'ind-rel-tiempo@0.1': { question: '¿Cuántos de esos momentos compartieron esta semana?' },
  'ind-rel-limite@0.1': { question: '¿Pudiste comunicar el límite que habías definido?' },
  'ind-rel-circulo@0.1': { question: '¿Pudiste hacer el cambio de encuentro que habías elegido?' },
  'ind-rel-trabajo@0.1': { question: '¿Pudiste tener la conversación laboral que habías definido?' },
  'ind-sal-sesiones@0.1': { question: '¿Cuántas sesiones de actividad física hiciste esta semana?' },
  'ind-sal-comidas@0.1': { question: '¿Cuántos días seguiste la organización que elegiste para esa comida?' },
  'ind-sal-noches@0.1': { question: '¿Cuántas noches te acostaste a la hora que habías elegido?' },
};

const TEMPLATE_COPY: Record<string, TemplateCopy> = {
  'MEN-A1': {
    title: 'Organizar tus prioridades',
    seeks: 'Elige lo más importante de tu semana y encuentra tiempo para dedicarle.',
    shortActionTitle: 'Planificar mis prioridades',
    action: 'Una vez por semana, elige tres prioridades y reserva un momento para cada una.',
    minimumText: 'Dedica 10 minutos a elegir una sola prioridad.',
    doneWhen: 'Dejaste escritas tus prioridades y reservaste un momento para cada una.',
    notes: [],
  },
  'MEN-A2': {
    title: 'Hacer tiempo para lo importante',
    seeks: 'Dedica tiempo a tus prioridades sin dejar que las urgencias ocupen toda tu semana.',
    shortActionTitle: 'Trabajar en mi prioridad',
    action: 'Reserva un bloque para algo importante y reduce las interrupciones que puedas evitar.',
    minimumText: 'Dedica un bloque de 25 minutos.',
    doneWhen: 'Usaste el bloque reservado y sabes a qué lo dedicaste.',
    notes: ['Completar un bloque no significa necesariamente haber avanzado. Registra el avance por separado.'],
  },
  'MEN-B1': {
    title: 'Dar el primer paso',
    seeks: 'Empieza a avanzar en una decisión o un proyecto que llevas tiempo dejando pendiente.',
    shortActionTitle: 'Avanzar en mi proyecto',
    action: 'Haz un primer avance, aunque no esté terminado: escribe un borrador, haz una llamada o consigue un dato.',
    minimumText: 'Dedica 10 minutos a escribir el siguiente paso.',
    doneWhen: 'Hiciste algo concreto que antes estaba pendiente: un borrador, una llamada o un dato necesario.',
    focusPrompt: '¿Qué decisión o proyecto quieres dejar de postergar?',
    stagePrompt: '¿Qué tendría que pasar para saber que avanzaste a la siguiente etapa?',
    notes: [],
  },
  'MEN-B2': {
    title: 'Aclarar una decisión pendiente',
    seeks: 'Identifica qué necesitas saber para tomar una decisión con más claridad.',
    shortActionTitle: 'Revisar una decisión pendiente',
    action: 'Anota qué información te falta, cómo puedes conseguirla y cuándo volverás a revisar la decisión.',
    minimumText: 'Dedica 15 minutos a identificar la información que te falta.',
    doneWhen: 'Dejaste escrito qué información necesitas y cómo conseguirla.',
    focusPrompt: '¿Qué decisión tienes pendiente?',
    stagePrompt: '¿Qué significaría para ti haber resuelto esa decisión?',
    notes: ['Puedes dejar la decisión pendiente si todavía necesitas información.'],
  },
  'MEN-C1': {
    title: 'Cumplir tus compromisos',
    seeks: 'Construye confianza en ti mismo cumpliendo compromisos pequeños y concretos.',
    shortActionTitle: 'Realizar mi compromiso',
    action: 'Elige un pequeño compromiso contigo y llévalo a cabo.',
    minimumText: 'Cumple tres compromisos de 5 minutos durante la semana.',
    doneWhen: 'Completaste ese compromiso durante el día, aunque fuera pequeño.',
    notes: [],
  },
  'MEN-C2': {
    title: 'Retomar después de una pausa',
    seeks: 'Vuelve a lo que estabas haciendo después de una interrupción, sin sentir que tienes que empezar de cero.',
    shortActionTitle: 'Retomar mi rutina',
    action: 'Si se interrumpe tu rutina, al día siguiente haz una versión más pequeña de lo que estabas haciendo.',
    minimumText: 'Anota cuándo quieres retomar.',
    doneWhen: 'Después de una interrupción, retomaste tu actividad en una versión más pequeña.',
    notes: ['Si tu rutina no se interrumpió, no tienes ninguna sesión pendiente por este motivo.'],
  },
  'MEN-D1': {
    title: 'Cambiar un hábito desde tu entorno',
    seeks: 'Haz más fácil el cambio que quieres conseguir modificando algo de tu entorno.',
    shortActionTitle: 'Ajustar mi entorno',
    action: 'Haz un cambio concreto en tu entorno y prepara una alternativa al hábito que quieres cambiar.',
    minimumText: 'Haz un cambio en tu entorno y revísalo una vez esta semana.',
    doneWhen: 'El cambio que hiciste en tu entorno se mantuvo durante ese día.',
    focusPrompt: '¿Qué hábito quieres cambiar?',
    notes: ['Tu primer registro te servirá como punto de comparación.', 'Tu energía puede cambiar por muchas razones, no solo por este hábito.'],
  },
  'MEN-E1': {
    title: 'Responder con más calma',
    seeks: 'Haz una pausa antes de reaccionar y elige cómo quieres responder.',
    shortActionTitle: 'Reflexionar sobre mi respuesta',
    action: 'Después de una situación difícil, anota qué sentiste y cómo elegiste responder. Puedes hacerlo a solas, cuando tengas tiempo.',
    minimumText: 'Haz dos registros de 3 minutos durante la semana.',
    doneWhen: 'Dejaste anotada una situación, lo que sentiste y cómo respondiste.',
    notes: ['Si una situación te genera mucho malestar, puedes detenerte y buscar apoyo profesional. Este ejercicio no sustituye una terapia.'],
  },
  'MEN-F1': {
    title: 'Decidir en la dirección que quieres',
    seeks: 'Acerca tus decisiones cotidianas a lo que quieres construir en tu vida.',
    shortActionTitle: 'Llevar a cabo mi decisión',
    action: 'Elige una decisión para mañana que te acerque a tu visión. Al día siguiente, anota qué cambió.',
    minimumText: 'Elige dos decisiones durante la semana.',
    doneWhen: 'Llevaste a cabo la decisión que habías elegido.',
    notes: [],
  },
  'FIN-A1': {
    title: 'Entender cuánto te queda cada mes',
    seeks: 'Revisa tus ingresos y gastos fijos para saber cuánto queda después de cubrirlos.',
    shortActionTitle: 'Revisar mis finanzas',
    action: 'Una vez por semana, anota los ingresos del período, los gastos fijos y el dinero que queda.',
    minimumText: 'Dedica 10 minutos a anotar solamente los gastos fijos.',
    doneWhen: 'Anotaste tus ingresos, gastos fijos y el saldo que queda, incluso si es cero.',
    notes: [
      'Este ejercicio te ayuda a conocer tus números. No recomienda inversiones ni productos financieros.',
      'Puedes revisar cada semana; define en tus notas si estás mirando el mes en curso u otro período.',
      'El indicador semanal pregunta si los ingresos alcanzaron a cubrir los gastos fijos del período que estás revisando, no un monto exacto en pesos.',
    ],
  },
  'FIN-B1': {
    title: 'Crear un espacio para ahorrar',
    seeks: 'Reserva una parte de tus ingresos para el objetivo de ahorro que elijas.',
    shortActionTitle: 'Registrar mi ahorro previsto',
    action: 'El día que elegiste, aparta el monto que definiste para tu ahorro antes de destinarlo a otros gastos.',
    minimumText: 'Aparta dinero una vez, aunque sea un monto menor al que tenías previsto.',
    doneWhen: 'Separaste el monto elegido del dinero que usas en el día a día.',
    focusPrompt: '¿Cuánto quieres apartar y para qué?',
    notes: ['Tú defines el monto. No hay un porcentaje obligatorio. Elige una cantidad que no comprometa tus necesidades esenciales ni tus obligaciones.'],
  },
  'FIN-C1': {
    title: 'Entender tus gastos imprevistos',
    seeks: 'Observa qué gastos aparecen fuera de lo que tenías previsto y cuándo ocurren.',
    shortActionTitle: 'Anotar un gasto imprevisto',
    action: 'Cuando hagas un gasto que no tenías previsto, anota ese mismo día qué fue y cuánto pagaste.',
    minimumText: 'Anota los gastos imprevistos de tres días de la semana.',
    doneWhen: 'Anotaste el gasto y su monto el mismo día.',
    focusPrompt: '¿Qué tipo de gastos te gustaría observar?',
    notes: ['No necesitas juzgar esos gastos. La primera semana te ayudará a conocer tu punto de partida.'],
  },
  'FIN-D1': {
    title: 'Tener claras tus deudas',
    seeks: 'Conoce tus deudas, cuándo debes pagar y cuáles están al día.',
    shortActionTitle: 'Revisar mis deudas',
    action: 'Anota las deudas que conoces, sus próximos vencimientos y si los pagos están al día.',
    minimumText: 'Dedica 15 minutos a revisar la deuda con el próximo vencimiento.',
    doneWhen: 'Dejaste escrito qué debes pagar, cuándo vence y si estás al día.',
    notes: ['Este ejercicio ayuda a organizar información. No decide qué deuda debes pagar primero ni recomienda créditos.'],
  },
  'FIN-E1': {
    title: 'Crear un presupuesto sencillo',
    seeks: 'Organiza tus gastos y el dinero que quieres apartar para tener una referencia antes de gastar.',
    shortActionTitle: 'Revisar mi presupuesto',
    action: 'Anota tus gastos fijos, los variables y el dinero que apartas. Revisa esa información una vez por semana.',
    minimumText: 'Escribe tres líneas: gastos fijos, gastos variables y dinero apartado.',
    doneWhen: 'Dejaste escrito tu presupuesto y lo consultaste antes de hacer un gasto esta semana.',
    notes: [],
  },
  'REL-A1': {
    title: 'Tener una conversación importante',
    seeks: 'Expresa algo que te gustaría hablar con una persona importante, sin exigirte resolverlo todo de una vez.',
    shortActionTitle: 'Preparar una conversación',
    action: 'Prepara lo que quieres decir. Ten la conversación o, si todavía no es posible, deja acordada o anotada una fecha concreta.',
    minimumText: 'Dedica 10 minutos a escribir lo que quieres decir, aunque hables otro día.',
    doneWhen: 'Tuviste la conversación o dejaste una fecha concreta para tenerla.',
    focusPrompt: '¿Con quién quieres conversar y sobre qué?',
    notes: [
      REL_NOTE,
      REL_SAFE,
      'Preparar lo que quieres decir y tener la conversación son pasos distintos. El indicador semanal pregunta si pudiste tener la conversación que definiste.',
    ],
  },
  'REL-A2': {
    title: 'Compartir tiempo de calidad',
    seeks: 'Encuentra momentos para estar presente con una persona importante para ti.',
    shortActionTitle: 'Compartir un momento juntos',
    action: 'Reserva dos momentos de la semana para compartir con esa persona, evitando pantallas si es posible.',
    minimumText: 'Comparte un momento de 20 minutos.',
    doneWhen: 'Compartieron el momento y puedes reconocer en qué ocuparon ese tiempo.',
    focusPrompt: '¿Con quién te gustaría compartir más tiempo?',
    notes: [REL_NOTE],
  },
  'REL-B1': {
    title: 'Comunicar un límite',
    seeks: 'Expresa con claridad y respeto lo que necesitas proteger en una relación.',
    shortActionTitle: 'Preparar y comunicar un límite',
    action: 'Escribe el límite en una frase y, si te sientes en condiciones de hacerlo, comunícalo a la persona correspondiente.',
    minimumText: 'Dedica 10 minutos a escribir esa frase, aunque la comuniques otro día.',
    doneWhen: 'Comunicaste el límite o dejaste una fecha para hacerlo.',
    focusPrompt: '¿Con quién quieres establecer un límite y sobre qué?',
    notes: [REL_NOTE, REL_LIMIT, REL_SAFE],
  },
  'REL-C1': {
    title: 'Elegir cómo compartir tu tiempo',
    seeks: 'Observa con qué personas y en qué espacios te sientes bien, y decide dónde quieres dedicar más tiempo.',
    shortActionTitle: 'Reorganizar un encuentro',
    action: 'Identifica un encuentro que te desgasta y otro que disfrutas. Cambia uno de esos encuentros esta semana.',
    minimumText: 'Dedica 10 minutos a identificar ambos encuentros.',
    doneWhen: 'Hiciste el cambio que elegiste o anotaste qué te impidió hacerlo.',
    focusPrompt: '¿Qué encuentro te gustaría cambiar?',
    notes: ['No necesitas dejar de ver a nadie de forma definitiva para probar un cambio en tu semana.'],
  },
  'REL-D1': {
    title: 'Hablar sobre una situación laboral',
    seeks: 'Ordena lo que quieres comunicar sobre una situación de trabajo y aborda la conversación con respeto.',
    shortActionTitle: 'Preparar una conversación laboral',
    action: 'Anota la situación y lo que quieres pedir. Ten la conversación o deja una fecha concreta para hacerlo.',
    minimumText: 'Dedica 10 minutos a escribir lo que quieres pedir en tres líneas.',
    doneWhen: 'Tuviste la conversación o dejaste escrita la fecha junto con lo que quieres pedir.',
    focusPrompt: '¿Qué situación de trabajo te gustaría abordar?',
    notes: [REL_NOTE, REL_SAFE],
  },
  'SAL-A1': {
    title: 'Encontrar tiempo para moverte',
    seeks: 'Integra actividad física en tu semana de una manera que se adapte a tu situación.',
    shortActionTitle: 'Realizar actividad física',
    action: 'Elige una actividad física adecuada para ti y hazla en los días que hayas elegido.',
    minimumText: 'Dos sesiones de 20 minutos.',
    doneWhen: 'Completaste la sesión que habías elegido, aunque fuera breve.',
    notes: [CARE, 'Tú eliges la actividad. Este ejercicio no prescribe qué hacer ni con qué intensidad.'],
  },
  'SAL-B1': {
    title: 'Organizar una comida de tu día',
    seeks: 'Encuentra una forma de organizar una comida que se adapte a tu día a día, sin buscar una alimentación perfecta.',
    shortActionTitle: 'Organizar una comida',
    action: 'Elige una comida del día y prueba la organización que hayas definido para ella.',
    minimumText: 'Prueba esa organización en tres días de la semana.',
    doneWhen: 'La comida se organizó de la forma que habías definido.',
    focusPrompt: '¿Qué comida quieres organizar y de qué manera?',
    notes: [CARE, 'Es un ejercicio de organización, no una dieta ni una pauta nutricional.'],
  },
  'SAL-C1': {
    title: 'Cuidar tu hora de descanso',
    seeks: 'Reserva un momento para terminar el día y darle más regularidad a tu descanso.',
    shortActionTitle: 'Prepararme para descansar',
    action: 'A la hora que elegiste, deja las pantallas y acuéstate.',
    minimumText: 'Prueba hacerlo tres noches a la hora elegida.',
    doneWhen: 'Te acostaste a la hora elegida o anotaste qué te lo impidió.',
    focusPrompt: '¿A qué hora te gustaría acostarte?',
    notes: [CARE, 'Es un ejercicio de organización del descanso, no un tratamiento del sueño.'],
  },
};

const MODIFIER_BECAUSE: Record<string, string> = {
  MENTALIDAD: 'Por lo que compartiste, puede que tengas poco tiempo. Si quieres, empieza con una versión más pequeña del plan.',
  FINANZAS: 'Por lo que compartiste, este mes puede estar siendo ajustado. Si quieres, empieza con una versión más breve del ejercicio.',
  SALUD_FISICA: 'Compartiste que tienes indicaciones para evitar ciertos esfuerzos. Respeta esas indicaciones y elige únicamente actividades compatibles con ellas; puedes dejar esta propuesta en pausa.',
};

const ENVIRONMENT_TEXT = 'También puedes probar un pequeño cambio de entorno, como dejar el teléfono lejos de donde trabajas. Tú decides si te sirve.';

const CANONICAL = new Map<string, Template>(
  [MENTALIDAD, FINANZAS, RELACIONES, SALUD].flatMap((pack) => pack.templates).map((template) => [template.id, template]),
);

function canonicalIndicator(ref: string): Indicator | undefined {
  for (const template of CANONICAL.values()) {
    const hit = template.indicators.find((row) => row.ref === ref)
      ?? template.minimum.indicators?.find((row) => row.ref === ref);
    if (hit) return hit;
  }
  return undefined;
}

export function presentStoredIndicator(indicator: Indicator): Indicator {
  const copy = INDICATOR_COPY[indicator.ref];
  const canonical = canonicalIndicator(indicator.ref);
  if (!copy || !canonical || indicator.question !== canonical.question) return indicator;
  return {
    ...indicator,
    question: copy.question,
    notApplicable: copy.notApplicable && indicator.notApplicable === canonical.notApplicable ? copy.notApplicable : indicator.notApplicable,
    options: indicator.options?.map((option) => {
      const next = copy.options?.[option.value];
      const current = canonical.options?.find((row) => row.value === option.value);
      if (!next || !current || option.label !== current.label || option.value !== current.value) return option;
      return { ...option, label: next };
    }),
  };
}

export type PresentedTemplate = Template & { shortActionTitle: string };

export function presentTemplate(template: Template): PresentedTemplate {
  const copy = TEMPLATE_COPY[template.id];
  if (!copy) return { ...template, shortActionTitle: template.title };
  return {
    ...template,
    title: copy.title,
    seeks: copy.seeks,
    action: copy.action,
    doneWhen: copy.doneWhen,
    notes: [...copy.notes],
    focusPrompt: copy.focusPrompt ?? template.focusPrompt,
    stagePrompt: copy.stagePrompt ?? template.stagePrompt,
    minimum: {
      ...template.minimum,
      text: copy.minimumText,
      indicators: template.minimum.indicators?.map(presentStoredIndicator),
    },
    indicators: template.indicators.map(presentStoredIndicator),
    shortActionTitle: copy.shortActionTitle,
  };
}

export function presentStoredTemplate(template: Template): PresentedTemplate {
  const live = CANONICAL.get(template.id);
  if (!live) return { ...template, shortActionTitle: template.title };
  const shown = presentTemplate(live);
  const sameNotes = template.notes.length === live.notes.length && template.notes.every((note, index) => note === live.notes[index]);
  return {
    ...template,
    title: template.title === live.title ? shown.title : template.title,
    seeks: template.seeks === live.seeks ? shown.seeks : template.seeks,
    action: template.action === live.action ? shown.action : template.action,
    doneWhen: template.doneWhen === live.doneWhen ? shown.doneWhen : template.doneWhen,
    notes: sameNotes ? shown.notes : [...template.notes],
    focusPrompt: template.focusPrompt === live.focusPrompt ? shown.focusPrompt : template.focusPrompt,
    stagePrompt: template.stagePrompt === live.stagePrompt ? shown.stagePrompt : template.stagePrompt,
    minimum: {
      ...template.minimum,
      text: template.minimum.text === live.minimum.text ? shown.minimum.text : template.minimum.text,
      indicators: template.minimum.indicators?.map(presentStoredIndicator),
    },
    indicators: template.indicators.map(presentStoredIndicator),
    shortActionTitle: template.action === live.action ? shown.shortActionTitle : template.title,
  };
}

export function presentGoals<T extends { id: string; label: string }>(goals: T[]): T[] {
  return goals.map((goal) => ({ ...goal, label: GOAL_LABELS[goal.id] ?? goal.label }));
}

export function presentReadingView<T extends {
  id: string;
  status?: string;
  recognition?: string | null;
  interpretation: string;
  question: string;
  asksFocus?: string | null;
}>(reading: T): T {
  const copy = READING_COPY[reading.id];
  if (!copy) return reading;
  const question = copy.question ?? READING_CONFIRM_QUESTION;
  return {
    ...reading,
    interpretation: copy.interpretation,
    question,
    asksFocus: copy.asksFocus ?? reading.asksFocus,
  };
}

export function presentModifiers(territory: string, modifiers: Modifiers): Modifiers {
  return {
    suggestMinimum: modifiers.suggestMinimum
      ? { ...modifiers.suggestMinimum, because: MODIFIER_BECAUSE[territory] ?? modifiers.suggestMinimum.because }
      : null,
    environmentAlternative: modifiers.environmentAlternative && territory === 'MENTALIDAD'
      ? { ...modifiers.environmentAlternative, text: ENVIRONMENT_TEXT }
      : modifiers.environmentAlternative,
  };
}

const BRIEF_BY_ACTION = new Map<string, string>();
for (const [id, row] of Object.entries(TEMPLATE_COPY)) {
  BRIEF_BY_ACTION.set(row.action, row.shortActionTitle);
  const live = CANONICAL.get(id);
  if (live) BRIEF_BY_ACTION.set(live.action, row.shortActionTitle);
}

/** Nombre breve si el texto coincide con la acción sugerida del catálogo; si no, se conserva el título guardado. */
export function briefActionTitle(storedTitle: string, templateId?: string): string {
  if (templateId) {
    const live = CANONICAL.get(templateId);
    const copy = TEMPLATE_COPY[templateId];
    if (live && copy && storedTitle === live.action) return copy.shortActionTitle;
    if (copy && storedTitle === copy.action) return copy.shortActionTitle;
  }
  return BRIEF_BY_ACTION.get(storedTitle) ?? storedTitle;
}

export const PRESENTATION_TEMPLATE_IDS = Object.keys(TEMPLATE_COPY);
