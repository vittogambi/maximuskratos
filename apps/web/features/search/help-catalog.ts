export type HelpCategory = 'day' | 'week' | 'development';

export type HelpSurface = 'home' | 'calendar' | 'habitual' | 'plans' | 'explore';

export type HelpContext = {
  foundationAllowed: boolean;
  draftPlanHref: string | null;
  surface: HelpSurface;
  weekForecast?: boolean;
  weekNeedsPrepare?: boolean;
};

export type HelpTopic = {
  id: string;
  commandId: string;
  category: HelpCategory;
  question: string;
  answer: string;
  terms: string[];
  surfaces: HelpSurface[];
  relatedCommandIds?: string[];
  detail?: 'method';
  available: (ctx: HelpContext) => boolean;
};

export const HELP_CATEGORY_LABEL: Record<HelpCategory, string> = {
  day: 'Tu día',
  week: 'Tu semana',
  development: 'Tu desarrollo',
};

export const HELP_CATEGORY_ORDER: Record<HelpSurface, HelpCategory[]> = {
  home: ['day', 'week', 'development'],
  calendar: ['week', 'day'],
  habitual: ['week'],
  plans: ['development'],
  explore: ['development'],
};

export const HELP_SURFACE_LABEL: Partial<Record<HelpSurface, string>> = {
  explore: 'Explorar',
  habitual: 'Rutina habitual',
  calendar: 'Calendario',
  plans: 'Planes',
};

const onSurfaces = (surfaces: HelpSurface[]) => (ctx: HelpContext) => surfaces.includes(ctx.surface);

