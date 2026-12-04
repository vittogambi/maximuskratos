import { decideAction, type ContentTag, type HealthFact } from '../instrumentos/restrictions';
import { returnPanel } from './return-panel';
import { weekFallsInPause } from './plan-lifecycle';
import type { WeekCounts } from './week-count';

export const CONTINUITY_VERSION = 'continuidad@0.1' as const;

export type ContinuityLevel = 'NONE' | 'INFORM' | 'ASK' | 'RECOMMEND' | 'WARN';

export type ContinuityTier =
  | 'OBJECTIVE_RESTRICTION'
  | 'TEMPORAL_REVIEW'
  | 'ADAPTIVE_RECONSIDERATION'
  | 'OPERATIONAL_COMMITMENT'
  | 'INFO';

export type ContinuitySubject =
  | 'WEEK'
  | 'PLAN'
  | 'PURPOSE'
  | 'IKIGAI'
  | 'RESTRICTION'
  | 'RETURN'
  | 'PROFILE';

export type ContinuityActionRef = {
  label: string;
  href: string;
  kind: 'primary' | 'secondary' | 'dismiss';
  command?: string;
};

export type ContinuitySituation = {
  id: string;
  version: typeof CONTINUITY_VERSION;
  type:
    | 'URGENCY_DECLARED'
    | 'OBJECTIVE_INCOMPATIBILITY'
    | 'RESTRICTION_CLARIFICATION'
    | 'NO_RECORDS_REVIEW'
    | 'OUTCOME_CHECK_DUE'
    | 'ORGANIZATION_REVIEW_DUE'
    | 'RETURN_INVITATION'
    | 'CROSS_LOAD_CONFLICT'
    | 'WEEK_SCHEDULE_CONFLICT'
    | 'ORG_REVIEW_NEW_PRIORITY'
    | 'LATE_RECOGNIZED_READING'
    | 'PURPOSE_CHANGED'
    | 'IKIGAI_EXPERIMENT_REQUESTED'
    | 'DRAFT_OPEN'
    | 'REEVALUATION_ELIGIBLE';
  tier: ContinuityTier;
  priority: number;
  level: ContinuityLevel;
  subject: ContinuitySubject;
  subjectId: string | null;
  eyebrow: string;
  title: string;
  rule: string;
  because: string;
  refs: string[];
  missing: { key: string; question: string }[];
  alternatives: string[];
  requiresDecision: boolean;
  dismissible: boolean;
  expiresWhen: string;
  expiresDigest: string;
  actions: ContinuityActionRef[];
  /** Always empty: continuity@0.1 is strictly read-only. */
  writes: readonly [];
};

export type ContinuitySecondaryRef = {
  id: string;
  type: ContinuitySituation['type'];
  tier: ContinuityTier;
  level: ContinuityLevel;
  title: string;
  href: string;
  actionLabel: string;
};

export type ContinuityReading = {
  version: typeof CONTINUITY_VERSION;
  primary: ContinuitySituation | null;
  secondary: ContinuitySecondaryRef[];
  candidateCount: number;
};

export type ContinuityOutcomeKind = 'QUANTITATIVE' | 'QUALITATIVE' | 'EXPLORATION';

export type ContinuityPlanFact = {
  id: string;
  title: string;
  territory: string | null;
  stage: 'PREPARING' | 'ACTIVE' | 'PAUSED' | 'MAINTENANCE' | 'CLOSED';
  isFocus: boolean;
  purposeRevisionId: string | null;
  linkKind: string | null;
  createdAt: string;
  reviewAt: string | null;
  checkAt: string | null;
  outcomeKind: ContinuityOutcomeKind;
  criterionConfirmed: boolean;
  hasEvidence: boolean;
  hasNumericMeasure: boolean;
  weeklyMinutes: number | null;
  actionTags: ContentTag[];
  /** Action IDs already referenced in the current WeekPlan (avoid double-counting). */
  linkedInWeekPlanActionIds: string[];
  /** Scheduled weekdays (1..7) of active fixed actions. */
  fixedWeekdays: number[];
  /** True when at least one action scheduled for today still has no final record (PENDING or unrecorded). */
  hasPendingScheduledToday?: boolean;
  /** Explicit HH:MM clock time placed in the current week organization for today, if any. */
  scheduledTodayTime?: string | null;
  hasFlexibleActions: boolean;
  weekCounts: WeekCounts | null;
  /** True when the current week falls inside a pause transition. */
  pausedThisWeek: boolean;
  pausedAt?: string | null;
  /** Reading IDs originally used when creating this plan. */
  contextReadingIds: string[];
};

export type ContinuityWeekFact = {
  weekStart: string;
  hasConfirmedOrganization: boolean;
  hasOpenDraft: boolean;
  reviewDueWeekStart: string | null;
  reviewDueTime?: string | null;
  /** Last saved prepareNext choice in organizationReview (CONTINUE | NEW_PRIORITY | DESIGN | PAUSE). */
  organizationPrepareNext: string | null;
  organizationReviewUpdatedAt: string | null;
  /** Explicit weekly available minutes declared by the user (null if unknown). */
  declaredCapacityMinutes: number | null;
  /** Explicit minutes occupied by non-plan commitments in WeekPlan (null if unknown). */
  commitmentMinutes: number | null;
  /** Explicit protected rest weekdays (1..7) declared in WeekPlan. */
  restDays: number[];
  /** Hash/revision of the current confirmed organization for expiration tracking. */
  organizationDigest: string | null;
  /** Real schedule overlaps detected in the current confirmed week organization (empty if none). */
  overlapSummaries?: string[];
  /** Alternatives explicitly declared by the user in WeekPlan.obstacles (never invented). */
  declaredAlternatives?: string[];
};

export type ContinuityRecognizedReading = {
  id: string;
  territory: string;
  label: string;
  recognizedAt: string;
  signature: string;
  /** True if the reading's underlying answer changed after it was used in a plan. */
  signatureChanged?: boolean;
};

