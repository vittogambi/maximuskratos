import { DAY_SHORT } from '@/lib/life/model';
import { nextLineKey, spansNextDay } from '@/lib/life/present';
import { clockLength, formatMinutes, parseClock } from '@/lib/life/time';
import type { ScheduleDoc, ScheduleLine } from '@/lib/life/life-types';

export const RULE_KINDS: { kind: ScheduleLine['kind']; label: string }[] = [
  { kind: 'CLOCK', label: 'Hora fija' },
  { kind: 'DAY', label: 'Días sin hora' },
  { kind: 'COUNT', label: 'Frecuencia semanal' },
  { kind: 'WEEKLY_HOURS', label: 'Tiempo semanal' },
  { kind: 'WINDOW', label: 'Ventana flexible' },
  { kind: 'UNQUANTIFIED', label: 'Sin planificación' },
];

export function ruleKindLabel(kind: ScheduleLine['kind']): string {
  return RULE_KINDS.find((item) => item.kind === kind)?.label ?? 'Horario';
}

export function suggestedRule(kind: ScheduleLine['kind'], key: string): ScheduleLine {
  if (kind === 'CLOCK') return { key, kind: 'CLOCK', days: [1, 2, 3, 4, 5], start: '19:00', end: '20:00', spansNextDay: false };
  if (kind === 'DAY') return { key, kind: 'DAY', days: [1, 2, 3, 4, 5], minutes: 60 };
  if (kind === 'COUNT') {
    return { key, kind: 'COUNT', count: 3, minutesEach: 60, dayConstraint: 'ANY', days: [], moment: null };
  }
  if (kind === 'WEEKLY_HOURS') return { key, kind: 'WEEKLY_HOURS', minutes: 120 };
  if (kind === 'UNQUANTIFIED') return { key, kind: 'UNQUANTIFIED' };
  return { key, kind: 'WINDOW', days: [1, 2, 3, 4, 5], windowStart: '08:00', windowEnd: '12:00', minutes: 60 };
}

export function nextRuleKey(lines: ScheduleLine[]): string {
  return nextLineKey(lines);
}

export function ruleWeeklyMinutes(line: ScheduleLine): number | null {
  if (line.kind === 'UNQUANTIFIED') return null;
  if (line.kind === 'CLOCK') {
    const start = parseClock(line.start);
    const end = parseClock(line.end);
    if (start === null || end === null) return null;
    const once = clockLength(start, end, line.spansNextDay);
    if (once <= 0 || line.days.length === 0) return null;
    return once * line.days.length;
  }
  if (line.kind === 'DAY') return line.days.length ? line.minutes * line.days.length : null;
  if (line.kind === 'COUNT') return line.count * line.minutesEach;
  if (line.kind === 'WEEKLY_HOURS') return line.minutes;
  return line.days.length ? line.minutes * line.days.length : null;
}

export function scheduleWeeklyMinutes(lines: ScheduleLine[]): number | null {
  if (lines.length === 0 || lines.every((line) => line.kind === 'UNQUANTIFIED')) return null;
  let total = 0;
  for (const line of lines) {
    const minutes = ruleWeeklyMinutes(line);
    if (minutes === null && line.kind !== 'UNQUANTIFIED') return null;
    total += minutes ?? 0;
  }
  return total;
}

export function formatDays(days: number[]): string {
  const unique = [...new Set(days)].sort((a, b) => a - b);
  if (unique.length === 0) return 'Sin días';
  if (unique.length === 7) return 'Todos los días';
  if (unique.length === 5 && unique.every((day) => day <= 5)) return 'Lunes a viernes';
  if (unique.length === 2 && unique[0] === 6 && unique[1] === 7) return 'Fin de semana';
  return unique.map((day) => DAY_SHORT[day]).join(' ');
}

export function ruleSummary(line: ScheduleLine): string {
  if (line.kind === 'CLOCK') {
    const overnight = line.spansNextDay ? ', termina al día siguiente' : '';
    return `${formatDays(line.days)}, ${line.start} a ${line.end}${overnight}`;
  }
  if (line.kind === 'DAY') return `${formatDays(line.days)}, ${formatMinutes(line.minutes)}`;
  if (line.kind === 'COUNT') {
    const times = line.count === 1 ? '1 vez' : `${line.count} veces`;
    const days = line.dayConstraint === 'ANY' ? 'cualquier día' : formatDays(line.days);
    return `${times}, ${formatMinutes(line.minutesEach)}, ${days}`;
  }
  if (line.kind === 'WEEKLY_HOURS') return `${formatMinutes(line.minutes)} a la semana`;
  if (line.kind === 'UNQUANTIFIED') return 'Sin horario ni duración';
  return `${formatDays(line.days)}, ${line.windowStart} a ${line.windowEnd}, ${formatMinutes(line.minutes)}`;
}

export function ruleContribution(line: ScheduleLine): string {
  const minutes = ruleWeeklyMinutes(line);
  if (minutes === null) return 'Sin indicar';
  return formatMinutes(minutes);
}

function sameDays(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((day, index) => day === b[index]);
}

