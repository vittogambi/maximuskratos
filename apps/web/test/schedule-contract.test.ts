import { describe, expect, it } from 'vitest';
import { emptyState } from '../app/prototipos/vida/v4/model';
import { inspectCountTimes, inspectSchedule, parseHoursInput, parseIntegerInput } from '../app/prototipos/vida/v4/schedule-contract';
import { stateToPayload } from '../app/prototipos/vida/draft-map';

describe('schedule contract inputs', () => {
  it('keeps empty, 32 and 3.5 distinct instead of coercing them', () => {
    expect(parseIntegerInput('')).toEqual({ kind: 'empty' });
    expect(parseIntegerInput('  ')).toEqual({ kind: 'empty' });
    expect(parseIntegerInput('32')).toEqual({ kind: 'number', value: 32 });
    expect(parseIntegerInput('3.5')).toEqual({ kind: 'invalid', reason: 'not_integer' });
    expect(parseIntegerInput('-1')).toEqual({ kind: 'invalid', reason: 'negative' });
    expect(parseIntegerInput('0')).toEqual({ kind: 'number', value: 0 });
    expect(inspectCountTimes('').status).toBe('incomplete');
    expect(inspectCountTimes('0').status).toBe('incomplete');
    expect(inspectCountTimes('1').status).toBe('valid');
    expect(inspectCountTimes('21').status).toBe('valid');
    expect(inspectCountTimes('22').status).toBe('invalid');
    expect(inspectCountTimes('32').status).toBe('invalid');
    expect(inspectCountTimes('32').issue?.value).toBe(32);
    expect(inspectCountTimes('3.5').status).toBe('invalid');
  });

  it('accepts exact hour decimals and rejects non-representable ones', () => {
    expect(parseHoursInput('1.5')).toEqual({ kind: 'minutes', minutes: 90 });
    expect(parseHoursInput('')).toEqual({ kind: 'empty' });
    expect(parseHoursInput('1.01')).toEqual({ kind: 'invalid' });
  });

  it('treats weekly_count 32 as invalid even with 32 timed anchors', () => {
    const inspected = inspectSchedule({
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
    expect(inspected.issues.some((issue) => issue.field === 'times')).toBe(true);
  });

  it('keeps times 0 as incomplete, not invalid', () => {
    expect(
      inspectSchedule({
        kind: 'weekly_count',
        times: 0,
        minutesEach: 0,
        daysAllowed: [],
        moment: null,
        anchors: [],
      }).status,
    ).toBe('incomplete');
  });

  it('preserves a selected day without inventing a clock', () => {
    expect(
      inspectSchedule({
        kind: 'clock',
        ranges: [{ id: 'r', days: [1, 2, 3], start: '', end: '', spansNextDay: false }],
      }).status,
    ).toBe('incomplete');
  });

  it('does not PUT an empty clock from the sleep editor', () => {
    const payload = stateToPayload(
      {
        ...emptyState(),
        activities: [
          {
            id: 'sleep',
            catalogKey: 'sleep',
            name: 'Dormir',
            type: 'sleep',
            reviewGroup: 'rest_care',
            placement: 'pillar',
            role: 'rest',
            commitment: 'NON_NEGOTIABLE',
            tracking: 'NONE',
            incorporation: 'INCORPORATED',
            schedule: {
              kind: 'clock',
              ranges: [{ id: 'r', days: [1, 2, 3, 4, 5, 6, 7], start: '', end: '', spansNextDay: false }],
            },
            exclusive: true,
            compatibleWith: [],
            territory: null,
            configured: false,
            existingActivityId: null,
          },
        ],
      },
      null,
    );
    expect(payload.activities[0]?.schedule).toEqual({ kind: 'unset' });
    expect(payload.activities[0]?.configured).toBe(false);
  });

  it('keeps WINDOW as window instead of hours', () => {
    const inspected = inspectSchedule({
      kind: 'window',
      days: [1, 2, 3, 4, 5],
      windowStart: '08:00',
      windowEnd: '12:00',
      durationMin: 60,
      anchor: null,
    });
    expect(inspected.status).toBe('valid');
  });

  it('accepts duration 1, 300, 720 and 1440 minutes and rejects 1441', () => {
    const days = [1, 2, 3];
    for (const minutes of [1, 300, 720, 1440]) {
      expect(inspectSchedule({ kind: 'duration', days, minutes }).status).toBe('valid');
    }
    expect(inspectSchedule({ kind: 'duration', days, minutes: 1441 }).status).toBe('invalid');
  });

  it('rejects CLOCK 24:00 and equal start and end, and accepts 00:00–23:59 and overnight', () => {
    expect(
      inspectSchedule({
        kind: 'clock',
        ranges: [{ id: 'r', days: [1], start: '24:00', end: '07:00', spansNextDay: true }],
      }).status,
    ).toBe('invalid');
    expect(
      inspectSchedule({
        kind: 'clock',
        ranges: [{ id: 'r', days: [1], start: '09:00', end: '09:00', spansNextDay: false }],
      }).status,
    ).toBe('invalid');
    expect(
      inspectSchedule({
        kind: 'clock',
        ranges: [{ id: 'r', days: [1], start: '00:00', end: '23:59', spansNextDay: false }],
      }).status,
    ).toBe('valid');
    expect(
      inspectSchedule({
        kind: 'clock',
        ranges: [{ id: 'r', days: [7], start: '22:00', end: '06:00', spansNextDay: true }],
      }).status,
    ).toBe('valid');
  });

  it('treats metric without a target as incomplete and with a target as valid', () => {
    expect(
      inspectSchedule({
        kind: 'metric',
        unit: 'ml',
        aggregation: 'sum',
        targetOp: null,
        targetValue: null,
      }).status,
    ).toBe('incomplete');
    expect(
      inspectSchedule({
        kind: 'metric',
        unit: 'ml',
        aggregation: 'sum',
        targetOp: 'at_least',
        targetValue: 2000,
      }).status,
    ).toBe('valid');
  });

  it('rejects more COUNT anchors than the declared frequency', () => {
    const inspected = inspectSchedule({
      kind: 'weekly_count',
      times: 2,
      minutesEach: 60,
      daysAllowed: [],
      moment: null,
      anchors: [
        { id: 'a', day: 1, start: '08:00', end: '09:00', spansNextDay: false },
        { id: 'b', day: 2, start: '08:00', end: '09:00', spansNextDay: false },
        { id: 'c', day: 3, start: '', end: '', spansNextDay: false },
      ],
    });
    expect(inspected.status).toBe('invalid');
    expect(inspected.issues.some((issue) => issue.code === 'COUNT_ANCHORS')).toBe(true);
  });
});