export type ContinuityDismissal = {
  stableKey: string;
  expiresDigest: string;
  outcome: 'DISMISSED' | 'POSTPONED';
  /** ISO civil date YYYY-MM-DD until which a POSTPONED item stays hidden. */
  postponedUntil?: string | null;
};

export type PendingDomainEvent = {
  id: string;
  kind:
    | 'ORGANIZATION_REVIEW_DUE'
    | 'WEEK_REVIEW_DUE'
    | 'OUTCOME_CHECK_DUE'
    | 'POSTPONED_RECOMMENDATION_DUE'
    | 'SCHEDULED_ACTION_TODAY'
    | 'REEVALUATION_ELIGIBLE';
  title: string;
  dueAt: string;
  /** Clock in HH:MM when the person set one. Absent means the event has a day, not an hour. */
  dueTime?: string | null;
  href: string;
  expiresDigest: string;
};

export type ContinuityFacts = {
  today: string;
  weekStart: string;
  urgencyDeclared?: boolean;
  helpPreference: 'PROPIO' | 'ACOMPANADO' | null;
  health: HealthFact;
  plans: ContinuityPlanFact[];
  week: ContinuityWeekFact;
  currentPurpose: {
    id: string;
    revision: number;
    mode: 'CLEAR' | 'EXPLORE' | 'UNKNOWN' | null;
    statement: string | null;
  } | null;
  ikigai: {
    hasCompletedResult: boolean;
    requestedExperiment: boolean;
    combinationId: string | null;
    combinationLabel: string | null;
    hasActiveExperiment: boolean;
  } | null;
  daysSinceLastRecord: number | null;
  hadPlannedOccasions: boolean;
  recognizedReadings: ContinuityRecognizedReading[];
  dismissals: ContinuityDismissal[];
  /** Present only when a prior cut is at least eight weeks old and the global reading is complete. */
  reevaluation?: { eligible: true; weeksSince: number; lastCutOn: string } | null;
};

const TERRITORY_NAMES: Record<string, string> = {
  MENTALIDAD: 'Mentalidad',
  FINANZAS: 'Finanzas',
  RELACIONES: 'Relaciones',
  SALUD_FISICA: 'Salud física',
};

function isoWeekday(isoDate: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return 0;
  const [year, month, day] = isoDate.split('-').map(Number);
  const js = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return js === 0 ? 7 : js;
}

function territoryName(code: string | null): string {
  return (code && TERRITORY_NAMES[code]) || 'Tu plan';
}

function stableId(subject: ContinuitySubject, subjectId: string | null, type: ContinuitySituation['type']): string {
  return `${subject}:${subjectId ?? 'account'}:${type}`;
}

function selectFocusOrActivePlan(plans: ContinuityPlanFact[]): ContinuityPlanFact | null {
  const open = plans.filter((p) => p.stage === 'ACTIVE' || p.stage === 'MAINTENANCE');
  if (!open.length) return null;
  return open.find((p) => p.isFocus) ?? open[0]!;
}

/**
 * Computes explicit cross-load conflict between active plans and declared week capacity/rest.
 * - `declaredCapacityMinutes` is already the member's net weekly capacity declared for plans
 *   (never double-subtract fixed `commitmentMinutes` from it).
 * - Never invents minutes or schedules for flexible actions.
 * - Never treats unassigned hours as available capacity.
 * - Returns `exceedsCapacity: false` when capacity or plan minutes are unknown.
 */
export function evaluateCrossLoad(plans: ContinuityPlanFact[], week: ContinuityWeekFact): {
  exceedsCapacity: boolean;
  totalPlanMinutes: number | null;
  availableMinutes: number | null;
  restDayCollision: number | null;
} {
  const active = plans.filter((p) => p.stage === 'ACTIVE' || p.stage === 'MAINTENANCE');
  const knownMinutes = active.map((p) => p.weeklyMinutes).filter((m): m is number => typeof m === 'number' && m >= 0);
  const totalPlanMinutes = knownMinutes.length > 0 ? knownMinutes.reduce((a, b) => a + b, 0) : null;

  let exceedsCapacity = false;
  let availableMinutes: number | null = null;
  if (week.declaredCapacityMinutes != null && totalPlanMinutes != null) {
    availableMinutes = Math.max(0, week.declaredCapacityMinutes);
    exceedsCapacity = totalPlanMinutes > availableMinutes;
  }

  let restDayCollision: number | null = null;
  if (week.restDays.length > 0) {
    const restSet = new Set(week.restDays);
    for (const plan of active) {
      for (const wd of plan.fixedWeekdays) {
        if (restSet.has(wd)) {
          restDayCollision = wd;
          break;
        }
      }
      if (restDayCollision != null) break;
    }
  }

  return { exceedsCapacity, totalPlanMinutes, availableMinutes, restDayCollision };
}

/**
 * Stage A — Detect all candidate continuity situations from read-only facts.
 * Reuses existing domain rules (decideAction, returnPanel, weekCounts, etc.).
 */
