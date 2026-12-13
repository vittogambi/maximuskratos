import { describe, expect, it } from 'vitest';
import { activityFromSuggestion, suggestionByKey } from '../app/prototipos/vida/v4/catalog';
import type { Activity } from '../app/prototipos/vida/v4/model';
import { analyzeWeek, excessMinutes, remainingMinutes, WEEK_MINUTES, weekLoadMinutes } from '../app/prototipos/vida/v4/time';

function fromCatalog(key: string, patch: Partial<Activity> = {}): Activity {
  const suggestion = suggestionByKey(key);
  if (!suggestion) throw new Error(key);
  return { ...activityFromSuggestion(suggestion, key, 'INCORPORATED'), ...patch };
}

describe('analyzeWeek load vs 10080', () => {
  it('uses union of clock plus untimed estimate for the original seven-hour sleep case', () => {
    const activities = [
      fromCatalog('sleep', {
        configured: true,
        schedule: {
          kind: 'clock',
          ranges: [{ id: 's', days: [1, 2, 3, 4, 5, 6, 7], start: '09:00', end: '18:00', spansNextDay: false }],
        },
      }),
      fromCatalog('recover', {
        configured: true,
        schedule: { kind: 'weekly_count', times: 3, minutesEach: 300, daysAllowed: [], moment: null, anchors: [] },
      }),
      fromCatalog('selfcare', {
        configured: true,
        schedule: { kind: 'duration', days: [1, 2, 3, 4, 5, 6, 7], minutes: 30 },
      }),
    ];
    const report = analyzeWeek(activities);
    expect(weekLoadMinutes(report)).toBe(81 * 60 + 30);
    expect(remainingMinutes(report)).toBe(WEEK_MINUTES - (81 * 60 + 30));
    expect(excessMinutes(report)).toBe(0);
  });

  it('counts a compatible hour once in the load and still names both activities', () => {
    const work = fromCatalog('work', {
      id: 'work',
      configured: true,
      exclusive: true,
      compatibleWith: ['gym'],
      schedule: {
        kind: 'clock',
        ranges: [{ id: 'w', days: [1], start: '18:00', end: '19:00', spansNextDay: false }],
      },
    });
    const gym = fromCatalog('gym', {
      id: 'gym',
      configured: true,
      exclusive: true,
      compatibleWith: ['work'],
      schedule: {
        kind: 'clock',
        ranges: [{ id: 'g', days: [1], start: '18:00', end: '19:00', spansNextDay: false }],
      },
    });
    const report = analyzeWeek([work, gym]);
    expect(report.occupiedMinutes).toBe(60);
    expect(report.summedMinutes).toBe(120);
    expect(weekLoadMinutes(report)).toBe(60);
    expect(report.sharedMinutes).toBe(60);
    expect(report.byActivity.work.reserved).toBe(60);
    expect(report.byActivity.gym.reserved).toBe(60);
  });

  it('counts 10:00-12:00 with 11:00-13:00 as 4 h gross, 3 h occupied and 1 h shared', () => {
    const work = fromCatalog('work', {
      id: 'work',
      configured: true,
      exclusive: true,
      compatibleWith: ['gym'],
      schedule: {
        kind: 'clock',
        ranges: [{ id: 'w', days: [1], start: '10:00', end: '12:00', spansNextDay: false }],
      },
    });
    const gym = fromCatalog('gym', {
      id: 'gym',
      configured: true,
      exclusive: true,
      compatibleWith: ['work'],
      schedule: {
        kind: 'clock',
        ranges: [{ id: 'g', days: [1], start: '11:00', end: '13:00', spansNextDay: false }],
      },
    });
    const report = analyzeWeek([work, gym]);
    expect(report.summedMinutes).toBe(4 * 60);
    expect(report.occupiedMinutes).toBe(3 * 60);
    expect(report.sharedMinutes).toBe(60);
    expect(report.conflictMinutes).toBe(0);
  });

  it('marks 8 h of excess for 56 h sleep, 40 h work and 80 h flexible', () => {
    const activities = [
      fromCatalog('sleep', {
        configured: true,
        schedule: {
          kind: 'clock',
          ranges: [{ id: 's', days: [1, 2, 3, 4, 5, 6, 7], start: '23:00', end: '07:00', spansNextDay: true }],
        },
      }),
      fromCatalog('work', {
        configured: true,
        schedule: {
          kind: 'clock',
          ranges: [{ id: 'w', days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', spansNextDay: false }],
        },
      }),
      fromCatalog('read', {
        configured: true,
        schedule: { kind: 'weekly_hours', minutes: 80 * 60 },
      }),
    ];
    const report = analyzeWeek(activities);
    expect(weekLoadMinutes(report)).toBe(176 * 60);
    expect(excessMinutes(report)).toBe(8 * 60);
    expect(remainingMinutes(report)).toBe(0);
  });

  it('treats 168 h exactly as full, without excess', () => {
    const activities = [
      fromCatalog('sleep', {
        configured: true,
        schedule: { kind: 'weekly_hours', minutes: WEEK_MINUTES },
      }),
    ];
    const report = analyzeWeek(activities);
    expect(weekLoadMinutes(report)).toBe(WEEK_MINUTES);
    expect(excessMinutes(report)).toBe(0);
    expect(remainingMinutes(report)).toBe(0);
  });
});