export function rulesDuplicate(a: ScheduleLine, b: ScheduleLine): boolean {
  if (a.kind !== b.kind || a.key === b.key) return false;
  if (a.kind === 'CLOCK' && b.kind === 'CLOCK') {
    return sameDays(a.days, b.days) && a.start === b.start && a.end === b.end && a.spansNextDay === b.spansNextDay;
  }
  if (a.kind === 'DAY' && b.kind === 'DAY') return sameDays(a.days, b.days) && a.minutes === b.minutes;
  if (a.kind === 'COUNT' && b.kind === 'COUNT') {
    return a.count === b.count && a.minutesEach === b.minutesEach && a.dayConstraint === b.dayConstraint && sameDays(a.days, b.days);
  }
  if (a.kind === 'WEEKLY_HOURS' && b.kind === 'WEEKLY_HOURS') return a.minutes === b.minutes;
  if (a.kind === 'WINDOW' && b.kind === 'WINDOW') {
    return sameDays(a.days, b.days) && a.windowStart === b.windowStart && a.windowEnd === b.windowEnd && a.minutes === b.minutes;
  }
  return a.kind === 'UNQUANTIFIED' && b.kind === 'UNQUANTIFIED';
}

function clocksOverlap(a: Extract<ScheduleLine, { kind: 'CLOCK' }>, b: Extract<ScheduleLine, { kind: 'CLOCK' }>): boolean {
  const expand = (line: Extract<ScheduleLine, { kind: 'CLOCK' }>) => {
    const start = parseClock(line.start);
    const end = parseClock(line.end);
    if (start === null || end === null) return [];
    const spans: { day: number; start: number; end: number }[] = [];
    for (const day of line.days) {
      if (!line.spansNextDay) spans.push({ day, start, end });
      else {
        spans.push({ day, start, end: 1440 });
        if (end > 0) spans.push({ day: day === 7 ? 1 : day + 1, start: 0, end });
      }
    }
    return spans;
  };
  for (const left of expand(a)) {
    for (const right of expand(b)) {
      if (left.day === right.day && left.start < right.end && right.start < left.end) return true;
    }
  }
  return false;
}

export function validateRule(line: ScheduleLine): string | null {
  if (line.kind === 'CLOCK') {
    if (line.days.length === 0) return 'Elige al menos un día.';
    const start = parseClock(line.start);
    const end = parseClock(line.end);
    if (start === null || end === null) return 'Escribe la hora como 19:00.';
    if (start === end) return 'La hora de término tiene que ser distinta de la de inicio.';
    const overnight = spansNextDay(line.start, line.end);
    if (line.spansNextDay !== overnight) return 'Revisa si este horario termina al día siguiente.';
    const once = clockLength(start, end, line.spansNextDay);
    if (once < 1 || once > 1439) return 'Ese horario no tiene una duración válida.';
    return null;
  }
  if (line.kind === 'DAY') {
    if (line.days.length === 0) return 'Elige al menos un día.';
    if (!Number.isInteger(line.minutes) || line.minutes < 1 || line.minutes > 1440) return 'Indica una duración válida.';
    return null;
  }
  if (line.kind === 'COUNT') {
    if (!Number.isInteger(line.count) || line.count < 1 || line.count > 21) return 'Elige entre 1 y 21 veces por semana.';
    if (!Number.isInteger(line.minutesEach) || line.minutesEach < 1 || line.minutesEach > 1440) return 'Indica una duración válida.';
    if (line.dayConstraint === 'ONLY' && line.days.length === 0) return 'Elige al menos un día.';
    if (line.dayConstraint === 'ANY' && line.days.length > 0) return 'Cualquier día no lleva una lista de días.';
    return null;
  }
  if (line.kind === 'WEEKLY_HOURS') {
    if (!Number.isInteger(line.minutes) || line.minutes < 1 || line.minutes > 10080) return 'Indica un tiempo semanal válido.';
    return null;
  }
  if (line.kind === 'UNQUANTIFIED') return null;
  if (line.days.length === 0) return 'Elige al menos un día.';
  const from = parseClock(line.windowStart);
  const to = parseClock(line.windowEnd);
  if (from === null || to === null) return 'Escribe la hora como 08:00.';
  if (to <= from) return 'La ventana tiene que terminar después de empezar, el mismo día.';
  if (!Number.isInteger(line.minutes) || line.minutes < 1 || line.minutes > to - from) {
    return 'La duración no puede ser mayor que la ventana.';
  }
  return null;
}

export function validateSchedule(schedule: ScheduleDoc): string | null {
  if (schedule.lines.length === 0) return 'Deja al menos una regla, o elige sin planificación.';
  const keys = new Set<string>();
  for (const line of schedule.lines) {
    if (keys.has(line.key)) return 'Hay dos reglas con la misma clave.';
    keys.add(line.key);
    const issue = validateRule(line);
    if (issue) return issue;
  }
  const planned = schedule.lines.filter((line) => line.kind !== 'UNQUANTIFIED');
  const open = schedule.lines.filter((line) => line.kind === 'UNQUANTIFIED');
  if (open.length > 0 && planned.length > 0) return 'Sin planificación no se combina con otros horarios.';
  if (open.length > 1) return 'Sin planificación solo puede aparecer una vez.';
  for (let i = 0; i < schedule.lines.length; i += 1) {
    for (let j = i + 1; j < schedule.lines.length; j += 1) {
      if (rulesDuplicate(schedule.lines[i], schedule.lines[j])) return 'Hay dos horarios iguales.';
    }
  }
  const clocks = schedule.lines.filter((line): line is Extract<ScheduleLine, { kind: 'CLOCK' }> => line.kind === 'CLOCK');
  for (let i = 0; i < clocks.length; i += 1) {
    for (let j = i + 1; j < clocks.length; j += 1) {
      if (clocksOverlap(clocks[i], clocks[j])) return 'Dos horarios de esta actividad se pisan.';
    }
  }
  return null;
}

export function applyClockTimes(line: Extract<ScheduleLine, { kind: 'CLOCK' }>, start: string, end: string): Extract<ScheduleLine, { kind: 'CLOCK' }> {
  return { ...line, start, end, spansNextDay: spansNextDay(start, end) };
}

