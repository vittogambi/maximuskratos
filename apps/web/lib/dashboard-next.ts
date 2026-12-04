import type { MatrixPlan, MatrixRow } from '@/lib/journey-api';
import { territoryDisplayLabel } from '@/lib/territory-ui-copy';

export type DashboardNext = {
  kind:
    | 'choose'
    | 'empty'
    | 'organized'
    | 'draft'
    | 'active'
    | 'maintenance'
    | 'review'
    | 'paused'
    | 'return'
    | 'closed'
    | 'records';
  eyebrow: string | null;
  title: string;
  description: string;
  primaryAction: string;
  primaryHref: string | null;
  secondaryAction: string | null;
  secondaryHref: string | null;
  meta: string | null;
  focusMatrix: boolean;
  planId: string | null;
  resumePaused: boolean;
  /** @deprecated use primaryAction */
  action: string;
  /** @deprecated use primaryHref */
  href: string | null;
};

type ReturnCue = {
  headline: string | null;
  protectedNote: string | null;
  daysAway: number | null;
  stage?: string | null;
  planId?: string | null;
} | null;

type NextInput = {
  reviewAt: string | null;
  weekStart?: string | null;
};

function firstPlan(rows: MatrixRow[], stage: MatrixPlan['stage']): MatrixPlan | null {
  return rows.find((row) => row.plan?.stage === stage)?.plan ?? null;
}

function rowForPlan(rows: MatrixRow[], planId: string | null | undefined): MatrixRow | null {
  if (!planId) return null;
  return rows.find((row) => row.plan?.id === planId) ?? null;
}

function needsReview(plan: MatrixPlan): boolean {
  return plan.week?.percentReason === 'NO_INFORMATION';
}

function nextLine(plan: MatrixPlan): string {
  if (plan.nextOccasion) return `Tu próxima acción es: ${plan.nextOccasion.title}.`;
  const dueUnmarked = plan.week?.dueUnmarked ?? 0;
  if (dueUnmarked === 1) return 'Te queda 1 acción sin registrar esta semana.';
  if (dueUnmarked > 1) return `Te quedan ${dueUnmarked} acciones sin registrar esta semana.`;
  return 'No tienes otra acción programada por ahora.';
}

const EMPTY_HOME_DESCRIPTION =
  'Empieza por un cambio que quieras intentar. Si aún no sabes cuál, las preguntas pueden ayudarte a elegir.';

function emptyHomeCard(rows: MatrixRow[]): DashboardNext {
  const allExplored = rows.length === 4 && rows.every((row) => row.discover.state === 'EXPLORED' && !row.plan);
  const started = rows.some((row) => row.discover.state === 'PARTIAL' || row.discover.state === 'EXPLORED' || row.discover.settled > 0);
  if (started && !allExplored) {
    return withLegacy({
      kind: 'choose',
      eyebrow: null,
      title: 'Tu perfil empieza a tomar forma',
      description: 'Puedes retomar las preguntas donde las dejaste.',
      primaryAction: 'Continuar mi exploración',
      primaryHref: '/diagnostico?alcance=general',
      secondaryAction: 'Organizar mi semana',
      secondaryHref: '/semana/organizar',
      meta: null,
      focusMatrix: false,
      planId: null,
      resumePaused: false,
    });
  }
  return withLegacy({
    kind: allExplored ? 'choose' : 'empty',
    eyebrow: null,
    title: allExplored ? '¿Qué te gustaría cambiar?' : '¿Por dónde quieres empezar?',
    description: allExplored
      ? EMPTY_HOME_DESCRIPTION
      : 'Puedes organizar la semana, crear un plan, explorar o mirar IKIGAI. Ninguno exige completar los otros.',
    primaryAction: 'Crear un plan',
    primaryHref: '/disenar',
    secondaryAction: allExplored ? 'Ver mis respuestas' : 'Explorar con preguntas',
    secondaryHref: allExplored ? '/proposito/respuestas' : '/diagnostico?alcance=general',
    meta: null,
    focusMatrix: false,
    planId: null,
    resumePaused: false,
  });
}

function weekEndIso(weekStart: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) return null;
  const [year, month, day] = weekStart.split('-').map(Number);
  const end = new Date(Date.UTC(year, month - 1, day));
  end.setUTCDate(end.getUTCDate() + 6);
  const monthText = String(end.getUTCMonth() + 1).padStart(2, '0');
  const dayText = String(end.getUTCDate()).padStart(2, '0');
  return `${end.getUTCFullYear()}-${monthText}-${dayText}`;
}

function reviewMeta(reviewAt: string | null, weekStart?: string | null): string | null {
  if (!reviewAt) return null;
  const label = civilDayLabel(reviewAt);
  if (!label) return null;
  const end = weekStart ? weekEndIso(weekStart) : null;
  if (end && reviewAt >= weekStart! && reviewAt <= end) return `Revisión de esta semana: ${label}`;
  return `Próxima revisión de este plan: ${label}`;
}

