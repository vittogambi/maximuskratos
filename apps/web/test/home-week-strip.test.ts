import { describe, expect, it } from 'vitest';
import { homeWeekStrip } from '@/lib/home-week-strip';
import type { MatrixPlan } from '@/lib/journey-api';

function plan(week: MatrixPlan['week']): MatrixPlan {
  return {
    id: 'p1',
    title: 'Plan',
    stage: 'ACTIVE',
    isFocus: true,
    nextOccasion: null,
    week,
  };
}

describe('homeWeekStrip', () => {
  it('returns null for empty week activity', () => {
    expect(
      homeWeekStrip(
        plan({
          done: 0,
          notDone: 0,
          noInformation: 0,
          excepted: 0,
          dueUnmarked: 0,
          upcoming: 0,
          percent: null,
          percentReason: 'OPEN_WEEK',
        }),
        '2026-10-26',
      ),
    ).toBeNull();
  });

  it('shows only upcoming and due unmarked as por delante', () => {
    const strip = homeWeekStrip(
      plan({
        done: 0,
        notDone: 0,
        noInformation: 0,
        excepted: 0,
        dueUnmarked: 1,
        upcoming: 2,
        percent: null,
        percentReason: 'OPEN_WEEK',
      }),
      '2026-10-26',
    );
    expect(strip?.items).toHaveLength(1);
    expect(strip?.items[0]?.count).toBe(3);
    expect(strip?.items[0]?.label).toBe('por delante');
  });

  it('omits zero counts and uses singular labels', () => {
    const strip = homeWeekStrip(
      plan({
        done: 1,
        notDone: 0,
        noInformation: 1,
        excepted: 0,
        dueUnmarked: 0,
        upcoming: 0,
        percent: null,
        percentReason: 'NO_INFORMATION',
      }),
      '2026-10-26',
    );
    expect(strip?.items.map((item) => item.label)).toEqual(['hecha', 'sin registro']);
  });

  it('uses plural labels', () => {
    const strip = homeWeekStrip(
      plan({
        done: 2,
        notDone: 1,
        noInformation: 0,
        excepted: 0,
        dueUnmarked: 0,
        upcoming: 0,
        percent: null,
        percentReason: 'OPEN_WEEK',
      }),
      '2026-10-26',
    );
    expect(strip?.items[0]?.label).toBe('hechas');
    expect(strip?.items[1]?.label).toBe('no hecha');
  });

  it('formats period from weekStart', () => {
    const strip = homeWeekStrip(
      plan({
        done: 1,
        notDone: 0,
        noInformation: 0,
        excepted: 0,
        dueUnmarked: 0,
        upcoming: 0,
        percent: null,
        percentReason: 'OPEN_WEEK',
      }),
      '2026-10-26',
    );
    expect(strip?.period).toBe('Semana del 26 oct a 1 nov');
  });
});