export function detectContinuityCandidates(facts: ContinuityFacts): ContinuitySituation[] {
  const candidates: ContinuitySituation[] = [];
  const activePlans = facts.plans.filter((p) => p.stage === 'ACTIVE' || p.stage === 'MAINTENANCE');
  const pausedPlans = facts.plans.filter((p) => p.stage === 'PAUSED');
  const draftPlans = facts.plans.filter((p) => p.stage === 'PREPARING');
  const focusPlan = selectFocusOrActivePlan(facts.plans);

  // 1. Declared urgency
  if (facts.urgencyDeclared) {
    candidates.push({
      id: stableId('RESTRICTION', null, 'URGENCY_DECLARED'),
      version: CONTINUITY_VERSION,
      type: 'URGENCY_DECLARED',
      tier: 'OBJECTIVE_RESTRICTION',
      priority: 10,
      level: 'WARN',
      subject: 'RESTRICTION',
      subjectId: null,
      eyebrow: 'Cuidado inmediato',
      title: 'Atiende primero lo urgente',
      rule: 'urgencyGuide@0.1',
      because: 'Declaraste una situación urgente. MK no crea tareas encima de una urgencia.',
      refs: ['urgency:declared'],
      missing: [],
      alternatives: ['Contactar apoyo profesional o de emergencia (SAMU 131 en Chile)'],
      requiresDecision: false,
      dismissible: false,
      expiresWhen: 'Al resolver o retirar la señal de urgencia.',
      expiresDigest: 'urgency:active',
      actions: [{ label: 'Ver orientación', href: '/cuenta', kind: 'primary' }],
      writes: [],
    });
  }

  // 2. Objective restriction / incompatibility on active or preparing plans (C9)
  for (const plan of [...activePlans, ...draftPlans]) {
    if (!plan.actionTags.length) continue;
    const decision = decideAction(plan.actionTags, facts.health);
    if (!decision.allowed) {
      const isClarification = decision.needsClarification != null;
      const type = isClarification ? 'RESTRICTION_CLARIFICATION' : 'OBJECTIVE_INCOMPATIBILITY';
      candidates.push({
        id: stableId('RESTRICTION', plan.id, type),
        version: CONTINUITY_VERSION,
        type,
        tier: 'OBJECTIVE_RESTRICTION',
        priority: isClarification ? 25 : 20,
        level: isClarification ? 'ASK' : 'WARN',
        subject: 'RESTRICTION',
        subjectId: plan.id,
        eyebrow: territoryName(plan.territory),
        title: isClarification
          ? `Falta aclarar una condición en «${plan.title}»`
          : `Una acción de «${plan.title}» choca con un límite vigente`,
        rule: 'restricciones@1:decideAction',
        because: decision.reason ?? 'Hay una restricción vigente que requiere revisión.',
        refs: [`plan:${plan.id}`, `tags:${plan.actionTags.join(',')}`],
        missing: isClarification
          ? [{ key: decision.needsClarification!, question: decision.reason ?? 'Aclara si esta acción es segura hoy.' }]
          : [],
        alternatives: decision.alternatives,
        requiresDecision: true,
        dismissible: false,
        expiresWhen: 'Al aclarar la condición o ajustar la acción etiquetada.',
        expiresDigest: `${plan.id}:${plan.actionTags.join(',')}:${decision.reason ?? ''}`,
        actions: [
          { label: 'Revisar el plan', href: `/planes/${plan.id}`, kind: 'primary' },
          { label: 'Ir a Semana', href: '/semana', kind: 'secondary' },
        ],
        writes: [],
      });
    }
  }

  // 3. Missing records on focus/active plan when review is due (C5)
  if (focusPlan && !focusPlan.pausedThisWeek && focusPlan.weekCounts) {
    const wc = focusPlan.weekCounts;
    const totalResolved = wc.done + wc.notDone;
    const reviewDue = Boolean(focusPlan.reviewAt && focusPlan.reviewAt <= facts.today);
    const missingRecords = wc.noInformation + wc.dueUnmarked;
    if (reviewDue && totalResolved === 0 && missingRecords > 0) {
      candidates.push({
        id: stableId('PLAN', focusPlan.id, 'NO_RECORDS_REVIEW'),
        version: CONTINUITY_VERSION,
        type: 'NO_RECORDS_REVIEW',
        tier: 'TEMPORAL_REVIEW',
        priority: 30,
        level: 'ASK',
        subject: 'PLAN',
        subjectId: focusPlan.id,
        eyebrow: territoryName(focusPlan.territory),
        title: `Esta semana no tiene registros de «${focusPlan.title}»`,
        rule: 'reviewProposal:NO_RECORDS',
        because: 'Llegó la fecha de revisión sin ocasiones registradas. La falta de registro no es un fracaso: puedes completarlo o decidir si mantienes el plan.',
        refs: [`plan:${focusPlan.id}`, `week:${facts.weekStart}`],
        missing: [{ key: 'records', question: '¿Qué ocurrió con tus ocasiones esta semana?' }],
        alternatives: ['Completar el registro', 'Mantener el plan sin cambios'],
        requiresDecision: true,
        dismissible: true,
        expiresWhen: 'Al registrar una ocasión o cerrar la revisión semanal.',
        expiresDigest: `norec:${focusPlan.id}:${facts.weekStart}:${missingRecords}`,
        actions: [
          { label: 'Revisar mi semana', href: `/semana/revision?semana=${facts.weekStart}`, kind: 'primary' },
          { label: 'Ver el plan', href: `/planes/${focusPlan.id}`, kind: 'secondary' },
        ],
        writes: [],
      });
    }
  }

  // 4. Outcome check due (C10 — respects QUANTITATIVE vs QUALITATIVE vs EXPLORATION)
  if (focusPlan && focusPlan.checkAt && focusPlan.checkAt <= facts.today) {
    const canEvaluateQualitative =
      focusPlan.outcomeKind === 'QUALITATIVE' && focusPlan.criterionConfirmed && focusPlan.hasEvidence;
    const canEvaluateExploration = focusPlan.outcomeKind === 'EXPLORATION';
    const needsNumeric = focusPlan.outcomeKind === 'QUANTITATIVE' && !focusPlan.hasNumericMeasure;

    const because = canEvaluateQualitative
      ? 'Llegó la fecha de comprobación. Ya tienes criterio confirmado y evidencia cualitativa para evaluar el resultado sin exigir una medida numérica.'
      : canEvaluateExploration
        ? 'Llegó la fecha para revisar tu exploración y registrar qué aprendiste.'
        : needsNumeric
          ? 'Llegó la fecha de comprobación y aún falta registrar la medida del indicador para evaluar el resultado.'
          : 'Llegó la fecha de comprobación para evaluar el resultado de tu plan.';

    candidates.push({
      id: stableId('PLAN', focusPlan.id, 'OUTCOME_CHECK_DUE'),
      version: CONTINUITY_VERSION,
      type: 'OUTCOME_CHECK_DUE',
      tier: 'TEMPORAL_REVIEW',
      priority: 35,
      level: needsNumeric ? 'ASK' : 'INFORM',
      subject: 'PLAN',
      subjectId: focusPlan.id,
      eyebrow: territoryName(focusPlan.territory),
      title: `Comprobación de resultado: «${focusPlan.title}»`,
      rule: 'PlanOutcomeContract:checkAt',
      because,
      refs: [`plan:${focusPlan.id}`, `checkAt:${focusPlan.checkAt}`, `kind:${focusPlan.outcomeKind}`],
      missing: needsNumeric
        ? [{ key: 'measure', question: 'Registra el valor actual del indicador antes de evaluar.' }]
        : [],
      alternatives: canEvaluateExploration
        ? ['Registrar lo aprendido', 'Seguir explorando']
        : ['Evaluar resultado', 'Ajustar plazo o criterio'],
      requiresDecision: true,
      dismissible: true,
      expiresWhen: 'Al registrar la evaluación del resultado o actualizar checkAt.',
      expiresDigest: `check:${focusPlan.id}:${focusPlan.checkAt}:${focusPlan.hasEvidence}:${focusPlan.hasNumericMeasure}`,
      actions: [
        { label: 'Evaluar resultado', href: `/planes/${focusPlan.id}/logro`, kind: 'primary' },
        { label: 'Ver ficha del plan', href: `/planes/${focusPlan.id}`, kind: 'secondary' },
      ],
      writes: [],
    });
  }

  // 5. Organization review due (C1, C12)
  if (facts.week.reviewDueWeekStart) {
    candidates.push({
      id: stableId('WEEK', facts.week.reviewDueWeekStart, 'ORGANIZATION_REVIEW_DUE'),
      version: CONTINUITY_VERSION,
      type: 'ORGANIZATION_REVIEW_DUE',
      tier: 'TEMPORAL_REVIEW',
      priority: 40,
      level: 'INFORM',
      subject: 'WEEK',
      subjectId: facts.week.reviewDueWeekStart,
      eyebrow: 'Tu semana',
      title: 'Tu revisión de organización está lista',
      rule: 'semana-organizada@2:reviewOn',
      because: 'Llegó la fecha que fijaste para revisar cómo se sostuvo tu organización semanal.',
      refs: [`weekPlan:${facts.week.reviewDueWeekStart}`],
      missing: [],
      alternatives: ['Revisar organización ahora', 'Seguir con tus ocasiones de hoy'],
      requiresDecision: true,
      dismissible: true,
      expiresWhen: 'Al guardar la revisión de organización de esa semana.',
      expiresDigest: `orgrev:${facts.week.reviewDueWeekStart}`,
      actions: [
        { label: 'Revisar organización', href: `/semana/organizacion?semana=${facts.week.reviewDueWeekStart}`, kind: 'primary' },
        { label: 'Ver Semana', href: '/semana', kind: 'secondary' },
      ],
      writes: [],
    });
  }

  // 6. Return after 14+ days absence or paused plan (C8)
  const ret = returnPanel({
    planTitle: focusPlan?.title ?? pausedPlans[0]?.title ?? null,
    planOutcome: null,
    protectNote: null,
    lastReviewNote: null,
    daysSinceLastActivity: facts.daysSinceLastRecord,
    pendingOccasionDays: facts.hadPlannedOccasions ? 1 : 0,
  });
  const longAbsence =
    ret.daysAway != null && ret.daysAway >= 14 && ret.hasPendingOccasions;
  if (longAbsence || (pausedPlans.length > 0 && activePlans.length === 0)) {
    const targetPlan = pausedPlans[0] ?? focusPlan;
    candidates.push({
      id: stableId('RETURN', targetPlan?.id ?? null, 'RETURN_INVITATION'),
      version: CONTINUITY_VERSION,
      type: 'RETURN_INVITATION',
      tier: 'TEMPORAL_REVIEW',
      priority: 45,
      level: 'INFORM',
      subject: 'RETURN',
      subjectId: targetPlan?.id ?? null,
      eyebrow: 'Retoma',
      title: pausedPlans.length > 0 ? `Tu plan «${pausedPlans[0]!.title}» está en pausa` : 'Vuelves después de una pausa',
      rule: 'returnPanel@0.1',
      because:
        pausedPlans.length > 0
          ? 'Los días en pausa no generan deuda ni registros fallidos. Puedes retomarlo cuando te haga sentido.'
          : 'Pasaron 14 días o más sin registros. No hay deuda acumulada: puedes retomar desde hoy o ajustar tu semana.',
      refs: [`daysSince:${facts.daysSinceLastRecord ?? 'paused'}`, ...(targetPlan ? [`plan:${targetPlan.id}`] : [])],
      missing: [],
      alternatives: ['Retomar desde hoy', 'Mantener la pausa', 'Reorganizar la semana'],
      requiresDecision: false,
      dismissible: true,
      expiresWhen: 'Al registrar una ocasión, retomar el plan o cerrar esta invitación.',
      expiresDigest: `return:${targetPlan?.id ?? 'account'}:${facts.weekStart}`,
      actions: [
        {
          label: pausedPlans.length > 0 ? 'Ver plan en pausa' : 'Ir a mi semana',
          href: pausedPlans.length > 0 ? `/planes/${pausedPlans[0]!.id}` : '/semana',
          kind: 'primary',
        },
      ],
      writes: [],
    });
  }

  // 7. Cross-load conflict between plans, commitments & rest (C2)
  const load = evaluateCrossLoad(facts.plans, facts.week);
  if (load.exceedsCapacity || load.restDayCollision != null) {
    const because = load.exceedsCapacity
      ? `Tus planes activos suman ${load.totalPlanMinutes} min semanales y superan los ${load.availableMinutes} min disponibles tras tus compromisos.`
      : 'Una acción con día fijo coincide con un día de descanso protegido en tu organización semanal.';
    candidates.push({
      id: stableId('WEEK', facts.week.weekStart, 'CROSS_LOAD_CONFLICT'),
      version: CONTINUITY_VERSION,
      type: 'CROSS_LOAD_CONFLICT',
      tier: 'ADAPTIVE_RECONSIDERATION',
      priority: 50,
      level: 'ASK',
      subject: 'WEEK',
      subjectId: facts.week.weekStart,
      eyebrow: 'Carga semanal',
      title: load.exceedsCapacity ? 'Tu carga semanal supera lo disponible' : 'Una acción coincide con tu descanso',
      rule: 'fitLoad+semana-organizada@2',
      because,
      refs: [`week:${facts.week.weekStart}`, `digest:${facts.week.organizationDigest ?? 'none'}`],
      missing: [{ key: 'load_choice', question: '¿Qué prefieres ajustar para que la semana sea sostenible?' }],
      alternatives: ['Reducir ocasiones', 'Mover la acción de día', 'Ajustar la organización semanal', 'Pausar un plan'],
      requiresDecision: true,
      dismissible: true,
      expiresWhen: 'Al modificar compromisos, descanso o acciones del plan.',
      expiresDigest: `load:${facts.week.weekStart}:${load.totalPlanMinutes}:${load.availableMinutes}:${load.restDayCollision}:${facts.week.organizationDigest ?? ''}`,
      actions: [
        { label: 'Ajustar semana', href: `/semana/ajustar?semana=${facts.week.weekStart}`, kind: 'primary' },
        ...(focusPlan ? [{ label: 'Ver el plan', href: `/planes/${focusPlan.id}`, kind: 'secondary' as const }] : []),
      ],
      writes: [],
    });
  }

  // 8. Organization review requested NEW_PRIORITY / DESIGN / PAUSE while a plan is active (C3)
  if (
    activePlans.length > 0 &&
    facts.week.organizationPrepareNext &&
    ['NEW_PRIORITY', 'DESIGN', 'PAUSE'].includes(facts.week.organizationPrepareNext)
  ) {
    const choice = facts.week.organizationPrepareNext;
    candidates.push({
      id: stableId('WEEK', facts.week.weekStart, 'ORG_REVIEW_NEW_PRIORITY'),
      version: CONTINUITY_VERSION,
      type: 'ORG_REVIEW_NEW_PRIORITY',
      tier: 'ADAPTIVE_RECONSIDERATION',
      priority: 55,
      level: 'ASK',
      subject: 'WEEK',
      subjectId: facts.week.weekStart,
      eyebrow: 'Revisión de organización',
      title:
        choice === 'PAUSE'
          ? 'Pediste pausar al revisar tu semana'
          : 'Marcaste otra prioridad al revisar tu semana',
      rule: 'OrganizationReview:prepareNext',
      because:
        choice === 'PAUSE'
          ? `Tu plan «${focusPlan!.title}» sigue activo porque la revisión semanal no pausa planes sola.`
          : `Tu plan «${focusPlan!.title}» sigue activo. Puedes mantenerlo, pausarlo o abrir un diseño nuevo.`,
      refs: [`orgReview:${facts.week.weekStart}:${choice}`, `plan:${focusPlan!.id}`],
      missing: [{ key: 'plan_decision', question: '¿Qué decisión quieres tomar sobre tu plan vigente?' }],
      alternatives: ['Seguir con el plan actual', 'Pausar el plan desde su ficha', 'Diseñar un cambio nuevo'],
      requiresDecision: true,
      dismissible: true,
      expiresWhen: 'Al cambiar la etapa del plan o actualizar la revisión de organización.',
      expiresDigest: `orgnext:${facts.week.weekStart}:${choice}:${facts.week.organizationReviewUpdatedAt ?? ''}:${focusPlan!.stage}`,
      actions: [
        {
          label: choice === 'PAUSE' ? 'Revisar plan activo' : 'Abrir Diseñar',
          href: choice === 'PAUSE' ? `/planes/${focusPlan!.id}` : '/disenar',
          kind: 'primary',
        },
        { label: 'Mantener plan actual', href: `/planes/${focusPlan!.id}`, kind: 'secondary' },
      ],
      writes: [],
    });
  }

  // 9. Late self-knowledge: newly recognized reading after active plan creation (C4 correction)
  if (activePlans.length > 0 && facts.recognizedReadings.length > 0) {
    const latestPlan = focusPlan ?? activePlans[0]!;
    const relevantReading = facts.recognizedReadings.find(
      (r) =>
        r.signatureChanged ||
        (r.recognizedAt > latestPlan.createdAt && !latestPlan.contextReadingIds.includes(r.id)),
    );
    if (relevantReading) {
      candidates.push({
        id: stableId('PLAN', latestPlan.id, 'LATE_RECOGNIZED_READING'),
        version: CONTINUITY_VERSION,
        type: 'LATE_RECOGNIZED_READING',
        tier: 'ADAPTIVE_RECONSIDERATION',
        priority: 60,
        level: 'ASK',
        subject: 'PLAN',
        subjectId: latestPlan.id,
        eyebrow: territoryName(relevantReading.territory),
        title: 'Reconociste una lectura nueva en tus respuestas',
        rule: 'intervention:recognizedReading@0.1',
        because: relevantReading.signatureChanged
          ? `Una respuesta que orientó «${latestPlan.title}» cambió. Tu plan no se modifica solo: puedes mantenerlo o abrir un ajuste.`
          : `Reconociste «${relevantReading.label}» después de activar «${latestPlan.title}». Puedes mantener tu plan actual o revisar si quieres ajustar prioridades.`,
        refs: [`reading:${relevantReading.id}`, `sig:${relevantReading.signature}`, `plan:${latestPlan.id}`],
        missing: [],
        alternatives: ['Mantener el plan actual', 'Revisar el ámbito', 'Abrir Diseñar para ajustar'],
        requiresDecision: false,
        dismissible: true,
        expiresWhen: 'Al mantener el plan, ajustar el diseño o cambiar la firma de la lectura.',
        expiresDigest: `read:${latestPlan.id}:${relevantReading.id}:${relevantReading.signature}`,
        actions: [
          { label: `Ver ${territoryName(relevantReading.territory)}`, href: `/ambito/${relevantReading.territory}`, kind: 'primary' },
          { label: 'Abrir Diseñar', href: `/disenar?territorio=${relevantReading.territory}`, kind: 'secondary' },
        ],
        writes: [],
      });
    }
  }

  // 10. Purpose changed after plan creation (C6)
  if (
    facts.currentPurpose &&
    facts.currentPurpose.mode !== 'UNKNOWN' &&
    activePlans.length > 0
  ) {
    const drifted = activePlans.find(
      (p) => p.purposeRevisionId && p.purposeRevisionId !== facts.currentPurpose!.id,
    );
    if (drifted) {
      candidates.push({
        id: stableId('PURPOSE', drifted.id, 'PURPOSE_CHANGED'),
        version: CONTINUITY_VERSION,
        type: 'PURPOSE_CHANGED',
        tier: 'ADAPTIVE_RECONSIDERATION',
        priority: 65,
        level: 'INFORM',
        subject: 'PURPOSE',
        subjectId: drifted.id,
        eyebrow: 'Tu dirección',
        title: 'Guardaste una dirección nueva',
        rule: 'purpose-link@0.1',
        because: `El plan «${drifted.title}» sigue citando una revisión anterior de tu dirección. Su vínculo no se reescribe solo.`,
        refs: [`purpose:${facts.currentPurpose.id}`, `planPurpose:${drifted.purposeRevisionId}`, `plan:${drifted.id}`],
        missing: [],
        alternatives: ['Mantener el vínculo', 'Ver el plan', 'Revisar tu dirección'],
        requiresDecision: false,
        dismissible: true,
        expiresWhen: 'Al actualizar el plan o confirmar que el vínculo sigue vigente.',
        expiresDigest: `purpose:${drifted.id}:${facts.currentPurpose.id}`,
        actions: [
          { label: 'Ver el plan', href: `/planes/${drifted.id}`, kind: 'primary' },
          { label: 'Ver tu dirección', href: '/proposito', kind: 'secondary' },
        ],
        writes: [],
      });
    }
  }

  // 11. IKIGAI combination explicitly requested for experiment alongside active plan (C7)
  if (
    facts.ikigai &&
    facts.ikigai.requestedExperiment &&
    !facts.ikigai.hasActiveExperiment &&
    facts.ikigai.combinationId
  ) {
    candidates.push({
      id: stableId('IKIGAI', facts.ikigai.combinationId, 'IKIGAI_EXPERIMENT_REQUESTED'),
      version: CONTINUITY_VERSION,
      type: 'IKIGAI_EXPERIMENT_REQUESTED',
      tier: 'ADAPTIVE_RECONSIDERATION',
      priority: 70,
      level: 'ASK',
      subject: 'IKIGAI',
      subjectId: facts.ikigai.combinationId,
      eyebrow: 'IKIGAI',
      title: 'Elegiste probar una combinación de IKIGAI',
      rule: 'ikigai-experiment@0.1',
      because: activePlans.length > 0
        ? `Puedes abrir este experimento aparte sin cerrar «${focusPlan!.title}», o dejarlo guardado en Propósito.`
        : 'Puedes abrir un experimento pequeño para poner a prueba esta combinación.',
      refs: [`ikigai:${facts.ikigai.combinationId}`],
      missing: [],
      alternatives: ['Abrir experimento aparte', 'Dejar la combinación guardada'],
      requiresDecision: false,
      dismissible: true,
      expiresWhen: 'Al crear el experimento o descartar esta invitación.',
      expiresDigest: `ikigai:${facts.ikigai.combinationId}`,
      actions: [
        { label: 'Ver en Propósito', href: '/proposito', kind: 'primary' },
        { label: 'Abrir Diseñar', href: '/disenar', kind: 'secondary' },
      ],
      writes: [],
    });
  }

  // 12. Open draft (week or plan) when no higher situation wins
  if (facts.week.hasOpenDraft) {
    candidates.push({
      id: stableId('WEEK', facts.week.weekStart, 'DRAFT_OPEN'),
      version: CONTINUITY_VERSION,
      type: 'DRAFT_OPEN',
      tier: 'OPERATIONAL_COMMITMENT',
      priority: 80,
      level: 'INFORM',
      subject: 'WEEK',
      subjectId: facts.week.weekStart,
      eyebrow: 'Tu semana',
      title: 'Tienes una organización semanal en borrador',
      rule: 'semana-organizada@2:draft',
      because: 'Guardaste avances de tu organización semanal sin confirmar.',
      refs: [`weekDraft:${facts.week.weekStart}`],
      missing: [],
      alternatives: ['Retomar organización', 'Seguir en Inicio'],
      requiresDecision: false,
      dismissible: true,
      expiresWhen: 'Al confirmar o descartar el borrador.',
      expiresDigest: `weekdraft:${facts.week.weekStart}`,
      actions: [{ label: 'Retomar organización', href: '/semana/organizar', kind: 'primary' }],
      writes: [],
    });
  } else if (draftPlans.length > 0) {
    const draft = draftPlans[0]!;
    candidates.push({
      id: stableId('PLAN', draft.id, 'DRAFT_OPEN'),
      version: CONTINUITY_VERSION,
      type: 'DRAFT_OPEN',
      tier: 'OPERATIONAL_COMMITMENT',
      priority: 85,
      level: 'INFORM',
      subject: 'PLAN',
      subjectId: draft.id,
      eyebrow: territoryName(draft.territory),
      title: `Tienes un plan en borrador: «${draft.title}»`,
      rule: 'plan-lifecycle:PREPARING',
      because: 'Dejaste este diseño guardado para continuar cuando quieras.',
      refs: [`plan:${draft.id}`],
      missing: [],
      alternatives: ['Continuar diseño', 'Dejarlo en Planes'],
      requiresDecision: false,
      dismissible: true,
      expiresWhen: 'Al activar o eliminar el borrador.',
      expiresDigest: `plandraft:${draft.id}`,
      actions: [{ label: 'Continuar diseño', href: `/disenar/${draft.id}`, kind: 'primary' }],
      writes: [],
    });
  }

  if (facts.week.hasConfirmedOrganization && facts.week.overlapSummaries && facts.week.overlapSummaries.length > 0) {
    const sample = facts.week.overlapSummaries.slice(0, 2).join('; ');
    const declaredAlts = (facts.week.declaredAlternatives ?? [])
      .map((item) => item.trim())
      .filter((item) => item.length > 0)
      .slice(0, 2)
      .map((item) => `Alternativa que declaraste: ${item}`);
    candidates.push({
      id: stableId('WEEK', facts.week.weekStart, 'WEEK_SCHEDULE_CONFLICT'),
      version: CONTINUITY_VERSION,
      type: 'WEEK_SCHEDULE_CONFLICT',
      tier: 'ADAPTIVE_RECONSIDERATION',
      priority: 62,
      level: 'ASK',
      subject: 'WEEK',
      subjectId: facts.week.weekStart,
      eyebrow: 'Organización semanal',
      title: 'Hay bloques que se cruzan esta semana',
      rule: 'cruce-horario-semanal@0.1',
      because: `Detectamos cruces de horario en tu agenda (${sample}). Puedes ajustar solo ese día en Semana o dejarlo como está si te sirve así.`,
      refs: [`week:${facts.week.weekStart}`],
      missing: [],
      alternatives: [
        'Ajustar horario solo para ese día en Semana',
        ...declaredAlts,
        'Mantener como está sin modificar tus planes',
        'Posponer el aviso',
      ],
      requiresDecision: false,
      dismissible: true,
      expiresWhen: 'Cuando ajustes los bloques que se cruzan o cambie la semana.',
      expiresDigest: facts.week.organizationDigest ?? `overlap:${facts.week.weekStart}:${facts.week.overlapSummaries.length}`,
      actions: [
        { label: 'Revisar en Semana', href: `/semana?semana=${facts.week.weekStart}`, kind: 'primary' },
      ],
      writes: [],
    });
  }

  if (facts.reevaluation?.eligible) {
    candidates.push({
      id: stableId('PROFILE', null, 'REEVALUATION_ELIGIBLE'),
      version: CONTINUITY_VERSION,
      type: 'REEVALUATION_ELIGIBLE',
      tier: 'INFO',
      priority: 95,
      level: 'INFORM',
      subject: 'PROFILE',
      subjectId: null,
      eyebrow: 'Perfil',
      title: 'Puedes revisar un ámbito cuando quieras',
      rule: 'reevaluacion-voluntaria@0.1',
      because: `Pasaron ${facts.reevaluation.weeksSince} semanas desde el último corte comparable. Es una sugerencia, no una tarea.`,
      refs: [`cut:${facts.reevaluation.lastCutOn}`],
      missing: [],
      alternatives: ['Dejar el corte anterior como está', 'Revisar solo un ámbito'],
      requiresDecision: false,
      dismissible: true,
      expiresWhen: 'Al descartarla, posponerla o guardar un corte nuevo.',
      expiresDigest: `reeval:${facts.reevaluation.lastCutOn}`,
      actions: [
        { label: 'Revisar un ámbito', href: '/perfil/reevaluar', kind: 'primary' },
        { label: 'Ver el perfil', href: '/perfil', kind: 'secondary' },
      ],
      writes: [],
    });
  }

  return candidates;
}

