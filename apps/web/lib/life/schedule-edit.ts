import type { Anchor, Schedule } from '@/lib/life/model';
import { isTimedAnchor, parseClock } from '@/lib/life/time';

export function spansNextDay(start: string, end: string): boolean {
  const from = parseClock(start);
  const to = parseClock(end);
  return from !== null && to !== null && to <= from;
}

export function nextSlotId(activityId: string, anchors: Anchor[]): string {
  const prefix = `${activityId}-s`;
  let max = 0;
  for (const anchor of anchors) {
    if (!anchor.id.startsWith(prefix)) continue;
    const value = Number(anchor.id.slice(prefix.length));
    if (Number.isFinite(value) && value > max) max = value;
  }
  return `${prefix}${max + 1}`;
}

export function freeSessionCount(schedule: Schedule): number {
  if (schedule.kind !== 'weekly_count') return 0;
  return Math.max(0, schedule.times - schedule.anchors.length);
}

export function assignSessionDay(schedule: Schedule, activityId: string, day: number): Schedule {
  if (schedule.kind !== 'weekly_count') return schedule;
  if (freeSessionCount(schedule) <= 0) return schedule;
  return {
    ...schedule,
    anchors: [
      ...schedule.anchors,
      { id: nextSlotId(activityId, schedule.anchors), day, start: '', end: '', spansNextDay: false },
    ],
  };
}

export function setSessionClock(schedule: Schedule, slotId: string, start: string, end: string): Schedule {
  if (schedule.kind !== 'weekly_count') return schedule;
  const overnight = spansNextDay(start, end);
  return {
    ...schedule,
    anchors: schedule.anchors.map((anchor) =>
      anchor.id === slotId ? { ...anchor, start, end, spansNextDay: overnight } : anchor,
    ),
  };
}

export function clearSessionClock(schedule: Schedule, slotId: string): Schedule {
  if (schedule.kind !== 'weekly_count') return schedule;
  return {
    ...schedule,
    anchors: schedule.anchors.map((anchor) =>
      anchor.id === slotId ? { ...anchor, start: '', end: '', spansNextDay: false } : anchor,
    ),
  };
}

export function releaseSession(schedule: Schedule, slotId: string): Schedule {
  if (schedule.kind !== 'weekly_count') return schedule;
  return { ...schedule, anchors: schedule.anchors.filter((anchor) => anchor.id !== slotId) };
}

export function moveSessionDay(schedule: Schedule, slotId: string, day: number): Schedule {
  if (schedule.kind !== 'weekly_count') return schedule;
  return {
    ...schedule,
    anchors: schedule.anchors.map((anchor) => (anchor.id === slotId ? { ...anchor, day } : anchor)),
  };
}

export function assignSessionClock(schedule: Schedule, activityId: string, day: number, start: string, end: string): Schedule {
  if (schedule.kind !== 'weekly_count') return moveClockOnDay(schedule, day, start, end);
  const overnight = spansNextDay(start, end);
  const open = schedule.anchors.find((anchor) => anchor.day === day && !isTimedAnchor(anchor));
  if (open) return setSessionClock(schedule, open.id, start, end);
  if (freeSessionCount(schedule) <= 0) {
    const onDay = schedule.anchors.find((anchor) => anchor.day === day);
    if (onDay) return setSessionClock(schedule, onDay.id, start, end);
    return schedule;
  }
  return {
    ...schedule,
    anchors: [
      ...schedule.anchors,
      { id: nextSlotId(activityId, schedule.anchors), day, start, end, spansNextDay: overnight },
    ],
  };
}

export function removeClockDay(schedule: Schedule, day: number): Schedule {
  if (schedule.kind !== 'clock') return schedule;
  const ranges = schedule.ranges.flatMap((range) => {
    const days = range.days.filter((item) => item !== day);
    if (days.length === 0) return [];
    return [{ ...range, days }];
  });
  if (ranges.length === 0) return { kind: 'unset' };
  return { ...schedule, ranges };
}

export function moveClockOnDay(schedule: Schedule, day: number, start: string, end: string): Schedule {
  const overnight = spansNextDay(start, end);
  if (schedule.kind === 'weekly_count') {
    const existing = schedule.anchors.findIndex((anchor) => anchor.day === day && isTimedAnchor(anchor));
    if (existing >= 0) {
      return {
        ...schedule,
        anchors: schedule.anchors.map((anchor, index) =>
          index === existing ? { ...anchor, start, end, spansNextDay: overnight } : anchor,
        ),
      };
    }
    const open = schedule.anchors.find((anchor) => anchor.day === day && !isTimedAnchor(anchor));
    if (open) return setSessionClock(schedule, open.id, start, end);
    if (freeSessionCount(schedule) <= 0) return schedule;
    return {
      ...schedule,
      anchors: [
        ...schedule.anchors,
        { id: nextSlotId('moved', schedule.anchors), day, start, end, spansNextDay: overnight },
      ],
    };
  }
  if (schedule.kind !== 'clock') {
    return { kind: 'clock', ranges: [{ id: `d${day}`, days: [day], start, end, spansNextDay: overnight }] };
  }
  const hit = schedule.ranges.find((range) => range.days.includes(day));
  if (!hit) {
    return {
      ...schedule,
      ranges: [...schedule.ranges, { id: `d${day}`, days: [day], start, end, spansNextDay: overnight }],
    };
  }
  if (hit.days.length === 1) {
    return {
      ...schedule,
      ranges: schedule.ranges.map((range) =>
        range.id === hit.id ? { ...range, start, end, spansNextDay: overnight } : range,
      ),
    };
  }
  return {
    ...schedule,
    ranges: [
      ...schedule.ranges.map((range) =>
        range.id === hit.id ? { ...range, days: range.days.filter((item) => item !== day) } : range,
      ),
      { id: `${hit.id}-${day}`, days: [day], start, end, spansNextDay: overnight },
    ],
  };
}
