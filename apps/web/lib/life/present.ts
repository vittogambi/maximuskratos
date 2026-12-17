import { scheduleDocToV4 } from '@/lib/life/life-schedule-map';
import { reviewGroupForType } from '@/lib/life/catalog';
import type { Activity, ActivityType, Incorporation } from '@/lib/life/model';
import { clockPieces, parseClock } from '@/lib/life/time';
import type { ScheduleDoc, ScheduleLine, TemplateActivity } from '@/lib/life/life-types';

export const DAY_LABEL: Record<number, string> = {
  1: 'Lunes',
  2: 'Martes',
  3: 'Miércoles',
  4: 'Jueves',
  5: 'Viernes',
  6: 'Sábado',
  7: 'Domingo',
};

export function wishSchedule(): ScheduleDoc {
  return {
    version: 1,
    lines: [{ key: 'wish', kind: 'COUNT', count: 1, minutesEach: 60, dayConstraint: 'ANY', days: [], moment: null }],
  };
}

export function sleepSchedule(): ScheduleDoc {
  return {
    version: 1,
    lines: [{ key: 'sleep', kind: 'CLOCK', days: [1, 2, 3, 4, 5, 6, 7], start: '23:00', end: '07:00', spansNextDay: true }],
  };
}

export function workSchedule(): ScheduleDoc {
  return {
    version: 1,
    lines: [{ key: 'work', kind: 'CLOCK', days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', spansNextDay: false }],
  };
}

export function gymCountSchedule(): ScheduleDoc {
  return {
    version: 1,
    lines: [
      {
        key: 'gym',
        kind: 'COUNT',
        count: 3,
        minutesEach: 60,
        dayConstraint: 'ONLY',
        days: [1, 2, 3, 4, 5],
        moment: null,
      },
    ],
  };
}

export function defaultSchedule(type: string, catalogKey: string | null, incorporation: Incorporation): ScheduleDoc {
  if (incorporation === 'ASPIRATIONAL') return wishSchedule();
  if (type === 'sleep' || catalogKey === 'sleep') return sleepSchedule();
  if (type === 'work' || catalogKey === 'work') return workSchedule();
  if (catalogKey === 'gym') return gymCountSchedule();
  return {
    version: 1,
    lines: [
      {
        key: 'l1',
        kind: 'COUNT',
        count: 1,
        minutesEach: 60,
        dayConstraint: 'ANY',
        days: [],
        moment: null,
      },
    ],
  };
}

export function nextLineKey(lines: { key: string }[]): string {
  const used = new Set(lines.map((line) => line.key));
  let index = 1;
  while (used.has(`l${index}`)) index += 1;
  return `l${index}`;
}

export function spansNextDay(start: string, end: string): boolean {
  const from = parseClock(start);
  const to = parseClock(end);
  if (from === null || to === null) return false;
  return to <= from;
}

export function isCanonicalRest(row: {
  catalogKey: string | null;
  policy?: { typeKey?: string | null } | null;
}): boolean {
  if (row.catalogKey === 'sleep') return true;
  if (row.catalogKey === 'recover') return false;
  return row.policy?.typeKey === 'sleep';
}

export function toInventoryActivity(row: TemplateActivity): Activity {
  const policy = row.policy;
  const type = (policy?.typeKey ?? 'other') as ActivityType;
  const rest = isCanonicalRest(row);
  return {
    id: row.id,
    catalogKey: row.catalogKey,
    name: policy?.title ?? 'Actividad',
    type,
    reviewGroup: rest ? 'rest_care' : reviewGroupForType(type),
    placement: rest ? 'pillar' : 'flex',
    role: rest ? 'rest' : 'life',
    commitment: (policy?.commitment ?? 'DESIRED') as Activity['commitment'],
    tracking: (policy?.tracking ?? 'NONE') as Activity['tracking'],
    incorporation: policy?.incorporation ?? 'INCORPORATED',
    schedule: scheduleDocToV4(policy?.schedule),
    exclusive: policy?.exclusive ?? true,
    compatibleWith: [...(policy?.schedule?.compatibleActivityIds ?? [])],
    territory: (policy?.territory as Activity['territory']) ?? null,
    configured: true,
  };
}

export function lineHeadline(line: ScheduleLine): string {
  if (line.kind === 'CLOCK') {
    const days = line.days.map((day) => DAY_LABEL[day]).join(', ');
    return `${days}: ${line.start} a ${line.end}`;
  }
  if (line.kind === 'DAY') {
    const days = line.days.map((day) => DAY_LABEL[day]).join(', ');
    return `${days}, ${line.minutes} min`;
  }
  if (line.kind === 'COUNT') {
    const count = line.count === 1 ? '1 sesión' : `${line.count} sesiones`;
    const days =
      line.dayConstraint === 'ANY' ? 'cualquier día' : line.days.map((day) => DAY_LABEL[day]).join(', ');
    return `${count} de ${line.minutesEach} min, ${days}`;
  }
  if (line.kind === 'WEEKLY_HOURS') {
    const hours = line.minutes / 60;
    return `${hours} h a la semana, sin día fijo`;
  }
  if (line.kind === 'UNQUANTIFIED') {
    if (line.days?.length) return `${line.days.map((day) => DAY_LABEL[day]).join(', ')}, sin duración indicada`;
    return 'Sin horario ni duración indicada';
  }
  const days = line.days.map((day) => DAY_LABEL[day]).join(', ');
  return `${days}, ventana ${line.windowStart} a ${line.windowEnd}, ${line.minutes} min`;
}

export type HabitualBlock = {
  activityId: string;
  name: string;
  type: ActivityType;
  lineKey: string;
  day: number;
  start: number;
  end: number;
};

export function habitualClockBlocks(activities: TemplateActivity[]): HabitualBlock[] {
  const blocks: HabitualBlock[] = [];
  for (const activity of activities) {
    const policy = activity.policy;
    if (!policy || policy.incorporation !== 'INCORPORATED' || activity.archivedAt) continue;
    for (const line of policy.schedule.lines) {
      if (line.kind !== 'CLOCK') continue;
      const start = parseClock(line.start);
      const end = parseClock(line.end);
      if (start === null || end === null) continue;
      for (const day of line.days) {
        for (const span of clockPieces(day, start, end, line.spansNextDay, activity.id)) {
          blocks.push({
            activityId: activity.id,
            name: policy.title,
            type: policy.typeKey as ActivityType,
            lineKey: line.key,
            day: span.day,
            start: span.start,
            end: span.end,
          });
        }
      }
    }
  }
  return blocks.sort((a, b) => a.start - b.start);
}

export function programmingKind(activity: TemplateActivity): 'clock' | 'mixed' | 'flex' | 'wish' {
  const policy = activity.policy;
  if (!policy || policy.incorporation === 'ASPIRATIONAL') return 'wish';
  const kinds = new Set(policy.schedule.lines.map((line) => line.kind));
  const timed = kinds.has('CLOCK');
  const flex = kinds.has('DAY') || kinds.has('COUNT') || kinds.has('WEEKLY_HOURS') || kinds.has('WINDOW');
  if (timed && flex) return 'mixed';
  if (timed) return 'clock';
  return 'flex';
}

export function weekdayFromIso(iso: string): number {
  const [year, month, day] = iso.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return weekday === 0 ? 7 : weekday;
}

export function isoFromWeekday(weekStart: string, weekday: number): string {
  const [year, month, day] = weekStart.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + (weekday - 1))).toISOString().slice(0, 10);
}

export function commandKey(op: string): string {
  return `${op}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
