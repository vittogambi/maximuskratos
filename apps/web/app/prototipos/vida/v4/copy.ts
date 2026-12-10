import { COMMITMENT_COPY, TRACKING_COPY, TYPE_LABEL } from './catalog';
import type { Activity, ActivityType, CommitmentLevel, Schedule, Tracking } from './model';
import { DAY_LABEL, WEEKDAYS } from './model';
import { formatMinutes, scheduleContribution } from './time';

export function clockRangeCopy(start: string, end: string): string {
  return `${start} a ${end}`;
}

export function timesCopy(times: number, minutesEach: number): string {
  const count = times === 1 ? '1 vez por semana' : `${times} veces por semana`;
  return `${count}, ${minutesEach} min`;
}

export function commitmentLabel(level: CommitmentLevel): string {
  return COMMITMENT_COPY.find((item) => item.id === level)?.title ?? level;
}

export function trackingLabel(value: Tracking): string {
  if (value === 'NONE') return 'Sin seguimiento';
  if (value === 'OPTIONAL') return 'Seguimiento opcional';
  return 'Seguimiento requerido';
}

export type ProgrammingKind = 'clock' | 'mixed' | 'flex' | 'pending' | 'metric' | 'wish';

export function programmingKind(activity: Activity): ProgrammingKind {
  if (activity.incorporation === 'ASPIRATIONAL') return 'wish';
  if (activity.role === 'metric' || activity.schedule.kind === 'metric') return 'metric';
  if (!activity.configured || activity.schedule.kind === 'unset') return 'pending';
  const part = scheduleContribution(activity);
  if (part.reserved + part.estimated <= 0) return 'pending';
  if (part.reserved > 0 && part.estimated > 0) return 'mixed';
  if (part.reserved > 0) return 'clock';
  return 'flex';
}

export function scheduledDays(activity: Activity): number[] {
  const schedule = activity.schedule;
  if (schedule.kind === 'clock') return [...new Set(schedule.ranges.flatMap((range) => range.days))].sort();
  if (schedule.kind === 'duration' || schedule.kind === 'window') return [...schedule.days].sort();
  if (schedule.kind === 'weekly_count') return [...schedule.daysAllowed].sort();
  return [];
}

export function dayListCopy(days: number[]): string {
  if (days.length === 7) return 'Todos los días';
  if (days.length === 5 && days.every((day) => day <= 5)) return 'Lunes a viernes';
  return days.map((day) => DAY_LABEL[day]).join(', ');
}

export function metricCopy(schedule: Extract<Schedule, { kind: 'metric' }>): string {
  const target = schedule.targetValue;
  if (schedule.unit === 'ml' && target != null) {
    const liters = target / 1000;
    const shown = liters.toLocaleString('es', { maximumFractionDigits: 1 });
    return `Objetivo diario, ${shown} litros`;
  }
  if (schedule.unit === 'pasos' && target != null) {
    return `Objetivo diario, ${target.toLocaleString('es')} pasos`;
  }
  if (target == null) return 'Indicador, sin objetivo todavía';
  const op = schedule.targetOp === 'at_most' ? 'como máximo' : 'al menos';
  return `Objetivo, ${op} ${target} ${schedule.unit}`;
}

export function clockSummary(activity: Activity): string | null {
  const schedule = activity.schedule;
  if (schedule.kind !== 'clock' || schedule.ranges.length === 0) return null;
  const first = schedule.ranges[0];
  const extra = schedule.ranges.length > 1 ? `, y ${schedule.ranges.length - 1} horario más` : '';
  const overnight = first.spansNextDay ? ', sigue al día siguiente' : '';
  return `${clockRangeCopy(first.start, first.end)}${overnight}${extra}`;
}

export function scheduleHeadline(activity: Activity): string {
  const schedule = activity.schedule;
  if (schedule.kind === 'unset') return 'Todavía sin configurar';
  if (schedule.kind === 'metric') return metricCopy(schedule);
  if (schedule.kind === 'weekly_hours') return `${formatMinutes(schedule.minutes)} por semana, sin hora fija`;
  if (schedule.kind === 'weekly_count') return timesCopy(schedule.times, schedule.minutesEach);
  if (schedule.kind === 'duration') return `${formatMinutes(schedule.minutes)} cada día elegido`;
  if (schedule.kind === 'window') return `${schedule.durationMin} min entre ${schedule.windowStart} y ${schedule.windowEnd}`;
  return clockSummary(activity) ?? 'Horario definido';
}

