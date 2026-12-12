import { emptySchedule, v4ScheduleToDoc, type V4Schedule } from './foundation-bridge';
import { analyzeFoundation, planningHash, type FoundationTimeReport, type TemporalActivity } from './foundation-time';
import { confirmationBlockers, type FoundationBlocker } from './foundation-sufficiency';
import { LifeError } from './errors';
import { COMMITMENTS, INCORPORATIONS, TRACKINGS, TERRITORIES, TYPE_KEYS, parseSchedule, type ScheduleDoc } from './schedule';
import { throwIfInvalidSchedule } from './v4-contract';

export const DRAFT_SCHEMA_VERSION = 1;
export const REVIEW_GROUPS = [
  'rest_care',
  'work_study',
  'food_home',
  'relations',
  'sport_personal',
  'transit_other',
] as const;
export const METRIC_KEYS = ['water', 'steps', 'caffeine', 'sleep-log'] as const;
export const ROLES = ['rest', 'life', 'metric'] as const;

export type DraftMetric = {
  id: string;
  catalogKey: (typeof METRIC_KEYS)[number];
  title: string;
  unit: string;
  aggregation: 'sum' | 'replace';
  period: 'daily';
  targetOp: 'at_least' | 'at_most' | null;
  targetValue: number | null;
  tracking: string;
};

export type DraftActivity = {
  id: string;
  catalogKey: string | null;
  name: string;
  typeKey: string;
  reviewGroup: string;
  placement: string;
  role: (typeof ROLES)[number];
  commitment: string;
  tracking: string;
  incorporation: string;
  exclusive: boolean;
  compatibleWith: string[];
  territory: string | null;
  configured: boolean;
  existingActivityId: string | null;
  schedule: V4Schedule;
};

export type DraftPayload = {
  step: number;
  view: 'day' | 'week' | 'span';
  focusDay: number;
  activities: DraftActivity[];
  metrics: DraftMetric[];
  skippedGroups: string[];
  overloadAccepted: boolean;
  overloadPlanningHash: string | null;
};

