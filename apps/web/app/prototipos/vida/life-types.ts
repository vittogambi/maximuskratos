export type ClockLine = {
  key: string;
  kind: 'CLOCK';
  days: number[];
  start: string;
  end: string;
  spansNextDay: boolean;
  label?: string | null;
};

export type DayLine = {
  key: string;
  kind: 'DAY';
  days: number[];
  minutes: number;
};

export type CountLine = {
  key: string;
  kind: 'COUNT';
  count: number;
  minutesEach: number;
  dayConstraint: 'ANY' | 'ONLY';
  days: number[];
  moment: 'MORNING' | 'AFTERNOON' | 'EVENING' | null;
};

export type HoursLine = {
  key: string;
  kind: 'WEEKLY_HOURS';
  minutes: number;
};

export type WindowLine = {
  key: string;
  kind: 'WINDOW';
  days: number[];
  windowStart: string;
  windowEnd: string;
  minutes: number;
};

export type UnquantifiedLine = {
  key: string;
  kind: 'UNQUANTIFIED';
  days?: number[];
};

export type ScheduleLine = ClockLine | DayLine | CountLine | HoursLine | WindowLine | UnquantifiedLine;

export type ScheduleDoc = {
  version: 1;
  lines: ScheduleLine[];
  compatibleActivityIds?: string[];
};

export type PolicyView = {
  id: string;
  title: string;
  typeKey: string;
  commitment: string;
  tracking: string;
  incorporation: 'INCORPORATED' | 'ASPIRATIONAL';
  exclusive: boolean;
  territory: string | null;
  schedule: ScheduleDoc;
  effectiveFrom: string;
  effectiveTo: string | null;
};

export type OccurrenceView = {
  id: string | null;
  persisted?: boolean;
  ref?: string;
  slot: number;
  habitualKey: string;
  lineOrdinal: number;
  plannedDay: string | null;
  plannedStart: string | null;
  plannedEnd: string | null;
  spansNextDay: boolean;
  origin: string;
  status: string;
  revision: number;
  nominalMinutes: number | null;
  shield: string | null;
};

export type VirtualItem = {
  id: null;
  persisted: false;
  ref: string;
  activityId: string;
  policyId: string;
  weekStart: string;
  habitualKey: string;
  lineOrdinal: number;
  plannedDay: string | null;
  plannedStart: string | null;
  plannedEnd: string | null;
  spansNextDay: boolean;
  nominalMinutes: number;
};

export type DatedWeekResponse = {
  mode: 'REALIZED' | 'VIRTUAL' | 'FORECAST' | 'ABSENT';
  weekStart: string;
  activities: Array<{
    id: string;
    archivedAt?: string | null;
    policy?: PolicyView | null;
    policies?: PolicyView[];
    occurrences?: OccurrenceView[];
    items?: VirtualItem[];
    figures?: Figures;
  }>;
};

export type Figures = {
  reservedMinutes: number;
  estimatedMinutes: number;
  totalMinutes: number;
  unblockedMinutes?: number;
  remainderMinutes?: number;
};

export type TemplateActivity = {
  id: string;
  catalogKey: string | null;
  archivedAt: string | null;
  policyRevision: number;
  policy: PolicyView | null;
  lineKeys: string[];
  figures: Figures;
};

export type LifeMetric = {
  id: string;
  catalogKey: string;
  title: string;
  unit: string;
  aggregation: string;
  period: string;
  targetOp: string | null;
  targetValue: number | null;
  tracking: string;
};

export type TemplateResponse = {
  today: string;
  weekStart: string;
  templateMinutes: number;
  figures: Figures;
  incorporatedCount: number;
  wishCount: number;
  activities: TemplateActivity[];
  metrics?: LifeMetric[];
  realizationCount: number;
};

export type SnapshotActivity = {
  id: string;
  catalogKey: string | null;
  archivedAt: string | null;
  policyRevision: number;
  policy: PolicyView | null;
  occurrences: OccurrenceView[];
  allOccurrences: OccurrenceView[];
  figures: Figures;
};

export type SnapshotResponse = {
  today: string;
  weekStart: string;
  mode: 'REALIZED' | 'ABSENT' | 'VIRTUAL' | 'FORECAST';
  activities: SnapshotActivity[];
};