export function weeklyHoursHint(activity: Activity): string {
  const part = scheduleContribution(activity);
  const total = part.reserved + part.estimated;
  if (total <= 0) return 'Sin tiempo asignado';
  if (part.reserved > 0 && part.estimated > 0) {
    return `${formatMinutes(part.reserved)} con horario, ${formatMinutes(part.estimated)} estimadas`;
  }
  if (part.estimated > 0) return `${formatMinutes(part.estimated)} est.`;
  return formatMinutes(part.reserved);
}

export function typeLabel(type: ActivityType): string {
  return TYPE_LABEL[type];
}

export function groupPendingCopy(count: number): string {
  if (count <= 0) return 'Revisaste todos los grupos';
  if (count === 1) return 'Queda 1 grupo por revisar';
  return `Quedan ${count} grupos por revisar`;
}

export function continuationCopy(kind: 'from' | 'to'): string {
  return kind === 'from' ? 'continúa' : 'sigue';
}

export function trackingCopy(value: Tracking): string {
  return TRACKING_COPY.find((item) => item.id === value)?.title ?? trackingLabel(value);
}

export function weekdayMarks(days: number[]): { day: number; on: boolean }[] {
  return WEEKDAYS.map((day) => ({ day, on: days.includes(day) }));
}

export function selectionCopy(habitual: number, wishes: number): string {
  const left = habitual === 1 ? '1 habitual' : `${habitual} habituales`;
  if (wishes === 0) return left;
  const right = wishes === 1 ? '1 deseo' : `${wishes} deseos`;
  return `${left}, ${right}`;
}

export function organizeCopy(count: number): string {
  if (count <= 0) return 'Organizar horarios';
  if (count === 1) return 'Organizar 1 actividad';
  return `Organizar mis ${count} actividades`;
}

export function chipStateLabel(state: 'off' | 'habitual' | 'wish'): string {
  if (state === 'habitual') return 'actividad habitual';
  if (state === 'wish') return 'deseo';
  return 'no seleccionada';
}

export function incompleteCopy(activity: Activity): string | null {
  if (activity.incorporation !== 'INCORPORATED') return null;
  if (activity.role === 'metric' || activity.schedule.kind === 'metric') {
    if (activity.schedule.kind !== 'metric' || activity.schedule.targetValue == null) return 'Falta el objetivo';
    if (!activity.configured) return 'Revisa el objetivo y el seguimiento';
    return null;
  }
  if (activity.schedule.kind === 'unset') return 'Falta configurar';
  if (!activity.configured) return 'Revisa la programación sugerida';
  return null;
}

export function hasClock(activity: Activity): boolean {
  const schedule = activity.schedule;
  if (schedule.kind === 'clock') return schedule.ranges.length > 0;
  if (schedule.kind === 'weekly_count') return schedule.anchors.some((anchor) => Boolean(anchor.start && anchor.end));
  if (schedule.kind === 'window') return schedule.anchor !== null && Boolean(schedule.anchor.start && schedule.anchor.end);
  return false;
}

export function isUnplaced(activity: Activity): boolean {
  if (activity.incorporation !== 'INCORPORATED' || activity.role === 'metric') return false;
  const schedule = activity.schedule;
  if (schedule.kind === 'unset') return true;
  if (schedule.kind === 'weekly_hours' || schedule.kind === 'duration') return true;
  if (schedule.kind === 'weekly_count') return schedule.anchors.length < schedule.times;
  if (schedule.kind === 'window') return schedule.anchor === null;
  return false;
}

export function dimsCopy(activity: Activity): string {
  return `${commitmentLabel(activity.commitment)}, ${trackingLabel(activity.tracking)}`;
}

export function prevDay(day: number): number {
  return day === 1 ? 7 : day - 1;
}

export function nextDay(day: number): number {
  return day === 7 ? 1 : day + 1;
}
