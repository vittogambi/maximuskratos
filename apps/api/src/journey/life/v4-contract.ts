/**
 * Server-side V4 inspection before bridge conversion. Parity: apps/web/.../v4/schedule-contract.ts
 * parseSchedule remains the authority after conversion.
 */

import { LifeError } from './errors';
import type { V4Schedule } from './foundation-bridge';
import { parseClock } from './time';

export const COUNT_MIN = 1;
export const COUNT_MAX = 21;
export const SESSION_MINUTES_MIN = 1;
export const SESSION_MINUTES_MAX = 1440;
export const WEEKLY_MINUTES_MAX = 10080;

export type FieldIssue = {
  path: string;
  field: string;
  code: string;
  message: string;
  value?: unknown;
};

export type ScheduleStatus = 'unset' | 'incomplete' | 'invalid' | 'valid';

export function inspectV4Schedule(schedule: V4Schedule): { status: ScheduleStatus; issues: FieldIssue[] } {
  if (schedule.kind === 'unset') return { status: 'unset', issues: [] };
  if (schedule.kind === 'metric') {
    return { status: schedule.targetValue == null ? 'incomplete' : 'valid', issues: [] };
  }
  if (schedule.kind === 'weekly_count') {
    const issues: FieldIssue[] = [];
    if (typeof schedule.times !== 'number' || !Number.isInteger(schedule.times) || schedule.times < 0) {
      issues.push({
        path: 'schedule.times',
        field: 'times',
        code: 'DECIMAL',
        message: 'Indica cuántas veces por semana, usando un número entero.',
        value: schedule.times,
      });
    } else if (schedule.times === 0 && schedule.anchors.length === 0) {
      return { status: 'incomplete', issues: [] };
    } else if (schedule.times < COUNT_MIN || schedule.times > COUNT_MAX) {
      issues.push({
        path: 'schedule.times',
        field: 'times',
        code: 'COUNT_RANGE',
        message: 'Puedes elegir entre 1 y 21 veces por semana.',
        value: schedule.times,
      });
    }
    if (schedule.anchors.length > schedule.times) {
      issues.push({
        path: 'schedule.times',
        field: 'times',
        code: 'COUNT_ANCHORS',
        message: 'Has programado más sesiones que las veces por semana que elegiste. Ajusta la frecuencia o quita una sesión.',
        value: { times: schedule.times, anchors: schedule.anchors.length },
      });
    }
    if (schedule.times > 0 && schedule.minutesEach === 0 && schedule.anchors.length === 0) {
      return { status: issues.length ? 'invalid' : 'incomplete', issues };
    }
    if (
      schedule.times > 0 &&
      schedule.minutesEach !== null &&
      (typeof schedule.minutesEach !== 'number' ||
        !Number.isInteger(schedule.minutesEach) ||
        schedule.minutesEach < SESSION_MINUTES_MIN ||
        schedule.minutesEach > SESSION_MINUTES_MAX)
    ) {
      issues.push({
        path: 'schedule.minutesEach',
        field: 'minutesEach',
        code: 'DURATION_RANGE',
        message: 'Indica una duración de entre 1 minuto y 24 horas.',
        value: schedule.minutesEach,
      });
    }
    return {
      status: issues.length ? 'invalid' : schedule.times > 0 && (schedule.minutesEach === null || schedule.minutesEach > 0) ? 'valid' : 'incomplete',
      issues,
    };
  }
  if (schedule.kind === 'unquantified') {
    return { status: 'valid', issues: [] };
  }
  if (schedule.kind === 'duration') {
    if (schedule.days.length === 0) return { status: 'incomplete', issues: [] };
    if (schedule.minutes === null) return { status: 'valid', issues: [] };
    if (schedule.minutes === 0) return { status: 'incomplete', issues: [] };
    if (!Number.isInteger(schedule.minutes) || schedule.minutes < SESSION_MINUTES_MIN || schedule.minutes > SESSION_MINUTES_MAX) {
      return {
        status: 'invalid',
        issues: [
          {
            path: 'schedule.minutes',
            field: 'minutes',
            code: 'DURATION_RANGE',
            message: 'Indica una duración de entre 1 minuto y 24 horas.',
            value: schedule.minutes,
          },
        ],
      };
    }
    return { status: 'valid', issues: [] };
  }
  if (schedule.kind === 'weekly_hours') {
    if (schedule.minutes === 0) return { status: 'incomplete', issues: [] };
    if (!Number.isInteger(schedule.minutes) || schedule.minutes < SESSION_MINUTES_MIN || schedule.minutes > WEEKLY_MINUTES_MAX) {
      return {
        status: 'invalid',
        issues: [
          {
            path: 'schedule.minutes',
            field: 'minutes',
            code: 'HOURS_RANGE',
            message: 'Indica un tiempo semanal de entre 1 minuto y 168 horas.',
            value: schedule.minutes,
          },
        ],
      };
    }
    return { status: 'valid', issues: [] };
  }
  if (schedule.kind === 'clock') {
    if (schedule.ranges.length === 0) return { status: 'incomplete', issues: [] };
    for (const range of schedule.ranges) {
      if (range.days.length === 0 || !range.start || !range.end) return { status: 'incomplete', issues: [] };
      const start = parseClock(range.start);
      const end = parseClock(range.end);
      if (start === null || end === null || start === end) {
        return {
          status: 'invalid',
          issues: [
            {
              path: 'schedule.ranges',
              field: 'start',
              code: 'CLOCK',
              message: start === end ? 'Elige una hora de fin distinta de la hora de inicio.' : 'Revisa la hora de inicio y de fin. Usa el formato de 24 horas.',
              value: { start: range.start, end: range.end },
            },
          ],
        };
      }
    }
    return { status: 'valid', issues: [] };
  }
  if (schedule.kind === 'window') {
    if (schedule.days.length === 0 || schedule.durationMin === 0) return { status: 'incomplete', issues: [] };
    const from = parseClock(schedule.windowStart);
    const to = parseClock(schedule.windowEnd);
    if (from === null || to === null || to <= from) {
      return {
        status: 'invalid',
        issues: [
          {
            path: 'schedule.windowStart',
            field: 'windowStart',
            code: 'CLOCK',
            message: from === null || to === null
              ? 'Revisa la hora de inicio y de fin. Usa el formato de 24 horas.'
              : 'Elige una hora de fin posterior a la de inicio, dentro del mismo día.',
          },
        ],
      };
    }
    return { status: 'valid', issues: [] };
  }
  return { status: 'invalid', issues: [{ path: 'schedule.kind', field: 'kind', code: 'CLOCK', message: 'Elige una opción de horario disponible.' }] };
}

export function throwIfInvalidSchedule(activityId: string, schedule: V4Schedule): void {
  const inspected = inspectV4Schedule(schedule);
  if (inspected.status !== 'invalid') return;
  const issue = inspected.issues[0];
  throw new LifeError('SCHEDULE_SHAPE', issue?.message ?? 'No pudimos guardar este horario. Revisa los datos e inténtalo de nuevo.', {
    activityId,
    path: issue?.path,
    field: issue?.field,
    value: issue?.value,
  });
}
