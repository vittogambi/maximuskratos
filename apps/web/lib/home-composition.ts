import type { MatrixRow } from '@/lib/journey-api';
import type { WelcomeIntent } from '@/lib/welcome';
import type { MkIconConcept } from '@/components/ui/MkIcon';

export type HomePattern = 'fresh' | 'early' | 'daily' | 'history';

export type HomeWeekSignal = {
  draftOpen?: boolean;
  currentWeekOrganized?: boolean;
  reviewDueWeekStarts?: string[];
  primaryEntry?: string;
} | null;

function hasDiscoverySignal(row: MatrixRow): boolean {
  return row.discover.state !== 'NOT_STARTED' || row.discover.settled > 0;
}

function livePlan(row: MatrixRow): boolean {
  return Boolean(row.plan && row.plan.stage !== 'CLOSED');
}

function liveTerritory(row: MatrixRow): boolean {
  return hasDiscoverySignal(row) || livePlan(row);
}

export function signalCount(rows: MatrixRow[]): number {
  return rows.filter(liveTerritory).length;
}

/**
 * Patrón de presentación. No es un nivel ni una fase metodológica.
 * dashboardNextStep y continuidad@0.1 siguen decidiendo la acción principal.
 * Un plan cerrado no convierte en historial un trabajo que sigue vivo.
 */
export function homePattern(rows: MatrixRow[], week: HomeWeekSignal, direction: string | null): HomePattern {
  const stages = rows
    .map((row) => row.plan?.stage)
    .filter((stage): stage is NonNullable<typeof stage> => Boolean(stage));
  const reviewDue = (week?.reviewDueWeekStarts?.length ?? 0) > 0 || week?.primaryEntry === 'review_organization';
  if (reviewDue) return 'history';
  const active = stages.some((stage) => stage === 'ACTIVE' || stage === 'MAINTENANCE');
  if (week?.currentWeekOrganized || active) return 'daily';
  const started =
    Boolean(week?.draftOpen) ||
    week?.primaryEntry === 'resume_draft' ||
    stages.includes('PREPARING') ||
    stages.includes('PAUSED') ||
    rows.some(hasDiscoverySignal) ||
    Boolean(direction?.trim());
  if (started) return 'early';
  if (stages.includes('CLOSED')) return 'history';
  return 'fresh';
}

/**
 * La matriz aporta una vista transversal cuando hay cruce real de trabajo vivo:
 * - Dos o más ámbitos con descubrimiento o con un plan que no está cerrado.
 * - Dos o más planes en el recuento de un ámbito cuyo plan visible sigue vivo.
 * - Descubrimiento y plan vivo en el mismo ámbito.
 * Un plan cerrado no cuenta como ese cruce. planCount no separa cerrados de vivos
 * cuando el plan visible sigue abierto: ese caso no se puede corregir sin otro dato.
 * Nunca se abre en una cuenta nueva ni con un único punto aislado.
 */
export function matrixAddsContext(pattern: HomePattern, rows: MatrixRow[]): boolean {
  if (pattern === 'fresh') return false;
  const activeTerritories = rows.filter(liveTerritory).length;
  const totalPlans = rows.reduce((acc, row) => {
    if (!livePlan(row)) return acc;
    return acc + Math.max(row.planCount, 1);
  }, 0);
  const hasDiscoveryAndPlan = rows.some((row) => hasDiscoverySignal(row) && livePlan(row));
  return activeTerritories >= 2 || totalPlans >= 2 || hasDiscoveryAndPlan;
}

export type HomeEntryOption = {
  href: string;
  label: string;
  /** Frase corta sobre la acción. No repite el texto del botón. */
  kicker?: string;
  title: string;
  line: string;
  concept: MkIconConcept;
};

const ALL_HOME_TOOLS: readonly HomeEntryOption[] = [
  {
    href: '/semana/organizar',
    label: 'Organizar mi semana',
    title: 'Organizar mi semana',
    line: 'Haz espacio para tus compromisos y prioridades.',
    concept: 'plan.organizacion',
  },
  {
    href: '/disenar',
    label: 'Crear un plan',
    title: 'Crear un plan',
    line: 'Convierte un cambio que deseas en acciones concretas.',
    concept: 'tool.disenar',
  },
  {
    href: '/explorar',
    label: 'Conocerme mejor',
    title: 'Conocerme mejor',
    line: 'Explora los cuatro ámbitos de tu vida a tu ritmo.',
    concept: 'tool.exploracion',
  },
  {
    href: '/proposito',
    label: 'Definir mi dirección',
    title: 'Definir mi dirección',
    line: 'Escribe con tus palabras qué importa y hacia dónde vas.',
    concept: 'tool.direccion',
  },
  {
    href: '/ikigai/empezar',
    label: 'Explorar mi IKIGAI',
    title: 'Explorar mi IKIGAI',
    line: 'Reflexiona sobre lo que le da sentido a tu vida.',
    concept: 'tool.ikigai',
  },
];

