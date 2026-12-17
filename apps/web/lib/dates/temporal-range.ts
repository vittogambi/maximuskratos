import type { Commitment, CommitmentTime } from '@/lib/week-plan-api';

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

export type ClockRange = {
  startMin: number;
  endMin: number;
  overnight: boolean;
  durationMin: number;
};

export function clockToMinutes(clock: string): number | null {
  if (!CLOCK.test(clock)) return null;
  const [hour, minute] = clock.split(':').map(Number);
  return hour * 60 + minute;
}

/**
 * Same-day when the end is later. Overnight only when spansNextDay is true.
 * An earlier end without that flag is not a range. Equal clocks are not a full day.
 */
export function resolveClockRange(start: string, end: string, spansNextDay?: boolean): ClockRange | null {
  const startMin = clockToMinutes(start);
  const endMin = clockToMinutes(end);
  if (startMin === null || endMin === null || startMin === endMin) return null;
  if (spansNextDay) {
    if (endMin > startMin) return null;
    return { startMin, endMin, overnight: true, durationMin: 1440 - startMin + endMin };
  }
  if (endMin < startMin) return null;
  return { startMin, endMin, overnight: false, durationMin: endMin - startMin };
}

export function formatSpan(minutes: number): string {
  if (minutes <= 0) return '';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return h === 1 ? '1 h' : `${h} h`;
  return `${h} h ${m} min`;
}

function isoWeekday(dayIso: string): number {
  const [y, m, d] = dayIso.split('-').map(Number);
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return w === 0 ? 7 : w;
}

export function continuesCopy(dayIso: string): string {
  return isoWeekday(dayIso) === 7 ? 'Sigue el lunes' : 'Sigue al día siguiente';
}

export function fromPreviousCopy(dayIso: string): string {
  return isoWeekday(dayIso) === 1 ? 'Desde el domingo' : 'Desde la noche anterior';
}

export type RangePiece = { day: number; start: number; end: number };

function timeOf(row: Commitment, day: number): CommitmentTime | null {
  const ex = row.exceptions?.find((item) => item.day === day);
  if (ex?.kind === 'SKIP') return null;
  const applies = ex?.kind === 'OVERRIDE' || row.days.includes(day);
  if (!applies) return null;
  if (ex?.kind === 'OVERRIDE' && ex.time) return ex.time;
  return row.time;
}

/** Civil-day pieces. An overnight block continues on the next weekday, not the next pattern day. */
export function commitmentPieces(row: Commitment): RangePiece[] {
  const pieces: RangePiece[] = [];
  for (let day = 1; day <= 7; day += 1) {
    const time = timeOf(row, day);
    if (!time || time.kind !== 'AT') continue;
    const range = resolveClockRange(time.start, time.end, time.spansNextDay);
    if (!range) continue;
    if (!range.overnight) {
      pieces.push({ day, start: range.startMin, end: range.endMin });
      continue;
    }
    pieces.push({ day, start: range.startMin, end: 1440 });
    const next = day === 7 ? 1 : day + 1;
    if (range.endMin > 0) pieces.push({ day: next, start: 0, end: range.endMin });
  }
  return pieces;
}

export type ScheduleConflict = {
  otherId: string;
  otherLabel: string;
  day: number;
  kind: 'exact' | 'contained' | 'partial';
};

function overlapKind(a0: number, a1: number, b0: number, b1: number): 'exact' | 'contained' | 'partial' {
  if (a0 === b0 && a1 === b1) return 'exact';
  if ((a0 <= b0 && a1 >= b1) || (b0 <= a0 && b1 >= a1)) return 'contained';
  return 'partial';
}

export function commitmentConflicts(row: Commitment, others: Commitment[]): ScheduleConflict[] {
  const mine = commitmentPieces(row);
  const found: ScheduleConflict[] = [];
  const seen = new Set<string>();
  for (const other of others) {
    if (other.id === row.id) continue;
    for (const piece of commitmentPieces(other)) {
      for (const own of mine) {
        if (own.day !== piece.day) continue;
        if (!(own.start < piece.end && piece.start < own.end)) continue;
        const kind = overlapKind(own.start, own.end, piece.start, piece.end);
        const key = `${other.id}:${piece.day}:${kind}`;
        if (seen.has(key)) continue;
        seen.add(key);
        found.push({ otherId: other.id, otherLabel: other.label, day: piece.day, kind });
      }
    }
  }
  return found;
}

export function partitionMinutes(ranges: { start: number; end: number; key: string }[]): {
  occupied: number;
  exclusive: Map<string, number>;
  overlap: number;
} {
  const events: { t: number; key: string; delta: number }[] = [];
  for (const range of ranges) {
    if (range.end <= range.start) continue;
    events.push({ t: range.start, key: range.key, delta: 1 });
    events.push({ t: range.end, key: range.key, delta: -1 });
  }
  events.sort((a, b) => a.t - b.t || a.delta - b.delta);
  const active = new Map<string, number>();
  const exclusive = new Map<string, number>();
  let overlap = 0;
  let occupied = 0;
  let cursor = events[0]?.t ?? 0;
  for (const event of events) {
    if (event.t > cursor && active.size > 0) {
      const span = event.t - cursor;
      occupied += span;
      const keys = [...active.keys()];
      if (keys.length === 1) exclusive.set(keys[0], (exclusive.get(keys[0]) ?? 0) + span);
      else overlap += span;
    }
    cursor = event.t;
    const next = (active.get(event.key) ?? 0) + event.delta;
    if (next <= 0) active.delete(event.key);
    else active.set(event.key, next);
  }
  return { occupied, exclusive, overlap };
}

function formatParts(instant: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(instant));
  const pick = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return Date.UTC(pick('year'), pick('month') - 1, pick('day'), pick('hour'), pick('minute'), pick('second'));
}

/** UTC millis of a civil clock in a timezone. Repeated or skipped hours follow the formatter. */
export function zonedCivilToUtc(day: string, minutes: number, timeZone: string): number {
  const [year, month, date] = day.split('-').map(Number);
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  const target = Date.UTC(year, month - 1, date, hour, minute, 0);
  let utc = target;
  for (let i = 0; i < 4; i += 1) {
    const shown = formatParts(utc, timeZone);
    const diff = target - shown;
    if (diff === 0) break;
    utc += diff;
  }
  return utc;
}

export function addIsoDate(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export function civilDayLengthMinutes(day: string, timeZone = 'America/Santiago'): number {
  const start = zonedCivilToUtc(day, 0, timeZone);
  const end = zonedCivilToUtc(addIsoDate(day, 1), 0, timeZone);
  return Math.round((end - start) / 60000);
}

export function elapsedMinutes(
  day: string,
  startMin: number,
  endMin: number,
  spansNextDay: boolean,
  timeZone = 'America/Santiago',
): number {
  const start = zonedCivilToUtc(day, startMin, timeZone);
  const endDay = spansNextDay || endMin < startMin ? addIsoDate(day, 1) : day;
  const end = zonedCivilToUtc(endDay, endMin, timeZone);
  return Math.round((end - start) / 60000);
}
