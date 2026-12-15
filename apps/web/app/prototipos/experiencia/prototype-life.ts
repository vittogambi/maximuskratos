import { activityFromSuggestion, suggestionByKey } from '@/app/prototipos/vida/v4/catalog';
import type { Activity, ClockRange, Schedule } from '@/app/prototipos/vida/v4/model';
import { sleepClockOverlap, sleepNightIssues, type SleepNightIssue } from '@/app/prototipos/vida/v4/agenda';
import { spansNextDay } from '@/app/prototipos/vida/v4/schedule-edit';
import {
  analyzeWeek,
  clockLength,
  parseClock,
  type TimeReport,
} from '@/app/prototipos/vida/v4/time';
import type { OccurrenceView, SnapshotResponse } from '@/app/prototipos/vida/life-types';
import { clockAfter, overlayWeek } from '@/lib/life-overlay';
import { isoFromWeekday, weekdayFromIso } from '@/lib/life-week';

/**
 * The selected day is the civil date you go to bed.
 * A range that crosses midnight continues on the next civil morning.
 * That morning still belongs to the night that started the day before.
 * sleepNightIssues rejects two patterns that claim the same bedtime date.
 * sleepClockOverlap rejects two intervals that share minutes, including that morning.
 * An empty pattern is not a zero-hour answer and never enters the schedule.
 */

export type SleepPattern = {
  id: string;
  days: number[];
  start: string;
  end: string;
  label?: string;
};

export type ProtoOccurrence = {
  id: string;
  activityId: string;
  nominalMinutes: number;
  plannedDay: string | null;
  plannedStart: string | null;
  plannedEnd: string | null;
  spansNextDay: boolean;
  origin: 'PROJECTED' | 'WEEK';
  status: 'EXPECTED' | 'MOVED' | 'CANCELLED';
  revision: number;
  shield: string | null;
  habitualKey: string;
  slot: number;
};

export type WeekSlice = {
  weekStart: string;
  prepared: boolean;
  occurrences: ProtoOccurrence[];
};

export type LifeRecord = {
  confirmed: boolean;
  habitual: Activity[];
  weeks: Record<string, WeekSlice>;
};

export type LifePhase = 'foundation' | 'unprepared' | 'prepared' | 'modified';

export type SessionOp = 'place' | 'clear-hour' | 'clear-day' | 'omit';

function clone<T>(value: T): T {
  return structuredClone(value);
}

export function clockRange(id: string, days: number[], start: string, end: string, label?: string): ClockRange {
  const trimmed = label?.trim();
  return {
    id,
    days: [...days],
    start,
    end,
    spansNextDay: spansNextDay(start, end),
    ...(trimmed ? { label: trimmed } : {}),
  };
}

function withSchedule(activity: Activity, schedule: Schedule): Activity {
  return { ...activity, schedule, configured: true, incorporation: 'INCORPORATED' };
}

export function patternsToSchedule(patterns: SleepPattern[]): Schedule | null {
  const ranges = patterns
    .filter((pattern) => pattern.days.length > 0 && pattern.start && pattern.end && nightMinutes(pattern.start, pattern.end) > 0)
    .map((pattern) => clockRange(pattern.id, pattern.days, pattern.start, pattern.end, pattern.label));
  if (ranges.length === 0) return null;
  return { kind: 'clock', ranges };
}

export function assessSleep(patterns: SleepPattern[]): {
  issues: SleepNightIssue;
  overlap: string | null;
  report: TimeReport;
  declaredMinutes: number;
  distinct: boolean;
} {
  const ranges = (patternsToSchedule(patterns) as Extract<Schedule, { kind: 'clock' }> | null)?.ranges ?? [];
  const issues = sleepNightIssues(ranges);
  const overlap = ranges.length ? sleepClockOverlap(ranges) : null;
  const suggestion = suggestionByKey('sleep');
  const activity = suggestion
    ? withSchedule(activityFromSuggestion(suggestion, 'sleep', 'INCORPORATED'), { kind: 'clock', ranges })
    : null;
  const report = analyzeWeek(activity && ranges.length ? [activity] : []);
  const declaredMinutes = ranges.reduce((sum, range) => sum + nightMinutes(range.start, range.end) * range.days.length, 0);
  const distinct =
    ranges.length > 0 &&
    issues.overlap.length === 0 &&
    issues.missing.length === 0 &&
    issues.partial.length === 0 &&
    overlap === null &&
    report.conflictMinutes === 0 &&
    report.occupiedMinutes === report.summedMinutes &&
    report.occupiedMinutes === declaredMinutes;
  return { issues, overlap, report, declaredMinutes, distinct };
}

export function confirmLife(activities: Activity[]): LifeRecord {
  return { confirmed: true, habitual: clone(activities), weeks: {} };
}

