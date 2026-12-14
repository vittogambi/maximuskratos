import type { PrismaClient } from '@prisma/client';
import { loadActionSchedules } from './action-schedules.db';
import type { ActionScheduleRow } from './action-schedule';
import { actionVisibleForWeek } from './action-window';
import { fromLegacy, weekFallsInPause } from './plan-lifecycle';
import { weekCounts, type WeekCounts } from './week-count';
import { addIsoDays, isMonday } from './civil-date';

type LegacyAction = {
  id: string;
  weekday: number | null;
  intervalDays: number;
  occasionsPerWeek: number | null;
  active: boolean;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  replacesActionId?: string | null;
  pausedAt?: Date | null;
};

function scheduledInWeek(
  action: { id: string; weekday: number | null; occasionsPerWeek: number | null },
  schedules: ActionScheduleRow[],
  viewedWeek: string,
  weekEnd: string,
): boolean {
  if (action.weekday != null || action.occasionsPerWeek != null) return true;
  const rows = schedules.filter((row) => row.actionId === action.id);
  if (!rows.length) return true;
  return rows.some(
    (row) =>
      row.kind !== 'PAUSED'
      && row.kind !== 'NONE'
      && row.effectiveFrom <= weekEnd
      && (row.effectiveTo == null || row.effectiveTo >= viewedWeek),
  );
}

type SnapshotAction = {
  id: string;
  weekday: number | null;
  intervalDays: number;
  records?: { day: string; status: string }[];
};

function actionsFromClosedSnapshot(snapshot: unknown): SnapshotAction[] {
  if (!snapshot || typeof snapshot !== 'object') return [];
  const plans = (snapshot as { plans?: unknown }).plans;
  if (!Array.isArray(plans)) return [];
  return plans.flatMap((plan) => {
    const actions = (plan as { actions?: unknown }).actions;
    if (!Array.isArray(actions)) return [];
    return actions.flatMap((action) => {
      const row = action as SnapshotAction;
      if (typeof row.id !== 'string') return [];
      return [row];
    });
  });
}

export type OccasionSummaryDto = {
  weekStart: string;
  weekEnd: string;
  planId: string | null;
  scope: 'plan' | 'all';
  done: number;
  partial: number;
  skipped: number;
  noInformation: number;
  dueUnmarked: number;
  upcoming: number;
  notApplicable: number;
  totalCounted: number;
  countingVersion: string;
};

function toDto(
  weekStart: string,
  planId: string | null,
  counts: WeekCounts,
): OccasionSummaryDto {
  const totalCounted = counts.done + counts.partial + counts.notDone + counts.noInformation + counts.dueUnmarked + counts.upcoming;
  return {
    weekStart,
    weekEnd: addIsoDays(weekStart, 6),
    planId,
    scope: planId ? 'plan' : 'all',
    done: counts.done,
    partial: counts.partial,
    skipped: counts.notDone,
    noInformation: counts.noInformation,
    dueUnmarked: counts.dueUnmarked,
    upcoming: counts.upcoming,
    notApplicable: counts.excepted,
    totalCounted,
    countingVersion: counts.countingVersion,
  };
}

/**
 * Computes the official `conteo-semanal@1` summary strictly from a frozen `WeekReview.snapshot`.
 * Does NOT consult mutable live `action_schedules` so editing, pausing or retiring a plan
 * never alters historical closed weeks.
 */
export function summarizeClosedWeekSnapshot(
  weekStart: string,
  snapshot: unknown,
  allowedActionIds?: Set<string> | null,
  planId: string | null = null,
): OccasionSummaryDto {
  let snapshotActions = actionsFromClosedSnapshot(snapshot);
  if (allowedActionIds) {
    snapshotActions = snapshotActions.filter((action) => allowedActionIds.has(action.id));
  }
  const records = snapshotActions.flatMap((action) =>
    (action.records ?? []).map((record) => ({
      actionId: action.id,
      day: record.day,
      status: record.status,
    })),
  );
  const legacyActions = snapshotActions.map((action) => ({
    id: action.id,
    weekday: action.weekday,
    intervalDays: action.intervalDays ?? 7,
    occasionsPerWeek: null as number | null,
    active: true,
  }));
  const weekEnd = addIsoDays(weekStart, 6);
  const counts = weekCounts({
    today: weekEnd,
    weekStart,
    weekReviewed: true,
    legacyWeek: false,
    actions: legacyActions,
    schedules: [],
    records,
    cancellations: [],
  });
  return toDto(weekStart, planId, counts);
}

