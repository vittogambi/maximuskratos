import { foldSearch } from '@/lib/life/catalog';

export type SearchGroup = 'Acciones' | 'Navegación' | 'Autoconocimiento' | 'Planes' | 'Ayuda';

export type SearchCommand = {
  id: string;
  group: SearchGroup;
  title: string;
  hint: string;
  href?: string;
  helpId?: string;
  terms: string[];
  available: (ctx: SearchContext) => boolean;
};

export type SearchContext = {
  foundationAllowed: boolean;
  draftPlanHref: string | null;
};

export const SEARCH_COMMANDS: SearchCommand[] = [
  {
    id: 'log-activity',
    group: 'Acciones',
    title: 'Registrar actividad',
    hint: 'Anota lo que ya ocurrió',
    href: '/panel?accion=registrar',
    terms: ['registrar', 'registro', 'anotar', 'hice', 'actividad'],
    available: (ctx) => ctx.foundationAllowed,
  },
  {
    id: 'schedule-session',
    group: 'Acciones',
    title: 'Agendar sesión',
    hint: 'Pon fecha a una sesión que ya existe',
    href: '/semana?vista=reloj&programar=1',
    terms: ['programar', 'agendar', 'hora', 'sesion', 'calendario'],
    available: (ctx) => ctx.foundationAllowed,
  },
  {
    id: 'export-calendar',
    group: 'Acciones',
    title: 'Exportar calendario',
    hint: 'Descarga las sesiones de esta semana',
    href: '/semana?exportar=1',
    terms: ['exportar', 'calendario', 'ics', 'descargar semana'],
    available: (ctx) => ctx.foundationAllowed,
  },
  {
    id: 'edit-routine',
    group: 'Acciones',
    title: 'Editar rutina',
    hint: 'Cambia lo que se repite cada semana',
    href: '/semana?vista=habitual',
    terms: ['rutina', 'habitual', 'editar rutina', 'semana tipo'],
    available: (ctx) => ctx.foundationAllowed,
  },
  {
    id: 'write-reflection',
    group: 'Acciones',
    title: 'Escribir reflexión',
    hint: 'Deja una nota del día',
    href: '/panel?accion=reflexion',
    terms: ['reflexion', 'nota', 'escribir', 'diario'],
    available: (ctx) => ctx.foundationAllowed,
  },
  {
    id: 'design-change',
    group: 'Planes',
    title: 'Diseñar un cambio',
    hint: 'Empieza un plan propio o adapta una plantilla',
    href: '/disenar',
    terms: ['disenar', 'plan', 'cambio', 'plantilla'],
    available: (ctx) => ctx.foundationAllowed && !ctx.draftPlanHref,
  },
  {
    id: 'continue-design',
    group: 'Planes',
    title: 'Continuar diseño',
    hint: 'Retoma el plan que dejaste en curso',
    href: undefined,
    terms: ['continuar', 'borrador', 'diseno', 'plan'],
    available: (ctx) => ctx.foundationAllowed && Boolean(ctx.draftPlanHref),
  },
  {
    id: 'nav-home',
    group: 'Navegación',
    title: 'Inicio',
    hint: 'Tu día y las acciones de ahora',
    href: '/panel',
    terms: ['inicio', 'hoy', 'panel'],
    available: (ctx) => ctx.foundationAllowed,
  },
  {
    id: 'nav-week',
    group: 'Navegación',
    title: 'Consultar Semana',
    hint: 'Fechas concretas de esta semana',
    href: '/semana',
    terms: ['semana', 'calendario', 'agenda'],
    available: (ctx) => ctx.foundationAllowed,
  },
  {
    id: 'nav-plans',
    group: 'Planes',
    title: 'Planes',
    hint: 'Tus cambios en curso',
    href: '/planes',
    terms: ['planes', 'cambios'],
    available: (ctx) => ctx.foundationAllowed,
  },
  {
    id: 'explore-life',
    group: 'Autoconocimiento',
    title: 'Explorar un ámbito',
    hint: 'Mentalidad, Finanzas, Relaciones y Salud física',
    href: '/explorar',
    terms: ['ambito', 'mi vida', 'explorar', 'mentalidad', 'finanzas', 'relaciones', 'salud'],
    available: (ctx) => ctx.foundationAllowed,
  },
  {
    id: 'master-profile',
    group: 'Autoconocimiento',
    title: 'Consultar Perfil Maestro',
    hint: 'Lo que ya respondiste y descubriste',
    href: '/perfil',
    terms: ['perfil', 'maestro', 'resultados'],
    available: (ctx) => ctx.foundationAllowed,
  },
  {
    id: 'memory',
    group: 'Autoconocimiento',
    title: 'Abrir Mi recorrido',
    hint: 'Tu historia, planes y reflexiones guardadas',
    href: '/memoria',
    terms: ['recorrido', 'memoria', 'historia'],
    available: (ctx) => ctx.foundationAllowed,
  },
  {
    id: 'direction',
    group: 'Autoconocimiento',
    title: 'Mi dirección',
    hint: 'Lo que estás construyendo',
    href: '/proposito',
    terms: ['direccion', 'proposito'],
    available: (ctx) => ctx.foundationAllowed,
  },
  {
    id: 'ikigai',
    group: 'Autoconocimiento',
    title: 'Explorar IKIGAI',
    hint: 'Una sesión propia de propósito',
    href: '/ikigai/empezar',
    terms: ['ikigai', 'proposito'],
    available: (ctx) => ctx.foundationAllowed,
  },
  {
    id: 'diagnostic',
    group: 'Autoconocimiento',
    title: 'Continuar el cuestionario',
    hint: 'Sigue desde donde lo dejaste',
    href: '/diagnostico',
    terms: ['cuestionario', 'diagnostico', 'preguntas'],
    available: (ctx) => ctx.foundationAllowed,
  },
  {
    id: 'foundation',
    group: 'Navegación',
    title: 'Configura tu rutina',
    hint: 'Termina Fundación para entrar al resto',
    href: '/fundacion',
    terms: ['fundacion', 'rutina', 'empezar'],
    available: (ctx) => !ctx.foundationAllowed,
  },
  {
    id: 'help-routine-week',
    group: 'Ayuda',
    title: 'Rutina habitual y Semana',
    hint: 'Qué se repite y qué ocurre en fechas concretas',
    helpId: 'routine-week',
    terms: ['ayuda', 'rutina', 'semana', 'diferencia'],
    available: () => true,
  },
  {
    id: 'help-log-schedule',
    group: 'Ayuda',
    title: 'Registrar y agendar',
    hint: 'Anotar lo que ocurrió no es poner una hora',
    helpId: 'log-schedule',
    terms: ['ayuda', 'registrar', 'programar', 'agendar'],
    available: () => true,
  },
  {
    id: 'help-prepare-week',
    group: 'Ayuda',
    title: 'Preparar la semana',
    hint: 'Cómo pasar de la rutina a estas fechas',
    helpId: 'prepare-week',
    terms: ['ayuda', 'preparar', 'semana'],
    available: (ctx) => ctx.foundationAllowed,
  },
  {
    id: 'help-design',
    group: 'Ayuda',
    title: 'Diseñar un cambio',
    hint: 'Cómo se arma un plan',
    helpId: 'design',
    terms: ['ayuda', 'disenar', 'plan'],
    available: (ctx) => ctx.foundationAllowed,
  },
  {
    id: 'help-profile',
    group: 'Ayuda',
    title: 'Qué reúne el Perfil Maestro',
    hint: 'Respuestas y lecturas, no un plan',
    helpId: 'profile',
    terms: ['ayuda', 'perfil'],
    available: (ctx) => ctx.foundationAllowed,
  },
  {
    id: 'help-memory',
    group: 'Ayuda',
    title: 'Dónde está tu recorrido',
    hint: 'Historia personal y reflexiones guardadas',
    helpId: 'memory',
    terms: ['ayuda', 'recorrido'],
    available: (ctx) => ctx.foundationAllowed,
  },
];