export function lifePhase(life: LifeRecord, weekStart: string): LifePhase {
  if (!life.confirmed) return 'foundation';
  const week = life.weeks[weekStart];
  if (!week?.prepared) return 'unprepared';
  const touched = week.occurrences.some((row) => row.origin === 'WEEK' || row.status === 'CANCELLED');
  return touched ? 'modified' : 'prepared';
}

function nightMinutes(start: string, end: string): number {
  const from = parseClock(start);
  const to = parseClock(end);
  if (from === null || to === null) return 0;
  return clockLength(from, to, spansNextDay(start, end));
}

export function materializeWeek(activities: Activity[], weekStart: string): ProtoOccurrence[] {
  const rows: ProtoOccurrence[] = [];
  for (const activity of activities) {
    if (!activity.configured || activity.role === 'metric') continue;
    const schedule = activity.schedule;
    const push = (partial: Omit<ProtoOccurrence, 'id' | 'slot' | 'activityId' | 'habitualKey' | 'origin' | 'status' | 'revision' | 'shield'>) => {
      const slot = rows.length;
      rows.push({
        id: `occ-${activity.id}-${slot}`,
        activityId: activity.id,
        habitualKey: activity.id,
        slot,
        origin: 'PROJECTED',
        status: 'EXPECTED',
        revision: 0,
        shield: null,
        ...partial,
      });
    };
    if (schedule.kind === 'clock') {
      for (const range of schedule.ranges) {
        const minutes = nightMinutes(range.start, range.end);
        if (minutes <= 0) continue;
        for (const day of range.days) {
          push({
            nominalMinutes: minutes,
            plannedDay: isoFromWeekday(weekStart, day),
            plannedStart: range.start,
            plannedEnd: range.end,
            spansNextDay: range.spansNextDay,
          });
        }
      }
    } else if (schedule.kind === 'duration') {
      for (const day of schedule.days) {
        push({
          nominalMinutes: schedule.minutes,
          plannedDay: isoFromWeekday(weekStart, day),
          plannedStart: null,
          plannedEnd: null,
          spansNextDay: false,
        });
      }
    } else if (schedule.kind === 'weekly_count') {
      for (let index = 0; index < schedule.times; index += 1) {
        const anchor = schedule.anchors[index];
        push({
          nominalMinutes: schedule.minutesEach,
          plannedDay: anchor ? isoFromWeekday(weekStart, anchor.day) : null,
          plannedStart: anchor?.start || null,
          plannedEnd: anchor?.end || null,
          spansNextDay: anchor?.spansNextDay ?? false,
        });
      }
    }
  }
  return rows;
}

export function prepareWeek(life: LifeRecord, weekStart: string): LifeRecord {
  if (!life.confirmed) return life;
  if (life.weeks[weekStart]?.prepared) return life;
  return {
    ...life,
    weeks: {
      ...life.weeks,
      [weekStart]: {
        weekStart,
        prepared: true,
        occurrences: materializeWeek(life.habitual, weekStart),
      },
    },
  };
}

function toView(row: ProtoOccurrence): OccurrenceView {
  return {
    id: row.id,
    persisted: false,
    slot: row.slot,
    habitualKey: row.habitualKey,
    lineOrdinal: row.slot,
    plannedDay: row.plannedDay,
    plannedStart: row.plannedStart,
    plannedEnd: row.plannedEnd,
    spansNextDay: row.spansNextDay,
    origin: row.origin,
    status: row.status,
    revision: row.revision,
    nominalMinutes: row.nominalMinutes,
    shield: row.shield,
  };
}

export function snapshotFor(life: LifeRecord, weekStart: string, today: string): SnapshotResponse | null {
  const week = life.weeks[weekStart];
  if (!life.confirmed || !week?.prepared) return null;
  return {
    today,
    weekStart,
    mode: 'REALIZED',
    activities: life.habitual.map((activity) => {
      const occurrences = week.occurrences.filter((row) => row.activityId === activity.id).map(toView);
      return {
        id: activity.id,
        catalogKey: activity.catalogKey,
        archivedAt: null,
        policyRevision: 1,
        policy: null,
        occurrences,
        allOccurrences: occurrences,
        figures: { reservedMinutes: 0, estimatedMinutes: 0, totalMinutes: 0 },
      };
    }),
  };
}

export function projectLife(life: LifeRecord, weekStart: string, today: string): Activity[] {
  if (!life.confirmed) return life.habitual;
  const snapshot = snapshotFor(life, weekStart, today);
  if (!snapshot) return life.habitual;
  return overlayWeek(life.habitual, snapshot);
}

export function reportLife(life: LifeRecord, weekStart: string, today: string): TimeReport {
  return analyzeWeek(projectLife(life, weekStart, today));
}

