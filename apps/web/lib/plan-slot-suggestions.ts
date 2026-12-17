import { DAY_LABEL, type Activity } from '@/app/prototipos/vida/v4/model';
import { projectAgenda } from '@/app/prototipos/vida/v4/agenda';
import { isoFromWeekday } from '@/lib/life-week';

export type SuggestedSlot = {
  id: string;
  day: number;
  dayIso: string;
  dayLabel: string;
  start: string;
  end: string;
  reason: string;
};

function minToClock(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/**
 * Deterministic, local-only slot suggestion helper for plan actions (no external AI, no writes).
 * Inspects known clocked blocks (routine + projected occurrences) and suggests up to `maxSlots`
 * candidate gaps within reasonable waking hours [windowStart, windowEnd], never on past days
 * and never assuming a gap guarantees true availability.
 */
export function suggestPlanSlots(input: {
  activities: Activity[];
  weekStart: string;
  todayIso: string;
  durationMinutes: number;
  allowedDays?: number[];
  windowStartMin?: number;
  windowEndMin?: number;
  maxSlots?: number;
}): SuggestedSlot[] {
  const duration = Math.max(5, Math.min(240, Math.round(input.durationMinutes || 15)));
  const windowStart = input.windowStartMin ?? 7 * 60; // 07:00
  const windowEnd = input.windowEndMin ?? 21 * 60 + 30; // 21:30
  const maxSlots = input.maxSlots ?? 4;
  const allowedDays = input.allowedDays?.length ? input.allowedDays : [1, 2, 3, 4, 5, 6, 7];

  const projection = projectAgenda(input.activities);
  const out: SuggestedSlot[] = [];

  for (const day of allowedDays) {
    if (out.length >= maxSlots) break;
    const dayIso = isoFromWeekday(input.weekStart, day);
    if (dayIso < input.todayIso) continue;

    const slice = projection.days[day - 1];
    const busy = (slice?.clock ?? [])
      .map((row) => ({ start: Math.max(0, row.order), end: Math.min(1440, row.order + row.minutes) }))
      .filter((s) => s.end > s.start)
      .sort((a, b) => a.start - b.start);

    // Merge overlapping busy intervals
    const merged: { start: number; end: number }[] = [];
    for (const seg of busy) {
      const prev = merged[merged.length - 1];
      if (prev && seg.start <= prev.end) {
        prev.end = Math.max(prev.end, seg.end);
      } else {
        merged.push({ ...seg });
      }
    }

    // Find gaps inside [windowStart, windowEnd]
    let cursor = windowStart;
    for (const seg of merged) {
      if (seg.end <= cursor) continue;
      if (seg.start >= windowEnd) break;
      const gapEnd = Math.min(seg.start, windowEnd);
      // Leave 15 min breathing room after previous block when possible
      const candidateStart = cursor > windowStart ? Math.ceil((cursor + 15) / 15) * 15 : cursor;
      if (gapEnd - candidateStart >= duration) {
        out.push({
          id: `slot-${day}-${candidateStart}`,
          day,
          dayIso,
          dayLabel: DAY_LABEL[day],
          start: minToClock(candidateStart),
          end: minToClock(candidateStart + duration),
          reason: 'Posible horario sin bloque fijo conocido',
        });
        break; // At most one suggestion per day so suggestions span the week
      }
      cursor = Math.max(cursor, seg.end);
    }

    if (out.length < maxSlots && !out.some((s) => s.day === day)) {
      const candidateStart = cursor > windowStart ? Math.ceil((cursor + 15) / 15) * 15 : cursor;
      if (windowEnd - candidateStart >= duration) {
        out.push({
          id: `slot-${day}-${candidateStart}`,
          day,
          dayIso,
          dayLabel: DAY_LABEL[day],
          start: minToClock(candidateStart),
          end: minToClock(candidateStart + duration),
          reason: 'Posible horario sin bloque fijo conocido',
        });
      }
    }
  }

  return out;
}
