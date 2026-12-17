import { COMMITMENT_COPY, suggestionByKey, TRACKING_COPY, TYPE_LABEL } from '@/lib/life/catalog';
import type { Activity, ActivityType, CommitmentLevel, Moment, Schedule, Tracking } from '@/lib/life/model';
import { DAY_LABEL, WEEKDAYS } from '@/lib/life/model';
import { inspectSchedule } from '@/lib/life/schedule-contract';
import { formatMinutes, scheduleContribution } from '@/lib/life/time';

export function clockRangeCopy(start: string, end: string): string {
  return `${start} a ${end}`;
}

export function timesCopy(times: number, minutesEach: number | null): string {
  const count = times === 1 ? '1 vez por semana' : `${times} veces por semana`;
  if (minutesEach == null) return `${count} · sin duración indicada`;
  return `${count}, ${formatMinutes(minutesEach)} cada vez`;
}

export function momentCopy(moment: Moment | null): string | null {
  if (moment === 'morning') return 'por la mañana';
  if (moment === 'afternoon') return 'por la tarde';
  if (moment === 'evening') return 'por la noche';
  return null;
}

export function proposalHeadline(schedule: Schedule): string | null {
  if (schedule.kind === 'unquantified') {
    return schedule.days?.length ? `${dayListCopy(schedule.days)} · sin horario` : 'Sin horario ni duración por ahora';
  }
  if (schedule.kind === 'weekly_count' && schedule.times > 0 && (schedule.minutesEach == null || schedule.minutesEach > 0)) {
    return timesCopy(schedule.times, schedule.minutesEach);
  }
  if (schedule.kind === 'duration' && schedule.minutes == null) {
    return schedule.days.length > 0 ? `${dayListCopy(schedule.days)} · sin duración` : 'Sin duración indicada';
  }
  if (schedule.kind === 'duration' && schedule.minutes > 0) {
    if (schedule.days.length === 7) return `${formatMinutes(schedule.minutes)} cada día`;
    if (schedule.days.length > 0) return `${formatMinutes(schedule.minutes)} los días elegidos`;
    return `${formatMinutes(schedule.minutes)} cada día elegido`;
  }
  if (schedule.kind === 'weekly_hours' && schedule.minutes > 0) {
    return `${formatMinutes(schedule.minutes)} en toda la semana`;
  }
  if (schedule.kind === 'clock' && schedule.ranges[0]?.start && schedule.ranges[0]?.end) {
    const first = schedule.ranges[0];
    return clockRangeCopy(first.start, first.end);
  }
  return null;
}

export function proposalConstraint(schedule: Schedule): string | null {
  if (schedule.kind === 'weekly_count') {
    const days = schedule.daysAllowed.length ? dayListCopy(schedule.daysAllowed) : null;
    const moment = momentCopy(schedule.moment);
    if (days && moment) return `${days} ${moment}`;
    if (days) return days;
    if (moment) return `Sin día fijo, ${moment}`;
    return null;
  }
  if (schedule.kind === 'duration' && schedule.days.length > 0 && schedule.days.length < 7) {
    return dayListCopy(schedule.days);
  }
  return null;
}

export function catalogProposal(activity: Activity): { headline: string; constraint: string | null; schedule: Schedule } | null {
  if (!activity.catalogKey || activity.configured) return null;
  const suggestion = suggestionByKey(activity.catalogKey);
  if (!suggestion) return null;
  if (activity.schedule.kind !== 'unset' && JSON.stringify(activity.schedule) !== JSON.stringify(suggestion.schedule)) return null;
  const status = inspectSchedule(suggestion.schedule).status;
  if (status !== 'valid') return null;
  const headline = proposalHeadline(suggestion.schedule);
  if (!headline) return null;
  return {
    headline,
    constraint: proposalConstraint(suggestion.schedule),
    schedule: structuredClone(suggestion.schedule),
  };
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
  if (isPendingConfig(activity)) return 'pending';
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
  const overnight = first.spansNextDay ? `, hasta las ${first.end} del día siguiente` : '';
  return `${clockRangeCopy(first.start, first.end)}${overnight}${extra}`;
}

export function scheduleHeadline(activity: Activity): string {
  const schedule = activity.schedule;
  if (schedule.kind === 'unset') return 'Falta indicar cuándo o cuánto tiempo le dedicas';
  if (schedule.kind === 'metric') return metricCopy(schedule);
  if (schedule.kind === 'weekly_hours') return `${formatMinutes(schedule.minutes)} por semana, sin hora fija`;
  if (schedule.kind === 'weekly_count') return timesCopy(schedule.times, schedule.minutesEach);
  if (schedule.kind === 'duration') return `${formatMinutes(schedule.minutes)} cada día elegido`;
  if (schedule.kind === 'window') {
    return `Puedo hacerlo entre las ${schedule.windowStart} y las ${schedule.windowEnd}, ${schedule.durationMin} min`;
  }
  return clockSummary(activity) ?? 'Horario definido';
}

export function weeklyHoursHint(activity: Activity): string {
  if (isPendingConfig(activity)) return 'Configurar';
  const part = scheduleContribution(activity);
  const total = part.reserved + part.estimated;
  if (total <= 0) return 'Configurar';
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
  if (count <= 0) return 'Elegir mis actividades';
  return 'Definir horarios y duración';
}

