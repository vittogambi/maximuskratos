import { getLife } from './life-client';
import { addIsoDays } from './life-week';

function mondayOfWeek(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const delta = dow === 0 ? -6 : 1 - dow;
  return addIsoDays(iso, delta);
}

export type DayActivitySummaryDto = {
  date: string;
  planningKind: 'REALIZED' | 'FORECAST' | 'NONE';
  plannedCount: number;
  plannedCategories: string[];
  completedCount: number;
  partialCount: number;
  skippedCount: number;
  notApplicableCount: number;
  unrecordedCount: number;
  spontaneousCount: number;
  reflectionCount: number;
  canRecord: boolean;
};

export type CalendarSummaryResponse = {
  today: string;
  from: string;
  to: string;
  days: DayActivitySummaryDto[];
};

export async function fetchCalendarSummary(
  token: string,
  params: { from: string; to: string; planId?: string | null },
): Promise<CalendarSummaryResponse | null> {
  const sp = new URLSearchParams();
  sp.set('from', params.from);
  sp.set('to', params.to);
  if (params.planId) sp.set('planId', params.planId);
  const res = await getLife(token, `/life/calendar-summary?${sp.toString()}`);
  if (res.unknown || res.status >= 400 || !res.body || !Array.isArray(res.body.days)) {
    return null;
  }
  return res.body as unknown as CalendarSummaryResponse;
}

/** Returns Monday..Sunday inclusive bounds for the civil week containing `iso`. */
export function weekBoundsFor(iso: string): { from: string; to: string; weekStart: string } {
  const ws = mondayOfWeek(iso);
  return { weekStart: ws, from: ws, to: addIsoDays(ws, 6) };
}

/**
 * Returns Monday-aligned calendar grid bounds (35 or 42 days, max 42) for the month of `iso`,
 * safely handling month edges and year boundaries.
 */
export function monthGridBoundsFor(iso: string): {
  year: number;
  month: number; // 1-12
  firstOfMonth: string;
  from: string;
  to: string;
  days: Array<{ iso: string; inMonth: boolean; dayNum: number }>;
} {
  const [y, m] = iso.split('-').map(Number);
  const firstOfMonth = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-01`;
  const lastDayOfMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lastOfMonth = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(lastDayOfMonth).padStart(2, '0')}`;
  const gridStart = mondayOfWeek(firstOfMonth);
  const lastWeekStart = mondayOfWeek(lastOfMonth);
  const gridEnd = addIsoDays(lastWeekStart, 6);

  const days: Array<{ iso: string; inMonth: boolean; dayNum: number }> = [];
  let cursor = gridStart;
  for (let i = 0; i < 42; i += 1) {
    const inMonth = cursor.slice(0, 7) === firstOfMonth.slice(0, 7);
    days.push({ iso: cursor, inMonth, dayNum: Number(cursor.slice(8, 10)) });
    if (cursor === gridEnd) break;
    cursor = addIsoDays(cursor, 1);
  }
  return { year: y, month: m, firstOfMonth, from: gridStart, to: gridEnd, days };
}

export function shiftMonthIso(iso: string, deltaMonths: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  const ty = target.getUTCFullYear();
  const tm = target.getUTCMonth() + 1;
  const maxDay = new Date(Date.UTC(ty, tm, 0)).getUTCDate();
  const clampedDay = Math.min(d, maxDay);
  return `${String(ty).padStart(4, '0')}-${String(tm).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

const MONTH_UPPER = [
  'ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO',
  'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE',
];

export function formatMonthYearUpper(iso: string): string {
  const [y, m] = iso.split('-').map(Number);
  return `${MONTH_UPPER[(m || 1) - 1] ?? ''} ${y}`;
}
