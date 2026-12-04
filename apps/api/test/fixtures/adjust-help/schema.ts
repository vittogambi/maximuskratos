/**
 * Esquema del banco de ayuda para ajustar una acción.
 * No hay valores por defecto: validateCase exige cada campo.
 * La expectativa guiada no lee texto libre. La expectativa de interpretación
 * no recibe la señal ya resuelta.
 */

export const TERRITORIES = ['MENTALIDAD', 'FINANZAS', 'RELACIONES', 'SALUD_FISICA'] as const;
export type Territory = (typeof TERRITORIES)[number];

export const CONTENT_TAGS = [
  'PHYSICAL_EXERTION',
  'DIET',
  'SUPPLEMENT',
  'MEDICATION',
  'CONFRONTATION',
  'INVESTMENT',
  'DEBT',
] as const;
export type ContentTag = (typeof CONTENT_TAGS)[number];

export const SIGNALS = [
  'WORKING',
  'TIME_SHORT',
  'TOO_HEAVY',
  'MOMENT_WRONG',
  'UNKNOWN_WHY',
  'NO_SENSE',
  'OTHER',
] as const;
export type Signal = (typeof SIGNALS)[number];

export const GUIDED_DECISIONS = ['NO_PROPOSAL', 'ASK', 'PROPOSE', 'CONFLICT', 'UNAVAILABLE'] as const;
export type GuidedDecisionKind = (typeof GUIDED_DECISIONS)[number];

export const QUESTIONS = [
  'OCCASIONS_FIT',
  'MINUTES_FIT',
  'HEAVY_BY',
  'SENSE_OF',
  'PICK_SIGNAL',
] as const;
export type QuestionId = (typeof QUESTIONS)[number];

export const SOURCES = ['CHOSEN_SIGNAL', 'CHOSEN_QUANTITY', 'CHOSEN_DIMENSION', 'CHOSEN_PROTECT'] as const;
export type Source = (typeof SOURCES)[number];

export const WARNINGS = [
  'PENDING_DECISION',
  'CLOSES_OPEN_WEEK',
  'MINIMUM_NOT_ACTIVATED',
  'INDICATOR_NOT_MODIFIED',
] as const;
export type Warning = (typeof WARNINGS)[number];

export const DESTINATIONS = [
  'MANUAL_EDITOR',
  'RESCHEDULE_EDITOR',
  'CUE_EDITOR',
  'PLAN_DETAIL',
  'MEANING_QUESTION',
] as const;
export type Destination = (typeof DESTINATIONS)[number];

export type Followup =
  | { kind: 'OCCASIONS_FIT'; value: number }
  | { kind: 'MINUTES_FIT'; value: number }
  | { kind: 'HEAVY_BY'; value: 'TIMES' | 'MINUTES' | 'ACTION' }
  | { kind: 'DAYS_AVAILABLE'; value: number }
  | { kind: 'SENSE_OF'; value: 'ACTION' | 'RESULT' | 'UNSURE' }
  | { kind: 'PROTECT_NOW'; value: 'SESSION_LENGTH' | 'OCCASIONS' };

export type DirectionUse = 'ABSENT' | 'CONTEXT_ONLY' | 'NOT_PERTINENT' | 'CHANGES_DECISION';

export type ExecutionCoverage = 'PURE' | 'PENDING_HTTP' | 'PENDING_BROWSER';

export type DomainRelation = 'NOT_APPLICABLE' | 'SUPPORTED' | 'UNSUPPORTED_OPERATION' | 'PRODUCT_GAP' | 'FIXTURE_ERROR';

export type WeekCounts = {
  done: number;
  notDone: number;
  noInformation: number;
  excepted: number;
  upcoming: number;
  closed: boolean;
  laterClose: boolean;
};

export type DirectionState = {
  status: 'NONE' | 'PROVISIONAL' | 'EXPLORANDO' | 'CONFIRMADO';
  linkKind: 'DIRECT' | 'ENABLING' | 'PROTECTIVE' | 'EXPLORATORY' | null;
  changedSinceLink: boolean;
  /** Texto sintético guardado. No es una señal. */
  statement: string | null;
};

