import { readDirectionFields } from './member-direction';
import { newestDay } from './profile-reading';

const FOCUS_AREAS = new Set(['REST_BODY', 'TASKS', 'RELATIONSHIPS', 'MONEY', 'PERSONAL_SPACE']);

export type ProfileLifePlan = {
  id: string;
  title: string;
  territory: string | null;
  stage: string;
  isFocus: boolean;
};

export type ProfileLife = {
  direction: {
    statement: string | null;
    desiredChange: string | null;
    mode: string | null;
    revision: number | null;
  } | null;
  week: {
    weekStart: string;
    confirmed: boolean;
    focusArea: string | null;
    focusNote: string | null;
    reviewed: boolean;
  } | null;
  activePlans: ProfileLifePlan[];
  learnings: Array<{
    id: string;
    text: string;
    planId: string;
    planTitle: string;
    createdAt: string;
  }>;
  lastOrganizationNote: { weekStart: string; text: string } | null;
  organizedWeekCount: number;
  pause: { days: number; weekStart: string } | null;
};

function daysBetween(from: string, to: string): number {
  const start = Date.parse(`${from.slice(0, 10)}T12:00:00Z`);
  const end = Date.parse(`${to.slice(0, 10)}T12:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 9999;
  return Math.round((end - start) / 86_400_000);
}

export function readWeekFocus(payload: unknown): { area: string | null; note: string | null } {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return { area: null, note: null };
  const focus = (payload as { focus?: unknown }).focus;
  if (!focus || typeof focus !== 'object' || Array.isArray(focus)) return { area: null, note: null };
  const area = (focus as { area?: unknown }).area;
  const note = (focus as { note?: unknown }).note;
  return {
    area: typeof area === 'string' && FOCUS_AREAS.has(area) ? area : null,
    note: typeof note === 'string' && note.trim() ? note.trim() : null,
  };
}

function isOpenPlan(plan: { stage: string | null; status: string }): boolean {
  return (plan.stage ?? plan.status) === 'ACTIVE' || plan.stage === 'MAINTENANCE';
}

export function readProfileLife(input: {
  today: string;
  purpose: { revision: number; content: unknown } | null;
  currentWeek: { weekStart: string; status: string; payload: unknown; reviewCompletedAt: Date | string | null } | null;
  organizedWeekCount: number;
  plans: Array<{ id: string; title: string; territory: string | null; stage: string | null; status: string; isFocus: boolean }>;
  outcomes: Array<{ id: string; planId: string; planTitle: string; status: string; text: string | null; createdAt: string }>;
  reviewedWeekStart: string | null;
  reviewedNote: string | null;
  latestActivityOn: string | null;
}): ProfileLife {
  const fields = readDirectionFields(input.purpose?.content ?? null);
  const direction = fields.statement || fields.desiredChange || fields.mode
    ? {
        statement: fields.statement,
        desiredChange: fields.desiredChange,
        mode: fields.mode,
        revision: input.purpose?.revision ?? null,
      }
    : null;
  const focus = input.currentWeek ? readWeekFocus(input.currentWeek.payload) : { area: null, note: null };
  const week = input.currentWeek
    ? {
        weekStart: input.currentWeek.weekStart,
        confirmed: input.currentWeek.status === 'CONFIRMED',
        focusArea: focus.area,
        focusNote: focus.note,
        reviewed: input.currentWeek.reviewCompletedAt != null,
      }
    : null;
  const activePlans = input.plans
    .filter(isOpenPlan)
    .map((plan) => ({
      id: plan.id,
      title: plan.title,
      territory: plan.territory,
      stage: plan.stage ?? plan.status,
      isFocus: plan.isFocus,
    }))
    .sort((a, b) => Number(b.isFocus) - Number(a.isFocus));
  const learnings = input.outcomes
    .filter((row) => row.status === 'LEARNING' && row.text?.trim())
    .slice(0, 3)
    .map((row) => ({
      id: row.id,
      text: row.text!.trim(),
      planId: row.planId,
      planTitle: row.planTitle,
      createdAt: row.createdAt,
    }));
  const activityOn = newestDay([input.latestActivityOn, week?.weekStart]);
  const quietDays = input.reviewedWeekStart ? daysBetween(input.reviewedWeekStart, input.today) : 0;
  const activityIsRecent = activityOn != null && daysBetween(activityOn, input.today) < 21;
  const pause = input.reviewedWeekStart && quietDays >= 21 && !activityIsRecent
    ? { days: quietDays, weekStart: input.reviewedWeekStart }
    : null;
  return {
    direction,
    week,
    activePlans,
    learnings,
    lastOrganizationNote: input.reviewedWeekStart && input.reviewedNote?.trim()
      ? { weekStart: input.reviewedWeekStart, text: input.reviewedNote.trim() }
      : null,
    organizedWeekCount: input.organizedWeekCount,
    pause,
  };
}
