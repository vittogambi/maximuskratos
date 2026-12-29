import { lineHeadline } from '@/lib/life/present';
import type { PolicyView, ScheduleDoc, ScheduleLine, TemplateActivity } from '@/lib/life/life-types';
import { formatMinutes } from '@/lib/life/time';

export type SemanaActivityAction = 'ver' | 'organizar' | 'editar';

export function semanaActivityHref(activityId: string, action: SemanaActivityAction = 'ver'): string {
  const params = new URLSearchParams();
  params.set('vista', 'habitual');
  params.set('actividad', activityId);
  params.set('accion', action);
  return `/semana?${params.toString()}`;
}

export function parseSemanaActivityAction(raw: string | null): SemanaActivityAction | null {
  if (raw === 'ver' || raw === 'organizar' || raw === 'editar') return raw;
  return null;
}

export function habitualPlanningSummary(policy: PolicyView | null | undefined): string {
  if (!policy) return 'Sin planificación temporal todavía.';
  if (policy.incorporation === 'ASPIRATIONAL') {
    return 'Deseo guardado. No ocupa tiempo en tu semana hasta que lo incorpores.';
  }
  const lines = policy.schedule?.lines ?? [];
  if (lines.length === 0) return 'Sin horario fijo todavía. Puedes registrarla cuando quieras.';
  if (lines.every((line) => line.kind === 'UNQUANTIFIED')) {
    return 'Sin horario fijo. Forma parte de tu rutina y puedes registrarla libremente.';
  }
  const parts = lines.map((line) => lineHeadline(line));
  const total = lines.reduce((sum, line) => sum + lineWeeklyMinutes(line), 0);
  if (total > 0 && !lines.some((line) => line.kind === 'CLOCK')) {
    return `${parts.join(' · ')} (${formatMinutes(total)} a la semana, estimado).`;
  }
  return parts.join(' · ');
}

function lineWeeklyMinutes(line: ScheduleLine): number {
  if (line.kind === 'CLOCK') {
    const [sh, sm] = line.start.split(':').map(Number);
    const [eh, em] = line.end.split(':').map(Number);
    const startMin = sh * 60 + sm;
    const endMin = eh * 60 + em;
    const once = line.spansNextDay ? 1440 - startMin + endMin : Math.max(0, endMin - startMin);
    return once * line.days.length;
  }
  if (line.kind === 'DAY') return line.minutes * line.days.length;
  if (line.kind === 'COUNT') return line.count * line.minutesEach;
  if (line.kind === 'WEEKLY_HOURS') return line.minutes;
  if (line.kind === 'UNQUANTIFIED') return 0;
  return line.minutes * line.days.length;
}

export function pickTemplateActivity(
  body: unknown,
  hints: { catalogKey?: string | null; title?: string; activityId?: string },
): TemplateActivity | null {
  if (!body || typeof body !== 'object') return null;
  const activities = (body as { activities?: TemplateActivity[] }).activities;
  if (!Array.isArray(activities)) return null;
  if (hints.activityId) {
    return activities.find((row) => row.id === hints.activityId) ?? null;
  }
  if (hints.catalogKey) {
    const byCatalog = activities.find((row) => row.catalogKey === hints.catalogKey);
    if (byCatalog) return byCatalog;
  }
  if (hints.title) {
    const matches = activities.filter((row) => row.policy?.title === hints.title);
    if (matches.length === 1) return matches[0]!;
  }
  return null;
}

export type OrganizeModality = 'open' | 'flex' | 'clock';

export function inferOrganizeModality(schedule: ScheduleDoc): OrganizeModality {
  const lines = schedule.lines ?? [];
  if (lines.length === 0 || lines.every((line) => line.kind === 'UNQUANTIFIED')) return 'open';
  if (lines.some((line) => line.kind === 'CLOCK')) return 'clock';
  return 'flex';
}

export function scheduleForOrganizeModality(modality: OrganizeModality, lineKey = 'l1'): ScheduleDoc {
  if (modality === 'open') {
    return { version: 1, lines: [{ key: lineKey, kind: 'UNQUANTIFIED', days: [] }] };
  }
  if (modality === 'flex') {
    return {
      version: 1,
      lines: [
        {
          key: lineKey,
          kind: 'COUNT',
          count: 3,
          minutesEach: 45,
          dayConstraint: 'ANY',
          days: [],
          moment: null,
        },
      ],
    };
  }
  return {
    version: 1,
    lines: [
      {
        key: lineKey,
        kind: 'CLOCK',
        days: [1, 3, 5],
        start: '19:00',
        end: '20:00',
        spansNextDay: false,
      },
    ],
  };
}