export type BankCase = {
  id: string;
  family: string;
  origin: 'SYNTHETIC_AUTHORED';
  guidedSplit: 'dev' | 'holdout';
  /** null si el caso no tiene texto. La reserva de lenguaje no se mezcla con dev. */
  languageSplit: null | 'holdout';
  territory: Territory;
  sensitivity: 'NONE' | 'HEALTH' | 'MONEY' | 'RELATIONSHIP';
  execution: ExecutionCoverage;
  /** Efectos que A no ejecuta. Vacío cuando execution es PURE. */
  pendingSliceB: string[];
  vary: boolean;
  context: {
    plan: {
      source: 'CATALOG' | 'OWN' | 'ORGANIZAR' | 'LEGACY';
      templateId: string | null;
      stage: 'ACTIVE' | 'MAINTENANCE' | 'PAUSED' | 'CLOSED';
      mode: 'RESULT' | 'EXPLORATION';
      hasProposal: boolean;
    };
    action: {
      id: string;
      title: string;
      doneWhen: string;
      kind: 'WEEKLY' | 'ONCE' | 'TRIGGER' | 'FIXED';
      occasionsPerWeek: number | null;
      minutesPerOccasion: number;
      cue: string | null;
      minimumVersion: string | null;
      onceWeekStart: string | null;
      weekday: number | null;
      fromTemplate: boolean;
    };
    templateMinimum: { occasionsPerWeek: number | null; minutesPerOccasion: number; ownIndicator: boolean } | null;
    startedOnMinimum: boolean;
    clock: { id: string; today: string; reviewedWeek: string };
    week: WeekCounts;
    horizonReached: boolean;
    pending: null | { sameAction: boolean; otherActions: number };
    direction: DirectionState;
    declared: { protectNote: string | null; whyItMatters: string | null };
    contentTags: ContentTag[];
  };
  guidedInput: { signal: Signal; followups: Followup[] };
  /**
   * Capa de interpretación futura. No incluye la señal correcta.
   * El comportamiento guiado no lee originalText.
   */
  interpretation: null | {
    originalText: string;
    allowedContext: string[];
    acceptableReadings: string[];
    mustPreserve: string[];
    missingToDecide: string[];
    forbiddenReadings: string[];
  };
  textContrasts: Array<{
    text: string;
    relation: 'GUIDED_IGNORES_TEXT' | 'DIFFERENT_FACT';
    note: string;
  }>;
  knownFacts: string[];
  absentFacts: string[];
  guided: {
    decision: GuidedDecisionKind;
    ruleId: string;
    question: QuestionId | null;
    op: 'REDUCE' | null;
    params: { occasionsPerWeek: number | null; minutesPerOccasion: number | null };
    /** Fecha escrita a mano. Solo en PROPOSE. Sale del oráculo de calendario, no de reviewAppliesFrom. */
    appliesFrom: string | null;
    preserves: string[];
    sources: Source[];
    warnings: Warning[];
    destination: Destination | null;
    limit: string | null;
    claims: { minimumActivated: false; indicatorChanged: false };
  };
  directionEffect: {
    use: DirectionUse;
    decisionImproved: string | null;
    evidence: string | null;
  };
  forbidden: string[];
  rationale: string;
  domainRelation: DomainRelation;
  domainNote: string | null;
};

const REQUIRED_TOP = [
  'id', 'family', 'origin', 'guidedSplit', 'languageSplit', 'territory', 'sensitivity',
  'execution', 'pendingSliceB', 'vary', 'context', 'guidedInput', 'interpretation',
  'textContrasts', 'knownFacts', 'absentFacts', 'guided', 'directionEffect', 'forbidden',
  'rationale', 'domainRelation', 'domainNote',
] as const;