export const HELP_CATALOG: HelpTopic[] = [
  {
    id: 'log-schedule',
    commandId: 'help-log-schedule',
    category: 'day',
    question: '¿Cómo registro una actividad?',
    answer: 'Registra lo que hiciste para dejar constancia de lo ocurrido, aunque no estuviera previsto en tu calendario.',
    terms: ['registrar', 'registro', 'hice', 'anotar', 'actividad', 'ocurrio'],
    surfaces: ['home', 'calendar'],
    relatedCommandIds: ['log-activity'],
    available: (ctx) => ctx.foundationAllowed && onSurfaces(['home', 'calendar'])(ctx),
  },
  {
    id: 'schedule-session',
    commandId: 'help-schedule-session',
    category: 'day',
    question: '¿Cómo agendo una sesión?',
    answer: 'Elige una sesión pendiente y asígnale un día y una hora en tu calendario.',
    terms: ['agendar', 'programar', 'sesion', 'hora', 'calendario'],
    surfaces: ['home', 'calendar'],
    relatedCommandIds: ['schedule-session'],
    available: (ctx) => ctx.foundationAllowed && onSurfaces(['home', 'calendar'])(ctx),
  },
  {
    id: 'write-reflection',
    commandId: 'help-write-reflection',
    category: 'day',
    question: '¿Dónde guardo una reflexión?',
    answer: 'Escribe una reflexión desde Inicio. Podrás volver a consultarla en Mi recorrido.',
    terms: ['reflexion', 'nota', 'diario', 'escribir'],
    surfaces: ['home'],
    relatedCommandIds: ['write-reflection'],
    available: (ctx) => ctx.foundationAllowed && ctx.surface === 'home',
  },
  {
    id: 'routine-week',
    commandId: 'help-routine-week',
    category: 'week',
    question: '¿Qué diferencia hay entre calendario y rutina habitual?',
    answer:
      'La rutina reúne lo que se repite. El calendario organiza tus actividades en fechas concretas. Editar una actividad del calendario no cambia automáticamente tu rutina.',
    terms: ['rutina', 'habitual', 'calendario', 'semana', 'diferencia'],
    surfaces: ['home', 'calendar', 'habitual'],
    relatedCommandIds: ['edit-routine'],
    available: (ctx) => onSurfaces(['home', 'calendar', 'habitual'])(ctx),
  },
  {
    id: 'add-to-routine',
    commandId: 'help-add-to-routine',
    category: 'week',
    question: '¿Cómo añado una actividad a mi rutina?',
    answer: 'En Rutina habitual, selecciona Añadir actividad y define cuándo o con qué frecuencia se repite.',
    terms: ['incorporar', 'anadir', 'rutina', 'habitual', 'actividad', 'repetir'],
    surfaces: ['home', 'calendar', 'habitual'],
    relatedCommandIds: ['edit-routine'],
    available: (ctx) => ctx.foundationAllowed && onSurfaces(['home', 'calendar', 'habitual'])(ctx),
  },
  {
    id: 'routine-territories',
    commandId: 'help-routine-territories',
    category: 'week',
    question: '¿Qué relación tiene mi rutina con los ámbitos de Mi vida?',
    answer:
      'Tu rutina reúne las actividades que forman parte de tus días. Los ámbitos te ayudan a comprender y desarrollar distintos aspectos de tu vida. Puedes vincular una actividad a un ámbito cuando esa relación tenga sentido para ti.',
    terms: ['rutina', 'ambito', 'vida', 'vincular', 'mentalidad', 'relaciones', 'finanzas', 'salud', 'categoria'],
    surfaces: ['home', 'calendar', 'habitual', 'explore'],
    relatedCommandIds: ['edit-routine', 'explore-life'],
    available: (ctx) => ctx.foundationAllowed && onSurfaces(['home', 'calendar', 'habitual', 'explore'])(ctx),
  },
  {
    id: 'week-forecast',
    commandId: 'help-week-forecast',
    category: 'week',
    question: '¿Qué significa una semana en previsión?',
    answer: 'Las actividades muestran lo previsto a partir de tu rutina. Aún no representan registros de lo que realmente ocurrió.',
    terms: ['prevision', 'proyeccion', 'semana', 'futura'],
    surfaces: ['home', 'calendar'],
    available: (ctx) =>
      ctx.foundationAllowed &&
      (ctx.surface === 'home' || (ctx.surface === 'calendar' && Boolean(ctx.weekForecast))),
  },
  {
    id: 'unplaced-sessions',
    commandId: 'help-unplaced-sessions',
    category: 'week',
    question: '¿Qué son las sesiones por ubicar?',
    answer: 'Son sesiones pendientes de asignar a un día y una hora. Puedes organizarlas desde Por ubicar.',
    terms: ['ubicar', 'pendiente', 'sesion', 'horario', 'sin hora'],
    surfaces: ['home', 'calendar'],
    relatedCommandIds: ['schedule-session'],
    available: (ctx) => ctx.foundationAllowed && onSurfaces(['home', 'calendar'])(ctx),
  },
  {
    id: 'prepare-week',
    commandId: 'help-prepare-week',
    category: 'week',
    question: '¿Cómo preparo mi semana?',
    answer:
      'Si Inicio muestra Preparar semana, úsalo para crear las sesiones de estas fechas. Al abrir Semana de la semana actual, las sesiones también se crean cuando ya tienes actividades en tu rutina.',
    terms: ['preparar', 'semana', 'abrir'],
    surfaces: ['home', 'calendar'],
    relatedCommandIds: ['nav-week'],
    available: (ctx) => ctx.foundationAllowed && Boolean(ctx.weekNeedsPrepare) && onSurfaces(['home', 'calendar'])(ctx),
  },
  {
    id: 'design',
    commandId: 'help-design',
    category: 'development',
    question: '¿Cómo empiezo un cambio?',
    answer: 'Diseña un plan que conecte aquello que quieres conseguir con acciones concretas.',
    terms: ['disenar', 'plan', 'cambio', 'empezar'],
    surfaces: ['home', 'plans'],
    relatedCommandIds: ['continue-design', 'design-change'],
    available: (ctx) => ctx.foundationAllowed && onSurfaces(['home', 'plans'])(ctx),
  },
  {
    id: 'mk-method',
    commandId: 'help-mk-method',
    category: 'development',
    question: '¿Cómo se conectan Espíritu, Mente y Cuerpo?',
    answer:
      'Espíritu orienta tus decisiones.\nMente te ayuda a comprender y diseñar cambios.\nCuerpo lleva esos cambios a la práctica.',
    terms: ['metodo', 'human mastery', 'espiritu', 'mente', 'cuerpo', 'pilares', 'conectan'],
    surfaces: ['home', 'explore'],
    detail: 'method',
    available: (ctx) => ctx.foundationAllowed && onSurfaces(['home', 'explore'])(ctx),
  },
  {
    id: 'memory',
    commandId: 'help-memory',
    category: 'development',
    question: '¿Dónde encuentro mi historia?',
    answer: 'En Mi recorrido puedes consultar tus planes, revisiones y reflexiones guardadas.',
    terms: ['historia', 'recorrido', 'memoria', 'reflexiones'],
    surfaces: ['home', 'explore'],
    relatedCommandIds: ['memory'],
    available: (ctx) => ctx.foundationAllowed && onSurfaces(['home', 'explore'])(ctx),
  },
  {
    id: 'explore-life',
    commandId: 'help-explore-life',
    category: 'development',
    question: '¿Cómo exploro un ámbito de mi vida?',
    answer: 'En Explorar, elige Mentalidad, Relaciones, Finanzas o Salud física y profundiza en aquello que quieras comprender.',
    terms: ['ambito', 'explorar', 'vida', 'mentalidad', 'relaciones', 'finanzas', 'salud'],
    surfaces: ['home', 'explore'],
    relatedCommandIds: ['explore-life'],
    available: (ctx) => ctx.foundationAllowed && onSurfaces(['home', 'explore'])(ctx),
  },
];

export const HELP_TOPICS: Record<string, { title: string; body: string }> = Object.fromEntries(
  HELP_CATALOG.map((topic) => [topic.id, { title: topic.question, body: topic.answer.replace(/\n/g, ' ') }]),
);

export function helpTopicById(id: string): HelpTopic | undefined {
  return HELP_CATALOG.find((topic) => topic.id === id);
}

export function availableHelpTopics(ctx: HelpContext): HelpTopic[] {
  return HELP_CATALOG.filter((topic) => topic.available(ctx));
}

export function searchableHelpTopics(ctx: HelpContext): HelpTopic[] {
  return HELP_CATALOG.filter((topic) => topic.surfaces.some((surface) => topic.available({ ...ctx, surface })));
}
