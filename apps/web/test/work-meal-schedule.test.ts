import { describe, expect, it } from 'vitest';
import type { Activity, ClockRange } from '@/lib/life/model';
import { computeWorkPausePreview, detectWorkMealIntersection } from '@/features/foundation/work-meal-schedule';

function makeAct(id: string, name: string, type: Activity['type'], ranges: ClockRange[]): Activity {
  return {
    id,
    catalogKey: type === 'work' ? 'work' : 'eat',
    name,
    type,
    reviewGroup: type === 'work' ? 'work_study' : 'rest_care',
    placement: 'flex',
    role: 'life',
    commitment: 'REQUIRED',
    tracking: 'NONE',
    incorporation: 'INCORPORATED',
    schedule: ranges.length > 0 ? { kind: 'clock', ranges } : { kind: 'duration', days: [1, 2, 3, 4, 5], minutes: 60 },
    exclusive: true,
    compatibleWith: [],
    territory: null,
    configured: true,
  };
}

describe('work-meal-schedule (H3)', () => {
  it('splits Mon-Fri 09:00-17:00 work around Mon-Fri 13:00-14:00 meal into 7h/day effective work + 1h meal = 40h joint clock', () => {
    const workRanges: ClockRange[] = [{ id: 'w1', days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', spansNextDay: false }];
    const mealRanges: ClockRange[] = [{ id: 'm1', days: [1, 2, 3, 4, 5], start: '13:00', end: '14:00', spansNextDay: false }];

    const preview = computeWorkPausePreview(workRanges, mealRanges);
    expect(preview.canSplit).toBe(true);
    expect(preview.originalWorkMinutesWeekly).toBe(40 * 60);
    expect(preview.effectiveWorkMinutesWeekly).toBe(35 * 60);
    expect(preview.mealMinutesOnAffectedDaysWeekly).toBe(5 * 60);
    expect(preview.jointClockMinutesWeekly).toBe(40 * 60);
    expect(preview.splitRanges).toHaveLength(2);
    expect(preview.splitRanges[0]).toMatchObject({ start: '09:00', end: '13:00', days: [1, 2, 3, 4, 5], label: 'Mañana' });
    expect(preview.splitRanges[1]).toMatchObject({ start: '14:00', end: '17:00', days: [1, 2, 3, 4, 5], label: 'Tarde' });
  });

  it('only splits Wednesday when meal is only on Wednesday (days without overlap stay intact)', () => {
    const workRanges: ClockRange[] = [{ id: 'w1', days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', spansNextDay: false }];
    const mealRanges: ClockRange[] = [{ id: 'm1', days: [3], start: '13:00', end: '14:00', spansNextDay: false }];

    const preview = computeWorkPausePreview(workRanges, mealRanges);
    expect(preview.affectedDays).toEqual([3]);
    expect(preview.effectiveWorkMinutesWeekly).toBe(39 * 60);
    expect(preview.splitRanges).toHaveLength(3);
    expect(preview.splitRanges.some((r) => r.start === '09:00' && r.end === '17:00' && r.days.join(',') === '1,2,4,5')).toBe(true);
    expect(preview.splitRanges.some((r) => r.start === '09:00' && r.end === '13:00' && r.days.join(',') === '3')).toBe(true);
    expect(preview.splitRanges.some((r) => r.start === '14:00' && r.end === '17:00' && r.days.join(',') === '3')).toBe(true);
  });

  it('does NOT detect overlap when meal is outside work hours (17:00-18:00) or flexible without clock', () => {
    const work = makeAct('w', 'Trabajo', 'work', [{ id: 'w1', days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', spansNextDay: false }]);
    const mealOutside = makeAct('m', 'Comidas', 'food', [{ id: 'm1', days: [1, 2, 3, 4, 5], start: '17:00', end: '18:00', spansNextDay: false }]);
    const mealFlex = makeAct('m2', 'Comidas', 'food', []);

    expect(detectWorkMealIntersection(work, work.schedule.kind === 'clock' ? work.schedule.ranges : [], [work, mealOutside])).toBeNull();
    expect(detectWorkMealIntersection(work, work.schedule.kind === 'clock' ? work.schedule.ranges : [], [work, mealFlex])).toBeNull();
  });

  it('detects intersection regardless of whether Work or Meals is configured first', () => {
    const workRanges: ClockRange[] = [{ id: 'w1', days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', spansNextDay: false }];
    const mealRanges: ClockRange[] = [{ id: 'm1', days: [1, 2, 3, 4, 5], start: '13:00', end: '14:00', spansNextDay: false }];
    const work = makeAct('w', 'Trabajo', 'work', workRanges);
    const meal = makeAct('m', 'Comidas', 'food', mealRanges);

    const fromWork = detectWorkMealIntersection(work, workRanges, [work, meal]);
    const fromMeal = detectWorkMealIntersection(meal, mealRanges, [work, meal]);
    expect(fromWork?.intersection.overlapMinutesWeekly).toBe(300);
    expect(fromMeal?.intersection.overlapMinutesWeekly).toBe(300);
  });
});