export type EvaluatedDraft = {
  payload: DraftPayload;
  temporal: TemporalActivity[];
  figures: FoundationTimeReport;
  blockers: FoundationBlocker[];
  planningHash: string;
  overloadAccepted: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function parseV4Schedule(raw: unknown): V4Schedule {
  if (!isRecord(raw) || typeof raw.kind !== 'string') {
    throw new LifeError('SCHEDULE_SHAPE', 'La programación del borrador no es válida.');
  }
  return raw as V4Schedule;
}

function parseActivity(raw: unknown, ids: Set<string>): DraftActivity {
  if (!isRecord(raw)) throw new LifeError('VALIDATION', 'Cada actividad del borrador es un objeto.');
  const id = asString(raw.id);
  if (!id) throw new LifeError('VALIDATION', 'Cada actividad necesita una identidad estable.');
  if (ids.has(id)) throw new LifeError('VALIDATION', 'Hay dos actividades con la misma identidad.');
  ids.add(id);
  const typeKey = asString(raw.typeKey || raw.type);
  if (typeKey === 'metric') {
    throw new LifeError('VALIDATION', 'Los indicadores no se guardan como actividades temporales.');
  }
  if (!TYPE_KEYS.includes(typeKey as (typeof TYPE_KEYS)[number])) {
    throw new LifeError('VALIDATION', 'Ese tipo no existe.');
  }
  const incorporation = asString(raw.incorporation, 'INCORPORATED');
  if (!INCORPORATIONS.includes(incorporation as (typeof INCORPORATIONS)[number])) {
    throw new LifeError('VALIDATION', 'Esa incorporación no existe.');
  }
  const commitment = asString(raw.commitment, 'DESIRED');
  if (!COMMITMENTS.includes(commitment as (typeof COMMITMENTS)[number])) {
    throw new LifeError('VALIDATION', 'Ese compromiso no existe.');
  }
  const tracking = asString(raw.tracking, 'NONE');
  if (!TRACKINGS.includes(tracking as (typeof TRACKINGS)[number])) {
    throw new LifeError('VALIDATION', 'Ese seguimiento no existe.');
  }
  const role = asString(raw.role, typeKey === 'sleep' ? 'rest' : 'life');
  if (role === 'metric' || !ROLES.includes(role as (typeof ROLES)[number])) {
    throw new LifeError('VALIDATION', 'Ese rol no existe.');
  }
  const territory = raw.territory == null || raw.territory === '' ? null : asString(raw.territory);
  if (territory != null && !TERRITORIES.includes(territory as (typeof TERRITORIES)[number])) {
    throw new LifeError('VALIDATION', 'Ese ámbito no existe.');
  }
  const schedule = parseV4Schedule(raw.schedule ?? { kind: 'unset' });
  if (schedule.kind === 'metric') {
    throw new LifeError('VALIDATION', 'Los indicadores no se guardan como actividades temporales.');
  }
  return {
    id,
    catalogKey: raw.catalogKey == null ? null : asString(raw.catalogKey),
    name: asString(raw.name || raw.title).trim() || 'Actividad',
    typeKey,
    reviewGroup: asString(raw.reviewGroup, 'transit_other'),
    placement: asString(raw.placement, 'flex'),
    role: role as DraftActivity['role'],
    commitment,
    tracking,
    incorporation,
    exclusive: raw.exclusive !== false,
    compatibleWith: Array.isArray(raw.compatibleWith) ? raw.compatibleWith.map((item) => String(item)) : [],
    territory,
    configured: Boolean(raw.configured),
    existingActivityId: raw.existingActivityId == null ? null : asString(raw.existingActivityId),
    schedule,
  };
}

function parseMetric(raw: unknown, keys: Set<string>): DraftMetric {
  if (!isRecord(raw)) throw new LifeError('VALIDATION', 'Cada indicador del borrador es un objeto.');
  const catalogKey = asString(raw.catalogKey);
  if (!METRIC_KEYS.includes(catalogKey as (typeof METRIC_KEYS)[number])) {
    throw new LifeError('VALIDATION', 'Ese indicador no entra en esta fase.');
  }
  if (keys.has(catalogKey)) throw new LifeError('VALIDATION', 'Ese indicador ya está en el borrador.');
  keys.add(catalogKey);
  const tracking = asString(raw.tracking, 'OPTIONAL');
  if (!TRACKINGS.includes(tracking as (typeof TRACKINGS)[number])) {
    throw new LifeError('VALIDATION', 'Ese seguimiento no existe.');
  }
  const aggregation = asString(raw.aggregation);
  if (aggregation !== 'sum' && aggregation !== 'replace') {
    throw new LifeError('VALIDATION', 'La agregación es sum o replace.');
  }
  const targetOp =
    raw.targetOp === 'at_least' || raw.targetOp === 'at_most' || raw.targetOp === null ? raw.targetOp : null;
  const targetValue =
    raw.targetValue == null || raw.targetValue === ''
      ? null
      : typeof raw.targetValue === 'number' && Number.isFinite(raw.targetValue)
        ? Math.round(raw.targetValue)
        : null;
  return {
    id: asString(raw.id) || catalogKey,
    catalogKey: catalogKey as DraftMetric['catalogKey'],
    title: asString(raw.title || raw.name) || catalogKey,
    unit: asString(raw.unit),
    aggregation,
    period: 'daily',
    targetOp,
    targetValue,
    tracking,
  };
}

export function emptyPayload(): DraftPayload {
  return {
    step: 0,
    view: 'week',
    focusDay: 1,
    activities: [],
    metrics: [],
    skippedGroups: [],
    overloadAccepted: false,
    overloadPlanningHash: null,
  };
}

export function parseDraftPayload(raw: unknown): DraftPayload {
  if (!isRecord(raw)) throw new LifeError('VALIDATION', 'El borrador es un objeto.');
  const step = typeof raw.step === 'number' && Number.isInteger(raw.step) ? raw.step : 0;
  if (step < 0 || step > 6) throw new LifeError('VALIDATION', 'Ese paso no existe.');
  const view = raw.view === 'day' || raw.view === 'span' ? raw.view : 'week';
  const focusDay = typeof raw.focusDay === 'number' && raw.focusDay >= 1 && raw.focusDay <= 7 ? raw.focusDay : 1;
  const ids = new Set<string>();
  const activities = Array.isArray(raw.activities) ? raw.activities.map((item) => parseActivity(item, ids)) : [];
  const metricKeys = new Set<string>();
  const metrics = Array.isArray(raw.metrics) ? raw.metrics.map((item) => parseMetric(item, metricKeys)) : [];
  const skippedGroups = Array.isArray(raw.skippedGroups)
    ? raw.skippedGroups
        .map((item) => String(item))
        .filter((item) => REVIEW_GROUPS.includes(item as (typeof REVIEW_GROUPS)[number]) && item !== 'rest_care')
    : [];
  return {
    step,
    view,
    focusDay,
    activities,
    metrics,
    skippedGroups,
    overloadAccepted: Boolean(raw.overloadAccepted),
    overloadPlanningHash: raw.overloadPlanningHash == null ? null : String(raw.overloadPlanningHash),
  };
}

export function toTemporal(activity: DraftActivity): TemporalActivity {
  throwIfInvalidSchedule(activity.id, activity.schedule);
  let schedule: ScheduleDoc = emptySchedule();
  if (activity.schedule.kind !== 'unset') {
    schedule = v4ScheduleToDoc(activity.schedule);
    if (schedule.lines.length > 0) parseSchedule(schedule);
  }
  return {
    id: activity.id,
    incorporation: activity.incorporation,
    role: activity.role,
    exclusive: activity.exclusive,
    compatibleWith: activity.compatibleWith,
    configured: activity.configured,
    schedule,
  };
}

export function evaluateDraft(payload: DraftPayload): EvaluatedDraft {
  const temporal = payload.activities.map(toTemporal);
  const figures = analyzeFoundation({ activities: temporal, metricCount: payload.metrics.length });
  const hash = planningHash(temporal, payload.metrics);
  const overloadAccepted = Boolean(payload.overloadAccepted && payload.overloadPlanningHash === hash);
  const blockers = confirmationBlockers(temporal, figures, overloadAccepted);
  return {
    payload: { ...payload, overloadAccepted, overloadPlanningHash: overloadAccepted ? hash : payload.overloadPlanningHash },
    temporal,
    figures,
    blockers,
    planningHash: hash,
    overloadAccepted,
  };
}
