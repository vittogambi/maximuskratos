import type { Activity, ClockRange, Schedule } from '@/lib/life/model';
import { DAY_LABEL } from '@/lib/life/model';
import { isPendingConfig } from '@/lib/life/copy';
import { clockLabel } from '@/lib/life/blocks';
import {
  DAY_MINUTES,
  WEEK_MINUTES,
  analyzeWeek,
  clockLength,
  clockPieces,
  formatMinutes,
  isTimedAnchor,
  parseClock,
  remainingMinutes,
  weekLoadMinutes,
  type TimeReport,
} from '@/lib/life/time';

export type AgendaBucket = 'clock' | 'day-open' | 'week-count' | 'week-hours';

export type AgendaRow = {
  key: string;
  activityId: string;
  name: string;
  sourceId: string;
  bucket: AgendaBucket;
  minutes: number;
  label: string;
  detail: string;
  day: number | null;
  piece: 'whole' | 'until' | 'from';
  order: number;
  canSetClock: boolean;
  sessionCount?: number;
  minutesEach?: number;
  daysAllowed?: number[];
};

export function freeGaps(
  rows: { order: number; minutes: number; piece: 'whole' | 'until' | 'from' }[],
  minMinutes = 60,
): { start: number; end: number; minutes: number }[] {
  const occupied = rows
    .filter((row) => row.minutes > 0)
    .map((row) => {
      if (row.piece === 'until') return { start: 0, end: Math.min(1440, row.minutes) };
      if (row.piece === 'from') return { start: Math.max(0, row.order), end: 1440 };
      return { start: Math.max(0, row.order), end: Math.min(1440, row.order + row.minutes) };
    })
    .filter((row) => row.end > row.start)
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: { start: number; end: number }[] = [];
  for (const interval of occupied) {
    const last = merged[merged.length - 1];
    if (!last || interval.start > last.end) merged.push({ ...interval });
    else last.end = Math.max(last.end, interval.end);
  }
  const gaps: { start: number; end: number; minutes: number }[] = [];
  for (let index = 0; index < merged.length - 1; index += 1) {
    const start = merged[index].end;
    const end = merged[index + 1].start;
    if (end - start >= minMinutes) gaps.push({ start, end, minutes: end - start });
  }
  return gaps;
}

export type DayAgenda = {
  day: number;
  clock: AgendaRow[];
  clockedMinutes: number;
  open: AgendaRow[];
  openMinutes: number;
  outsideClockMinutes: number;
  undescribedMinutes: number;
};

export type AgendaProjection = {
  days: DayAgenda[];
  pendingCounts: AgendaRow[];
  weeklyHours: AgendaRow[];
  pendingMinutes: number;
  clockedMinutes: number;
  unscheduledMinutes: number;
  describedMinutes: number;
  undescribedMinutes: number;
  outsideClockMinutes: number;
};

function prevDay(day: number): number {
  return day === 1 ? 7 : day - 1;
}

function nextDay(day: number): number {
  return day === 7 ? 1 : day + 1;
}

function live(activity: Activity): boolean {
  return activity.incorporation === 'INCORPORATED' && activity.role !== 'metric' && !isPendingConfig(activity);
}

function clockRow(
  activity: Activity,
  sourceId: string,
  day: number,
  start: number,
  end: number,
  spansNextDay: boolean,
  rangeLabel?: string,
): AgendaRow {
  const minutes = end - start;
  const until = spansNextDay && start === 0;
  const from = spansNextDay && end === DAY_MINUTES;
  const piece = until ? 'until' : from ? 'from' : 'whole';
  const label = until
    ? clockLabel(end)
    : from
      ? clockLabel(start)
      : `${clockLabel(start)} a ${clockLabel(end)}`;
  const detail = until
    ? `Noche que empezó el ${DAY_LABEL[prevDay(day)].toLowerCase()}`
    : from
      ? `Sigue en la madrugada del ${DAY_LABEL[nextDay(day)].toLowerCase()}`
      : formatMinutes(minutes);
  return {
    key: `${activity.id}:${sourceId}:${day}:${start}`,
    activityId: activity.id,
    name: rangeLabel?.trim() || activity.name,
    sourceId,
    bucket: 'clock',
    minutes,
    label,
    detail,
    day,
    piece,
    order: start,
    canSetClock: false,
  };
}

