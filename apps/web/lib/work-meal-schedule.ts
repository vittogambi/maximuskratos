import type { Activity, ClockRange } from '@/app/prototipos/vida/v4/model';
import { parseClock } from '@/app/prototipos/vida/v4/time';

export type WorkMealIntersection = {
  mealActivityId: string;
  mealName: string;
  workActivityId: string;
  workName: string;
  affectedDays: number[];
  overlapMinutesWeekly: number;
  overlapSummary: string;
};

export type WorkPausePreview = {
  splitRanges: ClockRange[];
  originalWorkMinutesWeekly: number;
  effectiveWorkMinutesWeekly: number;
  mealMinutesOnAffectedDaysWeekly: number;
  jointClockMinutesWeekly: number;
  affectedDays: number[];
  canSplit: boolean;
};

const DAY_SHORT: Record<number, string> = { 1: 'L', 2: 'M', 3: 'X', 4: 'J', 5: 'V', 6: 'S', 7: 'D' };

type MinuteSpan = { start: number; end: number };

function toClockStr(minute: number): string {
  const m = ((minute % 1440) + 1440) % 1440;
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/** Expand ClockRange[] into per-day minute intervals [start, end) in 0..1440. */
function expandRangesByDay(ranges: readonly ClockRange[]): Map<number, MinuteSpan[]> {
  const byDay = new Map<number, MinuteSpan[]>();
  const push = (day: number, start: number, end: number) => {
    if (end <= start) return;
    const list = byDay.get(day) ?? [];
    list.push({ start, end });
    byDay.set(day, list);
  };
  for (const r of ranges) {
    const s = parseClock(r.start);
    const e = parseClock(r.end);
    if (s === null || e === null || s === e) continue;
    for (const day of r.days) {
      if (e > s && !r.spansNextDay) {
        push(day, s, e);
      } else {
        push(day, s, 1440);
        const nextDay = day === 7 ? 1 : day + 1;
        if (e > 0) push(nextDay, 0, e);
      }
    }
  }
  return byDay;
}

function mergeSpans(spans: readonly MinuteSpan[]): MinuteSpan[] {
  if (spans.length === 0) return [];
  const sorted = [...spans].sort((a, b) => a.start - b.start);
  const out: MinuteSpan[] = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i += 1) {
    const cur = sorted[i];
    const prev = out[out.length - 1];
    if (cur.start <= prev.end) {
      prev.end = Math.max(prev.end, cur.end);
    } else {
      out.push({ ...cur });
    }
  }
  return out;
}

function subtractSpans(base: readonly MinuteSpan[], cuts: readonly MinuteSpan[]): MinuteSpan[] {
  let result = mergeSpans(base);
  const mergedCuts = mergeSpans(cuts);
  for (const cut of mergedCuts) {
    const next: MinuteSpan[] = [];
    for (const seg of result) {
      if (cut.end <= seg.start || cut.start >= seg.end) {
        next.push(seg);
      } else {
        if (cut.start > seg.start) next.push({ start: seg.start, end: cut.start });
        if (cut.end < seg.end) next.push({ start: cut.end, end: seg.end });
      }
    }
    result = next;
  }
  return result;
}

function intersectMinutes(a: readonly MinuteSpan[], b: readonly MinuteSpan[]): number {
  let total = 0;
  for (const sa of mergeSpans(a)) {
    for (const sb of mergeSpans(b)) {
      const lo = Math.max(sa.start, sb.start);
      const hi = Math.min(sa.end, sb.end);
      if (hi > lo) total += hi - lo;
    }
  }
  return total;
}

/**
 * Find any clock-scheduled intersection between a Work activity and a Food/Meals activity.
 * Ignores flexible/unscheduled meals (never auto-subtracts flexible durations).
 */
