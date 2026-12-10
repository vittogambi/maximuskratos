import { createHash } from 'node:crypto';
import { weekEndSunday } from '../civil-week';
import { fromLegacy } from '../plan-lifecycle';
import { actionVisibleForWeek } from '../action-window';
import {
  isOccasionRegistrationDay,
  occasionsBetween,
  resolveSchedule,
  type ActionScheduleRow,
  type LegacyActionFields,
} from '../action-schedule';
import { addIsoDays } from '../civil-date';
import type { DayMoment } from './week-plan';

export type ReferenceStatus = 'AVAILABLE' | 'CHANGED' | 'PAUSED' | 'ENDED' | 'NOT_IN_WEEK' | 'NOT_FOUND';

export type AvailableSchedule =
  | { kind: 'FIXED'; days: number[] }
  | { kind: 'FLEXIBLE'; occasions: number };

export type AvailableAction = {
  actionId: string;
  planId: string;
  planTitle: string;
  title: string;
  doneWhen: string;
  cue: string | null;
  minimumVersion: string | null;
  minutesPerOccasion: number | null;
  schedule: AvailableSchedule;
  windowEndsThisWeek: boolean;
  contractDigest: string;
};

export type PlanActionRow = {
  id: string;
  title: string;
  doneWhen: string;
  cue: string | null;
  minimumVersion: string | null;
  minutesPerOccasion: number | null;
  weekday: number | null;
  intervalDays: number;
  occasionsPerWeek: number | null;
  active: boolean;
  pausedAt: Date | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  replacesActionId: string | null;
};

export type PersonalPlanRow = {
  id: string;
  title: string;
  stage: string | null;
  status: string;
  actions: PlanActionRow[];
};

export type PlacementTime =
  | { kind: 'AT'; start: string }
  | { kind: 'MOMENT'; moment: DayMoment }
  | { kind: 'ANY' };

export type DraftPlacement = {
  id: string;
  day: number;
  time: PlacementTime;
};

export class WeekPlanReferenceError extends Error {
  constructor(
    readonly code: 'ACTION_NOT_AVAILABLE' | 'PLACEMENT_NOT_ALLOWED' | 'ACTION_CHANGED',
    readonly field: string,
    message: string,
    readonly actionId?: string,
    readonly status?: ReferenceStatus,
  ) {
    super(message);
    this.name = 'WeekPlanReferenceError';
  }
}

function legacyOf(action: PlanActionRow): LegacyActionFields {
  return {
    id: action.id,
    weekday: action.weekday,
    intervalDays: action.intervalDays,
    occasionsPerWeek: action.occasionsPerWeek,
    active: action.active,
  };
}