function pushClock(
  rows: AgendaRow[],
  activity: Activity,
  sourceId: string,
  day: number,
  start: string,
  end: string,
  spansNextDay: boolean,
  rangeLabel: string | undefined,
  includeCarried: boolean,
) {
  const from = parseClock(start);
  const to = parseClock(end);
  if (from === null || to === null) return;
  if (clockLength(from, to, spansNextDay) <= 0) return;
  for (const piece of clockPieces(day, from, to, spansNextDay, activity.id)) {
    if (!includeCarried && piece.carriedFromPreviousWeek) continue;
    rows.push(clockRow(activity, sourceId, piece.day, piece.start, piece.end, spansNextDay, rangeLabel));
  }
}

function rowsFor(activity: Activity, includeCarried: boolean): { clock: AgendaRow[]; open: AgendaRow[]; pending: AgendaRow[]; weekly: AgendaRow[] } {
  const clock: AgendaRow[] = [];
  const open: AgendaRow[] = [];
  const pending: AgendaRow[] = [];
  const weekly: AgendaRow[] = [];
  const schedule = activity.schedule;
  if (schedule.kind === 'clock') {
    for (const range of schedule.ranges) {
      for (const day of range.days) pushClock(clock, activity, range.id, day, range.start, range.end, range.spansNextDay, range.label, includeCarried);
    }
  } else if (schedule.kind === 'duration') {
    for (const day of schedule.days) {
      open.push({
        key: `${activity.id}:duration:${day}`,
        activityId: activity.id,
        name: activity.name,
        sourceId: 'duration',
        bucket: 'day-open',
        minutes: Math.max(0, schedule.minutes),
        label: formatMinutes(schedule.minutes),
        detail: 'Sin hora en este día',
        day,
        piece: 'whole',
        order: 0,
        canSetClock: false,
      });
    }
  } else if (schedule.kind === 'weekly_hours') {
    weekly.push({
      key: `${activity.id}:weekly`,
      activityId: activity.id,
      name: activity.name,
      sourceId: 'weekly',
      bucket: 'week-hours',
      minutes: Math.max(0, schedule.minutes),
      label: `${formatMinutes(schedule.minutes)} semanales`,
      detail: 'Sin día fijo',
      day: null,
      piece: 'whole',
      order: 0,
      canSetClock: false,
    });
  } else if (schedule.kind === 'weekly_count') {
    for (const anchor of schedule.anchors) {
      if (isTimedAnchor(anchor)) {
        pushClock(clock, activity, anchor.id, anchor.day, anchor.start, anchor.end, anchor.spansNextDay, anchor.label, includeCarried);
      } else {
        open.push({
          key: `${activity.id}:${anchor.id}`,
          activityId: activity.id,
          name: activity.name,
          sourceId: anchor.id,
          bucket: 'day-open',
          minutes: Math.max(0, schedule.minutesEach),
          label: formatMinutes(schedule.minutesEach),
          detail: 'Sesión de este día, sin hora',
          day: anchor.day,
          piece: 'whole',
          order: 0,
          canSetClock: true,
        });
      }
    }
    const free = Math.max(0, schedule.times - schedule.anchors.length);
    if (free > 0) {
      pending.push({
        key: `${activity.id}:free`,
        activityId: activity.id,
        name: activity.name,
        sourceId: 'free',
        bucket: 'week-count',
        minutes: free * Math.max(0, schedule.minutesEach),
        label: free === 1 ? `1 sesión de ${formatMinutes(schedule.minutesEach)}` : `${free} sesiones de ${formatMinutes(schedule.minutesEach)}`,
        detail: 'Sin día',
        day: null,
        piece: 'whole',
        order: 0,
        canSetClock: false,
        sessionCount: free,
        minutesEach: schedule.minutesEach,
        daysAllowed: schedule.daysAllowed,
      });
    }
  } else if (schedule.kind === 'window') {
    if (schedule.anchor && isTimedAnchor(schedule.anchor)) {
      pushClock(clock, activity, schedule.anchor.id, schedule.anchor.day, schedule.anchor.start, schedule.anchor.end, schedule.anchor.spansNextDay, undefined, includeCarried);
    }
    for (const day of schedule.days) {
      if (schedule.anchor?.day === day && isTimedAnchor(schedule.anchor)) continue;
      open.push({
        key: `${activity.id}:window:${day}`,
        activityId: activity.id,
        name: activity.name,
        sourceId: 'window',
        bucket: 'day-open',
        minutes: Math.max(0, schedule.durationMin),
        label: formatMinutes(schedule.durationMin),
        detail: 'Sin hora en este día',
        day,
        piece: 'whole',
        order: 0,
        canSetClock: false,
      });
    }
  }
  return { clock, open, pending, weekly };
}