const PROPIO_SUPPRESSED_TYPES = new Set<ContinuitySituation['type']>([
  'LATE_RECOGNIZED_READING',
  'IKIGAI_EXPERIMENT_REQUESTED',
  'DRAFT_OPEN',
  'REEVALUATION_ELIGIBLE',
]);

/**
 * Stage B — Filter by relevance, PROPIO preference, dismissal/postpone validity (`expiresDigest` + `postponedUntil`), and deduplicate.
 * - DISMISSED: stays suppressed while `expiresDigest` matches.
 * - POSTPONED: suppressed while `today < postponedUntil` AND `expiresDigest` matches;
 *   when `today >= postponedUntil`, it is re-evaluated against live facts (never resurrecting obsolete items).
 */
export function evaluateContinuityRelevance(
  candidates: ContinuitySituation[],
  facts: Pick<ContinuityFacts, 'today' | 'helpPreference' | 'dismissals'>,
): ContinuitySituation[] {
  const dismissalMap = new Map<string, ContinuityDismissal>();
  for (const d of facts.dismissals) {
    if (!dismissalMap.has(d.stableKey)) {
      dismissalMap.set(d.stableKey, d);
    }
  }

  const seen = new Set<string>();
  const valid: ContinuitySituation[] = [];

  for (const c of candidates) {
    // Deduplicate by stable identity + expiresDigest
    const dedupKey = `${c.id}|${c.expiresDigest}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    // Respect PROPIO preference: never suppress objective restrictions, due reviews, missing records, or load conflicts
    if (facts.helpPreference === 'PROPIO' && PROPIO_SUPPRESSED_TYPES.has(c.type)) {
      continue;
    }

    // Respect persisted dismissal or active postponement while circumstances (`expiresDigest`) have not changed
    if (c.dismissible) {
      const prior = dismissalMap.get(c.id);
      if (prior && prior.expiresDigest === c.expiresDigest) {
        if (prior.outcome === 'DISMISSED') continue;
        if (prior.outcome === 'POSTPONED' && prior.postponedUntil && facts.today < prior.postponedUntil) {
          continue;
        }
      }
    }

    valid.push(c);
  }

  return valid.sort((a, b) => a.priority - b.priority);
}

/**
 * Extracts stable, idempotent domain pending events for future M3 notifications
 * so M3 never duplicates continuity or temporal rules.
 */
export function extractPendingDomainEvents(
  facts: ContinuityFacts,
  reading: ContinuityReading,
): PendingDomainEvent[] {
  const events: PendingDomainEvent[] = [];
  if (facts.week.reviewDueWeekStart) {
    events.push({
      id: `evt:org-review:${facts.week.reviewDueWeekStart}`,
      kind: 'ORGANIZATION_REVIEW_DUE',
      title: 'Revisión de organización pendiente',
      dueAt: facts.week.reviewDueWeekStart,
      dueTime: facts.week.reviewDueTime ?? null,
      href: `/semana/organizacion?semana=${facts.week.reviewDueWeekStart}`,
      expiresDigest: `orgrev:${facts.week.reviewDueWeekStart}:${facts.week.reviewDueTime ?? 'day'}`,
    });
  }
  const activePlans = facts.plans.filter((p) => p.stage === 'ACTIVE' || p.stage === 'MAINTENANCE');
  const weekday = isoWeekday(facts.today);
  for (const plan of activePlans) {
    if (plan.pausedThisWeek) continue;
    if (plan.hasPendingScheduledToday === false) continue;
    const hasFixedToday = plan.fixedWeekdays.includes(weekday);
    const hasPlacedTimeToday = Boolean(plan.scheduledTodayTime);
    if (!hasFixedToday && !hasPlacedTimeToday) continue;
    events.push({
      id: `evt:action-today:${plan.id}:${facts.today}`,
      kind: 'SCHEDULED_ACTION_TODAY',
      title: 'Acción prevista hoy',
      dueAt: facts.today,
      dueTime: plan.scheduledTodayTime ?? null,
      href: '/semana',
      expiresDigest: `act:${plan.id}:${facts.today}:${plan.scheduledTodayTime ?? 'flex'}`,
    });
  }
  for (const plan of activePlans) {
    if (plan.reviewAt && plan.reviewAt <= facts.today) {
      events.push({
        id: `evt:week-review:${plan.id}:${facts.weekStart}`,
        kind: 'WEEK_REVIEW_DUE',
        title: `Revisión semanal de «${plan.title}»`,
        dueAt: plan.reviewAt,
        href: `/semana/revision?semana=${facts.weekStart}`,
        expiresDigest: `wrev:${plan.id}:${facts.weekStart}`,
      });
    }
    if (plan.checkAt && plan.checkAt <= facts.today) {
      events.push({
        id: `evt:outcome-check:${plan.id}:${plan.checkAt}`,
        kind: 'OUTCOME_CHECK_DUE',
        title: `Comprobación de resultado de «${plan.title}»`,
        dueAt: plan.checkAt,
        href: `/planes/${plan.id}/logro`,
        expiresDigest: `check:${plan.id}:${plan.checkAt}`,
      });
    }
  }
  for (const d of facts.dismissals) {
    if (d.outcome === 'POSTPONED' && d.postponedUntil && d.postponedUntil <= facts.today) {
      const stillActive = reading.primary?.id === d.stableKey || reading.secondary.some((s) => s.id === d.stableKey);
      if (stillActive) {
        events.push({
          id: `evt:postponed-due:${d.stableKey}:${d.postponedUntil}`,
          kind: 'POSTPONED_RECOMMENDATION_DUE',
          title: reading.primary?.id === d.stableKey ? reading.primary.title : 'Recordatorio pospuesto vigente',
          dueAt: d.postponedUntil,
          href: '/panel',
          expiresDigest: d.expiresDigest,
        });
      }
    }
  }
  const reevaluationVisible = reading.primary?.type === 'REEVALUATION_ELIGIBLE'
    || reading.secondary.some((item) => item.type === 'REEVALUATION_ELIGIBLE');
  if (reevaluationVisible && facts.reevaluation?.eligible) {
    events.push({
      id: `evt:reeval:${facts.reevaluation.lastCutOn}`,
      kind: 'REEVALUATION_ELIGIBLE',
      title: 'Puedes revisar un ámbito',
      dueAt: facts.today,
      dueTime: null,
      href: '/perfil/reevaluar',
      expiresDigest: `reeval:${facts.reevaluation.lastCutOn}`,
    });
  }
  return events;
}

export function reevaluationCue(input: {
  today: string;
  lastCutOn: string | null;
  alignmentComplete: boolean;
}): ContinuityFacts['reevaluation'] {
  if (!input.alignmentComplete || !input.lastCutOn) return null;
  const start = Date.parse(`${input.lastCutOn.slice(0, 10)}T12:00:00Z`);
  const end = Date.parse(`${input.today.slice(0, 10)}T12:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  const weeksSince = Math.floor((end - start) / (7 * 86_400_000));
  if (weeksSince < 8) return null;
  return { eligible: true, weeksSince, lastCutOn: input.lastCutOn.slice(0, 10) };
}

/**
 * Stage C & D — Select primary recommendation (max 1) and compact secondary references
 * so simultaneous obligations (e.g. C12) stay discoverable without stacking cards.
 */
export function selectContinuityReading(facts: ContinuityFacts): ContinuityReading {
  const candidates = detectContinuityCandidates(facts);
  const relevant = evaluateContinuityRelevance(candidates, facts);

  if (relevant.length === 0) {
    return {
      version: CONTINUITY_VERSION,
      primary: null,
      secondary: [],
      candidateCount: 0,
    };
  }

  const [primary, ...rest] = relevant;
  const secondary: ContinuitySecondaryRef[] = rest.slice(0, 3).map((item) => ({
    id: item.id,
    type: item.type,
    tier: item.tier,
    level: item.level,
    title: item.title,
    href: item.actions[0]?.href ?? '/panel',
    actionLabel: item.actions[0]?.label ?? 'Ver',
  }));

  return {
    version: CONTINUITY_VERSION,
    primary,
    secondary,
    candidateCount: relevant.length,
  };
}