export async function buildOccasionSummary(
  prisma: PrismaClient,
  userId: string,
  weekStart: string,
  planId: string | null,
  today: string,
): Promise<OccasionSummaryDto> {
  if (!isMonday(weekStart)) {
    throw new Error('INVALID_WEEK_START');
  }
  const weekEnd = addIsoDays(weekStart, 6);

  const closed = await prisma.weekReview.findUnique({
    where: { userId_weekStart: { userId, weekStart } },
  });

  const plans = await prisma.personalPlan.findMany({
    where: { userId },
    include: { actions: { orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] } },
    orderBy: { createdAt: 'desc' },
  });

  if (planId) {
    const owns = plans.some((plan) => plan.id === planId);
    if (!owns) throw new Error('PLAN_NOT_FOUND');
  }

  const scoped = planId ? plans.filter((plan) => plan.id === planId) : plans;
  const planIds = scoped.map((plan) => plan.id);
  const actionIds = scoped.flatMap((plan) => plan.actions.map((action) => action.id));

  const [schedules, cancellations, transitions] = await Promise.all([
    actionIds.length ? loadActionSchedules(prisma, actionIds) : Promise.resolve([]),
    actionIds.length
      ? prisma.occasionCancellation.findMany({ where: { actionId: { in: actionIds } } })
      : Promise.resolve([]),
    planIds.length
      ? prisma.planTransition.findMany({
        where: { planId: { in: planIds } },
        select: { planId: true, toStage: true, effectiveFrom: true },
        orderBy: { effectiveFrom: 'asc' },
      })
      : Promise.resolve([]),
  ]);

  const cancelRows = cancellations.map((row) => ({ actionId: row.actionId, day: row.day }));

  if (closed?.snapshot) {
    const allowed = planId
      ? new Set(scoped.flatMap((plan) => plan.actions.map((action) => action.id)))
      : null;
    return summarizeClosedWeekSnapshot(weekStart, closed.snapshot, allowed, planId);
  }

  const legacyActions: LegacyAction[] = [];
  for (const plan of scoped) {
    const stage = plan.stage ?? fromLegacy(plan.status as 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED');
    if (stage === 'PREPARING') continue;
    const planTransitions = transitions.filter((row) => row.planId === plan.id);
    if (weekFallsInPause(weekStart, planTransitions)) continue;
    if (stage === 'CLOSED') {
      const anyInWeek = plan.actions.some((action) =>
        actionVisibleForWeek(action, plan.actions, weekStart, weekEnd),
      );
      if (!anyInWeek) continue;
    }

    for (const action of plan.actions) {
      if (!actionVisibleForWeek(action, plan.actions, weekStart, weekEnd)) continue;
      if (!scheduledInWeek(action, schedules, weekStart, weekEnd)) continue;
      legacyActions.push({
        id: action.id,
        weekday: action.weekday,
        intervalDays: action.intervalDays ?? 7,
        occasionsPerWeek: action.occasionsPerWeek,
        active: true,
        effectiveFrom: action.effectiveFrom,
        effectiveTo: action.effectiveTo,
        replacesActionId: action.replacesActionId,
        pausedAt: action.pausedAt,
      });
    }
  }

  const ids = new Set(legacyActions.map((action) => action.id));
  const records = actionIds.length
    ? await prisma.actionRecord.findMany({ where: { actionId: { in: [...ids] } } })
    : [];

  const counts = weekCounts({
    today,
    weekStart,
    weekReviewed: false,
    legacyWeek: false,
    actions: legacyActions.map((action) => ({
      id: action.id,
      weekday: action.weekday,
      intervalDays: action.intervalDays,
      occasionsPerWeek: action.occasionsPerWeek,
      active: action.active,
    })),
    schedules: schedules.filter((row) => ids.has(row.actionId)),
    records: records
      .filter((row) => ids.has(row.actionId))
      .map((row) => ({ actionId: row.actionId, day: row.day, status: row.status })),
    cancellations: cancelRows.filter((row) => ids.has(row.actionId)),
  });

  return toDto(weekStart, planId, counts);
}
