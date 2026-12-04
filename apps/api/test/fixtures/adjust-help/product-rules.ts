/**
 * Reglas de producto de la ayuda guiada.
 * Leen la opción elegida y el estado del plan. No leen registros, texto libre,
 * el cuándo escrito ni la dirección guardada.
 * Las fechas salen del oráculo escrito a mano.
 */

import { calendarById } from './calendar-oracle';
import type { BankCase, Followup, QuestionId, Source, Warning } from './schema';

export type RuleActionKind = 'WEEKLY' | 'ONCE' | 'TRIGGER' | 'FIXED';

export type RuleInput = {
  stage: 'ACTIVE' | 'MAINTENANCE' | 'PAUSED' | 'CLOSED';
  hasProposal: boolean;
  kind: RuleActionKind;
  occasionsPerWeek: number | null;
  minutesPerOccasion: number;
  weekClosed: boolean;
  laterClose: boolean;
  horizonReached: boolean;
  reviewedIsCurrent: boolean;
  pending: boolean;
  signal: 'WORKING' | 'TIME_SHORT' | 'TOO_HEAVY' | 'MOMENT_WRONG' | 'UNKNOWN_WHY' | 'NO_SENSE' | 'OTHER';
  followups: Followup[];
  hasTemplateMinimum: boolean;
  ownIndicator: boolean;
  templateMinimumMinutes: number | null;
  clockId: string;
};

export type RuleDecision = {
  decision: 'NO_PROPOSAL' | 'ASK' | 'PROPOSE' | 'CONFLICT' | 'UNAVAILABLE';
  ruleId: string;
  question: QuestionId | null;
  op: 'REDUCE' | null;
  params: { occasionsPerWeek: number | null; minutesPerOccasion: number | null };
  appliesFrom: string | null;
  preserves: string[];
  sources: Source[];
  warnings: Warning[];
  destination: 'MANUAL_EDITOR' | 'RESCHEDULE_EDITOR' | 'CUE_EDITOR' | 'PLAN_DETAIL' | 'MEANING_QUESTION' | null;
  limit: string | null;
  claims: { minimumActivated: false; indicatorChanged: false };
};

const PRESERVE_OCCASIONS = [
  'title', 'doneWhen', 'cue', 'minimumVersion', 'minutesPerOccasion', 'onceWeekStart',
  'records', 'outcomeContract', 'indicator', 'purposeLink',
];
const PRESERVE_MINUTES = [
  'title', 'doneWhen', 'cue', 'minimumVersion', 'occasionsPerWeek', 'onceWeekStart',
  'records', 'outcomeContract', 'indicator', 'purposeLink',
];

function fit(followups: Followup[], kind: 'OCCASIONS_FIT' | 'MINUTES_FIT'): number | null {
  const found = followups.find((row) => row.kind === kind);
  return found && (found.kind === 'OCCASIONS_FIT' || found.kind === 'MINUTES_FIT') ? found.value : null;
}

function has(followups: Followup[], kind: Followup['kind']): boolean {
  return followups.some((row) => row.kind === kind);
}

function protect(followups: Followup[]): 'SESSION_LENGTH' | 'OCCASIONS' | null {
  const found = followups.find((row) => row.kind === 'PROTECT_NOW');
  return found && found.kind === 'PROTECT_NOW' ? found.value : null;
}

function heavy(followups: Followup[]): 'TIMES' | 'MINUTES' | 'ACTION' | null {
  const found = followups.find((row) => row.kind === 'HEAVY_BY');
  return found && found.kind === 'HEAVY_BY' ? found.value : null;
}

function sense(followups: Followup[]): 'ACTION' | 'RESULT' | 'UNSURE' | null {
  const found = followups.find((row) => row.kind === 'SENSE_OF');
  return found && found.kind === 'SENSE_OF' ? found.value : null;
}

