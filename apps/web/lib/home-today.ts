import { briefActionTitle } from '@/lib/catalog-presentation';
import type { CalendarPayload } from '@/lib/journey-api';

export type HomeOccasion = {
  actionId: string;
  day: string;
  title: string;
  doneWhen: string;
  planId: string;
  planTitle: string;
  territory: string | null;
  flexible: boolean;
};

const TERMINAL = new Set(['DONE', 'SKIPPED', 'NOT_APPLICABLE']);

function civil(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function addDays(iso: string, days: number): string {
  const date = civil(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function isoWeekday(iso: string): number {
  const weekday = civil(iso).getUTCDay();
  return weekday === 0 ? 7 : weekday;
}

function mondayOf(iso: string): string {
  return addDays(iso, -((civil(iso).getUTCDay() + 6) % 7));
}

function statusOn(records: CalendarPayload['records'], actionId: string, day: string): string | null {
  return records.find((row) => row.actionId === actionId && row.day === day)?.status ?? null;
}

function closedThisWeek(
  records: CalendarPayload['records'],
  actionId: string,
  start: string,
  end: string,
  cap: number,
): boolean {
  const closed = records.filter(
    (row) => row.actionId === actionId && row.day >= start && row.day <= end && TERMINAL.has(row.status),
  ).length;
  return closed >= cap;
}

export function selectHomeOccasions(calendar: CalendarPayload): { today: HomeOccasion[]; upcoming: HomeOccasion[] } {
  const today = calendar.today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) return { today: [], upcoming: [] };
  const weekStart = mondayOf(today);
  const weekEnd = addDays(weekStart, 6);
  const todayList: HomeOccasion[] = [];
  const upcoming: (HomeOccasion & { order: number })[] = [];
  let order = 0;

  for (const plan of calendar.plans) {
    if (plan.status !== 'ACTIVE') continue;
    const stage = plan.stage ?? 'ACTIVE';
    if (stage !== 'ACTIVE' && stage !== 'MAINTENANCE') continue;
    for (const action of plan.actions) {
      if (action.active === false || action.pausedAt) continue;
      const base = {
        actionId: action.id,
        title: briefActionTitle(action.title),
        doneWhen: action.doneWhen,
        planId: plan.id,
        planTitle: plan.title,
        territory: plan.territory ?? null,
      };
      order += 1;
      if (action.weekday != null) {
        if (isoWeekday(today) === action.weekday && !TERMINAL.has(statusOn(calendar.records, action.id, today) ?? '')) {
          todayList.push({ ...base, day: today, flexible: false });
        }
        for (let step = 1; step <= 6; step += 1) {
          const day = addDays(today, step);
          if (day > weekEnd) break;
          if (isoWeekday(day) !== action.weekday) continue;
          if (TERMINAL.has(statusOn(calendar.records, action.id, day) ?? '')) continue;
          upcoming.push({ ...base, day, flexible: false, order });
        }
      } else if (!closedThisWeek(calendar.records, action.id, weekStart, weekEnd, action.occasionsPerWeek ?? 1)) {
        if (!TERMINAL.has(statusOn(calendar.records, action.id, today) ?? '')) {
          todayList.push({ ...base, day: today, flexible: true });
        }
      }
    }
  }

  upcoming.sort((a, b) => a.day.localeCompare(b.day) || a.order - b.order);
  return { today: todayList, upcoming: upcoming.slice(0, 3).map(({ order: _order, ...row }) => row) };
}

const HERO_KINDS = new Set(['paused', 'draft', 'choose', 'empty', 'review', 'return', 'closed']);

export function homeHeroUsesOccasion(kind: string | null | undefined, todayCount: number): boolean {
  if (todayCount <= 0) return false;
  if (!kind) return true;
  return !HERO_KINDS.has(kind);
}
