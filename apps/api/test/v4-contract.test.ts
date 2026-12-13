import { describe, expect, it } from 'vitest';
import { LifeError } from '../src/journey/life/errors';
import { evaluateDraft, parseDraftPayload } from '../src/journey/life/foundation-draft';
import { inspectV4Schedule, throwIfInvalidSchedule } from '../src/journey/life/v4-contract';

describe('v4 contract on the API', () => {
  it('rejects COUNT 32 before the bridge with field details', () => {
    try {
      throwIfInvalidSchedule('recover', {
        kind: 'weekly_count',
        times: 32,
        minutesEach: 300,
        daysAllowed: [],
        moment: null,
        anchors: [],
      });
      throw new Error('expected throw');
    } catch (error) {
      expect(error).toBeInstanceOf(LifeError);
      expect((error as LifeError).details).toMatchObject({ activityId: 'recover', field: 'times', value: 32 });
    }
  });

  it('rejects a total of 32 even when every session is already a clock anchor', () => {
    const inspected = inspectV4Schedule({
      kind: 'weekly_count',
      times: 32,
      minutesEach: 60,
      daysAllowed: [],
      moment: null,
      anchors: Array.from({ length: 32 }, (_, index) => ({
        id: `a${index}`,
        day: (index % 7) + 1,
        start: '08:00',
        end: '09:00',
        spansNextDay: false,
      })),
    });
    expect(inspected.status).toBe('invalid');
  });

  it('loads times 0 as incomplete without throwing', () => {
    const parsed = parseDraftPayload({
      step: 2,
      activities: [
        {
          id: 'recover',
          catalogKey: 'recover',
          name: 'Recuperación',
          typeKey: 'sleep',
          role: 'life',
          incorporation: 'INCORPORATED',
          exclusive: true,
          compatibleWith: [],
          configured: false,
          existingActivityId: null,
          schedule: { kind: 'weekly_count', times: 0, minutesEach: 0, daysAllowed: [], moment: null, anchors: [] },
        },
      ],
      metrics: [],
      skippedGroups: [],
    });
    expect(() => evaluateDraft(parsed)).not.toThrow();
    expect(inspectV4Schedule(parsed.activities[0].schedule).status).toBe('incomplete');
  });

  it('rejects CLOCK start 24:00 and duration 1441', () => {
    expect(
      inspectV4Schedule({
        kind: 'clock',
        ranges: [{ id: 'r', days: [1], start: '24:00', end: '07:00', spansNextDay: true }],
      }).status,
    ).toBe('invalid');
    expect(inspectV4Schedule({ kind: 'duration', days: [1], minutes: 1441 }).status).toBe('invalid');
    expect(inspectV4Schedule({ kind: 'duration', days: [1], minutes: 1440 }).status).toBe('valid');
  });

  it('accepts overnight 22:00–06:00 and 00:00–23:59', () => {
    expect(
      inspectV4Schedule({
        kind: 'clock',
        ranges: [{ id: 'r', days: [7, 1], start: '22:00', end: '06:00', spansNextDay: true }],
      }).status,
    ).toBe('valid');
    expect(
      inspectV4Schedule({
        kind: 'clock',
        ranges: [{ id: 'r', days: [1], start: '00:00', end: '23:59', spansNextDay: false }],
      }).status,
    ).toBe('valid');
  });
});
