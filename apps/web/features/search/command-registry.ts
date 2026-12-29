import { HELP_CATALOG } from './help-catalog';
import { matchesSearch, searchScore } from './search-match';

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
  weekNeedsPrepare?: boolean;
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
    href: '/explorar/profundizar',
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
  ...HELP_CATALOG.map((topic) => ({
    id: topic.commandId,
    group: 'Ayuda' as const,
    title: topic.question,
    hint: topic.answer.replace(/\n/g, ' '),
    helpId: topic.id,
    terms: ['ayuda', ...topic.terms],
    available: (ctx: SearchContext) =>
      topic.available({
        ...ctx,
        surface: 'home',
        weekNeedsPrepare: ctx.weekNeedsPrepare,
      }),
  })),
];

export { HELP_TOPICS } from './help-catalog';

export function resolveCommandHref(command: SearchCommand, ctx: SearchContext): string | null {
  if (command.id === 'continue-design') return ctx.draftPlanHref;
  return command.href ?? null;
}

export function filterCommands(query: string, ctx: SearchContext): SearchCommand[] {
  const available = SEARCH_COMMANDS.filter((command) => command.available(ctx));
  if (!query.trim()) return available;
  return available
    .map((command) => ({
      command,
      score: searchScore(query, command.title, command.terms, [command.hint]),
      matched: matchesSearch(query, [command.title, command.hint, ...command.terms]),
    }))
    .filter((entry) => entry.matched)
    .sort((a, b) => b.score - a.score || a.command.title.localeCompare(b.command.title, 'es'))
    .map((entry) => entry.command);
}

export function groupCommands(commands: SearchCommand[]): Array<{ group: SearchGroup; items: SearchCommand[] }> {
  const order: SearchGroup[] = ['Acciones', 'Navegación', 'Autoconocimiento', 'Planes', 'Ayuda'];
  return order
    .map((group) => ({ group, items: commands.filter((command) => command.group === group) }))
    .filter((entry) => entry.items.length > 0);
}