export function detectWorkMealIntersection(
  currentActivity: Activity,
  currentRanges: readonly ClockRange[],
  allActivities: readonly Activity[],
): { intersection: WorkMealIntersection; workRanges: ClockRange[]; mealRanges: ClockRange[] } | null {
  if (currentRanges.length === 0) return null;
  const isWork = currentActivity.type === 'work';
  const isFood = currentActivity.type === 'food';
  if (!isWork && !isFood) return null;

  const peers = allActivities.filter(
    (other) =>
      other.id !== currentActivity.id &&
      other.incorporation === 'INCORPORATED' &&
      other.schedule.kind === 'clock' &&
      other.schedule.ranges.length > 0 &&
      (isWork ? other.type === 'food' : other.type === 'work'),
  );

  for (const peer of peers) {
    if (peer.schedule.kind !== 'clock') continue;
    const workAct = isWork ? currentActivity : peer;
    const mealAct = isFood ? currentActivity : peer;
    const workRanges = isWork ? [...currentRanges] : [...peer.schedule.ranges];
    const mealRanges = isFood ? [...currentRanges] : [...peer.schedule.ranges];

    const workByDay = expandRangesByDay(workRanges);
    const mealByDay = expandRangesByDay(mealRanges);

    const affectedDays: number[] = [];
    let overlapMinutesWeekly = 0;
    for (let day = 1; day <= 7; day += 1) {
      const w = workByDay.get(day);
      const m = mealByDay.get(day);
      if (!w || !m) continue;
      const mins = intersectMinutes(w, m);
      if (mins > 0) {
        affectedDays.push(day);
        overlapMinutesWeekly += mins;
      }
    }

    if (overlapMinutesWeekly > 0) {
      const firstMeal = mealRanges[0];
      const dayText =
        affectedDays.length === 5 && affectedDays.every((d, idx) => d === idx + 1)
          ? 'lunes a viernes'
          : affectedDays.length === 7
            ? 'todos los días'
            : affectedDays.map((d) => DAY_SHORT[d]).join(', ');
      const overlapSummary = `${mealAct.name}: ${firstMeal.start} a ${firstMeal.end}, ${dayText}`;
      return {
        intersection: {
          mealActivityId: mealAct.id,
          mealName: mealAct.name,
          workActivityId: workAct.id,
          workName: workAct.name,
          affectedDays,
          overlapMinutesWeekly,
          overlapSummary,
        },
        workRanges,
        mealRanges,
      };
    }
  }
  return null;
}

/**
 * Compute split ClockRanges for a Work activity when the user chooses
 * "Hago una pausa para comer" on the overlapping days only.
 * Preserves days without meal overlap intact and handles overnight / multiple meals safely.
 */
export function computeWorkPausePreview(
  workRanges: readonly ClockRange[],
  mealRanges: readonly ClockRange[],
): WorkPausePreview {
  const workByDay = expandRangesByDay(workRanges);
  const mealByDay = expandRangesByDay(mealRanges);

  let originalWorkMinutesWeekly = 0;
  let effectiveWorkMinutesWeekly = 0;
  let mealMinutesOnAffectedDaysWeekly = 0;
  let jointClockMinutesWeekly = 0;
  const affectedDays: number[] = [];

  // Group resulting same-day spans by "start|end" across weekdays for clean ScheduleDoc lines
  const grouped = new Map<string, { start: number; end: number; days: number[] }>();

  for (let day = 1; day <= 7; day += 1) {
    const w = mergeSpans(workByDay.get(day) ?? []);
    const m = mergeSpans(mealByDay.get(day) ?? []);
    const wMins = w.reduce((sum, s) => sum + (s.end - s.start), 0);
    originalWorkMinutesWeekly += wMins;
    if (w.length === 0) continue;

    const ov = intersectMinutes(w, m);
    if (ov > 0) {
      affectedDays.push(day);
      mealMinutesOnAffectedDaysWeekly += ov;
    }

    const remaining = ov > 0 ? subtractSpans(w, m) : w;
    const remMins = remaining.reduce((sum, s) => sum + (s.end - s.start), 0);
    effectiveWorkMinutesWeekly += remMins;
    jointClockMinutesWeekly += mergeSpans([...remaining, ...(ov > 0 ? m : [])]).reduce(
      (sum, s) => sum + (s.end - s.start),
      0,
    );

    for (const seg of remaining) {
      const key = `${seg.start}|${seg.end}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.days.push(day);
      } else {
        grouped.set(key, { start: seg.start, end: seg.end, days: [day] });
      }
    }
  }

  const ordered = [...grouped.values()].sort((a, b) => a.start - b.start || a.days[0] - b.days[0]);
  const splitRanges: ClockRange[] = ordered.map((item, idx) => ({
    id: `w-split-${idx + 1}`,
    days: [...item.days].sort((a, b) => a - b),
    start: toClockStr(item.start),
    end: item.end === 1440 ? '00:00' : toClockStr(item.end),
    spansNextDay: item.end === 1440,
    label:
      ordered.length === 2
        ? idx === 0
          ? 'Mañana'
          : 'Tarde'
        : undefined,
  }));

  const canSplit =
    splitRanges.length > 0 &&
    splitRanges.every((r) => {
      const s = parseClock(r.start);
      const e = parseClock(r.end);
      return s !== null && e !== null && (r.spansNextDay || e > s);
    });
  return {
    splitRanges,
    originalWorkMinutesWeekly,
    effectiveWorkMinutesWeekly,
    mealMinutesOnAffectedDaysWeekly,
    jointClockMinutesWeekly,
    affectedDays,
    canSplit,
  };
}