export function freshPrimary(intent: WelcomeIntent | null | undefined): HomeEntryOption {
  switch (intent) {
    case 'change':
      return {
        href: '/disenar',
        label: 'Crear un plan',
        kicker: 'Tu primer paso',
        title: 'Convierte un cambio en un plan.',
        line: 'Escribe qué quieres mejorar y deja el borrador listo para continuar.',
        concept: 'tool.disenar',
      };
    case 'know':
      return {
        href: '/explorar',
        label: 'Elegir un ámbito',
        kicker: 'Tu primer paso',
        title: 'Mira un ámbito con calma.',
        line: 'Elige Mentalidad, Relaciones, Finanzas o Salud física y responde solo lo que quieras.',
        concept: 'tool.exploracion',
      };
    case 'direction':
      return {
        href: '/proposito',
        label: 'Definir mi dirección',
        kicker: 'Tu primer paso',
        title: 'Escribe hacia dónde vas.',
        line: 'Pon en tus palabras qué importa ahora. Puedes precisarlo cuando quieras.',
        concept: 'tool.direccion',
      };
    case 'explore':
      return {
        href: '/semana/organizar',
        label: 'Organizar mi semana',
        kicker: 'Tu punto de partida',
        title: 'Dale estructura a tu semana.',
        line: 'Organiza tus compromisos, protege tu descanso y haz espacio para tus prioridades.',
        concept: 'plan.organizacion',
      };
    case 'organize':
    default:
      return {
        href: '/semana/organizar',
        label: 'Organizar mi semana',
        kicker: 'Tu primer paso',
        title: 'Dale estructura a tu semana.',
        line: 'Organiza tus compromisos, protege tu descanso y haz espacio para tus prioridades.',
        concept: 'plan.organizacion',
      };
  }
}

export function freshAlternatives(intent: WelcomeIntent | null | undefined): HomeEntryOption[] {
  const primary = freshPrimary(intent).href;
  return ALL_HOME_TOOLS.filter((item) => item.href !== primary);
}

export type LifeHomeWeek = { href: string; label: string } | null;

export function lifeHomeWeekAction(input: {
  lifeEnabled: boolean;
  loading: boolean;
  foundationConfirmed: boolean;
}): LifeHomeWeek {
  if (!input.lifeEnabled) return { href: '/semana/organizar', label: 'Organizar mi semana' };
  if (input.loading) return null;
  if (input.foundationConfirmed) return { href: '/semana', label: 'Ver mi semana' };
  return { href: '/fundacion', label: 'Organizar mi semana' };
}

export function applyLifeWeekEntry(option: HomeEntryOption, week: LifeHomeWeek): HomeEntryOption | null {
  if (option.href !== '/semana/organizar' && option.href !== '/fundacion' && option.href !== '/semana') return option;
  if (!week) return null;
  return {
    ...option,
    href: week.href,
    label: week.label,
    title: week.href === '/semana' ? 'Tu semana ya está organizada.' : option.title,
    line: week.href === '/semana' ? 'Abre la rutina que confirmaste y ajústala cuando quieras.' : option.line,
    kicker: week.href === '/semana' ? 'Tu rutina habitual' : option.kicker,
  };
}

export function homeToolAlternatives(excludeHref: string | null | undefined): HomeEntryOption[] {
  const basePath = excludeHref ? excludeHref.split('?')[0] : null;
  return ALL_HOME_TOOLS.filter((item) => {
    if (!basePath) return true;
    if (basePath === item.href) return false;
    if (basePath.startsWith('/disenar/') && item.href === '/disenar') return false;
    if (basePath.startsWith('/semana') && (item.href === '/semana/organizar' || item.href === '/semana')) return false;
    if (basePath.startsWith('/ambito/') && item.href === '/explorar') return false;
    return true;
  });
}
