import type { PolicyRow } from './policy';
import type { ScheduleDoc } from './schedule';

export type OccurrenceStatus = 'EXPECTED' | 'MOVED' | 'CANCELLED' | 'EXCEPTED' | 'EXTRA';
export type OccurrenceOrigin = 'PROJECTED' | 'WEEK';

export type OccurrenceRow = {
  id: string;
  activityId: string;
  policyId: string;
  weekStart: string;
  slot: number;
  habitualKey: string;
  lineOrdinal: number;
  origin: OccurrenceOrigin;
  shield: 'EXECUTED' | null;
  nominalMinutes: number | null;
  plannedDay: string | null;
  plannedStart: string | null;
  plannedEnd: string | null;
  spansNextDay: boolean;
  status: OccurrenceStatus;
  revision: number;
};

export type ActivityRow = {
  id: string;
  userId: string;
  kind: 'BLOCK' | 'METRIC';
  catalogKey: string | null;
  archivedAt: string | null;
  policyRevision: number;
  createdAt: string;
};

export type ReconcileResult = {
  occurrences: OccurrenceRow[];
  createdIds: string[];
  cancelledIds: string[];
  updatedIds: string[];
};

export type Allocate = {
  id: () => string;
};

export type WeekMode = 'REALIZED' | 'VIRTUAL' | 'FORECAST';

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
  nominalMinutes: number | null;
};

export type Distribution = {
  reservedMinutes: number;
  estimatedMinutes: number;
  totalMinutes: number;
  elapsedMinutes: number;
  occupation: { day: string; minutes: number }[];
  territoryCoverage: 'none' | 'partial' | 'complete';
  unscopedReserved: number;
};

export type PolicyInput = PolicyRow;

export type Schedule = ScheduleDoc;