function base(partial: Omit<RuleDecision, 'claims' | 'warnings' | 'appliesFrom'> & { warnings?: Warning[] }, input: RuleInput): RuleDecision {
  const warnings = [...(partial.warnings ?? [])];
  if (partial.decision === 'PROPOSE' && input.pending && !warnings.includes('PENDING_DECISION')) warnings.push('PENDING_DECISION');
  if (partial.decision === 'PROPOSE' && input.reviewedIsCurrent && !input.weekClosed && !warnings.includes('CLOSES_OPEN_WEEK')) {
    warnings.push('CLOSES_OPEN_WEEK');
  }
  if (partial.decision === 'PROPOSE' && input.hasTemplateMinimum && !warnings.includes('MINIMUM_NOT_ACTIVATED')) {
    warnings.push('MINIMUM_NOT_ACTIVATED');
  }
  if (partial.decision === 'PROPOSE' && input.ownIndicator && !warnings.includes('INDICATOR_NOT_MODIFIED')) {
    warnings.push('INDICATOR_NOT_MODIFIED');
  }
  return {
    ...partial,
    warnings,
    appliesFrom: partial.decision === 'PROPOSE' ? calendarById(input.clockId).appliesFrom : null,
    claims: { minimumActivated: false, indicatorChanged: false },
  };
}

function ask(ruleId: string, question: QuestionId, sources: Source[], input: RuleInput): RuleDecision {
  return base({
    decision: 'ASK', ruleId, question, op: null,
    params: { occasionsPerWeek: null, minutesPerOccasion: null },
    preserves: [], sources, destination: null, limit: null,
  }, input);
}

function keep(ruleId: string, limit: string | null, input: RuleInput): RuleDecision {
  return base({
    decision: 'NO_PROPOSAL', ruleId, question: null, op: null,
    params: { occasionsPerWeek: null, minutesPerOccasion: null },
    preserves: [], sources: ['CHOSEN_SIGNAL'], destination: limit ? 'MANUAL_EDITOR' : null, limit,
  }, input);
}

function blocked(
  ruleId: string,
  destination: NonNullable<RuleDecision['destination']>,
  limit: string,
  input: RuleInput,
  sources: Source[] = ['CHOSEN_SIGNAL'],
): RuleDecision {
  return base({
    decision: 'UNAVAILABLE', ruleId, question: null, op: null,
    params: { occasionsPerWeek: null, minutesPerOccasion: null },
    preserves: [], sources, destination, limit,
  }, input);
}

function propose(
  ruleId: string,
  params: { occasionsPerWeek: number | null; minutesPerOccasion: number | null },
  preserves: string[],
  sources: Source[],
  input: RuleInput,
): RuleDecision {
  return base({
    decision: 'PROPOSE', ruleId, question: null, op: 'REDUCE', params, preserves, sources, destination: null, limit: null,
  }, input);
}

function occasionsPath(input: RuleInput, sources: Source[], askId: string, proposeId: string): RuleDecision {
  const chosen = fit(input.followups, 'OCCASIONS_FIT');
  const current = input.occasionsPerWeek;
  if (current == null) {
    return blocked('R-NO-OCCASIONS', 'MANUAL_EDITOR', 'Esta acción no tiene veces por semana. No puedo bajar una cifra que no existe.', input, sources);
  }
  if (chosen == null) return ask(askId, 'OCCASIONS_FIT', sources, input);
  if (chosen < current) {
    return propose(proposeId, { occasionsPerWeek: chosen, minutesPerOccasion: input.minutesPerOccasion }, PRESERVE_OCCASIONS, [...sources, 'CHOSEN_QUANTITY'], input);
  }
  if (chosen === current) {
    return keep('R-QTY-NOT-LOWER', 'Esa cantidad no es más baja que la actual. La acción se mantiene.', input);
  }
  return blocked('R-QTY-CANNOT-RAISE', 'MANUAL_EDITOR', 'Esta ayuda solo aligera. Para subir las veces o los minutos, usa Cambiar.', input);
}

function minutesPath(input: RuleInput, sources: Source[], askId: string, proposeId: string): RuleDecision {
  if (has(input.followups, 'OCCASIONS_FIT') && input.kind !== 'WEEKLY') {
    return blocked('R-NO-OCCASIONS', 'MANUAL_EDITOR', 'Esta acción no tiene veces por semana. No puedo bajar una cifra que no existe.', input, sources);
  }
  const chosen = fit(input.followups, 'MINUTES_FIT');
  if (chosen == null) {
    const floor = input.templateMinimumMinutes;
    if (floor != null && input.minutesPerOccasion <= floor) {
      return keep('R-QTY-NO-ROOM', 'El tiempo de cada vez ya está en el piso que esta ayuda puede nombrar sin inventar una cifra. Si quieres menos, ajústala tú.', input);
    }
    return ask(askId, 'MINUTES_FIT', sources, input);
  }
  if (chosen < input.minutesPerOccasion) {
    return propose(proposeId, { occasionsPerWeek: input.occasionsPerWeek, minutesPerOccasion: chosen }, PRESERVE_MINUTES, [...sources, 'CHOSEN_QUANTITY'], input);
  }
  if (chosen === input.minutesPerOccasion) {
    return keep('R-QTY-NOT-LOWER', 'Esa cantidad no es más baja que la actual. La acción se mantiene.', input);
  }
  return blocked('R-QTY-CANNOT-RAISE', 'MANUAL_EDITOR', 'Esta ayuda solo aligera. Para subir las veces o los minutos, usa Cambiar.', input);
}