function withWeek(life: LifeRecord, weekStart: string, occurrences: ProtoOccurrence[]): LifeRecord {
  const week = life.weeks[weekStart];
  if (!week?.prepared) return life;
  return {
    ...life,
    habitual: life.habitual,
    weeks: { ...life.weeks, [weekStart]: { ...week, occurrences } },
  };
}

export function applySessionOp(
  life: LifeRecord,
  weekStart: string,
  occurrenceId: string,
  op: SessionOp,
  input?: { day: number; start: string | null },
): LifeRecord {
  const week = life.weeks[weekStart];
  if (!week?.prepared) return life;
  const current = week.occurrences.find((row) => row.id === occurrenceId);
  if (!current || current.status === 'CANCELLED') return life;
  const activity = life.habitual.find((row) => row.id === current.activityId);
  if (!activity || activity.schedule.kind === 'weekly_hours') return life;
  const next = week.occurrences.map((row) => {
    if (row.id !== occurrenceId) return row;
    if (op === 'omit') {
      return { ...row, origin: 'WEEK' as const, status: 'CANCELLED' as const, revision: row.revision + 1 };
    }
    if (op === 'clear-day') {
      return {
        ...row,
        plannedDay: null,
        plannedStart: null,
        plannedEnd: null,
        spansNextDay: false,
        origin: 'WEEK' as const,
        status: 'EXPECTED' as const,
        revision: row.revision + 1,
      };
    }
    if (op === 'clear-hour') {
      if (!row.plannedDay) return row;
      return {
        ...row,
        plannedStart: null,
        plannedEnd: null,
        spansNextDay: false,
        origin: 'WEEK' as const,
        status: 'MOVED' as const,
        revision: row.revision + 1,
      };
    }
    const day = input?.day ?? (row.plannedDay ? weekdayFromIso(row.plannedDay) : 1);
    const iso = isoFromWeekday(weekStart, day);
    const start = input?.start ?? null;
    const clock = start ? clockAfter(start, row.nominalMinutes) : null;
    if (start && !clock) return row;
    return {
      ...row,
      plannedDay: iso,
      plannedStart: start,
      plannedEnd: clock?.end ?? null,
      spansNextDay: clock?.spansNextDay ?? false,
      origin: 'WEEK' as const,
      status: (row.plannedDay ? 'MOVED' : 'EXPECTED') as ProtoOccurrence['status'],
      revision: row.revision + 1,
    };
  });
  return withWeek(life, weekStart, next);
}

export function sessionActions(activity: Activity, occurrence: ProtoOccurrence | null): {
  place: boolean;
  clearHour: boolean;
  clearDay: boolean;
  omit: boolean;
} {
  if (!occurrence || occurrence.status === 'CANCELLED' || activity.schedule.kind === 'weekly_hours') {
    return { place: false, clearHour: false, clearDay: false, omit: false };
  }
  const live = activity.schedule.kind === 'weekly_count' || activity.schedule.kind === 'duration' || activity.schedule.kind === 'clock';
  return {
    place: live,
    clearHour: live && Boolean(occurrence.plannedStart),
    clearDay: live && Boolean(occurrence.plannedDay),
    omit: live && occurrence.shield === null,
  };
}

export function incorporated(key: string, id: string, schedule: Schedule): Activity {
  const suggestion = suggestionByKey(key);
  if (!suggestion) throw new Error(`Missing suggestion ${key}`);
  return withSchedule(activityFromSuggestion(suggestion, id, 'INCORPORATED'), schedule);
}

export function v2Habitual(): Activity[] {
  const piano: Activity = {
    id: 'piano',
    catalogKey: null,
    name: 'Clase de piano',
    type: 'learning',
    reviewGroup: 'work_study',
    placement: 'flex',
    role: 'life',
    commitment: 'DESIRED',
    tracking: 'NONE',
    incorporation: 'INCORPORATED',
    schedule: { kind: 'unset' },
    exclusive: true,
    compatibleWith: [],
    territory: null,
    configured: false,
  };
  return [
    incorporated('sleep', 'sleep', { kind: 'clock', ranges: [clockRange('sleep', [1, 2, 3, 4, 5, 6, 7], '23:00', '07:00')] }),
    incorporated('work', 'work', { kind: 'clock', ranges: [clockRange('work', [1, 2, 3, 4, 5], '09:00', '18:00')] }),
    withSchedule(piano, { kind: 'weekly_hours', minutes: 5 * 60 }),
    incorporated('gym', 'gym', {
      kind: 'weekly_count',
      times: 3,
      minutesEach: 60,
      daysAllowed: [1, 2, 3, 4, 5, 6, 7],
      moment: 'evening',
      anchors: [],
    }),
    incorporated('eat', 'eat', { kind: 'duration', days: [1], minutes: 60 }),
    incorporated('commute', 'commute', { kind: 'weekly_hours', minutes: 5 * 60 }),
  ];
}
