import { payloadHash } from './command';
import { distributeTemplate, templateTotals, type TemplateTotals } from './distribution';
import { hasUnknownDuration, type ClockLine, type ScheduleDoc } from './schedule';
import { parseClock, TEMPLATE_WEEK_MINUTES } from './time';

export type TemporalActivity = {
  id: string;
  incorporation: string;
  role: string;
  exclusive: boolean;
  compatibleWith: string[];
  configured: boolean;
  schedule: ScheduleDoc;
};

export type ConflictPair = { a: string; b: string; minutes: number };

export type FoundationTimeReport = TemplateTotals & {
  occupiedMinutes: number;
  conflictMinutes: number;
  conflicts: ConflictPair[];
  temporalCount: number;
  wishCount: number;
  metricCount: number;
};

type Span = { start: number; end: number };

function wrapDay(day: number): number {
  return ((day - 1) % 7) + 1;
}

function linear(day: number, minute: number): number {
  return (day - 1) * 1440 + minute;
}

export function clockSpans(line: ClockLine): Span[] {
  const start = parseClock(line.start);
  const end = parseClock(line.end);
  if (start === null || end === null) return [];
  const spans: Span[] = [];
  for (const day of line.days) {
    if (line.spansNextDay) {
      spans.push({ start: linear(day, start), end: linear(day, 1440) });
      const next = wrapDay(day + 1);
      const nextStart = next === 1 && day === 7 ? 0 : linear(next, 0);
      const nextEnd = next === 1 && day === 7 ? end : linear(next, end);
      spans.push({ start: nextStart, end: nextEnd });
    } else {
      spans.push({ start: linear(day, start), end: linear(day, end) });
    }
  }
  return spans.filter((span) => span.end > span.start);
}

function unionMinutes(spans: Span[]): number {
  const events = spans
    .flatMap((span) => [
      { t: span.start, d: 1 },
      { t: span.end, d: -1 },
    ])
    .sort((a, b) => a.t - b.t || a.d - b.d);
  let active = 0;
  let cursor = events[0]?.t ?? 0;
  let occupied = 0;
  for (const event of events) {
    if (event.t > cursor && active > 0) occupied += event.t - cursor;
    cursor = event.t;
    active += event.d;
  }
  return occupied;
}

function pairOverlap(a: Span[], b: Span[]): number {
  let minutes = 0;
  for (const left of a) {
    for (const right of b) {
      const start = Math.max(left.start, right.start);
      const end = Math.min(left.end, right.end);
      if (end > start) minutes += end - start;
    }
  }
  return minutes;
}

function activitySpans(activity: TemporalActivity): Span[] {
  return activity.schedule.lines.filter((line): line is ClockLine => line.kind === 'CLOCK').flatMap(clockSpans);
}

function compatible(a: TemporalActivity, b: TemporalActivity): boolean {
  return a.compatibleWith.includes(b.id) && b.compatibleWith.includes(a.id);
}

export function analyzeFoundation(input: {
  activities: TemporalActivity[];
  metricCount: number;
}): FoundationTimeReport {
  const incorporated = input.activities.filter((row) => row.incorporation === 'INCORPORATED' && row.role !== 'metric');
  const wishes = input.activities.filter((row) => row.incorporation === 'ASPIRATIONAL');
  const figures = templateTotals(incorporated);
  const allSpans = incorporated.flatMap(activitySpans);
  const occupiedMinutes = unionMinutes(allSpans);
  const conflicts: ConflictPair[] = [];
  for (let i = 0; i < incorporated.length; i += 1) {
    for (let j = i + 1; j < incorporated.length; j += 1) {
      const a = incorporated[i];
      const b = incorporated[j];
      if (!a.exclusive || !b.exclusive || compatible(a, b)) continue;
      const minutes = pairOverlap(activitySpans(a), activitySpans(b));
      if (minutes > 0) conflicts.push({ a: a.id, b: b.id, minutes });
    }
  }
  const conflictMinutes = unionMinutes(
    conflicts.flatMap((pair) => {
      const a = incorporated.find((row) => row.id === pair.a)!;
      const b = incorporated.find((row) => row.id === pair.b)!;
      return activitySpans(a).flatMap((left) =>
        activitySpans(b)
          .map((right) => ({ start: Math.max(left.start, right.start), end: Math.min(left.end, right.end) }))
          .filter((span) => span.end > span.start),
      );
    }),
  );
  return {
    ...figures,
    occupiedMinutes,
    conflictMinutes,
    conflicts,
    temporalCount: incorporated.length,
    wishCount: wishes.length,
    metricCount: input.metricCount,
  };
}

export function activityConfigured(activity: TemporalActivity): boolean {
  if (!activity.configured) return false;
  if (activity.incorporation !== 'INCORPORATED') return true;
  if (activity.schedule.lines.length === 0) return false;
  return distributeTemplate(activity.schedule).totalMinutes > 0 || hasUnknownDuration(activity.schedule);
}

export function positiveDuration(activity: TemporalActivity): boolean {
  return distributeTemplate(activity.schedule).totalMinutes > 0;
}

export function overloadWarning(report: FoundationTimeReport): boolean {
  return report.occupiedMinutes + report.estimatedMinutes > TEMPLATE_WEEK_MINUTES;
}

export function planningHash(activities: TemporalActivity[], metrics: unknown): string {
  return payloadHash({
    activities: activities.map((row) => ({
      id: row.id,
      incorporation: row.incorporation,
      exclusive: row.exclusive,
      compatibleWith: [...row.compatibleWith].sort(),
      schedule: row.schedule,
    })),
    metrics,
  });
}

