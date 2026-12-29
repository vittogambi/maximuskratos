import type { Activity, ActivityType, Anchor, Schedule } from '@/lib/life/model';
import { inspectSchedule } from '@/lib/life/schedule-contract';
import { clockLength, parseClock } from '@/lib/life/time';
import type { OccurrenceView, SnapshotResponse } from '@/lib/life/life-types';
import { weekdayFromIso } from '@/lib/life/life-week';

function liveOccurrences(rows: OccurrenceView[] | undefined): OccurrenceView[] {
  return (rows ?? []).filter((row) => row.status !== 'CANCELLED');
}

function clockMinutes(start: string, end: string, spansNextDay: boolean): number {
  const from = parseClock(start);
  const to = parseClock(end);
  if (from === null || to === null) return 0;
  return clockLength(from, to, spansNextDay);
}

function minutesEach(activity: Activity, rows: OccurrenceView[]): number {
  const named = rows.find((row) => row.nominalMinutes && row.nominalMinutes > 0)?.nominalMinutes;
  if (named) return named;
  const timed = rows.find((row) => row.plannedStart && row.plannedEnd);
  if (timed?.plannedStart && timed.plannedEnd) {
    const length = clockMinutes(timed.plannedStart, timed.plannedEnd, timed.spansNextDay);
    if (length > 0) return length;
  }
  if (activity.schedule.kind === 'weekly_count') return activity.schedule.minutesEach;
  if (activity.schedule.kind === 'duration') return activity.schedule.minutes;
  if (activity.schedule.kind === 'window') return activity.schedule.durationMin;
  return 60;
}

function anchorFor(row: OccurrenceView, labelsByKey?: Map<string, string>): Anchor | null {
  if (!row.plannedDay) return null;
  const day = weekdayFromIso(row.plannedDay);
  if (day < 1 || day > 7) return null;
  const start = row.plannedStart ?? '';
  const end = row.plannedEnd ?? '';
  const timed = Boolean(start && end);
  const label = labelsByKey?.get(row.habitualKey);
  return {
    id: row.id ?? row.ref ?? `${row.habitualKey}-${row.slot}`,
    day,
    start: timed ? start : '',
    end: timed ? end : '',
    spansNextDay: timed ? row.spansNextDay : false,
    ...(label ? { label } : {}),
  };
}

function countFromOccurrences(activity: Activity, rows: OccurrenceView[]): Schedule | null {
  const labelsByKey = new Map<string, string>();
  if (activity.schedule.kind === 'clock') {
    for (const range of activity.schedule.ranges) {
      if (range.label?.trim()) labelsByKey.set(range.id, range.label.trim());
    }
  }
  const anchors = rows.map((row) => anchorFor(row, labelsByKey)).filter((row): row is Anchor => row !== null);
  const each = minutesEach(activity, rows);
  if (!Number.isInteger(each) || each < 1 || each > 1440) return null;
  const daysAllowed = activity.schedule.kind === 'weekly_count' ? activity.schedule.daysAllowed : [];
  return {
    kind: 'weekly_count',
    times: rows.length,
    minutesEach: each,
    daysAllowed,
    moment: activity.schedule.kind === 'weekly_count' ? activity.schedule.moment : null,
    anchors,
  };
}

/**
 * Dated week: project occurrences through the same schedule model as the routine,
 * without changing the template activities. Weekly hours stay on the routine
 * because they are not sessions. An absent week keeps the routine as a preview.
 */
export function snapshotFromDatedWeek(
  week: {
    mode: 'REALIZED' | 'VIRTUAL' | 'FORECAST' | 'ABSENT';
    weekStart: string;
    activities: Array<{
      id: string;
      archivedAt?: string | null;
      policy?: SnapshotResponse['activities'][number]['policy'];
      policies?: SnapshotResponse['activities'][number]['policy'][];
      occurrences?: SnapshotResponse['activities'][number]['occurrences'];
      items?: Array<{
        ref: string;
        lineOrdinal: number;
        habitualKey: string;
        plannedDay: string | null;
        plannedStart: string | null;
        plannedEnd: string | null;
        spansNextDay: boolean;
        nominalMinutes: number;
      }>;
      figures?: SnapshotResponse['activities'][number]['figures'];
    }>;
  },
  today: string,
): SnapshotResponse {
  return {
    today,
    weekStart: week.weekStart,
    mode: week.mode === 'ABSENT' ? 'VIRTUAL' : week.mode,
    activities: week.activities.map((activity) => {
      const policy = activity.policy ?? activity.policies?.find((row) => row?.effectiveTo === null) ?? null;
      const virtual = (activity.items ?? []).map((item) => ({
        id: null,
        persisted: false,
        ref: item.ref,
        slot: item.lineOrdinal,
        habitualKey: item.habitualKey,
        lineOrdinal: item.lineOrdinal,
        plannedDay: item.plannedDay,
        plannedStart: item.plannedStart,
        plannedEnd: item.plannedEnd,
        spansNextDay: item.spansNextDay,
        origin: 'PROJECTED',
        status: 'EXPECTED',
        revision: 0,
        nominalMinutes: item.nominalMinutes,
        shield: null,
      }));
      const occs = activity.occurrences ?? virtual;
      return {
        id: activity.id,
        catalogKey: null,
        archivedAt: activity.archivedAt ?? null,
        policyRevision: 0,
        policy,
        occurrences: occs.filter((row) => row.status !== 'CANCELLED'),
        allOccurrences: occs,
        figures: activity.figures ?? { reservedMinutes: 0, estimatedMinutes: 0, totalMinutes: 0 },
      };
    }),
  };
}

