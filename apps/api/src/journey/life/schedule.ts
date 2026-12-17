import { LifeError } from './errors';
import { nominalClockMinutes, parseClock } from './time';

export const TYPE_KEYS = [
  'sleep',
  'sport',
  'food',
  'work',
  'learning',
  'social',
  'home',
  'transit',
  'care',
  'money',
  'leisure',
  'other',
] as const;

export type TypeKey = (typeof TYPE_KEYS)[number];

export const TERRITORIES = ['MENTALIDAD', 'FINANZAS', 'RELACIONES', 'SALUD_FISICA'] as const;
export type TerritoryId = (typeof TERRITORIES)[number];

export const COMMITMENTS = ['NON_NEGOTIABLE', 'REQUIRED', 'DESIRED', 'DISPENSABLE'] as const;
export const TRACKINGS = ['NONE', 'OPTIONAL', 'REQUIRED'] as const;
export const INCORPORATIONS = ['INCORPORATED', 'ASPIRATIONAL'] as const;
export const MOMENTS = ['MORNING', 'AFTERNOON', 'EVENING'] as const;

export type CommitmentLevel = (typeof COMMITMENTS)[number];
export type Tracking = (typeof TRACKINGS)[number];
export type Incorporation = (typeof INCORPORATIONS)[number];
export type Moment = (typeof MOMENTS)[number];

const KEY = /^[a-z][a-z0-9_]{0,31}$/;
const MAX_LINES = 32;

export type ClockLine = {
  key: string;
  kind: 'CLOCK';
  days: number[];
  start: string;
  end: string;
  spansNextDay: boolean;
  label?: string;
};

export type DayLine = {
  key: string;
  kind: 'DAY';
  days: number[];
  minutes: number | null;
};

export type CountLine = {
  key: string;
  kind: 'COUNT';
  count: number;
  minutesEach: number | null;
  dayConstraint: 'ANY' | 'ONLY';
  days: number[];
  moment: Moment | null;
};

export type HoursLine = {
  key: string;
  kind: 'WEEKLY_HOURS';
  minutes: number;
};

export type WindowLine = {
  key: string;
  kind: 'WINDOW';
  days: number[];
  windowStart: string;
  windowEnd: string;
  minutes: number;
};

export type UnquantifiedLine = {
  key: string;
  kind: 'UNQUANTIFIED';
  days?: number[];
};

export type ScheduleLine = ClockLine | DayLine | CountLine | HoursLine | WindowLine | UnquantifiedLine;

export type ScheduleDoc = {
  version: 1;
  lines: ScheduleLine[];
  compatibleActivityIds?: string[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function extraKeys(value: Record<string, unknown>, allowed: string[]): void {
  const unexpected = Object.keys(value).filter((key) => !allowed.includes(key));
  if (unexpected.length > 0) {
    throw new LifeError('SCHEDULE_SHAPE', `Campo no permitido: ${unexpected[0]}.`);
  }
}

function asDays(value: unknown): number[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new LifeError('SCHEDULE_SHAPE', 'Indica los días.');
  }
  const days = value.map((item) => {
    if (typeof item !== 'number' || !Number.isInteger(item) || item < 1 || item > 7) {
      throw new LifeError('SCHEDULE_SHAPE', 'Los días van del 1 al 7.');
    }
    return item;
  });
  if (new Set(days).size !== days.length) {
    throw new LifeError('SCHEDULE_SHAPE', 'Un día está repetido.');
  }
  return [...days].sort((a, b) => a - b);
}

function asClock(value: unknown, label: string): string {
  if (typeof value !== 'string' || parseClock(value) === null) {
    throw new LifeError('CLOCK_INVALID', `Hora ${label} inválida.`);
  }
  return value;
}

function asMinutes(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new LifeError('DURATION_INVALID', 'La duración tiene que ser un número entero de minutos.');
  }
  if (value < min || value > max) {
    throw new LifeError('DURATION_INVALID', 'Esa duración no es válida.');
  }
  if (value === 0) {
    throw new LifeError('DURATION_INVALID', 'La duración tiene que ser positiva.');
  }
  return value;
}

