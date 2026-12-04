import type { BankCase, DirectionState, WeekCounts } from './schema';

/** Solo estos dos campos se derivan. El resto entra completo en cada caso. */
export const DECLARED_DERIVED = ['origin', 'family'] as const;

export const ACTION_ID = 'action-1';

export const EMPTY_WEEK: WeekCounts = {
  done: 0, notDone: 0, noInformation: 0, excepted: 0, upcoming: 0, closed: false, laterClose: false,
};

export const NO_DIRECTION: DirectionState = {
  status: 'NONE', linkKind: null, changedSinceLink: false, statement: null,
};

export const NO_PARAMS = { occasionsPerWeek: null, minutesPerOccasion: null };

export const CLAIMS = { minimumActivated: false as const, indicatorChanged: false as const };

export const PRESERVE_OCCASIONS = [
  'title', 'doneWhen', 'cue', 'minimumVersion', 'minutesPerOccasion', 'onceWeekStart',
  'records', 'outcomeContract', 'indicator', 'purposeLink',
];

export const PRESERVE_MINUTES = [
  'title', 'doneWhen', 'cue', 'minimumVersion', 'occasionsPerWeek', 'onceWeekStart',
  'records', 'outcomeContract', 'indicator', 'purposeLink',
];

type Authored = Omit<BankCase, 'origin' | 'family'>;

export function authoredCase(spec: Authored): BankCase {
  return {
    ...spec,
    origin: 'SYNTHETIC_AUTHORED',
    family: spec.id.slice(3, 6),
  };
}
