import { describe, expect, it } from 'vitest';
import { scheduleDraftConflicts } from '@/lib/life/schedule-conflicts';
import type { TemplateActivity } from '@/lib/life/life-types';

function row(id: string, title: string, clock: { days: number[]; start: string; end: string }): TemplateActivity {
  return {
    id,
    catalogKey: null,
    archivedAt: null,
    lineKeys: ['l1'],
    policyRevision: 1,
    policy: {
      id: `p-${id}`,
      title,
      typeKey: 'work',
      commitment: 'DESIRED',
      tracking: 'NONE',
      incorporation: 'INCORPORATED',
      exclusive: true,
      territory: null,
      effectiveFrom: '2020-01-01',
      effectiveTo: null,
      schedule: {
        version: 1,
        lines: [
          {
            key: 'l1',
            kind: 'CLOCK',
            days: clock.days,
            start: clock.start,
            end: clock.end,
            spansNextDay: false,
          },
        ],
      },
    },
    figures: { reservedMinutes: 60, estimatedMinutes: 0, totalMinutes: 60 },
  };
}

describe('scheduleDraftConflicts', () => {
  it('detects overlapping clock blocks on the same day', () => {
    const activities = [row('a', 'Trabajo', { days: [1], start: '09:00', end: '10:00' }), row('b', 'Correr', { days: [1], start: '09:30', end: '10:30' })];
    const draft = {
      title: 'Correr',
      commitment: 'DESIRED',
      tracking: 'NONE',
      incorporation: 'INCORPORATED' as const,
      schedule: activities[1]!.policy!.schedule,
    };
    const conflicts = scheduleDraftConflicts(activities, 'b', draft);
    expect(conflicts.length).toBeGreaterThan(0);
    expect(conflicts.some((pair) => (pair.a === 'a' && pair.b === 'b') || (pair.a === 'b' && pair.b === 'a'))).toBe(true);
  });

  it('ignores flexible count lines without clock reservation', () => {
    const activities = [row('a', 'Trabajo', { days: [1], start: '09:00', end: '10:00' })];
    const draft = {
      title: 'Lectura',
      commitment: 'DESIRED',
      tracking: 'NONE',
      incorporation: 'INCORPORATED' as const,
      schedule: {
        version: 1 as const,
        lines: [
          {
            key: 'l1',
            kind: 'COUNT' as const,
            count: 3,
            minutesEach: 45,
            dayConstraint: 'ANY' as const,
            days: [],
            moment: null,
          },
        ],
      },
    };
    expect(scheduleDraftConflicts(activities, 'x', draft)).toHaveLength(0);
  });
});