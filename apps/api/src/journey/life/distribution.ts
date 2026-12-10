import type { Distribution, OccurrenceRow } from './model';
import { isLive } from './reconcile';
import { policyOnDay, type PolicyRow } from './policy';
import { elapsedMinutes, occupationPieces, parseClock } from './time';

function occMinutes(occ: OccurrenceRow): number {
  if (occ.nominalMinutes != null) return occ.nominalMinutes;
  if (occ.plannedStart && occ.plannedEnd) {
    const start = parseClock(occ.plannedStart);
    const end = parseClock(occ.plannedEnd);
    if (start === null || end === null) return 0;
    if (occ.spansNextDay) return 1440 - start + end;
    return Math.max(0, end - start);
  }
  return 0;
}

export function distributeActivity(input: {
  weekStart: string;
  occurrences: OccurrenceRow[];
  policies: PolicyRow[];
  territories: (string | null)[];
}): Distribution {
  const live = input.occurrences.filter(isLive);
  let reserved = 0;
  let estimated = 0;
  let elapsed = 0;
  const occupation = new Map<string, number>();
  for (const occ of live) {
    const minutes = occMinutes(occ);
    if (occ.plannedStart && occ.plannedEnd && occ.plannedDay) {
      reserved += minutes;
      elapsed += elapsedMinutes(occ.plannedDay, parseClock(occ.plannedStart)!, parseClock(occ.plannedEnd)!, occ.spansNextDay);
      for (const piece of occupationPieces(
        occ.plannedDay,
        parseClock(occ.plannedStart)!,
        parseClock(occ.plannedEnd)!,
        occ.spansNextDay,
      )) {
        occupation.set(piece.day, (occupation.get(piece.day) ?? 0) + piece.minutes);
      }
    } else {
      estimated += minutes;
    }
  }
  const monday = policyOnDay(input.policies, input.weekStart);
  if (monday) {
    for (const line of monday.schedule.lines) {
      if (line.kind === 'WEEKLY_HOURS') estimated += line.minutes;
    }
  }
  const assigned = input.territories.filter((item) => item != null);
  const territoryCoverage = assigned.length === 0 ? 'none' : assigned.length === input.territories.length ? 'complete' : 'partial';
  return {
    reservedMinutes: reserved,
    estimatedMinutes: estimated,
    totalMinutes: reserved + estimated,
    elapsedMinutes: elapsed,
    occupation: [...occupation.entries()].map(([day, minutes]) => ({ day, minutes })).sort((a, b) => a.day.localeCompare(b.day)),
    territoryCoverage,
    unscopedReserved: 0,
  };
}

export function overlapUnion(spans: { start: number; end: number }[]): { occupied: number; conflict: number } {
  const events: { t: number; delta: number }[] = [];
  for (const span of spans) {
    if (span.end <= span.start) continue;
    events.push({ t: span.start, delta: 1 });
    events.push({ t: span.end, delta: -1 });
  }
  events.sort((a, b) => a.t - b.t || a.delta - b.delta);
  let active = 0;
  let occupied = 0;
  let conflict = 0;
  let cursor = events[0]?.t ?? 0;
  for (const event of events) {
    if (event.t > cursor) {
      if (active > 0) occupied += event.t - cursor;
      if (active > 1) conflict += event.t - cursor;
    }
    cursor = event.t;
    active += event.delta;
  }
  return { occupied, conflict };
}
