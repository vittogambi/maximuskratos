import { describe, expect, it } from 'vitest';
import { activityFromSuggestion, suggestionByKey } from '@/app/prototipos/vida/v4/catalog';
import { analyzeWeek, excessMinutes, remainingMinutes, weekLoadMinutes, WEEK_MINUTES } from '@/app/prototipos/vida/v4/time';
import { applySchedule, clockSchedule, rangeMinutes } from '@/app/prototipos/experiencia/experience-model';

describe('experience prototype math', () => {
  it('counts a 23:00 to 07:00 night as 8 hours, including the midnight crossing', () => {
    expect(rangeMinutes('23:00', '07:00')).toBe(8 * 60);
    expect(rangeMinutes('22:00', '06:00')).toBe(8 * 60);
  });

  it('puts seven nights inside the 168 hour week without calling the rest free time', () => {
    const suggestion = suggestionByKey('sleep');
    expect(suggestion).toBeTruthy();
    const sleep = applySchedule(
      activityFromSuggestion(suggestion!, 'sleep', 'INCORPORATED'),
      clockSchedule([1, 2, 3, 4, 5, 6, 7], '23:00', '07:00'),
    );
    const report = analyzeWeek([sleep]);
    expect(weekLoadMinutes(report)).toBe(56 * 60);
    expect(remainingMinutes(report)).toBe(WEEK_MINUTES - 56 * 60);
    expect(excessMinutes(report)).toBe(0);
  });
});
