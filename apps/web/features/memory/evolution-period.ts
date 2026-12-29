import { addIsoDays, mondayOf, santiagoToday, shortWeekRange } from '@/lib/life/life-week';

export type PeriodSpan = 1 | 4;

export type EvolutionPeriod = {
  span: PeriodSpan;
  startMonday: string;
  endMonday: string;
  weekStarts: string[];
  rangeLabel: string;
  spanLabel: string;
};

const MONTH_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'] as const;

function civilParts(iso: string): { year: number; month: number; day: number } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [year, month, day] = iso.split('-').map(Number);
  return { year, month, day };
}

export function lastCompleteMonday(today = santiagoToday()): string {
  return addIsoDays(mondayOf(today), -7);
}

export function currentMonday(today = santiagoToday()): string {
  return mondayOf(today);
}

export function weekStartsFor(endMonday: string, span: PeriodSpan): string[] {
  const count = span === 1 ? 1 : 4;
  return Array.from({ length: count }, (_, index) => addIsoDays(endMonday, -7 * (count - 1 - index)));
}

export function periodRangeLabel(startMonday: string, endMonday: string): string {
  const start = civilParts(startMonday);
  const end = civilParts(addIsoDays(endMonday, 6));
  if (!start || !end) return `${startMonday}–${addIsoDays(endMonday, 6)}`;
  const sameYear = start.year === end.year;
  const startLabel = `${start.day} ${MONTH_SHORT[start.month - 1]}`;
  const endLabel = `${end.day} ${MONTH_SHORT[end.month - 1]}`;
  return sameYear ? `${startLabel}–${endLabel} ${end.year}` : `${startLabel} ${start.year}–${endLabel} ${end.year}`;
}

export function buildPeriod(endMonday: string, span: PeriodSpan): EvolutionPeriod {
  const weekStarts = weekStartsFor(endMonday, span);
  const startMonday = weekStarts[0] ?? endMonday;
  return {
    span,
    startMonday,
    endMonday,
    weekStarts,
    rangeLabel: periodRangeLabel(startMonday, endMonday),
    spanLabel: span === 1 ? '1 semana' : '4 semanas',
  };
}

export function defaultPeriod(today = santiagoToday()): EvolutionPeriod {
  return buildPeriod(lastCompleteMonday(today), 4);
}

export function thisWeekPeriod(today = santiagoToday()): EvolutionPeriod {
  return buildPeriod(currentMonday(today), 1);
}

export function lastFourCompletePeriod(today = santiagoToday()): EvolutionPeriod {
  return buildPeriod(lastCompleteMonday(today), 4);
}

export function journeyStartMonday(startDay: string | null | undefined): string | null {
  if (!startDay || !/^\d{4}-\d{2}-\d{2}$/.test(startDay)) return null;
  return mondayOf(startDay);
}

export function periodFitsStart(period: EvolutionPeriod, startMonday: string | null): boolean {
  return !startMonday || period.startMonday >= startMonday;
}

export function clampPeriod(
  period: EvolutionPeriod,
  today = santiagoToday(),
  startMonday: string | null = null,
): EvolutionPeriod {
  const maxEnd = currentMonday(today);
  let span = period.span;
  let endMonday = period.endMonday > maxEnd ? maxEnd : period.endMonday;
  if (startMonday) {
    if (span === 4) {
      const minEnd = addIsoDays(startMonday, 21);
      if (minEnd > maxEnd) {
        span = 1;
        endMonday = endMonday < startMonday ? startMonday : endMonday;
        if (endMonday > maxEnd) endMonday = maxEnd;
      } else if (endMonday < minEnd) {
        endMonday = minEnd;
      }
    } else if (endMonday < startMonday) {
      endMonday = startMonday <= maxEnd ? startMonday : maxEnd;
    }
  }
  return buildPeriod(endMonday, span);
}

export function initialEvolutionPeriod(
  hasHistoricalData: boolean,
  today = santiagoToday(),
  startMonday: string | null = null,
): EvolutionPeriod {
  const raw = hasHistoricalData ? lastFourCompletePeriod(today) : thisWeekPeriod(today);
  return clampPeriod(raw, today, startMonday);
}

export function hasRepresentableEvolutionHistory(input: {
  closedWeekStarts: string[];
  reviewWeekStarts: string[];
  today?: string;
}): boolean {
  const window = new Set(lastFourCompletePeriod(input.today).weekStarts);
  return (
    input.closedWeekStarts.some((weekStart) => window.has(weekStart)) ||
    input.reviewWeekStarts.some((weekStart) => window.has(weekStart))
  );
}

function shiftDelta(span: PeriodSpan): number {
  return span * 7;
}

export function shiftPeriod(
  period: EvolutionPeriod,
  direction: -1 | 1,
  today = santiagoToday(),
  startMonday: string | null = null,
): EvolutionPeriod {
  const nextEnd = addIsoDays(period.endMonday, direction * shiftDelta(period.span));
  if (direction === 1 && nextEnd > currentMonday(today)) return period;
  const next = buildPeriod(nextEnd, period.span);
  if (direction === -1 && !periodFitsStart(next, startMonday)) return period;
  return next;
}

export function canShiftForward(period: EvolutionPeriod, today = santiagoToday()): boolean {
  const nextEnd = addIsoDays(period.endMonday, shiftDelta(period.span));
  return nextEnd <= currentMonday(today);
}

export function canShiftBack(
  period: EvolutionPeriod,
  today = santiagoToday(),
  startMonday: string | null = null,
): boolean {
  return !samePeriod(shiftPeriod(period, -1, today, startMonday), period);
}

export function samePeriod(a: EvolutionPeriod, b: EvolutionPeriod): boolean {
  return a.span === b.span && a.endMonday === b.endMonday;
}

export function weekShortLabel(weekStart: string): string {
  const parts = civilParts(weekStart);
  if (!parts) return weekStart;
  return `${parts.day} ${MONTH_SHORT[parts.month - 1]}`;
}

export function selectedWeekCaption(weekStart: string): string {
  return shortWeekRange(weekStart);
}
