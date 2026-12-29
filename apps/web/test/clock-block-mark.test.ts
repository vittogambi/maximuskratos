import { describe, expect, it } from 'vitest';
import { clockBlockMark } from '@/features/week/calendar/WeekSurface';

describe('clockBlockMark', () => {
  const marks = {
    'thu-night': 'DONE' as const,
    'sleep:2026-12-24': 'DONE' as const,
    'sleep:2026-12-25': 'SKIPPED' as const,
  };

  it('keeps the morning continuation on the session that started the night before', () => {
    expect(
      clockBlockMark(marks, {
        sourceId: 'thu-night',
        activityId: 'sleep',
        iso: '2026-12-25',
        piece: 'until',
      }),
    ).toBe('DONE');
  });

  it('does not paint the morning continuation with the next night of the same day', () => {
    expect(
      clockBlockMark(
        { 'sleep:2026-12-25': 'DONE' },
        {
          sourceId: 'thu-night',
          activityId: 'sleep',
          iso: '2026-12-25',
          piece: 'until',
        },
      ),
    ).toBeUndefined();
  });

  it('marks the night piece from the session day', () => {
    expect(
      clockBlockMark(marks, {
        activityId: 'sleep',
        iso: '2026-12-24',
        piece: 'from',
      }),
    ).toBe('DONE');
  });
});