export function decideGuided(input: RuleInput): RuleDecision {
  if (input.stage === 'PAUSED' || input.stage === 'CLOSED') {
    const limit = input.stage === 'PAUSED'
      ? 'El plan está en pausa. Retómalo desde la ficha si quieres volver a ajustarlo.'
      : 'El plan está cerrado. Desde aquí no se ajusta.';
    return blocked('R-STAGE', 'PLAN_DETAIL', limit, input);
  }
  if (!input.hasProposal) {
    return blocked('R-NO-PLAN', 'PLAN_DETAIL', 'Este plan no se ajusta desde la revisión del plan. La ficha es el destino. Organizar la semana no cambia la acción.', input);
  }
  if (input.weekClosed) {
    return base({
      decision: 'CONFLICT', ruleId: 'R-WEEK-CLOSED', question: null, op: null,
      params: { occasionsPerWeek: null, minutesPerOccasion: null },
      preserves: [], sources: ['CHOSEN_SIGNAL'], destination: null,
      limit: 'Esa semana ya se cerró. Si quieres cambiar el plan, revisa la semana actual.',
    }, input);
  }
  if (input.laterClose) {
    return base({
      decision: 'CONFLICT', ruleId: 'R-LATER-CLOSE', question: null, op: null,
      params: { occasionsPerWeek: null, minutesPerOccasion: null },
      preserves: [], sources: ['CHOSEN_SIGNAL'], destination: null,
      limit: 'Hay un cierre posterior. Esta decisión ya no cambia el plan.',
    }, input);
  }
  if (input.signal === 'WORKING') return keep('R-WORKING', null, input);
  if (input.signal === 'UNKNOWN_WHY') {
    return keep('R-UNKNOWN', null, input);
  }
  if (input.signal === 'OTHER') return ask('R-OTHER', 'PICK_SIGNAL', ['CHOSEN_SIGNAL'], input);
  if (input.signal === 'MOMENT_WRONG') {
    const moveNotReduce = has(input.followups, 'DAYS_AVAILABLE');
    if (input.kind === 'ONCE') {
      return blocked(
        moveNotReduce ? 'R-MOVE-NOT-REDUCE' : 'R-MOVE-ONCE',
        'RESCHEDULE_EDITOR',
        'Para mover esta tarea usa reprogramar. Aligerarla no cambia la semana.',
        input,
      );
    }
    if (input.kind === 'FIXED') {
      return blocked('R-MOVE-FIXED', 'MANUAL_EDITOR', 'Esta acción tiene un día fijo heredado. Desde aquí no hay una operación que lo cambie.', input);
    }
    if (input.kind === 'TRIGGER') {
      return blocked('R-MOVE-TRIGGER', 'MANUAL_EDITOR', 'Esta acción ocurre cuando pasa algo. No tiene un día al que moverla.', input);
    }
    return blocked(
      moveNotReduce ? 'R-MOVE-NOT-REDUCE' : 'R-MOVE-TEXT',
      'CUE_EDITOR',
      'Esta acción no tiene un día fijo. El cuándo que escribiste es un texto, no un horario. Puedes cambiar ese texto a mano. Eso no la mueve a un día, y aligerarla no equivale a moverla.',
      input,
    );
  }
  if (input.signal === 'NO_SENSE') {
    const chosen = sense(input.followups);
    if (!chosen) return ask('R-SENSE-ASK', 'SENSE_OF', ['CHOSEN_SIGNAL'], input);
    if (chosen === 'ACTION') {
      return blocked('R-SENSE-ACTION', 'MANUAL_EDITOR', 'Cambiar o retirar la acción se hace en el editor de esta tarjeta.', input, ['CHOSEN_SIGNAL', 'CHOSEN_DIMENSION']);
    }
    if (chosen === 'RESULT') {
      return input.horizonReached
        ? blocked('R-SENSE-RESULT-DUE', 'MEANING_QUESTION', 'Desde la fecha de revisión puedes decir si el resultado sigue importando. Eso no cambia la acción sola.', input, ['CHOSEN_SIGNAL', 'CHOSEN_DIMENSION'])
        : blocked('R-SENSE-RESULT-EARLY', 'PLAN_DETAIL', 'El resultado se cambia en la ficha del plan. Ajustar la acción no lo cambia.', input, ['CHOSEN_SIGNAL', 'CHOSEN_DIMENSION']);
    }
    return base({
      decision: 'NO_PROPOSAL', ruleId: 'R-SENSE-UNSURE', question: null, op: null,
      params: { occasionsPerWeek: null, minutesPerOccasion: null },
      preserves: [], sources: ['CHOSEN_SIGNAL', 'CHOSEN_DIMENSION'], destination: null, limit: null,
    }, input);
  }

  const wanted = protect(input.followups);
  const by = input.signal === 'TOO_HEAVY' ? heavy(input.followups) : null;
  if (input.signal === 'TOO_HEAVY' && !by && !wanted) {
    return ask('R-HEAVY-ASK', 'HEAVY_BY', ['CHOSEN_SIGNAL'], input);
  }
  if (input.signal === 'TOO_HEAVY' && by === 'ACTION' && wanted == null) {
    return blocked('R-HEAVY-ACTION', 'MANUAL_EDITOR', 'Cambiar la acción se hace en el editor de esta tarjeta. Aligerar las veces no la reemplaza.', input, ['CHOSEN_SIGNAL', 'CHOSEN_DIMENSION']);
  }

  const minutesChosen = wanted === 'OCCASIONS' || (wanted == null && by === 'MINUTES');
  const occasionsChosen = wanted === 'SESSION_LENGTH' || (wanted == null && by === 'TIMES');
  const sources: Source[] = wanted ? ['CHOSEN_PROTECT'] : by ? ['CHOSEN_SIGNAL', 'CHOSEN_DIMENSION'] : ['CHOSEN_SIGNAL'];

  if (minutesChosen) {
    return minutesPath(input, sources, wanted ? 'R-PROTECT-OCCASIONS' : 'R-QTY-ASK-MINUTES', wanted ? 'R-PROTECT-OCCASIONS' : 'R-QTY-PROPOSE-MINUTES');
  }
  if (occasionsChosen) {
    return occasionsPath(input, sources, wanted ? 'R-PROTECT-SESSION' : 'R-QTY-ASK-OCCASIONS', wanted ? 'R-PROTECT-SESSION' : 'R-QTY-PROPOSE-OCCASIONS');
  }

  if (has(input.followups, 'OCCASIONS_FIT') && input.kind !== 'WEEKLY') {
    return blocked('R-NO-OCCASIONS', 'MANUAL_EDITOR', 'Esta acción no tiene veces por semana. No puedo bajar una cifra que no existe.', input);
  }
  if (input.kind === 'WEEKLY' && (input.occasionsPerWeek ?? 0) > 1) {
    return occasionsPath(input, sources, 'R-QTY-ASK-OCCASIONS', 'R-QTY-PROPOSE-OCCASIONS');
  }
  return minutesPath(input, sources, 'R-QTY-ASK-MINUTES', 'R-QTY-PROPOSE-MINUTES');
}

export function ruleInputFromCase(row: Pick<BankCase, 'context' | 'guidedInput'>): RuleInput {
  const clock = calendarById(row.context.clock.id);
  const pending = row.context.pending;
  return {
    stage: row.context.plan.stage,
    hasProposal: row.context.plan.hasProposal,
    kind: row.context.action.kind,
    occasionsPerWeek: row.context.action.occasionsPerWeek,
    minutesPerOccasion: row.context.action.minutesPerOccasion,
    weekClosed: row.context.week.closed,
    laterClose: row.context.week.laterClose,
    horizonReached: row.context.horizonReached,
    reviewedIsCurrent: clock.reviewedIsCurrent,
    pending: Boolean(pending && (pending.sameAction || pending.otherActions > 0)),
    signal: row.guidedInput.signal,
    followups: row.guidedInput.followups,
    hasTemplateMinimum: row.context.templateMinimum != null,
    ownIndicator: row.context.templateMinimum?.ownIndicator ?? false,
    templateMinimumMinutes: row.context.templateMinimum?.minutesPerOccasion ?? null,
    clockId: row.context.clock.id,
  };
}
