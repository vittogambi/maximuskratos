import { toInventoryActivity } from '@/lib/life/present';
import { formatMinutes, WEEK_MINUTES } from '@/lib/life/time';
import type { ActivityType } from '@/lib/life/model';
import type { PolicyView, ScheduleLine, TemplateActivity, TemplateResponse } from '@/lib/life/life-types';

export type HabitualActivityRow = {
  id: string;
  name: string;
  detail: string;
  typeKey: ActivityType;
  catalogKey: string | null;
};

export type HabitualWeekSlice = {
  weekMinutes: number;
  fixedMinutes: number;
  flexibleMinutes: number;
  unknownMinutes: number;
};

export type HabitualReality = {
  count: number;
  names: string[];
  activities: HabitualActivityRow[];
  reservedMinutes: number;
  estimatedMinutes: number;
  unknownDurationCount: number;
  wishCount: number;
  week: HabitualWeekSlice;
};

function unknownDuration(activity: TemplateActivity): boolean {
  const lines = activity.policy?.schedule.lines ?? [];
  if (lines.length === 0) return true;
  return lines.every((line) => line.kind === 'UNQUANTIFIED');
}

function compactDays(days: number[]): string {
  const sorted = [...days].sort((a, b) => a - b);
  if (sorted.length === 7) return 'Todos los días';
  if (sorted.join(',') === '1,2,3,4,5') return 'Lunes a viernes';
  if (sorted.join(',') === '6,7') return 'Fin de semana';
  const labels = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  return sorted.map((day) => labels[day] ?? String(day)).join(', ');
}

function lineDetail(line: ScheduleLine): string {
  if (line.kind === 'CLOCK') return `${compactDays(line.days)}, ${line.start} a ${line.end}`;
  if (line.kind === 'DAY') return `${compactDays(line.days)}, ${formatMinutes(line.minutes)}`;
  if (line.kind === 'COUNT') {
    const sessions = line.count === 1 ? '1 sesión' : `${line.count} sesiones`;
    return `${sessions} de ${formatMinutes(line.minutesEach)}`;
  }
  if (line.kind === 'WEEKLY_HOURS') return `${formatMinutes(line.minutes)} a la semana`;
  if (line.kind === 'WINDOW') return `${compactDays(line.days)}, ${formatMinutes(line.minutes)}`;
  return 'Sin duración indicada';
}

function activityDetail(policy: PolicyView | null): string {
  const lines = policy?.schedule.lines ?? [];
  if (lines.length === 0) return 'Sin duración indicada';
  return lines.map(lineDetail).join('. ');
}

function weekSliceFromTemplate(template: TemplateResponse): HabitualWeekSlice {
  const weekMinutes = template.templateMinutes ?? WEEK_MINUTES;
  const figures = template.figures;
  const fixedMinutes = figures?.reservedMinutes ?? 0;
  const flexibleMinutes = figures?.estimatedMinutes ?? 0;
  const totalDescribed = figures?.totalMinutes ?? fixedMinutes + flexibleMinutes;
  const unknownMinutes = Math.max(
    0,
    figures?.remainderMinutes ?? weekMinutes - totalDescribed,
  );
  return { weekMinutes, fixedMinutes, flexibleMinutes, unknownMinutes };
}

export function habitualRealityFromTemplate(template: TemplateResponse): HabitualReality {
  const live = (template.activities ?? []).filter((activity) => activity.archivedAt == null);
  const incorporatedRows = live.filter((activity) => {
    const mapped = toInventoryActivity(activity);
    return mapped.incorporation === 'INCORPORATED' && mapped.type !== 'metric';
  });
  const incorporated = incorporatedRows.map(toInventoryActivity);

  return {
    count: incorporated.length,
    names: incorporated.map((activity) => activity.name),
    activities: incorporatedRows.map((row, index) => ({
      id: row.id,
      name: incorporated[index]?.name ?? row.policy?.title ?? 'Actividad',
      detail: activityDetail(row.policy),
      typeKey: (row.policy?.typeKey ?? 'other') as ActivityType,
      catalogKey: row.catalogKey,
    })),
    reservedMinutes: template.figures?.reservedMinutes ?? 0,
    estimatedMinutes: template.figures?.estimatedMinutes ?? 0,
    unknownDurationCount: incorporatedRows.filter(unknownDuration).length,
    wishCount: template.wishCount ?? 0,
    week: weekSliceFromTemplate(template),
  };
}