function asOptionalMinutes(value: unknown, min: number, max: number): number | null {
  if (value === null) return null;
  return asMinutes(value, min, max);
}

function parseLine(raw: unknown): ScheduleLine {
  if (!isRecord(raw)) throw new LifeError('SCHEDULE_SHAPE', 'Cada línea es un objeto.');
  if (typeof raw.key !== 'string' || !KEY.test(raw.key)) {
    throw new LifeError('SCHEDULE_SHAPE', 'La clave de la línea no es válida.');
  }
  const kind = raw.kind;
  if (kind === 'CLOCK') {
    extraKeys(raw, ['key', 'kind', 'days', 'start', 'end', 'spansNextDay', 'label']);
    if (typeof raw.spansNextDay !== 'boolean') throw new LifeError('SCHEDULE_SHAPE', 'Indica si cruza medianoche.');
    const start = asClock(raw.start, 'de inicio');
    const end = asClock(raw.end, 'de término');
    const startMin = parseClock(start)!;
    const endMin = parseClock(end)!;
    if (startMin === endMin) throw new LifeError('CLOCK_INVALID', 'Elige una hora de fin distinta de la hora de inicio.');
    if (raw.spansNextDay && endMin >= startMin) {
      throw new LifeError('CLOCK_INVALID', 'Un cruce de medianoche termina al día siguiente, más temprano.');
    }
    if (!raw.spansNextDay && endMin <= startMin) {
      throw new LifeError('CLOCK_INVALID', 'Sin cruce, el término es posterior al inicio.');
    }
    const nominal = nominalClockMinutes(startMin, endMin, raw.spansNextDay);
    if (nominal < 1 || nominal > 1439) throw new LifeError('DURATION_INVALID', 'Ese horario no tiene una duración válida.');
    const label = typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim().slice(0, 40) : undefined;
    return {
      key: raw.key,
      kind: 'CLOCK',
      days: asDays(raw.days),
      start,
      end,
      spansNextDay: raw.spansNextDay,
      ...(label ? { label } : {}),
    };
  }
  if (kind === 'DAY') {
    extraKeys(raw, ['key', 'kind', 'days', 'minutes']);
    return { key: raw.key, kind: 'DAY', days: asDays(raw.days), minutes: asOptionalMinutes(raw.minutes, 1, 1440) };
  }
  if (kind === 'UNQUANTIFIED') {
    extraKeys(raw, ['key', 'kind', 'days']);
    const days = raw.days === undefined || (Array.isArray(raw.days) && raw.days.length === 0) ? undefined : asDays(raw.days);
    return days ? { key: raw.key, kind: 'UNQUANTIFIED', days } : { key: raw.key, kind: 'UNQUANTIFIED' };
  }
  if (kind === 'COUNT') {
    extraKeys(raw, ['key', 'kind', 'count', 'minutesEach', 'dayConstraint', 'days', 'moment']);
    if (raw.dayConstraint !== 'ANY' && raw.dayConstraint !== 'ONLY') {
      throw new LifeError('SCHEDULE_SHAPE', 'La restricción de días es ANY o ONLY.');
    }
    const days = raw.dayConstraint === 'ANY' && (raw.days === undefined || (Array.isArray(raw.days) && raw.days.length === 0))
      ? []
      : asDays(raw.days);
    if (raw.dayConstraint === 'ONLY' && days.length === 0) {
      throw new LifeError('SCHEDULE_SHAPE', 'ONLY requiere días.');
    }
    if (raw.dayConstraint === 'ANY' && days.length > 0) {
      throw new LifeError('SCHEDULE_SHAPE', 'ANY no lista días.');
    }
    let moment: Moment | null = null;
    if (raw.moment !== null && raw.moment !== undefined) {
      if (!MOMENTS.includes(raw.moment as Moment)) {
        throw new LifeError('SCHEDULE_SHAPE', 'El momento no es válido.');
      }
      moment = raw.moment as Moment;
    }
    if (typeof raw.count !== 'number' || !Number.isInteger(raw.count) || raw.count < 1 || raw.count > 21) {
      throw new LifeError('SCHEDULE_SHAPE', 'Puedes elegir entre 1 y 21 veces por semana.');
    }
    return {
      key: raw.key,
      kind: 'COUNT',
      count: raw.count,
      minutesEach: asOptionalMinutes(raw.minutesEach, 1, 1440),
      dayConstraint: raw.dayConstraint,
      days,
      moment,
    };
  }
  if (kind === 'WEEKLY_HOURS') {
    extraKeys(raw, ['key', 'kind', 'minutes']);
    return { key: raw.key, kind: 'WEEKLY_HOURS', minutes: asMinutes(raw.minutes, 1, 10080) };
  }
  if (kind === 'METRIC' || kind === 'metric') {
    throw new LifeError('METRIC_NOT_IN_PHASE', 'Los indicadores cuantitativos no entran en esta fase.');
  }
  if (kind === 'WINDOW') {
    extraKeys(raw, ['key', 'kind', 'days', 'windowStart', 'windowEnd', 'minutes']);
    const windowStart = asClock(raw.windowStart, 'de ventana');
    const windowEnd = asClock(raw.windowEnd, 'de ventana');
    const from = parseClock(windowStart)!;
    const to = parseClock(windowEnd)!;
    if (to <= from) throw new LifeError('CLOCK_INVALID', 'Elige una hora de fin posterior a la de inicio, dentro del mismo día.');
    const minutes = asMinutes(raw.minutes, 1, to - from);
    return { key: raw.key, kind: 'WINDOW', days: asDays(raw.days), windowStart, windowEnd, minutes };
  }
  throw new LifeError('SCHEDULE_SHAPE', 'Ese tipo de línea no existe.');
}

