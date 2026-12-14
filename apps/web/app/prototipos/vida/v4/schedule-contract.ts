/**
 * Client authority for V4 schedule editing. Parity: apps/api/src/journey/life/v4-contract.ts
 * parseSchedule remains the authority after conversion.
 */

import type { Activity, ClockRange, Schedule } from './model';

function parseClock(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export const COUNT_MIN = 1;
export const COUNT_MAX = 21;
export const SESSION_MINUTES_MIN = 1;
export const SESSION_MINUTES_MAX = 1440;
export const WEEKLY_MINUTES_MAX = 10080;
export const MAX_MATERIALIZED_LINES = 32;

export type FieldIssue = {
  path: string;
  field: string;
  code: 'COUNT_RANGE' | 'COUNT_ANCHORS' | 'DURATION_RANGE' | 'HOURS_RANGE' | 'CLOCK' | 'DAYS' | 'NAME' | 'DECIMAL';
  message: string;
  value?: unknown;
};

export type ScheduleStatus = 'unset' | 'incomplete' | 'invalid' | 'valid';

export type IntegerParse =
  | { kind: 'empty' }
  | { kind: 'invalid'; reason: 'not_integer' | 'negative' }
  | { kind: 'number'; value: number };

export function parseIntegerInput(raw: string): IntegerParse {
  const trimmed = raw.trim();
  if (trimmed === '') return { kind: 'empty' };
  if (!/^-?\d+$/.test(trimmed)) return { kind: 'invalid', reason: 'not_integer' };
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value)) return { kind: 'invalid', reason: 'not_integer' };
  if (value < 0) return { kind: 'invalid', reason: 'negative' };
  return { kind: 'number', value };
}

export function parseHoursInput(raw: string): { kind: 'empty' } | { kind: 'invalid' } | { kind: 'minutes'; minutes: number } {
  const trimmed = raw.trim().replace(',', '.');
  if (trimmed === '') return { kind: 'empty' };
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return { kind: 'invalid' };
  const hours = Number(trimmed);
  if (!Number.isFinite(hours) || hours < 0) return { kind: 'invalid' };
  const minutes = hours * 60;
  if (!Number.isInteger(minutes)) return { kind: 'invalid' };
  return { kind: 'minutes', minutes };
}

export function countRangeCopy(_name: string, _written: string | number): string {
  return `Elige entre ${COUNT_MIN} y ${COUNT_MAX} sesiones por semana.`;
}

export function inspectCountTimes(raw: string): { status: ScheduleStatus; value: number | null; issue: FieldIssue | null } {
  const parsed = parseIntegerInput(raw);
  if (parsed.kind === 'empty') {
    return { status: 'incomplete', value: null, issue: null };
  }
  if (parsed.kind === 'invalid') {
    return {
      status: 'invalid',
      value: null,
      issue: {
        path: 'schedule.times',
        field: 'times',
        code: parsed.reason === 'not_integer' ? 'DECIMAL' : 'COUNT_RANGE',
        message: parsed.reason === 'not_integer' ? 'La frecuencia es un número entero.' : 'La frecuencia no puede ser negativa.',
        value: raw,
      },
    };
  }
  if (parsed.value === 0) {
    return { status: 'incomplete', value: 0, issue: null };
  }
  if (parsed.value < COUNT_MIN || parsed.value > COUNT_MAX) {
    return {
      status: 'invalid',
      value: parsed.value,
      issue: {
        path: 'schedule.times',
        field: 'times',
        code: 'COUNT_RANGE',
        message: 'La frecuencia va de 1 a 21.',
        value: parsed.value,
      },
    };
  }
  return { status: 'valid', value: parsed.value, issue: null };
}

function uniqueDays(days: number[]): FieldIssue | null {
  if (days.some((day) => !Number.isInteger(day) || day < 1 || day > 7)) {
    return { path: 'schedule.days', field: 'days', code: 'DAYS', message: 'Los días van del 1 al 7.', value: days };
  }
  if (new Set(days).size !== days.length) {
    return { path: 'schedule.days', field: 'days', code: 'DAYS', message: 'Un día está repetido.', value: days };
  }
  return null;
}