function withLegacy(next: Omit<DashboardNext, 'action' | 'href'>): DashboardNext {
  return {
    ...next,
    action: next.primaryAction,
    href: next.primaryHref,
  };
}

function activePresentation(
  plan: MatrixPlan,
  row: MatrixRow | null,
  reviewAt: string | null,
  weekStart: string | null | undefined,
  maintenance: boolean,
): DashboardNext {
  const territory = row?.label ?? 'Plan';
  return withLegacy({
    kind: maintenance ? 'maintenance' : 'active',
    eyebrow: maintenance ? `${territory} · Mantenimiento` : `${territory} · Plan activo`,
    title: 'Tu siguiente paso',
    description: nextLine(plan),
    primaryAction: 'Ir a mi semana',
    primaryHref: `/semana?planId=${encodeURIComponent(plan.id)}`,
    secondaryAction: 'Ver plan',
    secondaryHref: `/planes/${plan.id}`,
    meta: reviewMeta(reviewAt, weekStart),
    focusMatrix: false,
    planId: plan.id,
    resumePaused: false,
  });
}

/** Una sola orientación. El resto de decisiones sigue visible en la matriz. */
export type WeekPlanEntryHint = {
  draftOpen: boolean;
  currentWeekOrganized: boolean;
  reviewDueWeekStarts: string[];
  primaryEntry: 'organize' | 'resume_draft' | 'review_organization' | 'semana';
};

function weekOrganizePresentation(entry: WeekPlanEntryHint): DashboardNext | null {
  if (entry.primaryEntry === 'resume_draft') {
    return withLegacy({
      kind: 'draft',
      eyebrow: 'Tu semana',
      title: 'Tienes una semana en borrador',
      description: 'Puedes seguir con lo que ya anotaste.',
      primaryAction: 'Continuar organización',
      primaryHref: '/semana/organizar',
      secondaryAction: 'Ver semana',
      secondaryHref: '/semana',
      meta: null,
      focusMatrix: false,
      planId: null,
      resumePaused: false,
    });
  }
  if (entry.primaryEntry === 'review_organization') {
    return withLegacy({
      kind: 'review',
      eyebrow: 'Tu semana',
      title: 'Revisa la organización de tu semana',
      description: 'Mira qué te sirvió y qué ajustarías para la próxima.',
      primaryAction: 'Revisar organización',
      primaryHref: '/semana/organizacion',
      secondaryAction: 'Ver acciones',
      secondaryHref: '/semana',
      meta: null,
      focusMatrix: false,
      planId: null,
      resumePaused: false,
    });
  }
  return null;
}

