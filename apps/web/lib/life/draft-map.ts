import { activityFromSuggestion, suggestionByKey } from '@/lib/life/catalog';
import { emptyState, type Activity, type PrototypeState, type ReviewGroup, type Schedule } from '@/lib/life/model';
import { inspectSchedule } from '@/lib/life/schedule-contract';

export function isDraftPayload(value: unknown): value is DraftPayload {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.step === 'number' &&
    Array.isArray(row.activities) &&
    Array.isArray(row.metrics) &&
    Array.isArray(row.skippedGroups)
  );
}

export type DraftPayload = {
  step: number;
  view: 'day' | 'week' | 'span';
  focusDay: number;
  activities: Array<{
    id: string;
    catalogKey: string | null;
    name: string;
    typeKey: string;
    reviewGroup: string;
    placement: string;
    role: 'rest' | 'life' | 'metric';
    commitment: string;
    tracking: string;
    incorporation: 'INCORPORATED' | 'ASPIRATIONAL';
    exclusive: boolean;
    compatibleWith: string[];
    territory: string | null;
    configured: boolean;
    existingActivityId: string | null;
    schedule: Schedule;
  }>;
  metrics: Array<{
    id: string;
    catalogKey: string;
    title: string;
    unit: string;
    aggregation: 'sum' | 'replace';
    period: 'daily';
    targetOp: 'at_least' | 'at_most' | null;
    targetValue: number | null;
    tracking: string;
  }>;
  skippedGroups: string[];
  overloadAccepted: boolean;
  overloadPlanningHash: string | null;
};

function metricActivity(row: DraftPayload['metrics'][number]): Activity {
  const suggestion = suggestionByKey(row.catalogKey);
  const base = suggestion
    ? activityFromSuggestion(suggestion, row.id, 'INCORPORATED')
    : activityFromSuggestion(suggestionByKey('water')!, row.id, 'INCORPORATED');
  return {
    ...base,
    id: row.id,
    name: row.title,
    tracking: row.tracking as Activity['tracking'],
    schedule: {
      kind: 'metric',
      unit: row.unit,
      aggregation: row.aggregation,
      targetOp: row.targetOp,
      targetValue: row.targetValue,
    },
    configured: true,
  };
}

export function payloadToState(payload: DraftPayload): PrototypeState {
  const temporal: Activity[] = payload.activities.map((row) => {
    return {
      id: row.id,
      catalogKey: row.catalogKey,
      name: row.name,
      type: row.typeKey as Activity['type'],
      reviewGroup: row.reviewGroup as Activity['reviewGroup'],
      placement: row.placement as Activity['placement'],
      role: row.role,
      commitment: row.commitment as Activity['commitment'],
      tracking: row.tracking as Activity['tracking'],
      incorporation: row.incorporation,
      schedule: row.schedule,
      exclusive: row.exclusive,
      compatibleWith: row.compatibleWith,
      territory: row.territory as Activity['territory'],
      configured: row.configured,
      existingActivityId: row.existingActivityId,
    };
  });
  return {
    ...emptyState(),
    step: payload.step,
    view: payload.view,
    focusDay: payload.focusDay,
    skippedGroups: payload.skippedGroups as ReviewGroup[],
    overloadAccepted: payload.overloadAccepted,
    activities: [...temporal, ...payload.metrics.map(metricActivity)],
  };
}

function scheduleForPayload(schedule: Activity['schedule']): Activity['schedule'] {
  if (schedule.kind !== 'clock') return schedule;
  const status = inspectSchedule(schedule).status;
  if (status === 'invalid' || status === 'incomplete') return { kind: 'unset' };
  return schedule;
}

export function stateToPayload(state: PrototypeState, planningHash: string | null): DraftPayload {
  const metrics = state.activities.filter((row) => row.role === 'metric' || row.schedule.kind === 'metric');
  const temporal = state.activities.filter((row) => row.role !== 'metric' && row.schedule.kind !== 'metric');
  return {
    step: state.step,
    view: state.view,
    focusDay: state.focusDay,
    activities: temporal.map((row) => {
      const schedule = scheduleForPayload(row.schedule);
      return {
        id: row.id,
        catalogKey: row.catalogKey,
        name: row.name,
        typeKey: row.type,
        reviewGroup: row.reviewGroup,
        placement: row.placement,
        role: row.role === 'metric' ? 'life' : row.role,
        commitment: row.commitment,
        tracking: row.tracking,
        incorporation: row.incorporation,
        exclusive: row.exclusive,
        compatibleWith: row.compatibleWith,
        territory: row.territory,
        configured: schedule.kind === 'unset' ? false : row.configured,
        existingActivityId: row.existingActivityId ?? null,
        schedule,
      };
    }),
    metrics: metrics.map((row) => {
      const schedule = row.schedule.kind === 'metric' ? row.schedule : null;
      return {
        id: row.id,
        catalogKey: row.catalogKey ?? 'water',
        title: row.name,
        unit: schedule?.unit ?? 'ml',
        aggregation: schedule?.aggregation ?? 'sum',
        period: 'daily' as const,
        targetOp: schedule?.targetOp ?? null,
        targetValue: schedule?.targetValue ?? null,
        tracking: row.tracking,
      };
    }),
    skippedGroups: state.skippedGroups,
    overloadAccepted: state.overloadAccepted,
    overloadPlanningHash: state.overloadAccepted ? planningHash : null,
  };
}
