import type { Activity } from '@/lib/life/model';
import { DAY_MINUTES, parseClock, scheduleContribution, type ConflictPair, type Span } from '@/lib/life/time';

export type PlacedBlock = {
  activity: Activity;
  span: Span;
  top: number;
  height: number;
};

export function firstBusyDay(activities: Activity[], fallback = 1): number {
  for (const day of [1, 2, 3, 4, 5, 6, 7]) {
    if (blocksOnDay(activities, day).length > 0) return day;
  }
  return fallback;
}

export function blocksOnDay(
  activities: Activity[],
  day: number,
  options?: { includeCarried?: boolean; carryInIds?: ReadonlySet<string> },
): PlacedBlock[] {
  const includeCarried = options?.includeCarried !== false;
  return activities
    .filter((activity) => activity.incorporation === 'INCORPORATED')
    .flatMap((activity) =>
      scheduleContribution(activity)
        .spans.filter((span) => {
          if (span.day !== day) return false;
          if (!span.carriedFromPreviousWeek) return true;
          if (!includeCarried) return false;
          if (!options?.carryInIds) return true;
          return Boolean(span.sourceId && options.carryInIds.has(span.sourceId));
        })
        .map((span) => ({
          activity,
          span,
          top: (span.start / DAY_MINUTES) * 100,
          height: Math.max(2.2, ((span.end - span.start) / DAY_MINUTES) * 100),
        })),
    )
    .sort((a, b) => a.span.start - b.span.start);
}

export function mondayCarryBlocks(
  activities: Activity[],
  carry: Array<{ id: string; activityId: string; end: string | null }>,
): PlacedBlock[] {
  const byId = new Map(activities.map((row) => [row.id, row]));
  const blocks: PlacedBlock[] = [];
  for (const session of carry) {
    const activity = byId.get(session.activityId);
    const end = session.end ? parseClock(session.end) ?? 0 : 0;
    if (!activity || end <= 0) continue;
    blocks.push({
      activity,
      span: {
        day: 1,
        start: 0,
        end,
        activityId: activity.id,
        sourceId: session.id,
        carriedFromPreviousWeek: true,
      },
      top: 0,
      height: Math.max(2.2, (end / DAY_MINUTES) * 100),
    });
  }
  return blocks;
}

export function clockLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export function conflictRange(activities: Activity[], pair: ConflictPair): { start: number; end: number } | null {
  const blocks = blocksOnDay(activities, pair.day);
  const left = blocks.filter((block) => block.activity.id === pair.a);
  const right = blocks.filter((block) => block.activity.id === pair.b);
  let best: { start: number; end: number } | null = null;
  for (const a of left) {
    for (const b of right) {
      const start = Math.max(a.span.start, b.span.start);
      const end = Math.min(a.span.end, b.span.end);
      if (end <= start) continue;
      if (!best || end - start > best.end - best.start) best = { start, end };
    }
  }
  return best;
}
