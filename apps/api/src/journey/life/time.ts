import { addIsoDays, isIsoDate } from '../civil-date';

export const ZONE = 'America/Santiago';
export const CLOCK_MINUTES = 1440;
export const TEMPLATE_WEEK_MINUTES = 7 * CLOCK_MINUTES;

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

export type WallClockKind = 'ok' | 'nonexistent' | 'ambiguous';

export type Disambiguation = 'compatible' | 'earlier' | 'later' | 'reject';

export type OccupationPiece = { day: string; minutes: number };

export function parseClock(value: string): number | null {
  if (!CLOCK.test(value)) return null;
  const [hour, minute] = value.split(':').map(Number);
  return hour * 60 + minute;
}

export function formatClock(minutes: number): string {
  const wrapped = ((minutes % CLOCK_MINUTES) + CLOCK_MINUTES) % CLOCK_MINUTES;
  const hour = Math.floor(wrapped / 60);
  const minute = wrapped % 60;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function isoWeekday(day: string): number {
  const [year, month, date] = day.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, date)).getUTCDay();
  return weekday === 0 ? 7 : weekday;
}

export function datesInWeek(weekStart: string): string[] {
  return [0, 1, 2, 3, 4, 5, 6].map((offset) => addIsoDays(weekStart, offset));
}

function localDate(utc: number, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(utc));
}

function localClockMinutes(utc: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(new Date(utc));
  const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find((part) => part.type === 'minute')?.value ?? '0');
  return hour * 60 + minute;
}

/** First instant whose civil date in the zone is `day`. */
export function startOfCivilDay(day: string, timeZone = ZONE): number {
  if (!isIsoDate(day)) throw new Error('Invalid civil day');
  const noonUtc = Date.parse(`${day}T12:00:00.000Z`);
  let lo = noonUtc - 36 * 3600_000;
  let hi = noonUtc + 36 * 3600_000;
  while (localDate(lo, timeZone) >= day) lo -= 12 * 3600_000;
  while (localDate(hi, timeZone) < day) hi += 12 * 3600_000;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (localDate(mid, timeZone) >= day) hi = mid;
    else lo = mid;
  }
  return hi;
}

export function civilDayLengthMinutes(day: string, timeZone = ZONE): number {
  const start = startOfCivilDay(day, timeZone);
  const end = startOfCivilDay(addIsoDays(day, 1), timeZone);
  return Math.round((end - start) / 60_000);
}

export function civilWeekMinutes(weekStart: string, timeZone = ZONE): number {
  return datesInWeek(weekStart).reduce((sum, day) => sum + civilDayLengthMinutes(day, timeZone), 0);
}

export function instantsForWallClock(day: string, minutes: number, timeZone = ZONE): number[] {
  const start = startOfCivilDay(day, timeZone);
  const end = startOfCivilDay(addIsoDays(day, 1), timeZone);
  const hits: number[] = [];
  for (let utc = start; utc < end; utc += 60_000) {
    if (localDate(utc, timeZone) !== day) continue;
    if (localClockMinutes(utc, timeZone) !== minutes) continue;
    hits.push(utc);
    utc += 30_000;
  }
  return hits;
}

export function classifyWallClock(day: string, minutes: number, timeZone = ZONE): WallClockKind {
  const hits = instantsForWallClock(day, minutes, timeZone);
  if (hits.length === 0) return 'nonexistent';
  if (hits.length > 1) return 'ambiguous';
  return 'ok';
}

export function zonedCivilToUtc(
  day: string,
  minutes: number,
  timeZone = ZONE,
  disambiguation: Disambiguation = 'compatible',
): number {
  const kind = classifyWallClock(day, minutes, timeZone);
  const hits = instantsForWallClock(day, minutes, timeZone);
  if (kind === 'ok') return hits[0];
  if (kind === 'nonexistent') {
    if (disambiguation === 'reject') {
      throw Object.assign(new Error('NONEXISTENT_TIME'), { code: 'NONEXISTENT_TIME' });
    }
    if (disambiguation === 'earlier') return startOfCivilDay(day, timeZone) - 1;
    return startOfCivilDay(day, timeZone);
  }
  if (disambiguation === 'reject') {
    throw Object.assign(new Error('AMBIGUOUS_TIME'), { code: 'AMBIGUOUS_TIME' });
  }
  if (disambiguation === 'later') return hits[hits.length - 1];
  return hits[0];
}

export function nominalClockMinutes(startMin: number, endMin: number, spansNextDay: boolean): number {
  if (spansNextDay) return CLOCK_MINUTES - startMin + endMin;
  if (endMin <= startMin) return 0;
  return endMin - startMin;
}

export function elapsedMinutes(
  day: string,
  startMin: number,
  endMin: number,
  spansNextDay: boolean,
  timeZone = ZONE,
): number {
  const endDay = spansNextDay || endMin < startMin ? addIsoDays(day, 1) : day;
  const start = zonedCivilToUtc(day, startMin, timeZone, 'compatible');
  const end = zonedCivilToUtc(endDay, endMin, timeZone, 'compatible');
  return Math.round((end - start) / 60_000);
}

export function occupationPieces(
  day: string,
  startMin: number,
  endMin: number,
  spansNextDay: boolean,
  timeZone = ZONE,
): OccupationPiece[] {
  const endDay = spansNextDay || endMin < startMin ? addIsoDays(day, 1) : day;
  const start = zonedCivilToUtc(day, startMin, timeZone, 'compatible');
  const end = zonedCivilToUtc(endDay, endMin, timeZone, 'compatible');
  if (end <= start) return [];
  if (endDay === day) {
    return [{ day, minutes: Math.round((end - start) / 60_000) }];
  }
  const split = startOfCivilDay(endDay, timeZone);
  const first = Math.max(0, Math.round((split - start) / 60_000));
  const second = Math.max(0, Math.round((end - split) / 60_000));
  const pieces: OccupationPiece[] = [];
  if (first > 0) pieces.push({ day, minutes: first });
  if (second > 0) pieces.push({ day: endDay, minutes: second });
  return pieces;
}
