import type { Activity, Anchor, ClockRange, Schedule } from '@/lib/life/model';
import { inspectSchedule } from '@/lib/life/schedule-contract';

export const DAY_MINUTES = 1440;
export const WEEK_MINUTES = 7 * DAY_MINUTES;

export type Span = {
  day: number;
  start: number;
  end: number;
  activityId: string;
  sourceId?: string;
  /** Morning piece of a Sunday session. It belongs to next Monday, not to this week's Monday. */
  carriedFromPreviousWeek?: boolean;
};

export type Slice = {
  reserved: number;
  estimated: number;
  shared: number;
};

export type DayFigures = {
  day: number;
  summedMinutes: number;
  occupiedMinutes: number;
  conflictMinutes: number;
  sharedMinutes: number;
  estimatedMinutes: number;
  unassignedMinutes: number;
};

export type ConflictPair = {
  a: string;
  b: string;
  day: number;
  minutes: number;
};

export type TimeReport = {
  summedMinutes: number;
  occupiedMinutes: number;
  conflictMinutes: number;
  sharedMinutes: number;
  estimatedMinutes: number;
  unassignedMinutes: number;
  undurationIds: string[];
  byActivity: Record<string, Slice>;
  byType: Record<string, Slice>;
  byGroup: Record<string, Slice>;
  byCommitment: Record<string, Slice>;
  unscopedReserved: number;
  days: DayFigures[];
  conflicts: ConflictPair[];
};