function expandClockLineSpans(line: ClockLine): Array<{ day: number; start: number; end: number }> {
  const start = parseClock(line.start)!;
  const end = parseClock(line.end)!;
  const out: Array<{ day: number; start: number; end: number }> = [];
  for (const day of line.days) {
    if (!line.spansNextDay) {
      out.push({ day, start, end });
    } else {
      out.push({ day, start, end: 1440 });
      if (end > 0) {
        out.push({ day: day === 7 ? 1 : day + 1, start: 0, end });
      }
    }
  }
  return out;
}

/**
 * Canonical semi-open [start, end) overlap check across all 7 civil days (including
 * midnight bleed onto nextDay, wrapping Sun 7 -> Mon 1). Contiguous intervals (e.g.
 * 17:00-18:00 and 18:00-19:00) and non-overlapping same-day blocks (e.g. 23:00-07:00
 * and 17:00-18:00) do NOT overlap.
 */
export function clocksOverlap(a: ClockLine, b: ClockLine): boolean {
  const spansA = expandClockLineSpans(a);
  const spansB = expandClockLineSpans(b);
  for (const sa of spansA) {
    for (const sb of spansB) {
      if (sa.day !== sb.day) continue;
      if (sa.start < sb.end && sb.start < sa.end) return true;
    }
  }
  return false;
}

