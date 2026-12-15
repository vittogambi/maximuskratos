import { LifeError } from './errors';
import { parseClock } from './time';
import type { ClockLine, CountLine, ScheduleDoc, ScheduleLine } from './schedule';

export type V4ClockRange = {
  id: string;
  days: number[];
  start: string;
  end: string;
  spansNextDay: boolean;
  label?: string;
};

export type V4Anchor = {
  id: string;
  day: number;
  start: string;
  end: string;
  spansNextDay: boolean;
};

export type V4Schedule =
  | { kind: 'unset' }
  | { kind: 'unquantified'; days?: number[] }
  | { kind: 'clock'; ranges: V4ClockRange[] }
  | { kind: 'duration'; days: number[]; minutes: number | null }
  | { kind: 'weekly_hours'; minutes: number }
  | {
      kind: 'weekly_count';
      times: number;
      minutesEach: number | null;
      daysAllowed: number[];
      moment: 'morning' | 'afternoon' | 'evening' | null;
      anchors: V4Anchor[];
    }
  | {
      kind: 'window';
      days: number[];
      windowStart: string;
      windowEnd: string;
      durationMin: number;
      anchor: V4Anchor | null;
    }
  | {
      kind: 'metric';
      unit: string;
      aggregation: 'sum' | 'replace';
      targetOp: 'at_least' | 'at_most' | null;
      targetValue: number | null;
    };

const KEY = /^[a-z][a-z0-9_]{0,31}$/;

export function lineKey(raw: string, used: Set<string>, fallback: string): string {
  let key = raw.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
  if (!key || !/^[a-z]/.test(key)) key = `${fallback}_${key}`.replace(/__+/g, '_');
  key = key.slice(0, 32);
  if (!KEY.test(key) || used.has(key)) {
    let index = 1;
    do {
      key = `${fallback}${index}`.slice(0, 32);
      index += 1;
    } while (used.has(key) || !KEY.test(key));
  }
  used.add(key);
  return key;
}

function isTimed(start: string, end: string): boolean {
  return Boolean(start && end && parseClock(start) !== null && parseClock(end) !== null);
}

function looksLikeCountSessions(clocks: ClockLine[]): boolean {
  if (clocks.length < 2) return false;
  if (!clocks.every((line) => line.days.length === 1)) return false;
  const days = clocks.map((line) => line.days[0]);
  return new Set(days).size === days.length;
}

function momentOf(value: string | null): CountLine['moment'] {
  if (value === 'morning') return 'MORNING';
  if (value === 'afternoon') return 'AFTERNOON';
  if (value === 'evening') return 'EVENING';
  return null;
}

export function v4ScheduleToDoc(schedule: V4Schedule): ScheduleDoc {
  if (schedule.kind === 'metric') {
    throw new LifeError('METRIC_NOT_IN_PHASE', 'Los indicadores no ocupan una programación temporal.');
  }
  const used = new Set<string>();
  const lines: ScheduleLine[] = [];
  if (schedule.kind === 'unset') return { version: 1, lines: [] };
  if (schedule.kind === 'unquantified') {
    const days = schedule.days && schedule.days.length > 0 ? [...schedule.days].sort((a, b) => a - b) : undefined;
    lines.push({
      key: lineKey('unq', used, 'u'),
      kind: 'UNQUANTIFIED',
      ...(days ? { days } : {}),
    });
    return { version: 1, lines };
  }
  if (schedule.kind === 'clock') {
    for (const range of schedule.ranges) {
      if (range.days.length === 0) continue;
      const label = typeof range.label === 'string' && range.label.trim() ? range.label.trim().slice(0, 40) : undefined;
      lines.push({
        key: lineKey(range.id, used, 'c'),
        kind: 'CLOCK',
        days: [...range.days].sort((a, b) => a - b),
        start: range.start,
        end: range.end,
        spansNextDay: range.spansNextDay,
        ...(label ? { label } : {}),
      });
    }
  } else if (schedule.kind === 'duration') {
    lines.push({
      key: lineKey('day', used, 'd'),
      kind: 'DAY',
      days: [...schedule.days].sort((a, b) => a - b),
      minutes: schedule.minutes,
    });
  } else if (schedule.kind === 'weekly_hours') {
    lines.push({
      key: lineKey('hours', used, 'h'),
      kind: 'WEEKLY_HOURS',
      minutes: schedule.minutes,
    });
  } else if (schedule.kind === 'weekly_count') {
    for (const anchor of schedule.anchors) {
      if (isTimed(anchor.start, anchor.end)) {
        lines.push({
          key: lineKey(anchor.id, used, 'c'),
          kind: 'CLOCK',
          days: [anchor.day],
          start: anchor.start,
          end: anchor.end,
          spansNextDay: anchor.spansNextDay,
        });
      } else {
        lines.push({
          key: lineKey(anchor.id, used, 'd'),
          kind: 'DAY',
          days: [anchor.day],
          minutes: schedule.minutesEach,
        });
      }
    }
    const remaining = schedule.times - schedule.anchors.length;
    if (remaining > 0) {
      const any = schedule.daysAllowed.length === 0 || schedule.daysAllowed.length === 7;
      lines.push({
        key: lineKey('count', used, 'n'),
        kind: 'COUNT',
        count: remaining,
        minutesEach: schedule.minutesEach,
        dayConstraint: any ? 'ANY' : 'ONLY',
        days: any ? [] : [...schedule.daysAllowed].sort((a, b) => a - b),
        moment: momentOf(schedule.moment),
      });
    }
  } else if (schedule.kind === 'window') {
    if (schedule.anchor && isTimed(schedule.anchor.start, schedule.anchor.end)) {
      lines.push({
        key: lineKey(schedule.anchor.id, used, 'c'),
        kind: 'CLOCK',
        days: [schedule.anchor.day],
        start: schedule.anchor.start,
        end: schedule.anchor.end,
        spansNextDay: schedule.anchor.spansNextDay,
      });
    } else {
      lines.push({
        key: lineKey('window', used, 'w'),
        kind: 'WINDOW',
        days: [...schedule.days].sort((a, b) => a - b),
        windowStart: schedule.windowStart,
        windowEnd: schedule.windowEnd,
        minutes: schedule.durationMin,
      });
    }
  }
  return { version: 1, lines };
}

