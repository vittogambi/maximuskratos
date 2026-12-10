import { describe, expect, it } from 'vitest';
import { scheduleDocToV4, v4ScheduleToDoc } from '../lib/life-schedule-map';
import { gymCountSchedule, workSchedule } from '../app/prototipos/vida/present';

describe('life schedule map', () => {
  it('roundtrips a clock line', () => {
    const v4 = scheduleDocToV4(workSchedule());
    expect(v4.kind).toBe('clock');
    const doc = v4ScheduleToDoc(v4);
    expect(doc.lines[0]).toMatchObject({ kind: 'CLOCK', start: '09:00', end: '17:00' });
  });

  it('keeps remaining gym sessions flexible when one timed anchor exists', () => {
    const doc = v4ScheduleToDoc({
      kind: 'weekly_count',
      times: 3,
      minutesEach: 60,
      daysAllowed: [1, 2, 3, 4, 5],
      moment: 'evening',
      anchors: [{ id: 'g1', day: 1, start: '18:00', end: '19:00', spansNextDay: false }],
    });
    expect(doc.lines.some((line) => line.kind === 'CLOCK' && line.start === '18:00')).toBe(true);
    expect(doc.lines.some((line) => line.kind === 'COUNT' && line.count === 2)).toBe(true);
    expect(gymCountSchedule().lines[0].kind).toBe('COUNT');
  });
});
