import type { MemberIntelligenceView } from '@/lib/journey-api';
import { SHOW_GENERAL_ALIGNMENT } from '@/lib/product-phase';
import { formatFocusArea, type FocusArea } from '@/lib/week-plan-api';

const FOCUS: ReadonlySet<string> = new Set(['REST_BODY', 'TASKS', 'RELATIONSHIPS', 'MONEY', 'PERSONAL_SPACE']);

export type ComposedAction = {
  label: string;
  href: string | null;
  kind: 'navigate' | 'save-cut';
};

export type ComposedProfile = {
  headline: string;
  headlineVariant: 'editorial' | 'personal';
  support: string;
  primary: ComposedAction;
  secondary: { label: string; href: string } | null;
  primaryInExplorationWidget: boolean;
  showExplorationWidget: boolean;
  showKnowing: boolean;
  showMatrix: boolean;
  showEvolution: boolean;
  showPurposeWork: boolean;
  readOnlyNote: string | null;
};

function focusLabel(area: string | null | undefined): string | null {
  if (!area || !FOCUS.has(area)) return null;
  return formatFocusArea(area as FocusArea);
}

function formatDay(iso: string): string {
  const dt = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(dt);
}

function questionTotals(data: MemberIntelligenceView) {
  return data.territories.reduce(
    (sum, row) => ({
      settled: sum.settled + row.coverage.settled,
      required: sum.required + row.coverage.required,
      exceptions: sum.exceptions + row.coverage.exceptions,
      exploredNames: row.coverage.settled > 0 ? [...sum.exploredNames, row.label] : sum.exploredNames,
    }),
    { settled: 0, required: 0, exceptions: 0, exploredNames: [] as string[] },
  );
}

function exploredTerritoriesPhrase(names: string[]): string {
  if (names.length === 0) return 'Puedes continuar tu exploración cuando quieras.';
  if (names.length === 1) return `Has empezado a explorar ${names[0]}.`;
  if (names.length === 2) return `Has empezado a explorar ${names[0]} y ${names[1]}.`;
  const last = names[names.length - 1];
  return `Has empezado a explorar ${names.slice(0, -1).join(', ')} y ${last}.`;
}

function workedPurpose(data: MemberIntelligenceView) {
  return (data.purposeSheet ?? []).filter(
    (row) => row.stage !== 'Sin trabajo documentado' || row.meaning || row.matters || row.change || row.link || row.evidence,
  );
}