export function emptySchedule(): ScheduleDoc {
  return { version: 1, lines: [] };
}

function momentV4(value: CountLine['moment']): 'morning' | 'afternoon' | 'evening' | null {
  if (value === 'MORNING') return 'morning';
  if (value === 'AFTERNOON') return 'afternoon';
  if (value === 'EVENING') return 'evening';
  return null;
}

export function docToV4Schedule(doc: ScheduleDoc): V4Schedule {
  if (doc.lines.length === 0) return { kind: 'unset' };
  const kinds = new Set(doc.lines.map((line) => line.kind));
  if (kinds.size === 1 && kinds.has('UNQUANTIFIED') && doc.lines[0].kind === 'UNQUANTIFIED') {
    return doc.lines[0].days?.length
      ? { kind: 'unquantified', days: doc.lines[0].days }
      : { kind: 'unquantified' };
  }
  const clockLines = doc.lines.filter((line): line is ClockLine => line.kind === 'CLOCK');
  if (kinds.size === 1 && kinds.has('CLOCK') && !looksLikeCountSessions(clockLines)) {
    return {
      kind: 'clock',
      ranges: clockLines.map((line) => ({
        id: line.key,
        days: line.days,
        start: line.start,
        end: line.end,
        spansNextDay: line.spansNextDay,
        ...(line.label ? { label: line.label } : {}),
      })),
    };
  }
  if (kinds.size === 1 && kinds.has('DAY') && doc.lines.length === 1 && doc.lines[0].kind === 'DAY') {
    return { kind: 'duration', days: doc.lines[0].days, minutes: doc.lines[0].minutes };
  }
  if (kinds.size === 1 && kinds.has('WEEKLY_HOURS') && doc.lines[0].kind === 'WEEKLY_HOURS') {
    return { kind: 'weekly_hours', minutes: doc.lines[0].minutes };
  }
  if (kinds.size === 1 && kinds.has('WINDOW') && doc.lines[0].kind === 'WINDOW') {
    return {
      kind: 'window',
      days: doc.lines[0].days,
      windowStart: doc.lines[0].windowStart,
      windowEnd: doc.lines[0].windowEnd,
      durationMin: doc.lines[0].minutes,
      anchor: null,
    };
  }
  const clocks = doc.lines.filter((line): line is ClockLine => line.kind === 'CLOCK');
  const days = doc.lines.filter((line) => line.kind === 'DAY');
  const counts = doc.lines.filter((line) => line.kind === 'COUNT');
  const hours = doc.lines.filter((line) => line.kind === 'WEEKLY_HOURS');
  if (hours.length && clocks.length === 0 && days.length === 0 && counts.length === 0) {
    return { kind: 'weekly_hours', minutes: hours.reduce((sum, line) => sum + (line.kind === 'WEEKLY_HOURS' ? line.minutes : 0), 0) };
  }
  const anchors: V4Anchor[] = [
    ...clocks.flatMap((line) =>
      line.days.map((day) => ({
        id: `${line.key}_${day}`,
        day,
        start: line.start,
        end: line.end,
        spansNextDay: line.spansNextDay,
      })),
    ),
    ...days.flatMap((line) =>
      line.kind === 'DAY'
        ? line.days.map((day) => ({
            id: `${line.key}_${day}`,
            day,
            start: '',
            end: '',
            spansNextDay: false,
          }))
        : [],
    ),
  ];
  const remaining = counts.reduce((sum, line) => sum + (line.kind === 'COUNT' ? line.count : 0), 0);
  const sample = counts.find((line) => line.kind === 'COUNT');
  const minutesEach =
    sample && sample.kind === 'COUNT'
      ? sample.minutesEach
      : days[0] && days[0].kind === 'DAY'
        ? days[0].minutes
        : 60;
  const daysAllowed =
    sample && sample.kind === 'COUNT' && sample.dayConstraint === 'ONLY' ? sample.days : [];
  return {
    kind: 'weekly_count',
    times: remaining + anchors.length,
    minutesEach,
    daysAllowed,
    moment: sample && sample.kind === 'COUNT' ? momentV4(sample.moment) : null,
    anchors,
  };
}
