import type { ActionChangeInput, ReviewAction } from '../../src/journey/intervention/action-review';
import type { BankCase } from '../fixtures/adjust-help/schema';

export function reviewActionOf(row: Pick<BankCase, 'context'>): ReviewAction {
  const action = row.context.action;
  return {
    id: action.id,
    title: action.title,
    doneWhen: action.doneWhen,
    cue: action.cue,
    minimumVersion: action.minimumVersion,
    occasionsPerWeek: action.occasionsPerWeek,
    minutesPerOccasion: action.minutesPerOccasion,
    kind: action.kind,
    onceWeekStart: action.onceWeekStart,
    position: 0,
  };
}

/** Solo envía las cifras que realmente bajan. No rellena el cuándo ni el criterio. */
export function reduceChangeOf(row: Pick<BankCase, 'context' | 'guided'>): ActionChangeInput {
  const change: ActionChangeInput = { actionId: row.context.action.id, op: 'REDUCE' };
  const occasions = row.guided.params.occasionsPerWeek;
  const minutes = row.guided.params.minutesPerOccasion;
  if (occasions != null && occasions !== row.context.action.occasionsPerWeek) change.occasionsPerWeek = occasions;
  if (minutes != null && minutes !== row.context.action.minutesPerOccasion) change.minutesPerOccasion = minutes;
  return change;
}
