import { presentActivityName, restRangeTitle } from '@/lib/life/experience-model';
import { clockLabel, conflictRange } from '@/lib/life/blocks';
import type { Activity, ClockRange } from '@/lib/life/model';
import { formatMinutes, parseClock, type ConflictPair } from '@/lib/life/time';

const DAY = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

export type ConflictExplanation = {
  a: string;
  b: string;
  nameA: string;
  nameB: string;
  when: string;
  clock: string;
  occurrences: number;
  minutesEach: number;
  sentence: string;
};

export function explainConflicts(activities: Activity[], conflicts: ConflictPair[]): ConflictExplanation[] {
  const byId = new Map(activities.map((activity) => [activity.id, activity]));
  const groups = new Map<string, { a: string; b: string; start: number; end: number; days: number[] }>();
  for (const pair of conflicts) {
    const range = conflictRange(activities, pair);
    if (!range) continue;
    const key = `${pair.a}:${pair.b}:${range.start}:${range.end}`;
    const current = groups.get(key) ?? { a: pair.a, b: pair.b, start: range.start, end: range.end, days: [] };
    if (!current.days.includes(pair.day)) current.days.push(pair.day);
    groups.set(key, current);
  }
  return [...groups.values()].map((group) => {
    const nameA = sideLabel(byId.get(group.a), group.start, group.end);
    const nameB = sideLabel(byId.get(group.b), group.start, group.end);
    const sortedDays = [...group.days].sort((left, right) => left - right);
    const when = dayPhrase(sortedDays);
    const clock = `${clockLabel(group.start)} a ${clockLabel(group.end)}`;
    const occurrences = sortedDays.length;
    const minutesEach = Math.max(0, group.end - group.start);
    const countDetail =
      occurrences === 1
        ? `1 coincidencia de ${formatMinutes(minutesEach)}`
        : `${occurrences} coincidencias de ${formatMinutes(minutesEach)}`;
    return {
      a: group.a,
      b: group.b,
      nameA,
      nameB,
      when,
      clock,
      occurrences,
      minutesEach,
      sentence: `${when}, ${nameA} y ${nameB} coinciden de ${clock} (${countDetail}).`,
    };
  });
}

function sideLabel(activity: Activity | undefined, windowStart: number, windowEnd: number): string {
  if (!activity) return 'Una actividad';
  const cleanName = presentActivityName(activity);
  if (activity.schedule.kind !== 'clock' || activity.schedule.ranges.length < 2) return cleanName;
  const match = activity.schedule.ranges.find((range) => rangeHits(range, windowStart, windowEnd));
  if (!match) return cleanName;
  const index = activity.schedule.ranges.indexOf(match);
  return `${restRangeTitle(match, index, activity.schedule.ranges.length)} (${match.start} a ${match.end})`;
}

function rangeHits(range: ClockRange, windowStart: number, windowEnd: number): boolean {
  const start = parseClock(range.start);
  const end = parseClock(range.end);
  if (start === null || end === null) return false;
  const overnight = range.spansNextDay || end <= start;
  if (!overnight) return windowStart < end && windowEnd > start;
  return windowStart < 1440 && windowEnd > start || windowStart < end && windowEnd > 0;
}

function dayPhrase(days: number[]): string {
  if (days.length === 7) return 'Todos los días';
  if (sameRun(days, [1, 2, 3, 4, 5])) return 'De lunes a viernes';
  if (sameRun(days, [6, 7])) return 'El sábado y el domingo';
  const names = days.map((day) => DAY[day] ?? '');
  if (names.length === 1) return `El ${names[0]}`;
  return `El ${names.slice(0, -1).join(', el ')} y el ${names.at(-1)}`;
}

function sameRun(days: number[], expected: number[]): boolean {
  return days.length === expected.length && days.every((day, index) => day === expected[index]);
}