export function composeMasterProfile(data: MemberIntelligenceView): ComposedProfile {
  const profile = data.profile;
  const life = data.life;
  const canWrite = data.access?.canWritePlansAndRecords !== false;
  const readOnlyNote =
    data.access?.canWritePlansAndRecords === false
      ? data.access.reason || 'Tu membresía permite consultar tu historia. Los cambios quedan pausados.'
      : null;

  const questions = questionTotals(data);
  const hasAnswers = data.alignment.coverage.eligible > 0 || questions.settled > 0;
  const purposeRows = workedPurpose(data);
  const hasDeclaredDirection = Boolean(life?.direction?.statement || life?.direction?.desiredChange);
  const hasPurpose = purposeRows.length > 0 || hasDeclaredDirection;
  const focusPlan = life?.activePlans.find((plan) => plan.isFocus) ?? life?.activePlans[0] ?? null;
  const hasPlans = Boolean(focusPlan) || data.territories.some((row) => row.activePlans > 0);
  const hasWeek = Boolean(life?.week);
  const hasCuts = (data.reevaluation.snapshots?.length ?? 0) > 0 || (data.territoryCuts?.length ?? 0) > 0;
  const showEvolution = hasCuts || data.organizationHistory.length > 0 || (data.outcomeHistory?.length ?? 0) > 0;
  const showMatrix = (data.matrix ?? []).some((cell) => cell.state === 'CON_INFORMACION' || cell.state === 'PARCIAL');
  const pause = life?.pause ?? null;

  let headline = 'Conócete. A tu ritmo.';
  let headlineVariant: 'editorial' | 'personal' = 'personal';
  let support = profile?.reason ?? 'Tu espacio personal reúne lo que ya documentaste.';
  let primary: ComposedAction = {
    label: profile?.next.label ?? 'Explorar un ámbito',
    href: profile?.next.href ?? '/diagnostico',
    kind: profile?.next.action === 'SAVE_GLOBAL_CUT' ? 'save-cut' : 'navigate',
  };
  let secondary: { label: string; href: string } | null = null;
  let primaryInExplorationWidget = false;

  if (profile?.state === 'NEW' && !hasDeclaredDirection && !hasWeek && !hasPlans && !hasPurpose && !pause) {
    headline = 'Tu punto de partida';
    support = 'Todavía no hay una exploración.';
    primary = { label: 'Planificar acciones', href: '/semana/organizar', kind: 'navigate' };
    secondary = { label: 'Comenzar cuestionario', href: '/diagnostico' };
  } else if (pause && !hasAnswers && profile?.state !== 'RECENT_CHANGE') {
    headline = `Tu historial sigue aquí desde el ${formatDay(pause.weekStart)}.`;
    support = 'Volver no exige repetir el cuestionario. Puedes retomar tu semana o explorar un ámbito.';
    primary = { label: 'Ver esa semana', href: `/semana?semana=${pause.weekStart}`, kind: 'navigate' };
    secondary = { label: 'Comenzar cuestionario', href: '/diagnostico' };
  } else if (!hasAnswers && hasWeek && !hasPlans && !hasPurpose) {
    const area = focusLabel(life?.week?.focusArea);
    headline = area ? `Esta semana tu prioridad es ${area}` : 'Ya diste estructura a tu semana';
    support = life?.week?.focusNote
      ? life.week.focusNote
      : 'Puedes seguir desde tu agenda o explorar un ámbito cuando quieras.';
    primary = { label: 'Abrir la semana', href: `/semana?semana=${life!.week!.weekStart}`, kind: 'navigate' };
    secondary = { label: 'Comenzar cuestionario', href: '/diagnostico' };
  } else if (!hasAnswers && hasPlans && !hasPurpose) {
    headline = focusPlan ? `Estás trabajando en «${focusPlan.title}»` : 'Tienes un cambio en marcha';
    support = 'Tu plan avanza a su propio ritmo. Explorar un ámbito es opcional.';
    primary = { label: 'Ver el plan', href: focusPlan ? `/planes/${focusPlan.id}` : '/planes', kind: 'navigate' };
    secondary = { label: 'Comenzar cuestionario', href: '/diagnostico' };
  } else if (hasPurpose && !hasAnswers) {
    if (life?.direction?.statement) {
      headline = life.direction.statement;
      headlineVariant = 'editorial';
    } else {
      headline = 'Tu hoja de propósito está en marcha.';
    }
    support = life?.direction?.desiredChange
      ? life.direction.desiredChange
      : 'Puedes avanzar en cualquier componente a tu ritmo.';
    primary = { label: 'Abrir la hoja de propósito', href: '/proposito/hoja', kind: 'navigate' };
    secondary = focusPlan
      ? { label: 'Ver el plan en marcha', href: `/planes/${focusPlan.id}` }
      : { label: 'Ver mi dirección', href: '/proposito' };
  } else if (profile?.state === 'COMPLETE' && profile.next.action === 'SAVE_GLOBAL_CUT') {
    headline =
      SHOW_GENERAL_ALIGNMENT && data.alignment.general != null
        ? `Tu lectura global marca ${Math.round(data.alignment.general)} de 100.`
        : 'Tu lectura personal está lista.';
    support = 'Guardar esta lectura la deja disponible en tu recorrido para compararla más adelante.';
    primary = canWrite
      ? { label: 'Guardar mi lectura actual', href: null, kind: 'save-cut' }
      : { label: 'Consultar tu historia', href: '/memoria', kind: 'navigate' };
    secondary = canWrite ? { label: 'Revisar un ámbito', href: '/perfil/reevaluar' } : null;
  } else if (hasAnswers && data.alignment.general == null) {
    if (hasDeclaredDirection && life?.direction?.statement) {
      headline = life.direction.statement;
      headlineVariant = 'editorial';
      support = exploredTerritoriesPhrase(questions.exploredNames);
    } else {
      headline = 'Tu exploración está en marcha.';
      support = exploredTerritoriesPhrase(questions.exploredNames);
    }
    primary = {
      label: 'Continuar cuestionario',
      href: profile?.next.href ?? '/diagnostico',
      kind: 'navigate',
    };
    primaryInExplorationWidget = questions.required > 0;
    secondary = null;
  } else if (profile) {
    if (hasDeclaredDirection && life?.direction?.statement) {
      headline = life.direction.statement;
      headlineVariant = 'editorial';
    } else {
      headline = profile.reason;
    }
    support = profile.next.reason;
    primary = {
      label: profile.next.label,
      href: profile.next.action === 'SAVE_GLOBAL_CUT' ? null : profile.next.href,
      kind: profile.next.action === 'SAVE_GLOBAL_CUT' ? 'save-cut' : 'navigate',
    };
  }

  if (primary.kind === 'save-cut' && !canWrite) {
    primary = { label: 'Consultar tu historia', href: '/memoria', kind: 'navigate' };
    secondary = null;
  }
  if (secondary && (secondary.href === primary.href || secondary.label === primary.label)) {
    secondary = null;
  }

  const showExplorationWidget = hasAnswers && questions.required > 0;

  return {
    headline,
    headlineVariant,
    support,
    primary,
    secondary,
    primaryInExplorationWidget,
    showExplorationWidget,
    showKnowing: hasAnswers,
    showMatrix,
    showEvolution,
    showPurposeWork: purposeRows.length > 0 && !hasAnswers,
    readOnlyNote,
  };
}