export function dashboardNextStep(
  rows: MatrixRow[],
  retorno: ReturnCue,
  input: NextInput = { reviewAt: null },
  weekEntry?: WeekPlanEntryHint | null,
): DashboardNext {
  const reviewAt = input.reviewAt;
  const weekStart = input.weekStart;

  if (retorno?.stage === 'PAUSED' && retorno.planId) {
    const row = rowForPlan(rows, retorno.planId);
    return withLegacy({
      kind: 'paused',
      eyebrow: row?.label ? `${row.label} · Pausa` : 'Plan en pausa',
      title: retorno.headline || row?.plan?.title || 'Tu plan está en pausa',
      description: retorno.protectedNote || 'Puedes retomarlo cuando tenga sentido para ti.',
      primaryAction: 'Retomar el plan',
      primaryHref: null,
      secondaryAction: 'Ver plan',
      secondaryHref: `/planes/${retorno.planId}`,
      meta: null,
      focusMatrix: false,
      planId: retorno.planId,
      resumePaused: true,
    });
  }

  const focus = rows.find((row) => row.plan?.isFocus)?.plan ?? null;

  if (focus && (focus.stage === 'ACTIVE' || focus.stage === 'MAINTENANCE') && needsReview(focus)) {
    const row = rowForPlan(rows, focus.id);
    return withLegacy({
      kind: 'records',
      eyebrow: row?.label ? `${row.label} · Seguimiento` : 'Seguimiento',
      title: 'Hay acciones por revisar',
      description: `${focus.title} todavía no tiene el seguimiento completo.`,
      primaryAction: 'Revisar mi semana',
      primaryHref: `/semana?planId=${encodeURIComponent(focus.id)}`,
      secondaryAction: 'Ver plan',
      secondaryHref: `/planes/${focus.id}`,
      meta: reviewMeta(reviewAt),
      focusMatrix: false,
      planId: focus.id,
      resumePaused: false,
    });
  }

  if (focus?.stage === 'PAUSED') {
    const row = rowForPlan(rows, focus.id);
    return withLegacy({
      kind: 'paused',
      eyebrow: row?.label ? `${row.label} · Pausa` : null,
      title: 'Tu plan está en pausa',
      description: `${focus.title}. Puedes retomarlo cuando tenga sentido para ti.`,
      primaryAction: 'Retomar el plan',
      primaryHref: null,
      secondaryAction: 'Ver plan',
      secondaryHref: `/planes/${focus.id}`,
      meta: null,
      focusMatrix: false,
      planId: focus.id,
      resumePaused: true,
    });
  }

  if (focus && (focus.stage === 'ACTIVE' || focus.stage === 'MAINTENANCE')) {
    return activePresentation(focus, rowForPlan(rows, focus.id), reviewAt, weekStart, focus.stage === 'MAINTENANCE');
  }

  const review = rows.find((row) => row.plan && (row.plan.stage === 'ACTIVE' || row.plan.stage === 'MAINTENANCE') && needsReview(row.plan));
  if (review?.plan) {
    return withLegacy({
      kind: 'records',
      eyebrow: `${review.label} · Seguimiento`,
      title: 'Hay acciones por revisar',
      description: `${review.plan.title} todavía no tiene el seguimiento completo.`,
      primaryAction: 'Revisar mi semana',
      primaryHref: `/semana?planId=${encodeURIComponent(review.plan.id)}`,
      secondaryAction: 'Ver plan',
      secondaryHref: `/planes/${review.plan.id}`,
      meta: reviewMeta(reviewAt),
      focusMatrix: false,
      planId: review.plan.id,
      resumePaused: false,
    });
  }

  const active = firstPlan(rows, 'ACTIVE') ?? firstPlan(rows, 'MAINTENANCE');
  if (active) {
    return activePresentation(active, rowForPlan(rows, active.id), reviewAt, weekStart, active.stage === 'MAINTENANCE');
  }

  const paused = firstPlan(rows, 'PAUSED');
  if (paused) {
    const row = rowForPlan(rows, paused.id);
    return withLegacy({
      kind: 'paused',
      eyebrow: row?.label ? `${row.label} · Pausa` : null,
      title: 'Tu plan está en pausa',
      description: `${paused.title}. Puedes retomarlo cuando tenga sentido para ti.`,
      primaryAction: 'Ver plan',
      primaryHref: `/planes/${paused.id}`,
      secondaryAction: null,
      secondaryHref: null,
      meta: null,
      focusMatrix: false,
      planId: paused.id,
      resumePaused: false,
    });
  }

  const draft = firstPlan(rows, 'PREPARING');
  if (draft) {
    const row = rowForPlan(rows, draft.id);
    return withLegacy({
      kind: 'draft',
      eyebrow: row ? `${territoryDisplayLabel(row.territory)} · Borrador` : 'Borrador',
      title: draft.title?.trim() || 'Plan en diseño',
      description: '',
      primaryAction: 'Continuar diseño',
      primaryHref: `/disenar/${draft.id}`,
      secondaryAction: null,
      secondaryHref: null,
      meta: null,
      focusMatrix: false,
      planId: draft.id,
      resumePaused: false,
    });
  }

  const closed = firstPlan(rows, 'CLOSED');
  if (closed && rows.every((row) => !row.plan || row.plan.stage === 'CLOSED')) {
    return withLegacy({
      kind: 'closed',
      eyebrow: rowForPlan(rows, closed.id)?.label ?? null,
      title: 'Cerraste este plan',
      description: closed.title,
      primaryAction: 'Ver cierre',
      primaryHref: `/planes/${closed.id}`,
      secondaryAction: 'Crear otro plan',
      secondaryHref: '/disenar',
      meta: null,
      focusMatrix: false,
      planId: closed.id,
      resumePaused: false,
    });
  }

  if (weekEntry?.primaryEntry === 'review_organization' || weekEntry?.primaryEntry === 'resume_draft') {
    const urgent = weekOrganizePresentation(weekEntry);
    if (urgent) return urgent;
  }

  if (weekEntry?.currentWeekOrganized) {
    return withLegacy({
      kind: 'organized',
      eyebrow: 'Tu semana',
      title: 'Tu semana ya está organizada',
      description: 'Consulta tu agenda diaria o ajusta horarios si cambia tu semana. Si quieres dar seguimiento a un cambio concreto, puedes crear un plan.',
      primaryAction: 'Abrir mi semana',
      primaryHref: '/semana',
      secondaryAction: 'Crear un plan',
      secondaryHref: '/disenar',
      meta: null,
      focusMatrix: false,
      planId: null,
      resumePaused: false,
    });
  }

  return emptyHomeCard(rows);
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function civilDayLabel(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [, month, day] = iso.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]}`;
}

export function weekPeriodLabel(weekStart: string | null | undefined): string | null {
  if (!weekStart || !/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) return null;
  const [year, month, day] = weekStart.split('-').map(Number);
  const start = new Date(Date.UTC(year, month - 1, day));
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);
  return `${start.getUTCDate()} ${MONTHS[start.getUTCMonth()]} a ${end.getUTCDate()} ${MONTHS[end.getUTCMonth()]}`;
}

export function directionPreview(text: string | null | undefined, max = 72): string | null {
  if (!text?.trim()) return null;
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1).trim()}…`;
}