function planStage(plan: PersonalPlanRow): string {
  return plan.stage ?? fromLegacy(plan.status as 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED');
}

export function contractDigest(
  action: PlanActionRow,
  plan: PersonalPlanRow,
  schedule: AvailableSchedule,
): string {
  const payload = JSON.stringify({
    title: action.title,
    doneWhen: action.doneWhen,
    minutesPerOccasion: action.minutesPerOccasion,
    schedule,
    planStage: planStage(plan),
    pausedAt: action.pausedAt?.toISOString() ?? null,
  });
  return createHash('sha1').update(payload).digest('hex');
}

function scheduleForWeek(
  action: PlanActionRow,
  schedules: ActionScheduleRow[],
  weekStart: string,
  weekEnd: string,
): AvailableSchedule | null {
  const legacy = legacyOf(action);
  const lastDay = weekEnd;
  const resolved = resolveSchedule(legacy, schedules, lastDay);
  if (resolved.kind === 'PAUSED' || resolved.kind === 'NONE') return null;
  if (resolved.kind === 'FIXED' && resolved.weekday != null) {
    const days: number[] = [];
    for (let offset = 0; offset < 7; offset += 1) {
      const day = addIsoDays(weekStart, offset);
      if (isOccasionRegistrationDay(legacy, schedules, weekStart, weekEnd, day)) {
        const [y, m, d] = day.split('-').map(Number);
        const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
        const iso = w === 0 ? 7 : w;
        days.push(iso);
      }
    }
    const unique = [...new Set(days)].sort((a, b) => a - b);
    return unique.length ? { kind: 'FIXED', days: unique } : null;
  }
  if (resolved.kind === 'FLEXIBLE') {
    const n = occasionsBetween(legacy, schedules, weekStart, weekEnd).filter((row) => row.kind === 'flex').length;
    return n > 0 ? { kind: 'FLEXIBLE', occasions: n } : null;
  }
  const occ = occasionsBetween(legacy, schedules, weekStart, weekEnd);
  if (occ.length === 0) return null;
  const flex = occ.filter((row) => row.kind === 'flex').length;
  if (flex > 0) return { kind: 'FLEXIBLE', occasions: flex };
  const days = occ
    .filter((row) => row.kind === 'fixed')
    .map((row) => {
      const [y, m, d] = row.day.split('-').map(Number);
      const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
      return w === 0 ? 7 : w;
    });
  const unique = [...new Set(days)].sort((a, b) => a - b);
  return unique.length ? { kind: 'FIXED', days: unique } : null;
}

export function buildAvailableActions(
  plans: PersonalPlanRow[],
  schedules: ActionScheduleRow[],
  weekStart: string,
): AvailableAction[] {
  const weekEnd = weekEndSunday(weekStart);
  const out: AvailableAction[] = [];
  for (const plan of plans) {
    const stage = planStage(plan);
    if (stage === 'PAUSED' || stage === 'CLOSED') continue;
    for (const action of plan.actions) {
      if (!actionVisibleForWeek(action, plan.actions, weekStart, weekEnd)) continue;
      const sched = scheduleForWeek(action, schedules, weekStart, weekEnd);
      if (!sched) continue;
      const windowEndsThisWeek =
        Boolean(action.effectiveTo && dayOf(action.effectiveTo) >= weekStart && dayOf(action.effectiveTo) <= weekEnd);
      out.push({
        actionId: action.id,
        planId: plan.id,
        planTitle: plan.title,
        title: action.title,
        doneWhen: action.doneWhen,
        cue: action.cue,
        minimumVersion: action.minimumVersion,
        minutesPerOccasion: action.minutesPerOccasion,
        schedule: sched,
        windowEndsThisWeek,
        contractDigest: contractDigest(action, plan, sched),
      });
    }
  }
  return out;
}

function dayOf(value: string | null | undefined): string {
  return (value ?? '').slice(0, 10);
}

export function referenceStatus(
  actionId: string,
  storedDigest: string | undefined,
  catalog: AvailableAction[],
  plans: PersonalPlanRow[],
  schedules: ActionScheduleRow[],
  weekStart: string,
): { status: ReferenceStatus; title: string | null; planTitle: string | null } {
  const hit = catalog.find((row) => row.actionId === actionId);
  if (hit) {
    if (storedDigest && storedDigest !== hit.contractDigest) {
      return { status: 'CHANGED', title: hit.title, planTitle: hit.planTitle };
    }
    return { status: 'AVAILABLE', title: hit.title, planTitle: hit.planTitle };
  }
  for (const plan of plans) {
    const action = plan.actions.find((row) => row.id === actionId);
    if (!action) continue;
    const stage = planStage(plan);
    if (stage === 'PAUSED' || stage === 'CLOSED') {
      return { status: 'PAUSED', title: action.title, planTitle: plan.title };
    }
    if (action.pausedAt) {
      return { status: 'PAUSED', title: action.title, planTitle: plan.title };
    }
    if (stage === 'CLOSED') {
      return { status: 'ENDED', title: action.title, planTitle: plan.title };
    }
    const weekEnd = weekEndSunday(weekStart);
    if (!actionVisibleForWeek(action, plan.actions, weekStart, weekEnd)) {
      return { status: 'ENDED', title: action.title, planTitle: plan.title };
    }
    const sched = scheduleForWeek(action, schedules, weekStart, weekEnd);
    if (!sched) {
      return { status: 'NOT_IN_WEEK', title: action.title, planTitle: plan.title };
    }
    return { status: 'NOT_IN_WEEK', title: action.title, planTitle: plan.title };
  }
  return { status: 'NOT_FOUND', title: null, planTitle: null };
}

export function validatePlacements(
  field: string,
  available: AvailableAction | undefined,
  placements: DraftPlacement[],
): void {
  if (!available) {
    throw new WeekPlanReferenceError('ACTION_NOT_AVAILABLE', field, 'La acción no está disponible esta semana.', undefined, 'NOT_FOUND');
  }
  if (available.schedule.kind === 'FIXED') {
    const byDay = new Map<number, number>();
    for (const row of placements) {
      if (!available.schedule.days.includes(row.day)) {
        throw new WeekPlanReferenceError('PLACEMENT_NOT_ALLOWED', `${field}.placements`, 'Ese día no está en el plan de esta acción.', available.actionId);
      }
      byDay.set(row.day, (byDay.get(row.day) ?? 0) + 1);
      if ((byDay.get(row.day) ?? 0) > 1) {
        throw new WeekPlanReferenceError('PLACEMENT_NOT_ALLOWED', `${field}.placements`, 'Solo puedes ponerla una vez en ese día.', available.actionId);
      }
    }
    return;
  }
  const cap = available.schedule.occasions;
  if (placements.length > cap) {
    throw new WeekPlanReferenceError(
      'PLACEMENT_NOT_ALLOWED',
      `${field}.placements`,
      `Esta acción cabe ${cap} ${cap === 1 ? 'vez' : 'veces'} esta semana.`,
      available.actionId,
    );
  }
}