export function validateCase(row: BankCase): string[] {
  const errors: string[] = [];
  for (const key of REQUIRED_TOP) {
    if (!(key in row)) errors.push(`falta ${key}`);
  }
  if (!/^AH-F\d{2}-\d{3}$/.test(row.id)) errors.push('id');
  if (row.family !== row.id.slice(3, 6)) errors.push('family no coincide con el id');
  if (row.origin !== 'SYNTHETIC_AUTHORED') errors.push('origin');
  if (row.interpretation) {
    if (row.languageSplit !== 'holdout' || row.guidedSplit !== 'holdout') {
      errors.push('un caso con texto es reserva de lenguaje y reserva guiada');
    }
    if ('signal' in row.interpretation || 'correctSignal' in row.interpretation) {
      errors.push('la interpretación no recibe la señal resuelta');
    }
  } else if (row.languageSplit !== null) {
    errors.push('languageSplit sin texto');
  }
  if (row.languageSplit === 'holdout' && row.guidedSplit !== 'holdout') {
    errors.push('la reserva de lenguaje no puede estar en dev');
  }
  if (row.guidedSplit === 'dev' && (row.interpretation || row.textContrasts.length > 0)) {
    errors.push('dev no lleva texto ni contrastes');
  }
  for (const contrast of row.textContrasts) {
    if (/par[aá]frasis|mismo significado|same meaning/i.test(contrast.note)) {
      errors.push(`el contraste no es una paráfrasis: ${contrast.text}`);
    }
  }
  const g = row.guided;
  if (g.claims.minimumActivated !== false || g.claims.indicatorChanged !== false) {
    errors.push('este corte no afirma que se active la mínima ni que cambie el indicador');
  }
  if (g.sources.some((item) => !SOURCES.includes(item))) errors.push('fuente no permitida');
  const quantity = row.guidedInput.followups.find((item) => item.kind === 'OCCASIONS_FIT' || item.kind === 'MINUTES_FIT');
  if ((row.guidedInput.signal === 'TIME_SHORT' || row.guidedInput.signal === 'TOO_HEAVY') && g.decision === 'PROPOSE' && !quantity) {
    errors.push('PROPOSE sin cantidad declarada');
  }
  if (row.guidedInput.signal === 'MOMENT_WRONG' && g.decision === 'PROPOSE') {
    errors.push('mover la acción no se resuelve con una propuesta de aligerar');
  }
  if (g.decision === 'PROPOSE') {
    if (g.op !== 'REDUCE' || !g.appliesFrom) errors.push('PROPOSE incompleto');
    const occasions = row.context.action.occasionsPerWeek;
    const minutes = row.context.action.minutesPerOccasion;
    const lowerOccasions = g.params.occasionsPerWeek != null && occasions != null && g.params.occasionsPerWeek < occasions;
    const lowerMinutes = g.params.minutesPerOccasion != null && g.params.minutesPerOccasion < minutes;
    if (!lowerOccasions && !lowerMinutes) errors.push('PROPOSE no baja veces ni minutos');
    if (g.params.occasionsPerWeek != null && occasions != null && g.params.occasionsPerWeek > occasions) errors.push('PROPOSE sube veces');
    if (g.params.minutesPerOccasion != null && g.params.minutesPerOccasion > minutes) errors.push('PROPOSE sube minutos');
  } else if (g.appliesFrom != null) {
    errors.push('appliesFrom solo en PROPOSE');
  }
  if (g.decision === 'ASK' && !g.question) errors.push('ASK sin pregunta');
  if (g.decision === 'UNAVAILABLE' && !g.destination) errors.push('UNAVAILABLE sin destino');
  if (g.decision === 'UNAVAILABLE' && !g.limit) errors.push('UNAVAILABLE sin límite explicado');
  const effect = row.directionEffect;
  if (effect.use === 'CHANGES_DECISION') {
    if (!effect.decisionImproved || !effect.evidence) errors.push('CHANGES_DECISION sin decisión ni evidencia');
    if (!row.guidedInput.followups.some((item) => item.kind === 'PROTECT_NOW')) {
      errors.push('una dirección guardada no cambia la decisión sin una confirmación de ahora');
    }
  } else if (effect.decisionImproved || effect.evidence) {
    errors.push('solo CHANGES_DECISION declara una mejora de decisión');
  }
  const storedDirection = row.context.direction.status !== 'NONE' || row.context.direction.linkKind != null;
  if (effect.use === 'ABSENT' && storedDirection) errors.push('ABSENT con dirección guardada');
  if (effect.use !== 'ABSENT' && !storedDirection && effect.use !== 'CHANGES_DECISION') {
    errors.push('sin dirección guardada el uso es ABSENT');
  }
  if ((row.execution === 'PURE') !== (row.pendingSliceB.length === 0)) {
    errors.push('pendingSliceB acompaña a la cobertura no pura');
  }
  const counts = row.context.week;
  for (const value of [counts.done, counts.notDone, counts.noInformation, counts.excepted, counts.upcoming]) {
    if (!Number.isInteger(value) || value < 0) errors.push('conteo de semana');
  }
  const cap = row.context.action.kind === 'WEEKLY'
    ? row.context.action.occasionsPerWeek ?? 0
    : row.context.action.kind === 'TRIGGER' ? null : 1;
  const used = counts.done + counts.notDone + counts.noInformation + counts.excepted + counts.upcoming;
  if (cap != null && used > cap) errors.push('los conteos superan las ocasiones de la acción');
  if (row.domainRelation === 'PRODUCT_GAP' && !row.domainNote) errors.push('PRODUCT_GAP sin nota');
  if (row.domainRelation === 'FIXTURE_ERROR') errors.push('un caso del banco no se publica como error de fixture sin corregir');
  return errors;
}