export function snapshotWithCarryIn(
  snapshot: SnapshotResponse,
  previous: SnapshotResponse | null,
  sundayIso: string,
): SnapshotResponse {
  if (!previous) return snapshot;
  return {
    ...snapshot,
    activities: snapshot.activities.map((activity) => {
      const extra = (previous.activities.find((row) => row.id === activity.id)?.occurrences ?? []).filter(
        (row) =>
          row.status !== 'CANCELLED' &&
          row.plannedDay === sundayIso &&
          row.spansNextDay &&
          Boolean(row.plannedStart && row.plannedEnd),
      );
      if (extra.length === 0) return activity;
      return {
        ...activity,
        occurrences: [...activity.occurrences, ...extra],
        allOccurrences: [...activity.allOccurrences, ...extra],
      };
    }),
  };
}

export function overlayWeek(activities: Activity[], snapshot: SnapshotResponse | null): Activity[] {
  if (!snapshot || snapshot.mode === 'ABSENT') return activities;
  const byId = new Map(snapshot.activities.map((row) => [row.id, row]));
  return activities.map((activity) => {
    if (activity.schedule.kind === 'weekly_hours') return activity;
    const live = liveOccurrences(byId.get(activity.id)?.occurrences);
    if (live.length === 0) return activity;
    const schedule = countFromOccurrences(activity, live);
    if (!schedule || inspectSchedule(schedule).status !== 'valid') return activity;
    return { ...activity, schedule };
  });
}

export function draftSnapshot(
  snapshot: SnapshotResponse,
  occurrenceId: string,
  draft: { day: string; start: string | null; end: string | null; spansNextDay: boolean },
): SnapshotResponse {
  const patch = (row: OccurrenceView): OccurrenceView =>
    row.id === occurrenceId
      ? {
          ...row,
          plannedDay: draft.day,
          plannedStart: draft.start,
          plannedEnd: draft.end,
          spansNextDay: draft.spansNextDay,
        }
      : row;
  return {
    ...snapshot,
    activities: snapshot.activities.map((activity) => ({
      ...activity,
      occurrences: activity.occurrences.map(patch),
      allOccurrences: activity.allOccurrences.map(patch),
    })),
  };
}

export function clockAfter(start: string, minutes: number): { end: string; spansNextDay: boolean } | null {
  const from = parseClock(start);
  if (from === null || !Number.isInteger(minutes) || minutes < 1 || minutes > 1439) return null;
  const spansNextDay = from + minutes >= 1440;
  const endMin = (from + minutes) % 1440;
  const end = `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`;
  if (!spansNextDay && end === start) return null;
  return { end, spansNextDay };
}

export type WeekSession = {
  id: string;
  activityId: string;
  name: string;
  type: ActivityType;
  minutes: number;
  day: number | null;
  iso: string | null;
  start: string | null;
  end: string | null;
  spansNextDay: boolean;
  revision: number;
  shield: string | null;
  status: string;
};

export function weekSessions(activities: Activity[], snapshot: SnapshotResponse | null): WeekSession[] {
  if (!snapshot || snapshot.mode === 'ABSENT') return [];
  const names = new Map(activities.map((row) => [row.id, row]));
  const sessions: WeekSession[] = [];
  for (const activity of snapshot.activities) {
    const known = names.get(activity.id);
    for (const row of liveOccurrences(activity.occurrences)) {
      if (!row.id) continue;
      const day = row.plannedDay ? weekdayFromIso(row.plannedDay) : null;
      sessions.push({
        id: row.id,
        activityId: activity.id,
        name: known?.name ?? activity.policy?.title ?? 'Actividad',
        type: known?.type ?? ((activity.policy?.typeKey as ActivityType | undefined) ?? 'other'),
        minutes: row.nominalMinutes && row.nominalMinutes > 0 ? row.nominalMinutes : 60,
        day,
        iso: row.plannedDay,
        start: row.plannedStart,
        end: row.plannedEnd,
        spansNextDay: row.spansNextDay,
        revision: row.revision,
        shield: row.shield,
        status: row.status,
      });
    }
  }
  return sessions;
}

export function carryInOvernightSessions(
  activities: Activity[],
  previous: SnapshotResponse | null,
  sundayIso: string,
): WeekSession[] {
  if (!previous) return [];
  const names = new Map(activities.map((row) => [row.id, row]));
  const sessions: WeekSession[] = [];
  for (const activity of previous.activities) {
    const known = names.get(activity.id);
    for (const row of liveOccurrences(activity.occurrences)) {
      if (row.plannedDay !== sundayIso || !row.spansNextDay || !row.plannedStart || !row.plannedEnd) continue;
      const id = row.id ?? row.ref ?? null;
      if (!id) continue;
      sessions.push({
        id,
        activityId: activity.id,
        name: known?.name ?? activity.policy?.title ?? 'Actividad',
        type: known?.type ?? ((activity.policy?.typeKey as ActivityType | undefined) ?? 'other'),
        minutes: row.nominalMinutes && row.nominalMinutes > 0 ? row.nominalMinutes : 60,
        day: 7,
        iso: row.plannedDay,
        start: row.plannedStart,
        end: row.plannedEnd,
        spansNextDay: true,
        revision: row.revision,
        shield: row.shield,
        status: row.status,
      });
    }
  }
  return sessions;
}

export function occurrenceApplied(
  snapshot: SnapshotResponse,
  occurrenceId: string,
  expected: { day: string | null; start: string | null; status?: string },
): boolean {
  const row = snapshot.activities
    .flatMap((activity) => activity.allOccurrences ?? activity.occurrences)
    .find((item) => item.id === occurrenceId);
  if (!row) return false;
  if (expected.status && row.status !== expected.status) return false;
  if (row.plannedDay !== expected.day) return false;
  if ((row.plannedStart ?? null) !== expected.start) return false;
  return true;
}