export function withMondayCarryIn(
  projection: AgendaProjection,
  activities: Activity[],
  carry: Array<{ id: string; activityId: string; end: string | null }>,
): AgendaProjection {
  const byId = new Map(activities.map((row) => [row.id, row]));
  const extra: AgendaRow[] = [];
  for (const session of carry) {
    const activity = byId.get(session.activityId);
    const end = session.end ? parseClock(session.end) : null;
    if (!activity || end == null || end <= 0) continue;
    extra.push(clockRow(activity, session.id, 1, 0, end, true));
  }
  if (extra.length === 0) return projection;
  return {
    ...projection,
    days: projection.days.map((day) =>
      day.day !== 1
        ? day
        : {
            ...day,
            clock: [...extra, ...day.clock.filter((row) => row.piece !== 'until')].sort(
              (a, b) => a.order - b.order || a.name.localeCompare(b.name, 'es'),
            ),
          },
    ),
  };
}

export function keepMondayCarryIn(projection: AgendaProjection, carryInIds: ReadonlySet<string>): AgendaProjection {
  return {
    ...projection,
    days: projection.days.map((day) =>
      day.day !== 1
        ? day
        : {
            ...day,
            clock: day.clock.filter((row) => row.piece !== 'until' || carryInIds.has(row.sourceId)),
          },
    ),
  };
}

export function projectAgenda(
  activities: Activity[],
  report: TimeReport = analyzeWeek(activities),
  options?: { includeCarried?: boolean },
): AgendaProjection {
  const includeCarried = options?.includeCarried !== false;
  const clock: AgendaRow[] = [];
  const open: AgendaRow[] = [];
  const pendingCounts: AgendaRow[] = [];
  const weeklyHours: AgendaRow[] = [];
  for (const activity of activities) {
    if (!live(activity)) continue;
    const part = rowsFor(activity, includeCarried);
    clock.push(...part.clock);
    open.push(...part.open);
    pendingCounts.push(...part.pending);
    weeklyHours.push(...part.weekly);
  }
  const days: DayAgenda[] = [];
  for (let day = 1; day <= 7; day += 1) {
    const figures = report.days.find((row) => row.day === day);
    const dayClock = clock
      .filter((row) => row.day === day)
      .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'es'));
    const dayOpen = open.filter((row) => row.day === day);
    const openMinutes = dayOpen.reduce((sum, row) => sum + row.minutes, 0);
    const outside = figures?.unassignedMinutes ?? DAY_MINUTES;
    days.push({
      day,
      clock: dayClock,
      clockedMinutes: figures?.occupiedMinutes ?? 0,
      open: dayOpen,
      openMinutes,
      outsideClockMinutes: outside,
      undescribedMinutes: Math.max(0, outside - openMinutes),
    });
  }
  const pendingMinutes = [...pendingCounts, ...weeklyHours].reduce((sum, row) => sum + row.minutes, 0);
  const described = weekLoadMinutes(report);
  return {
    days,
    pendingCounts,
    weeklyHours,
    pendingMinutes,
    clockedMinutes: report.occupiedMinutes,
    unscheduledMinutes: report.estimatedMinutes,
    describedMinutes: described,
    undescribedMinutes: remainingMinutes(report),
    outsideClockMinutes: WEEK_MINUTES - report.occupiedMinutes,
  };
}

export function distributeFinding(projection: AgendaProjection): { text: string; activityIds: string[] } | null {
  const rows = projection.pendingCounts.filter((row) => (row.sessionCount ?? 0) > 0);
  if (rows.length === 0) return null;
  const phrases = rows.map((row, index) => {
    const count = row.sessionCount ?? 1;
    if (index === 0) return count === 1 ? `1 sesión de ${row.name}` : `${count} sesiones de ${row.name}`;
    return count === 1 ? `1 de ${row.name}` : `${count} de ${row.name}`;
  });
  const joined = phrases.length === 1 ? phrases[0] : `${phrases.slice(0, -1).join(', ')} y ${phrases.at(-1)}`;
  const verb = rows.length === 1 && (rows[0]?.sessionCount ?? 0) === 1 ? 'Te queda' : 'Te quedan';
  return { text: `${verb} ${joined} sin día.`, activityIds: rows.map((row) => row.activityId) };
}

