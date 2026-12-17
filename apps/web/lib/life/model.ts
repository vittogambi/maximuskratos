/**
 * Provisional prototype state. Close to the V2.1 contract, not a Prisma model.
 * Identity is `id`, never the array index.
 * Commitment, schedule and tracking are independent fields.
 */

export type CommitmentLevel = 'NON_NEGOTIABLE' | 'REQUIRED' | 'DESIRED' | 'DISPENSABLE';

export type Tracking = 'NONE' | 'OPTIONAL' | 'REQUIRED';

export type Incorporation = 'INCORPORATED' | 'ASPIRATIONAL';

export type ActivityType =
  | 'sleep'
  | 'sport'
  | 'food'
  | 'work'
  | 'learning'
  | 'social'
  | 'home'
  | 'transit'
  | 'care'
  | 'money'
  | 'leisure'
  | 'metric'
  | 'other';

export type ReviewGroup =
  | 'rest_care'
  | 'work_study'
  | 'food_home'
  | 'relations'
  | 'sport_personal'
  | 'transit_other';

export type Placement = 'pillar' | 'flex' | 'metric';

export type ActivityRole = 'rest' | 'life' | 'metric';

export type Moment = 'morning' | 'afternoon' | 'evening';

export type ClockRange = {
  id: string;
  days: number[];
  start: string;
  end: string;
  spansNextDay: boolean;
  label?: string;
};

export type Anchor = {
  id: string;
  day: number;
  start: string;
  end: string;
  spansNextDay: boolean;
  label?: string;
};

export type Schedule =
  | { kind: 'unset' }
  | { kind: 'unquantified'; days?: number[] }
  | { kind: 'clock'; ranges: ClockRange[] }
  | { kind: 'duration'; days: number[]; minutes: number }
  | { kind: 'weekly_hours'; minutes: number }
  | {
      kind: 'weekly_count';
      times: number;
      minutesEach: number;
      daysAllowed: number[];
      moment: Moment | null;
      anchors: Anchor[];
    }
  | {
      kind: 'window';
      days: number[];
      windowStart: string;
      windowEnd: string;
      durationMin: number;
      anchor: Anchor | null;
    }
  | {
      kind: 'metric';
      unit: string;
      aggregation: 'sum' | 'replace';
      targetOp: 'at_least' | 'at_most' | null;
      targetValue: number | null;
    };

export type Activity = {
  id: string;
  catalogKey: string | null;
  name: string;
  type: ActivityType;
  reviewGroup: ReviewGroup;
  placement: Placement;
  role: ActivityRole;
  commitment: CommitmentLevel;
  tracking: Tracking;
  incorporation: Incorporation;
  schedule: Schedule;
  exclusive: boolean;
  compatibleWith: string[];
  territory: 'MENTALIDAD' | 'FINANZAS' | 'RELACIONES' | 'SALUD_FISICA' | null;
  configured: boolean;
  existingActivityId?: string | null;
};

export type WeekView = 'day' | 'week' | 'span';

export type PrototypeState = {
  step: number;
  activities: Activity[];
  skippedGroups: ReviewGroup[];
  confirmed: boolean;
  overloadAccepted: boolean;
  nextId: number;
  view: WeekView;
  focusDay: number;
};

export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

export const DAY_LABEL: Record<number, string> = {
  1: 'Lunes',
  2: 'Martes',
  3: 'Miércoles',
  4: 'Jueves',
  5: 'Viernes',
  6: 'Sábado',
  7: 'Domingo',
};

export const DAY_SHORT: Record<number, string> = {
  1: 'L',
  2: 'M',
  3: 'X',
  4: 'J',
  5: 'V',
  6: 'S',
  7: 'D',
};

export const FLOW_LAST = 5;
export const FLOW_DONE = 6;

export function emptyState(): PrototypeState {
  return {
    step: 0,
    activities: [],
    skippedGroups: [],
    confirmed: false,
    overloadAccepted: false,
    nextId: 1,
    view: 'day',
    focusDay: 1,
  };
}

export function allocatedId(state: PrototypeState, prefix = 'act'): { id: string; nextId: number } {
  const id =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${prefix}_${state.nextId}_${Date.now()}`;
  return { id, nextId: state.nextId + 1 };
}