function inspectClockRange(range: ClockRange, path: string): { status: ScheduleStatus; issues: FieldIssue[] } {
  const issues: FieldIssue[] = [];
  const dayIssue = uniqueDays(range.days);
  if (dayIssue) issues.push({ ...dayIssue, path: `${path}.days` });
  const start = range.start.trim();
  const end = range.end.trim();
  if (range.days.length === 0 && !start && !end) return { status: 'incomplete', issues };
  if (range.days.length === 0) {
    issues.push({ path: `${path}.days`, field: 'days', code: 'DAYS', message: 'Indica los días.', value: range.days });
    return { status: issues.length ? 'invalid' : 'incomplete', issues };
  }
  if (!start || !end) return { status: 'incomplete', issues };
  const startMin = parseClock(start);
  const endMin = parseClock(end);
  if (startMin === null || endMin === null) {
    issues.push({
      path: `${path}.start`,
      field: 'start',
      code: 'CLOCK',
      message: 'Usa una hora en formato 24 h, por ejemplo 07:30.',
      value: { start, end },
    });
    return { status: 'invalid', issues };
  }
  if (startMin === endMin) {
    issues.push({
      path: `${path}.start`,
      field: 'start',
      code: 'CLOCK',
      message: 'El inicio y el término no pueden ser iguales.',
      value: { start, end },
    });
    return { status: 'invalid', issues };
  }
  const overnight = endMin < startMin;
  if (range.spansNextDay !== overnight) {
    issues.push({
      path: `${path}.spansNextDay`,
      field: 'spansNextDay',
      code: 'CLOCK',
      message: 'El cruce de medianoche no coincide con las horas.',
      value: range.spansNextDay,
    });
    return { status: 'invalid', issues };
  }
  return { status: issues.length ? 'invalid' : 'valid', issues };
}