export function parseSchedule(raw: unknown): ScheduleDoc {
  if (!isRecord(raw)) throw new LifeError('SCHEDULE_SHAPE', 'La programación es un objeto.');
  if (raw.kind === 'metric' || raw.kind === 'METRIC') {
    throw new LifeError('METRIC_NOT_IN_PHASE', 'Los indicadores cuantitativos no entran en esta fase.');
  }
  extraKeys(raw, ['version', 'lines', 'compatibleActivityIds']);
  if (raw.version !== 1) throw new LifeError('SCHEDULE_SHAPE', 'La versión de programación es 1.');
  if (!Array.isArray(raw.lines) || raw.lines.length === 0) {
    throw new LifeError('SCHEDULE_SHAPE', 'Hace falta al menos una línea.');
  }
  if (raw.lines.length > MAX_LINES) throw new LifeError('SCHEDULE_SHAPE', 'Demasiadas líneas.');
  const lines = raw.lines.map(parseLine);
  const keys = new Set<string>();
  for (const line of lines) {
    if (keys.has(line.key)) throw new LifeError('SCHEDULE_SHAPE', 'Hay dos líneas con la misma clave.');
    keys.add(line.key);
  }
  const clocks = lines.filter((line): line is ClockLine => line.kind === 'CLOCK');
  for (let i = 0; i < clocks.length; i += 1) {
    for (let j = i + 1; j < clocks.length; j += 1) {
      if (clocksOverlap(clocks[i], clocks[j])) {
        throw new LifeError('SELF_OVERLAP', 'Dos horarios de la misma actividad se pisan.');
      }
    }
  }
  let compatibleActivityIds: string[] | undefined;
  if (raw.compatibleActivityIds !== undefined) {
    if (!Array.isArray(raw.compatibleActivityIds)) {
      throw new LifeError('SCHEDULE_SHAPE', 'Las compatibilidades deben ser una lista.');
    }
    const clean = [
      ...new Set(
        raw.compatibleActivityIds
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0 && item.trim().length <= 120)
          .map((item) => item.trim()),
      ),
    ].sort();
    if (clean.length > 64) {
      throw new LifeError('SCHEDULE_SHAPE', 'Demasiadas compatibilidades declaradas.');
    }
    if (clean.length > 0) compatibleActivityIds = clean;
  }
  return compatibleActivityIds ? { version: 1, lines, compatibleActivityIds } : { version: 1, lines };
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

export function wishSchedule(): ScheduleDoc {
  return {
    version: 1,
    lines: [{ key: 'wish', kind: 'COUNT', count: 1, minutesEach: 60, dayConstraint: 'ANY', days: [], moment: null }],
  };
}

export function gymSchedule(): ScheduleDoc {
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

export function mixedHabitualSchedule(): ScheduleDoc {
  return {
    version: 1,
    lines: [
      { key: 'mon', kind: 'CLOCK', days: [1], start: '19:00', end: '20:00', spansNextDay: false },
      { key: 'wed', kind: 'DAY', days: [3], minutes: 60 },
      {
        key: 'flex',
        kind: 'COUNT',
        count: 1,
        minutesEach: 60,
        dayConstraint: 'ONLY',
        days: [4, 5, 6],
        moment: null,
      },
    ],
  };
}

export function scheduleEqual(a: ScheduleDoc, b: ScheduleDoc): boolean {
  return JSON.stringify(a.lines) === JSON.stringify(b.lines);
}

export function compatibilitiesEqual(a: ScheduleDoc, b: ScheduleDoc): boolean {
  const left = [...(a.compatibleActivityIds ?? [])].sort();
  const right = [...(b.compatibleActivityIds ?? [])].sort();
  return JSON.stringify(left) === JSON.stringify(right);
}

export function countAllowedDays(line: CountLine): number[] {
  return line.dayConstraint === 'ANY' ? [1, 2, 3, 4, 5, 6, 7] : line.days;
}

export function isUnquantifiedLine(line: ScheduleLine): boolean {
  if (line.kind === 'UNQUANTIFIED') return true;
  if (line.kind === 'DAY') return line.minutes === null;
  if (line.kind === 'COUNT') return line.minutesEach === null;
  return false;
}

export function hasUnknownDuration(doc: ScheduleDoc): boolean {
  return doc.lines.some(isUnquantifiedLine);
}

export function lineDuration(line: ScheduleLine): number {
  if (line.kind === 'CLOCK') {
    return nominalClockMinutes(parseClock(line.start)!, parseClock(line.end)!, line.spansNextDay) * line.days.length;
  }
  if (line.kind === 'DAY') return (line.minutes ?? 0) * line.days.length;
  if (line.kind === 'COUNT') return line.count * (line.minutesEach ?? 0);
  if (line.kind === 'WEEKLY_HOURS') return line.minutes;
  if (line.kind === 'UNQUANTIFIED') return 0;
  return line.minutes * line.days.length;
}
