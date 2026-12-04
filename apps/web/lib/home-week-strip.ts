import { weekPeriodLabel } from '@/lib/dashboard-next';
import type { MatrixPlan } from '@/lib/journey-api';

export type HomeWeekStripItem = {
  key: string;
  count: number;
  label: string;
  tone?: 'success' | 'neutral' | 'muted';
};

export type HomeWeekStrip = {
  period: string | null;
  items: HomeWeekStripItem[];
};

function plural(one: string, many: string, count: number): string {
  return count === 1 ? one : many;
}

export function homeWeekStrip(plan: MatrixPlan | null | undefined, weekStart?: string | null): HomeWeekStrip | null {
  const week = plan?.week;
  if (!week) return null;

  const ahead = week.dueUnmarked + week.upcoming;
  const items: HomeWeekStripItem[] = [];

  if (week.done > 0) {
    items.push({
      key: 'done',
      count: week.done,
      label: plural('hecha', 'hechas', week.done),
      tone: 'success',
    });
  }
  if (week.notDone > 0) {
    items.push({
      key: 'notDone',
      count: week.notDone,
      label: plural('no hecha', 'no hechas', week.notDone),
      tone: 'neutral',
    });
  }
  if (week.noInformation > 0) {
    items.push({
      key: 'noInformation',
      count: week.noInformation,
      label: plural('sin registro', 'sin registro', week.noInformation),
      tone: 'neutral',
    });
  }
  if (ahead > 0) {
    items.push({
      key: 'ahead',
      count: ahead,
      label: plural('por delante', 'por delante', ahead),
      tone: 'muted',
    });
  }
  if (week.excepted > 0) {
    items.push({
      key: 'excepted',
      count: week.excepted,
      label: plural('no aplica', 'no aplican', week.excepted),
      tone: 'muted',
    });
  }

  if (!items.length) return null;

  const periodRaw = weekPeriodLabel(weekStart);
  const period = periodRaw ? `Semana del ${periodRaw}` : null;

  return { period, items };
}