export function dayListLabel(days: number[]): string {
  if (days.length === 0 || days.length === 7) return 'cualquier día';
  return [...days]
    .sort((a, b) => a - b)
    .map((day) => DAY_LABEL[day].toLowerCase())
    .join(', ');
}

export type SleepNightIssue = {
  missing: number[];
  overlap: number[];
  partial: { id: string; field: 'start' | 'end' }[];
};

/**
 * Checks sleep/rest ranges for partial hours, missing civil days, and REAL clock-minute
 * overlaps using semi-open [start, end) intervals (including midnight bleed onto next day).
 * Sharing a civil day WITHOUT touching minutes (e.g. 23:00-07:00 + 17:00-18:00) is VALID
 * and NEVER flagged as an overlap!
 */
export function sleepNightIssues(ranges: ClockRange[]): SleepNightIssue {
  const seenDays = new Set<number>();
  const partial: SleepNightIssue['partial'] = [];
  const spans: Array<{ rangeIndex: number; day: number; start: number; end: number }> = [];

  ranges.forEach((range, rangeIndex) => {
    if (range.start && !range.end) partial.push({ id: range.id, field: 'end' });
    if (!range.start && range.end) partial.push({ id: range.id, field: 'start' });
    const start = clockMinute(range.start);
    const end = clockMinute(range.end);
    for (const day of range.days) {
      seenDays.add(day);
      if (start === null || end === null || start === end) continue;
      const overnight = range.spansNextDay || end < start;
      if (!overnight) {
        spans.push({ rangeIndex, day, start, end });
      } else {
        spans.push({ rangeIndex, day, start, end: 1440 });
        if (end > 0) spans.push({ rangeIndex, day: nextCivilDay(day), start: 0, end });
      }
    }
  });

  const overlapSet = new Set<number>();
  for (let i = 0; i < spans.length; i += 1) {
    for (let j = i + 1; j < spans.length; j += 1) {
      const a = spans[i]!;
      const b = spans[j]!;
      if (a.rangeIndex === b.rangeIndex || a.day !== b.day) continue;
      if (a.start < b.end && b.start < a.end) overlapSet.add(a.day);
    }
  }

  const missing = [1, 2, 3, 4, 5, 6, 7].filter((day) => !seenDays.has(day));
  return { missing, overlap: [...overlapSet].sort((a, b) => a - b), partial };
}

function clockMinute(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

function clockText(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

function nextCivilDay(day: number): number {
  return day === 7 ? 1 : day + 1;
}

export function sleepClockOverlap(ranges: ClockRange[]): string | null {
  const spans = ranges.flatMap((range) => {
    const start = clockMinute(range.start);
    const end = clockMinute(range.end);
    if (start === null || end === null || start === end) return [];
    const overnight = range.spansNextDay || end < start;
    return range.days.flatMap((day) =>
      overnight
        ? [
            { day, start, end: 1440 },
            { day: nextCivilDay(day), start: 0, end },
          ]
        : [{ day, start, end }],
    );
  });
  let hit: { day: number; start: number; end: number } | null = null;
  for (let left = 0; left < spans.length; left += 1) {
    for (let right = left + 1; right < spans.length; right += 1) {
      const a = spans[left];
      const b = spans[right];
      if (!a || !b || a.day !== b.day) continue;
      const start = Math.max(a.start, b.start);
      const end = Math.min(a.end, b.end);
      if (end > start && (!hit || end - start > hit.end - hit.start)) hit = { day: a.day, start, end };
    }
  }
  if (!hit) return null;
  const day = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'][hit.day - 1];
  return `El ${day} coincide de ${clockText(hit.start)} a ${clockText(hit.end)}.`;
}

export function sleepRangeSummary(range: ClockRange): string {
  const nights = dayListLabel(range.days);
  if (!range.start || !range.end) return `Noches de ${nights}: falta una hora.`;
  return `${nights}: te acuestas a las ${range.start} y te levantas a las ${range.end}.`;
}

export function openingShape(activity: Activity): 'clock' | 'count' | 'hours' | 'days' {
  const schedule: Schedule = activity.schedule;
  if (schedule.kind === 'clock') return 'clock';
  if (schedule.kind === 'weekly_count') return 'count';
  if (schedule.kind === 'duration') return 'days';
  if (schedule.kind === 'weekly_hours') return 'hours';
  if (activity.role === 'rest' || activity.type === 'work') return 'clock';
  if (activity.type === 'sport') return 'count';
  if (activity.type === 'food' || activity.type === 'home') return 'days';
  return 'hours';
}
