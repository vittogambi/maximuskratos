import { DAY_LABEL, type Activity } from '@/lib/life/model';
import { projectAgenda } from '@/lib/life/agenda';
import { isoFromWeekday } from '@/lib/life/life-week';

export type SuggestedSlot = {
  id: string;
  day: number;
  dayIso: string;
  dayLabel: string;
  start: string;
  end: string;
  reason: string;
};

export type SlotPeriod = 'morning' | 'afternoon' | 'evening';

export type AvailableSlot = {
  start: string;
  end: string;
  startMin: number;
  period: SlotPeriod;
};

export type BusyInterval = {
  start: number;
  end: number;
  label: string;
};

export type DaySlotAvailability = {
  day: number;
  dayIso: string;
  dayLabel: string;
  shortLabel: string;
  dayNumber: number;
  isPast: boolean;
  busyBlocks: BusyInterval[];
  slots: AvailableSlot[];
};

export type ExistingSlotBlock = {
  day: number;
  start: string;
  durationMinutes?: number;
  label?: string;
  exclude?: boolean;
};

export function clockToMin(clock: string): number | null {
  const [hh, mm] = clock.split(':').map((n) => Number(n));
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

export function minToClock(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

function periodForMinute(min: number): SlotPeriod {
  if (min < 12 * 60) return 'morning';
  if (min < 18 * 60) return 'afternoon';
  return 'evening';
}

function dayNumberFromIso(iso: string): number {
  const parts = iso.split('-');
  return Number(parts[2] ?? 0);
}

/**
 * Computes day-by-day open start slots and busy blocks for a given week,
 * respecting routine blocks, overnight spans, existing plan placements, and past days.
 * Local and deterministic: never writes or invents availability outside known MK data.
 */
export function computeDaySlotAvailability(input: {
  activities: Activity[];
  weekStart: string;
  todayIso: string;
  nowMinutes?: number | null;
  durationMinutes: number;
  existingPlacements?: ExistingSlotBlock[];
  stepMinutes?: number;
  windowStartMin?: number;
  windowEndMin?: number;
}): DaySlotAvailability[] {
  const known = Number.isFinite(input.durationMinutes) ? Math.round(input.durationMinutes) : 0;
  if (known < 1) return [];
  const duration = Math.max(5, Math.min(240, known));
  const step = Math.max(15, Math.min(60, input.stepMinutes ?? 30));
  const windowStart = input.windowStartMin ?? 7 * 60;
  const windowEnd = input.windowEndMin ?? 21 * 60 + 30;
  const projection = projectAgenda(input.activities);

  const days: DaySlotAvailability[] = [];

  for (let day = 1; day <= 7; day++) {
    const dayIso = isoFromWeekday(input.weekStart, day);
    const isPast = dayIso < input.todayIso;
    const isToday = dayIso === input.todayIso;
    const minTodayStart =
      isToday && typeof input.nowMinutes === 'number' && Number.isFinite(input.nowMinutes)
        ? Math.ceil((input.nowMinutes + 5) / step) * step
        : windowStart;
    const slice = projection.days[day - 1];

    const busyBlocks: BusyInterval[] = (slice?.clock ?? [])
      .map((row) => ({
        start: Math.max(0, row.order),
        end: Math.min(1440, row.order + row.minutes),
        label: row.name,
      }))
      .filter((seg) => seg.end > seg.start);

    for (const placed of input.existingPlacements ?? []) {
      if (placed.exclude || placed.day !== day) continue;
      const startMin = clockToMin(placed.start);
      if (startMin === null) continue;
      const dur = Math.max(5, placed.durationMinutes ?? duration);
      busyBlocks.push({
        start: startMin,
        end: Math.min(1440, startMin + dur),
        label: placed.label || 'Sesión agendada',
      });
    }

    busyBlocks.sort((a, b) => a.start - b.start);

    const slots: AvailableSlot[] = [];
    if (!isPast) {
      const startCursor = Math.max(windowStart, minTodayStart);
      for (let cursor = startCursor; cursor + duration <= windowEnd; cursor += step) {
        const end = cursor + duration;
        const overlaps = busyBlocks.some((seg) => cursor < seg.end && end > seg.start);
        if (!overlaps) {
          slots.push({
            start: minToClock(cursor),
            end: minToClock(end),
            startMin: cursor,
            period: periodForMinute(cursor),
          });
        }
      }
    }

    const label = DAY_LABEL[day] ?? '';
    days.push({
      day,
      dayIso,
      dayLabel: label,
      shortLabel: label.slice(0, 3),
      dayNumber: dayNumberFromIso(dayIso),
      isPast,
      busyBlocks,
      slots,
    });
  }

  return days;
}

export function detectSlotConflict(
  busyBlocks: BusyInterval[],
  startClock: string,
  durationMinutes: number,
): BusyInterval | null {
  const start = clockToMin(startClock);
  if (start === null) return null;
  const end = Math.min(1440, start + Math.max(5, durationMinutes));
  return busyBlocks.find((seg) => start < seg.end && end > seg.start) ?? null;
}

export function formatSlotSummaryDate(dayIso: string): string {
  const [y, m, d] = dayIso.split('-').map(Number);
  if (!y || !m || !d) return dayIso;
  const date = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const raw = new Intl.DateTimeFormat('es-CL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(date);
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

/**
 * Deterministic, local-only slot suggestion helper for plan actions (no external AI, no writes).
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
  const known = Number.isFinite(input.durationMinutes) ? Math.round(input.durationMinutes) : 0;
  if (known < 1) return [];
  const duration = Math.max(5, Math.min(240, known));
  const windowStart = input.windowStartMin ?? 7 * 60;
  const windowEnd = input.windowEndMin ?? 21 * 60 + 30;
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

    const merged: { start: number; end: number }[] = [];
    for (const seg of busy) {
      const prev = merged[merged.length - 1];
      if (prev && seg.start <= prev.end) {
        prev.end = Math.max(prev.end, seg.end);
      } else {
        merged.push({ ...seg });
      }
    }

    let cursor = windowStart;
    for (const seg of merged) {
      if (seg.end <= cursor) continue;
      if (seg.start >= windowEnd) break;
      const gapEnd = Math.min(seg.start, windowEnd);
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
        break;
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