export function inspectSchedule(schedule: Schedule): { status: ScheduleStatus; issues: FieldIssue[] } {
  if (schedule.kind === 'unset') return { status: 'unset', issues: [] };
  if (schedule.kind === 'metric') {
    if (schedule.targetValue == null) return { status: 'incomplete', issues: [] };
    return { status: 'valid', issues: [] };
  }
  if (schedule.kind === 'clock') {
    if (schedule.ranges.length === 0) return { status: 'incomplete', issues: [] };
    let worst: ScheduleStatus = 'valid';
    const issues: FieldIssue[] = [];
    schedule.ranges.forEach((range, index) => {
      const part = inspectClockRange(range, `schedule.ranges[${index}]`);
      issues.push(...part.issues);
      if (part.status === 'invalid') worst = 'invalid';
      else if (part.status !== 'valid' && worst === 'valid') worst = part.status;
    });
    return { status: worst, issues };
  }
  if (schedule.kind === 'duration') {
    if (schedule.minutes === 0 || schedule.days.length === 0) return { status: 'incomplete', issues: [] };
    const issues: FieldIssue[] = [];
    const dayIssue = uniqueDays(schedule.days);
    if (dayIssue) issues.push(dayIssue);
    if (!Number.isInteger(schedule.minutes) || schedule.minutes < SESSION_MINUTES_MIN || schedule.minutes > SESSION_MINUTES_MAX) {
      issues.push({
        path: 'schedule.minutes',
        field: 'minutes',
        code: 'DURATION_RANGE',
        message: 'La duración va de 1 a 1440 minutos.',
        value: schedule.minutes,
      });
    }
    return { status: issues.length ? 'invalid' : 'valid', issues };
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
            message: 'El tiempo semanal va de 1 minuto a 168 horas.',
            value: schedule.minutes,
          },
        ],
      };
    }
    return { status: 'valid', issues: [] };
  }
  if (schedule.kind === 'weekly_count') {
    const issues: FieldIssue[] = [];
    if (!Number.isInteger(schedule.times) || schedule.times < 0) {
      issues.push({
        path: 'schedule.times',
        field: 'times',
        code: 'DECIMAL',
        message: 'La frecuencia es un número entero.',
        value: schedule.times,
      });
    } else if (schedule.times === 0 && schedule.anchors.length === 0) {
      return { status: 'incomplete', issues: [] };
    } else if (schedule.times < COUNT_MIN || schedule.times > COUNT_MAX) {
      issues.push({
        path: 'schedule.times',
        field: 'times',
        code: 'COUNT_RANGE',
        message: 'La frecuencia va de 1 a 21.',
        value: schedule.times,
      });
    }
    if (schedule.anchors.length > schedule.times) {
      issues.push({
        path: 'schedule.times',
        field: 'times',
        code: 'COUNT_ANCHORS',
        message: 'No puedes asignar más sesiones que las que marcaste.',
        value: { times: schedule.times, anchors: schedule.anchors.length },
      });
    }
    if (schedule.times > 0 && schedule.minutesEach === 0 && schedule.anchors.length === 0) {
      return { status: issues.length ? 'invalid' : 'incomplete', issues };
    }
    if (
      schedule.times > 0 &&
      schedule.minutesEach !== null &&
      (!Number.isInteger(schedule.minutesEach) ||
        schedule.minutesEach < SESSION_MINUTES_MIN ||
        schedule.minutesEach > SESSION_MINUTES_MAX)
    ) {
      issues.push({
        path: 'schedule.minutesEach',
        field: 'minutesEach',
        code: 'DURATION_RANGE',
        message: 'La duración va de 1 a 1440 minutos.',
        value: schedule.minutesEach,
      });
    }
    const dayIssue = uniqueDays(schedule.daysAllowed);
    if (dayIssue) issues.push(dayIssue);
    return {
      status: issues.length ? 'invalid' : schedule.times > 0 && (schedule.minutesEach === null || schedule.minutesEach > 0) ? 'valid' : 'incomplete',
      issues,
    };
  }
  if (schedule.kind === 'unquantified') {
    return { status: 'valid', issues: [] };
  }
  if (schedule.kind === 'window') {
    const issues: FieldIssue[] = [];
    const dayIssue = uniqueDays(schedule.days);
    if (dayIssue) issues.push(dayIssue);
    if (schedule.days.length === 0 || schedule.durationMin === 0) return { status: 'incomplete', issues };
    const from = parseClock(schedule.windowStart);
    const to = parseClock(schedule.windowEnd);
    if (from === null || to === null || to <= from) {
      issues.push({
        path: 'schedule.windowStart',
        field: 'windowStart',
        code: 'CLOCK',
        message: 'La ventana termina después de empezar, el mismo día.',
        value: { start: schedule.windowStart, end: schedule.windowEnd },
      });
    }
    if (
      !Number.isInteger(schedule.durationMin) ||
      schedule.durationMin < SESSION_MINUTES_MIN ||
      schedule.durationMin > SESSION_MINUTES_MAX
    ) {
      issues.push({
        path: 'schedule.durationMin',
        field: 'durationMin',
        code: 'DURATION_RANGE',
        message: 'La duración va de 1 a 1440 minutos.',
        value: schedule.durationMin,
      });
    }
    return { status: issues.length ? 'invalid' : 'valid', issues };
  }
  return { status: 'invalid', issues: [{ path: 'schedule.kind', field: 'kind', code: 'CLOCK', message: 'Ese tipo de programación no existe.' }] };
}

export function scheduleIsValid(schedule: Schedule): boolean {
  return inspectSchedule(schedule).status === 'valid';
}

export function customNameIsValid(name: string): boolean {
  return name.trim().length > 0;
}

export function remainingCountSessions(times: number, anchors: number): number {
  return Math.max(0, times - anchors);
}

export function activityFieldError(activity: Activity, issue: FieldIssue): string {
  if (issue.field === 'times' && issue.code === 'COUNT_RANGE' && issue.value != null) {
    return countRangeCopy(activity.name, String(issue.value));
  }
  return issue.message;
}

export function fingerprintActivities(activities: Activity[], overloadAccepted: boolean): string {
  return JSON.stringify({
    overloadAccepted,
    activities: activities.map((row) => ({
      id: row.id,
      catalogKey: row.catalogKey,
      name: row.name,
      configured: row.configured,
      incorporation: row.incorporation,
      schedule: row.schedule,
      compatibleWith: [...row.compatibleWith].sort(),
      existingActivityId: row.existingActivityId ?? null,
    })),
  });
}
