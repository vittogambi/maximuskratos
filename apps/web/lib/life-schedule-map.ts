import type { Schedule } from '@/app/prototipos/vida/v4/model';
import type { ScheduleDoc, ScheduleLine } from '@/app/prototipos/vida/life-types';

function isTimed(start: string, end: string): boolean {
  return Boolean(start && end);
}

function looksLikeCountSessions(clocks: Extract<ScheduleLine, { kind: 'CLOCK' }>[]): boolean {
  if (clocks.length < 2) return false;
  if (!clocks.every((line) => line.days.length === 1)) return false;
  const days = clocks.map((line) => line.days[0]);
  return new Set(days).size === days.length;
}

function momentOf(value: string | null | undefined): 'morning' | 'afternoon' | 'evening' | null {
  if (value === 'MORNING' || value === 'morning') return 'morning';
  if (value === 'AFTERNOON' || value === 'afternoon') return 'afternoon';
  if (value === 'EVENING' || value === 'evening') return 'evening';
  return null;
}

function momentToDoc(value: string | null): 'MORNING' | 'AFTERNOON' | 'EVENING' | null {
  if (value === 'morning') return 'MORNING';
  if (value === 'afternoon') return 'AFTERNOON';
  if (value === 'evening') return 'EVENING';
  return null;
}

function lineKey(raw: string, used: Set<string>, fallback: string): string {
  let key = raw.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
  if (!key || !/^[a-z]/.test(key)) key = `${fallback}_${key}`.replace(/__+/g, '_');
  key = key.slice(0, 32);
  if (!/^[a-z][a-z0-9_]{0,31}$/.test(key) || used.has(key)) {
    let index = 1;
    do {
      key = `${fallback}${index}`.slice(0, 32);
      index += 1;
    } while (used.has(key) || !/^[a-z][a-z0-9_]{0,31}$/.test(key));
  }
  used.add(key);
  return key;
}

export function scheduleDocToV4(doc: ScheduleDoc | null | undefined): Schedule {
  if (!doc || doc.lines.length === 0) return { kind: 'unset' };
  const kinds = new Set(doc.lines.map((line) => line.kind));
  if (kinds.size === 1 && kinds.has('UNQUANTIFIED') && doc.lines[0].kind === 'UNQUANTIFIED') {
    return doc.lines[0].days?.length ? { kind: 'unquantified', days: doc.lines[0].days } : { kind: 'unquantified' };
  }
  const clocks = doc.lines.filter((line): line is Extract<ScheduleLine, { kind: 'CLOCK' }> => line.kind === 'CLOCK');
  const days = doc.lines.filter((line): line is Extract<ScheduleLine, { kind: 'DAY' }> => line.kind === 'DAY');
  const counts = doc.lines.filter((line): line is Extract<ScheduleLine, { kind: 'COUNT' }> => line.kind === 'COUNT');
  const hours = doc.lines.filter((line): line is Extract<ScheduleLine, { kind: 'WEEKLY_HOURS' }> => line.kind === 'WEEKLY_HOURS');
  const windows = doc.lines.filter((line): line is Extract<ScheduleLine, { kind: 'WINDOW' }> => line.kind === 'WINDOW');
  if (kinds.size === 1 && kinds.has('CLOCK') && !looksLikeCountSessions(clocks)) {
    return {
      kind: 'clock',
      ranges: clocks.map((line) => ({
        id: line.key,
        days: line.days,
        start: line.start,
        end: line.end,
        spansNextDay: line.spansNextDay,
        ...(line.label?.trim() ? { label: line.label.trim() } : {}),
      })),
    };
  }
  if (kinds.size === 1 && kinds.has('DAY') && days.length === 1) {
    return { kind: 'duration', days: days[0].days, minutes: days[0].minutes };
  }
  if (kinds.size === 1 && kinds.has('WEEKLY_HOURS') && hours.length === 1) {
    return { kind: 'weekly_hours', minutes: hours[0].minutes };
  }
  if (kinds.size === 1 && kinds.has('WINDOW') && windows.length === 1) {
    return {
      kind: 'window',
      days: windows[0].days,
      windowStart: windows[0].windowStart,
      windowEnd: windows[0].windowEnd,
      durationMin: windows[0].minutes,
      anchor: null,
    };
  }
  if (hours.length && clocks.length === 0 && days.length === 0 && counts.length === 0) {
    return { kind: 'weekly_hours', minutes: hours.reduce((sum, line) => sum + line.minutes, 0) };
  }
  const anchors = [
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
      line.days.map((day) => ({
        id: `${line.key}_${day}`,
        day,
        start: '',
        end: '',
        spansNextDay: false,
      })),
    ),
  ];
  const remaining = counts.reduce((sum, line) => sum + line.count, 0);
  const sample = counts[0];
  return {
    kind: 'weekly_count',
    times: remaining + anchors.length,
    minutesEach: sample?.minutesEach ?? days[0]?.minutes ?? 60,
    daysAllowed: sample?.dayConstraint === 'ONLY' ? sample.days : [],
    moment: momentOf(sample?.moment ?? null),
    anchors,
  };
}

export function v4ScheduleToDoc(schedule: Schedule): ScheduleDoc {
  const used = new Set<string>();
  const lines: ScheduleLine[] = [];
  if (schedule.kind === 'unset' || schedule.kind === 'metric') return { version: 1, lines: [] };
  if (schedule.kind === 'unquantified') {
    return {
      version: 1,
      lines: [
        {
          key: lineKey('unq', used, 'u'),
          kind: 'UNQUANTIFIED',
          ...(schedule.days?.length ? { days: [...schedule.days].sort((a, b) => a - b) } : {}),
        },
      ],
    };
  }
  if (schedule.kind === 'clock') {
    for (const range of schedule.ranges) {
      if (range.days.length === 0) continue;
      lines.push({
        key: lineKey(range.id, used, 'c'),
        kind: 'CLOCK',
        days: [...range.days].sort((a, b) => a - b),
        start: range.start,
        end: range.end,
        spansNextDay: range.spansNextDay,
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
        moment: momentToDoc(schedule.moment),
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

export function mergeV4IntoDoc(current: ScheduleDoc, next: Schedule): ScheduleDoc {
  if (next.kind === 'weekly_count') return current;
  const converted = v4ScheduleToDoc(next);
  if (current.compatibleActivityIds?.length) {
    return { ...converted, compatibleActivityIds: [...current.compatibleActivityIds] };
  }
  return converted;
}
