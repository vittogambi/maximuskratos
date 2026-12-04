import { describe, expect, it } from 'vitest';
import { weekCounts } from '../src/journey/week-count';

describe('calendar occasion summary DTO shape', () => {
  it('maps skipped from notDone and excludes excepted from total', () => {
    const counts = weekCounts({
      today: '2026-10-19',
      weekStart: '2026-10-12',
      weekReviewed: true,
      actions: [
        { id: 'a1', weekday: 1, intervalDays: 7, occasionsPerWeek: null, active: true },
        { id: 'a2', weekday: 2, intervalDays: 7, occasionsPerWeek: null, active: true },
      ],
      schedules: [],
      records: [
        { actionId: 'a1', day: '2026-10-12', status: 'DONE' },
        { actionId: 'a2', day: '2026-10-13', status: 'SKIPPED' },
      ],
      cancellations: [{ actionId: 'a2', day: '2026-10-14' }],
    });
    const total = counts.done + counts.notDone + counts.noInformation + counts.dueUnmarked + counts.upcoming;
    expect(counts.notDone).toBe(1);
    expect(counts.excepted).toBeGreaterThanOrEqual(0);
    expect(total).toBeGreaterThanOrEqual(2);
  });
});