export function parseClock(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function formatMinutes(total: number): string {
  const sign = total < 0 ? '−' : '';
  const abs = Math.abs(Math.round(total));
  const hours = Math.floor(abs / 60);
  const minutes = abs % 60;
  if (abs === 0) return `${sign}0 h`;
  if (hours === 0) return `${sign}${minutes} min`;
  if (minutes === 0) return hours === 1 ? `${sign}1 h` : `${sign}${hours} h`;
  return `${sign}${hours} h ${minutes} min`;
}

export function clockLength(start: number, end: number, spansNextDay: boolean): number {
  if (start === end) return 0;
  if (spansNextDay) {
    if (end > start) return 0;
    return DAY_MINUTES - start + end;
  }
  if (end < start) return 0;
  return end - start;
}

function nextDay(day: number): number {
  return day === 7 ? 1 : day + 1;
}

export function clockPieces(day: number, start: number, end: number, spansNextDay: boolean, activityId: string, sourceId?: string): Span[] {
  const length = clockLength(start, end, spansNextDay);
  if (length <= 0) return [];
  const source = sourceId ? { sourceId } : {};
  if (!spansNextDay) return [{ day, start, end, activityId, ...source }];
  const pieces: Span[] = [{ day, start, end: DAY_MINUTES, activityId, ...source }];
  if (end > 0) {
    pieces.push({
      day: nextDay(day),
      start: 0,
      end,
      activityId,
      ...source,
      ...(day === 7 ? { carriedFromPreviousWeek: true } : {}),
    });
  }
  return pieces;
}

export function minutesClock(total: number): string {
  const mins = ((total % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  const hour = Math.floor(mins / 60);
  const minute = mins % 60;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function overlapRanges(
  start: number,
  minutes: number,
  blocks: { start: number; end: number }[],
): { start: number; end: number }[] {
  const sessionEnd = start + minutes;
  const hits = blocks
    .map((block) => {
      const from = Math.max(start, block.start);
      const to = Math.min(sessionEnd, block.end);
      return to > from ? { start: from, end: to } : null;
    })
    .filter((row): row is { start: number; end: number } => row !== null)
    .sort((a, b) => a.start - b.start);
  const merged: { start: number; end: number }[] = [];
  for (const hit of hits) {
    const last = merged[merged.length - 1];
    if (last && hit.start <= last.end) last.end = Math.max(last.end, hit.end);
    else merged.push({ ...hit });
  }
  return merged;
}

export function formatSpanRange(span: { start: number; end: number }): string {
  const endLabel = span.end % DAY_MINUTES === 0 ? '24:00' : minutesClock(span.end);
  return `${minutesClock(span.start)} a ${endLabel}`;
}

function rangeSpans(range: ClockRange, activityId: string): { spans: Span[]; minutes: number } {
  const start = parseClock(range.start);
  const end = parseClock(range.end);
  if (start === null || end === null) return { spans: [], minutes: 0 };
  const length = clockLength(start, end, range.spansNextDay);
  if (length <= 0 || range.days.length === 0) return { spans: [], minutes: 0 };
  const spans = range.days.flatMap((day) => clockPieces(day, start, end, range.spansNextDay, activityId, range.id));
  return { spans, minutes: length * range.days.length };
}

function anchorSpans(anchor: Anchor, activityId: string): { spans: Span[]; minutes: number } {
  const start = parseClock(anchor.start);
  const end = parseClock(anchor.end);
  if (start === null || end === null) return { spans: [], minutes: 0 };
  const length = clockLength(start, end, anchor.spansNextDay);
  if (length <= 0) return { spans: [], minutes: 0 };
  return { spans: clockPieces(anchor.day, start, end, anchor.spansNextDay, activityId, anchor.id), minutes: length };
}

export function scheduleContribution(activity: Activity): { spans: Span[]; reserved: number; estimated: number } {
  const schedule = activity.schedule;
  if (activity.incorporation !== 'INCORPORATED') return { spans: [], reserved: 0, estimated: 0 };
  if (!activity.configured) return { spans: [], reserved: 0, estimated: 0 };
  if (inspectSchedule(schedule).status !== 'valid') return { spans: [], reserved: 0, estimated: 0 };
  return contributionOf(activity.id, schedule);
}

function contributionOf(id: string, schedule: Schedule): { spans: Span[]; reserved: number; estimated: number } {
  if (schedule.kind === 'unset' || schedule.kind === 'metric') return { spans: [], reserved: 0, estimated: 0 };
  if (schedule.kind === 'clock') {
    return schedule.ranges.reduce(
      (acc, range) => {
        const part = rangeSpans(range, id);
        acc.spans.push(...part.spans);
        acc.reserved += part.minutes;
        return acc;
      },
      { spans: [] as Span[], reserved: 0, estimated: 0 },
    );
  }
  if (schedule.kind === 'duration') {
    const estimated = Math.max(0, schedule.minutes) * schedule.days.length;
    return { spans: [], reserved: 0, estimated };
  }
  if (schedule.kind === 'weekly_hours') {
    return { spans: [], reserved: 0, estimated: Math.max(0, schedule.minutes) };
  }
  if (schedule.kind === 'weekly_count') {
    const timed = schedule.anchors.filter(isTimedAnchor);
    const anchors = timed.map((anchor) => anchorSpans(anchor, id));
    const reserved = anchors.reduce((sum, part) => sum + part.minutes, 0);
    const remaining = Math.max(0, schedule.times - timed.length);
    const estimated = remaining * Math.max(0, schedule.minutesEach);
    return {
      spans: anchors.flatMap((part) => part.spans),
      reserved,
      estimated,
    };
  }
  if (schedule.kind === 'unquantified') {
    return { spans: [], reserved: 0, estimated: 0 };
  }
  const perDay = Math.max(0, schedule.durationMin);
  if (!schedule.anchor) {
    return { spans: [], reserved: 0, estimated: perDay * schedule.days.length };
  }
  const placed = anchorSpans(schedule.anchor, id);
  const otherDays = schedule.days.filter((day) => day !== schedule.anchor?.day).length;
  return {
    spans: placed.spans,
    reserved: placed.minutes,
    estimated: perDay * otherDays,
  };
}

export function positiveDuration(activity: Activity): boolean {
  const part = scheduleContribution(activity);
  return part.reserved + part.estimated > 0;
}

type Owner = { id: string; exclusive: boolean; compatibleWith: string[] };

function pairConflicts(a: Owner, b: Owner): boolean {
  const compatible = a.compatibleWith.includes(b.id) && b.compatibleWith.includes(a.id);
  return !compatible && a.exclusive && b.exclusive;
}

function minuteConflicts(owners: Owner[]): boolean {
  for (let i = 0; i < owners.length; i += 1) {
    for (let j = i + 1; j < owners.length; j += 1) {
      if (pairConflicts(owners[i], owners[j])) return true;
    }
  }
  return false;
}

function addSlice(bucket: Record<string, Slice>, key: string, reserved: number, shared: number): void {
  const current = bucket[key] ?? { reserved: 0, estimated: 0, shared: 0 };
  current.reserved += reserved;
  current.shared += shared;
  bucket[key] = current;
}

function emptySlice(): Slice {
  return { reserved: 0, estimated: 0, shared: 0 };
}

export function analyzeWeek(activities: Activity[]): TimeReport {
  const included = activities.filter((activity) => activity.incorporation === 'INCORPORATED');
  const byId = new Map(included.map((activity) => [activity.id, activity]));
  const spans: Span[] = [];
  const byActivity: Record<string, Slice> = {};
  const byType: Record<string, Slice> = {};
  const byGroup: Record<string, Slice> = {};
  const byCommitment: Record<string, Slice> = {};
  let summed = 0;
  let estimated = 0;
  const undurationIds: string[] = [];

  for (const activity of included) {
    const part = scheduleContribution(activity);
    spans.push(...part.spans);
    summed += part.reserved + part.estimated;
    estimated += part.estimated;
    byActivity[activity.id] = { reserved: 0, estimated: part.estimated, shared: 0 };
    const typeSlice = byType[activity.type] ?? emptySlice();
    typeSlice.estimated += part.estimated;
    byType[activity.type] = typeSlice;
    const groupSlice = byGroup[activity.reviewGroup] ?? emptySlice();
    groupSlice.estimated += part.estimated;
    byGroup[activity.reviewGroup] = groupSlice;
    const commitmentSlice = byCommitment[activity.commitment] ?? emptySlice();
    commitmentSlice.estimated += part.estimated;
    byCommitment[activity.commitment] = commitmentSlice;
    if (activity.role !== 'metric' && part.reserved + part.estimated <= 0) undurationIds.push(activity.id);
  }

  const days: DayFigures[] = [];
  const conflicts = new Map<string, ConflictPair>();
  let occupied = 0;
  let conflict = 0;
  let shared = 0;
  let unscopedReserved = 0;

  for (let day = 1; day <= 7; day += 1) {
    const daySpans = spans.filter((span) => span.day === day);
    let dayOccupied = 0;
    let dayConflict = 0;
    let dayShared = 0;
    let daySummed = 0;
    for (const activity of included) {
      const part = scheduleContribution(activity);
      const onDay = part.spans
        .filter((span) => span.day === day)
        .reduce((sum, span) => sum + (span.end - span.start), 0);
      daySummed += onDay + (activity.configured ? estimatedOnDay(activity.schedule, day) : 0);
    }
    for (let minute = 0; minute < DAY_MINUTES; minute += 1) {
      const owners: Owner[] = [];
      const seen = new Set<string>();
      for (const span of daySpans) {
        if (minute < span.start || minute >= span.end || seen.has(span.activityId)) continue;
        seen.add(span.activityId);
        const activity = byId.get(span.activityId);
        if (!activity) continue;
        owners.push({ id: activity.id, exclusive: activity.exclusive, compatibleWith: activity.compatibleWith });
      }
      if (owners.length === 0) continue;
      dayOccupied += 1;
      occupied += 1;
      const conflicting = owners.length > 1 && minuteConflicts(owners);
      const sharing = owners.length > 1 && !conflicting;
      if (conflicting) {
        dayConflict += 1;
        conflict += 1;
      }
      if (sharing) {
        dayShared += 1;
        shared += 1;
      }
      for (const owner of owners) {
        const activity = byId.get(owner.id);
        if (!activity) continue;
        const sharedMinute = sharing ? 1 : 0;
        addSlice(byActivity, owner.id, 1, sharedMinute);
        addSlice(byType, activity.type, 1, sharedMinute);
        addSlice(byGroup, activity.reviewGroup, 1, sharedMinute);
        addSlice(byCommitment, activity.commitment, 1, sharedMinute);
        if (activity.territory === null) unscopedReserved += 1;
      }
      if (conflicting) {
        for (let i = 0; i < owners.length; i += 1) {
          for (let j = i + 1; j < owners.length; j += 1) {
            if (!pairConflicts(owners[i], owners[j])) continue;
            const [left, right] = [owners[i].id, owners[j].id].sort();
            const key = `${day}:${left}:${right}`;
            const current = conflicts.get(key) ?? { a: left, b: right, day, minutes: 0 };
            current.minutes += 1;
            conflicts.set(key, current);
          }
        }
      }
    }
    days.push({
      day,
      summedMinutes: daySummed,
      occupiedMinutes: dayOccupied,
      conflictMinutes: dayConflict,
      sharedMinutes: dayShared,
      estimatedMinutes: included.reduce(
        (sum, activity) => sum + (activity.configured ? estimatedOnDay(activity.schedule, day) : 0),
        0,
      ),
      unassignedMinutes: DAY_MINUTES - dayOccupied,
    });
  }

  return {
    summedMinutes: summed,
    occupiedMinutes: occupied,
    conflictMinutes: conflict,
    sharedMinutes: shared,
    estimatedMinutes: estimated,
    unassignedMinutes: WEEK_MINUTES - occupied,
    undurationIds,
    byActivity,
    byType,
    byGroup,
    byCommitment,
    unscopedReserved,
    days,
    conflicts: [...conflicts.values()],
  };
}

function estimatedOnDay(schedule: Schedule, day: number): number {
  if (schedule.kind === 'duration') return schedule.days.includes(day) ? Math.max(0, schedule.minutes) : 0;
  if (schedule.kind === 'weekly_hours' || schedule.kind === 'weekly_count') return 0;
  if (schedule.kind === 'window') {
    if (schedule.anchor?.day === day) return 0;
    return schedule.days.includes(day) ? Math.max(0, schedule.durationMin) : 0;
  }
  return 0;
}

export function weekLoadMinutes(report: TimeReport): number {
  return report.occupiedMinutes + report.estimatedMinutes;
}

export function remainingMinutes(report: TimeReport, cap = WEEK_MINUTES): number {
  return Math.max(0, cap - weekLoadMinutes(report));
}

export function excessMinutes(report: TimeReport, cap = WEEK_MINUTES): number {
  return Math.max(0, weekLoadMinutes(report) - cap);
}

export function overloadWarning(report: TimeReport): boolean {
  return excessMinutes(report) > 0;
}

export function reservedMinutes(report: TimeReport): number {
  return report.occupiedMinutes;
}

export function isTimedAnchor(anchor: { start: string; end: string }): boolean {
  return parseClock(anchor.start) !== null && parseClock(anchor.end) !== null;
}

