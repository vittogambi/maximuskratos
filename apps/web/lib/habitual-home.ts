import type { TemplateResponse } from '@/app/prototipos/vida/life-types';

export type PendingSession = {
  title: string;
  count: number;
  minutesEach: number;
};

export type WeeklyBudget = {
  title: string;
  minutes: number;
};

export type HabitualHomeSummary = {
  activities: number;
  reservedMinutes: number;
  estimatedMinutes: number;
  describedMinutes: number;
  undescribedMinutes: number;
  pendingSessions: PendingSession[];
  weeklyBudgets: WeeklyBudget[];
};

export function habitualHomeSummary(template: TemplateResponse): HabitualHomeSummary {
  const pendingSessions: PendingSession[] = [];
  const weeklyBudgets: WeeklyBudget[] = [];
  for (const activity of template.activities) {
    const policy = activity.policy;
    if (!policy || policy.incorporation !== 'INCORPORATED' || activity.archivedAt) continue;
    for (const line of policy.schedule.lines) {
      if (line.kind === 'COUNT' && line.count > 0) {
        pendingSessions.push({ title: policy.title, count: line.count, minutesEach: line.minutesEach });
      }
      if (line.kind === 'WEEKLY_HOURS' && line.minutes > 0) {
        weeklyBudgets.push({ title: policy.title, minutes: line.minutes });
      }
    }
  }
  const reserved = template.figures.reservedMinutes;
  const estimated = template.figures.estimatedMinutes;
  const described = template.figures.totalMinutes;
  const cap = template.templateMinutes || 7 * 24 * 60;
  return {
    activities: template.incorporatedCount,
    reservedMinutes: reserved,
    estimatedMinutes: estimated,
    describedMinutes: described,
    undescribedMinutes: template.figures.remainderMinutes ?? Math.max(0, cap - described),
    pendingSessions,
    weeklyBudgets,
  };
}

export function pendingSessionPhrase(rows: PendingSession[]): string | null {
  if (rows.length === 0) return null;
  const parts = rows.map((row, index) => {
    if (index === 0) {
      return row.count === 1 ? `1 sesión de ${row.title}` : `${row.count} sesiones de ${row.title}`;
    }
    return row.count === 1 ? `1 de ${row.title}` : `${row.count} de ${row.title}`;
  });
  const joined = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}`;
  return rows.length === 1 && rows[0]?.count === 1 ? `Queda ${joined} sin día.` : `Quedan ${joined} sin día.`;
}