export const HELP_TOPICS: Record<string, { title: string; body: string }> = {
  'routine-week': {
    title: 'Rutina habitual y Semana',
    body: 'La rutina habitual es lo que se repite. Semana muestra esas actividades en fechas concretas. Un cambio en Semana no reescribe la rutina, salvo que lo edites ahí.',
  },
  'log-schedule': {
    title: 'Registrar y agendar',
    body: 'Registrar anota lo que ocurrió. Agendar sesión pone fecha y hora a una sesión que ya existe. Añadir a mi rutina incorpora una actividad que se repetirá.',
  },
  'prepare-week': {
    title: 'Preparar la semana',
    body: 'Si ves tu rutina habitual en Inicio, puedes preparar la semana para trabajar sobre estas fechas. Hasta entonces, mirar el día no crea sesiones nuevas.',
  },
  design: {
    title: 'Diseñar un cambio',
    body: 'Diseñar arma un plan con un resultado y acciones. Si dejaste un diseño a medias, Continuar diseño te lleva de vuelta a ese borrador.',
  },
  profile: {
    title: 'Qué reúne el Perfil Maestro',
    body: 'El Perfil Maestro reúne tus respuestas y lecturas. No crea un plan ni marca actividades como hechas.',
  },
  memory: {
    title: 'Dónde está tu recorrido',
    body: 'Mi recorrido guarda la historia de planes, revisiones y reflexiones. Ábrelo desde la navegación o desde esta búsqueda.',
  },
};

export function resolveCommandHref(command: SearchCommand, ctx: SearchContext): string | null {
  if (command.id === 'continue-design') return ctx.draftPlanHref;
  return command.href ?? null;
}

export function filterCommands(query: string, ctx: SearchContext): SearchCommand[] {
  const available = SEARCH_COMMANDS.filter((command) => command.available(ctx));
  const needle = foldSearch(query);
  if (!needle) return available;
  return available.filter((command) => {
    const haystack = foldSearch([command.title, command.hint, ...command.terms].join(' '));
    return haystack.includes(needle);
  });
}

export function groupCommands(commands: SearchCommand[]): Array<{ group: SearchGroup; items: SearchCommand[] }> {
  const order: SearchGroup[] = ['Acciones', 'Navegación', 'Autoconocimiento', 'Planes', 'Ayuda'];
  return order
    .map((group) => ({ group, items: commands.filter((command) => command.group === group) }))
    .filter((entry) => entry.items.length > 0);
}