export function inventoryProgressCopy(rest: boolean, others: number): string {
  const sleep = rest ? 'Descanso 1 de 1' : 'Descanso 0 de 1';
  const needed = Math.min(others, 2);
  return `${sleep}. Actividades ${needed} de 2`;
}

export function openingQuestion(activity: Activity): string {
  if (activity.role === 'rest') return '¿Tu horario de sueño suele ser parecido o cambia cada día?';
  if (activity.role === 'metric') return '¿Qué dato quieres registrar?';
  if (activity.type === 'work') return '¿Qué días trabajas y en qué horarios?';
  if (activity.type === 'sport') return '¿Cuántas veces por semana sueles hacerlo?';
  if (activity.type === 'social') return '¿Sueles juntarte en días específicos o depende de la semana?';
  if (activity.type === 'learning') return '¿Cuánto tiempo le dedicas durante la semana?';
  return '¿Cómo sueles organizar esta actividad?';
}

export function activityLineSummary(activity: Activity): string {
  const schedule = activity.schedule;
  if (activity.role === 'metric' && schedule.kind === 'metric') return metricCopy(schedule);
  if (schedule.kind === 'duration') {
    return `${formatMinutes(schedule.minutes)} al día`;
  }
  if (schedule.kind === 'weekly_hours') return `${formatMinutes(schedule.minutes)} por semana`;
  if (schedule.kind === 'weekly_count') {
    const sessions = schedule.times === 1 ? '1 sesión' : `${schedule.times} sesiones`;
    return `${sessions} de ${formatMinutes(schedule.minutesEach)}`;
  }
  if (schedule.kind === 'clock' && schedule.ranges[0]) {
    const first = schedule.ranges[0];
    return `${dayListCopy(first.days)}, ${clockRangeCopy(first.start, first.end)}`;
  }
  if (schedule.kind === 'window') {
    return `Entre ${schedule.windowStart} y ${schedule.windowEnd}, ${schedule.durationMin} min`;
  }
  return scheduleHeadline(activity);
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
    if (!activity.configured) return 'Confirma el objetivo';
    return null;
  }
  if (!scheduleIsComplete(activity)) return 'Indica cuándo o cuánto tiempo le dedicas';
  if (!activity.configured) return 'Confirma esta programación';
  return null;
}

export function hasClock(activity: Activity): boolean {
  const schedule = activity.schedule;
  if (schedule.kind === 'clock') return schedule.ranges.length > 0;
  if (schedule.kind === 'weekly_count') return schedule.anchors.some((anchor) => Boolean(anchor.start && anchor.end));
  if (schedule.kind === 'window') return schedule.anchor !== null && Boolean(schedule.anchor.start && schedule.anchor.end);
  return false;
}

export function scheduleIsComplete(activity: Activity): boolean {
  return inspectSchedule(activity.schedule).status === 'valid';
}

export function isPendingConfig(activity: Activity): boolean {
  if (activity.incorporation !== 'INCORPORATED' || activity.role === 'metric') return false;
  return !activity.configured || activity.schedule.kind === 'unset' || !scheduleIsComplete(activity);
}

export function isFlexibleKnown(activity: Activity): boolean {
  if (activity.incorporation !== 'INCORPORATED' || activity.role === 'metric') return false;
  if (isPendingConfig(activity)) return false;
  const schedule = activity.schedule;
  if (schedule.kind === 'weekly_hours' || schedule.kind === 'duration') return true;
  if (schedule.kind === 'window') return schedule.anchor === null;
  return false;
}

export function isUnplaced(activity: Activity): boolean {
  if (activity.incorporation !== 'INCORPORATED' || activity.role === 'metric') return false;
  if (isPendingConfig(activity)) return false;
  const schedule = activity.schedule;
  if (schedule.kind === 'weekly_hours' || schedule.kind === 'duration') return true;
  if (schedule.kind === 'weekly_count') return schedule.anchors.length < schedule.times;
  if (schedule.kind === 'window') return schedule.anchor === null;
  return false;
}

export function nextPendingActivity(activities: Activity[], afterId?: string | null): Activity | null {
  const pending = activities.filter(isPendingConfig);
  if (pending.length === 0) return null;
  if (!afterId) return pending[0] ?? null;
  const index = pending.findIndex((activity) => activity.id === afterId);
  if (index < 0) return pending[0] ?? null;
  return pending[index + 1] ?? null;
}

export function restDurationLabel(activity: Activity): string | null {
  const schedule = activity.schedule;
  if (schedule.kind === 'duration' && schedule.minutes > 0) {
    return `${formatMinutes(schedule.minutes)} por noche`;
  }
  if (schedule.kind === 'clock' && schedule.ranges[0]) {
    const range = schedule.ranges[0];
    return `${range.start} a ${range.end}`;
  }
  if (schedule.kind === 'weekly_hours' && schedule.minutes > 0) {
    return `${formatMinutes(schedule.minutes)} a la semana`;
  }
  return null;
}

export function looksLikeRestName(name: string): boolean {
  const normalized = name.trim().toLowerCase();
  return normalized === 'descanso' || normalized === 'dormir' || normalized === 'sueño' || normalized === 'sueno';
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
