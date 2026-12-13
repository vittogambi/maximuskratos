import { describe, expect, it } from 'vitest';
import { activityFromSuggestion, suggestionByKey } from '../app/prototipos/vida/v4/catalog';
import type { Activity } from '../app/prototipos/vida/v4/model';
import { distributeFinding, projectAgenda, sleepClockOverlap, sleepNightIssues, sleepRangeSummary } from '../app/prototipos/vida/v4/agenda';
import { setSessionClock } from '../app/prototipos/vida/v4/schedule-edit';
import { analyzeWeek } from '../app/prototipos/vida/v4/time';

function fromCatalog(key: string, patch: Partial<Activity> = {}): Activity {
  const suggestion = suggestionByKey(key);
  if (!suggestion) throw new Error(key);
  return { ...activityFromSuggestion(suggestion, key, 'INCORPORATED'), configured: true, ...patch };
}

const ALL = [1, 2, 3, 4, 5, 6, 7];
const WEEKDAYS = [1, 2, 3, 4, 5];

function reference(): Activity[] {
  return [
    fromCatalog('sleep', {
      id: 'sleep',
      schedule: {
        kind: 'clock',
        ranges: [{ id: 'sleep-r', days: ALL, start: '23:00', end: '07:00', spansNextDay: true }],
      },
    }),
    fromCatalog('work', {
      id: 'work',
      schedule: {
        kind: 'clock',
        ranges: [{ id: 'work-r', days: WEEKDAYS, start: '09:00', end: '18:00', spansNextDay: false }],
      },
    }),
    fromCatalog('commute', { id: 'commute', schedule: { kind: 'weekly_hours', minutes: 6 * 60 } }),
    fromCatalog('eat', { id: 'eat', schedule: { kind: 'duration', days: ALL, minutes: 60 } }),
    fromCatalog('gym', {
      id: 'gym',
      schedule: {
        kind: 'weekly_count',
        times: 3,
        minutesEach: 60,
        daysAllowed: WEEKDAYS,
        moment: null,
        anchors: [{ id: 'gym-1', day: 1, start: '', end: '', spansNextDay: false }],
      },
    }),
    fromCatalog('football', {
      id: 'football',
      schedule: {
        kind: 'weekly_count',
        times: 1,
        minutesEach: 90,
        daysAllowed: [],
        moment: null,
        anchors: [],
      },
    }),
    fromCatalog('cook', { id: 'cook', schedule: { kind: 'duration', days: ALL, minutes: 45 } }),
    fromCatalog('family', { id: 'family', schedule: { kind: 'weekly_hours', minutes: 6 * 60 } }),
  ];
}

describe('projectAgenda reference routine', () => {
  const activities = reference();
  const report = analyzeWeek(activities);
  const agenda = projectAgenda(activities, report);
  const monday = agenda.days[0];
  const tuesday = agenda.days[1];

  it('keeps Monday clock, open time and the undescribed remainder apart', () => {
    expect(monday.clockedMinutes).toBe(17 * 60);
    expect(monday.openMinutes).toBe(2 * 60 + 45);
    expect(monday.outsideClockMinutes).toBe(7 * 60);
    expect(monday.undescribedMinutes).toBe(4 * 60 + 15);
    expect(monday.clock.map((row) => row.label)).toEqual(['Hasta las 07:00', '09:00 a 18:00', 'Desde las 23:00']);
    expect(monday.clock.filter((row) => row.activityId === 'sleep').map((row) => row.sourceId)).toEqual(['sleep-r', 'sleep-r']);
    expect(monday.clock.some((row) => row.label.includes('24:00'))).toBe(false);
    expect(monday.open.map((row) => row.activityId)).toEqual(['eat', 'gym', 'cook']);
    expect(monday.open.some((row) => row.activityId === 'commute' || row.activityId === 'family')).toBe(false);
  });

  it('does not print weekly totals as Tuesday load', () => {
    expect(tuesday.openMinutes).toBe(60 + 45);
    expect(tuesday.open.map((row) => row.activityId)).toEqual(['eat', 'cook']);
    for (const day of agenda.days) {
      expect(day.open.find((row) => row.activityId === 'eat')?.minutes ?? 0).not.toBe(7 * 60);
      expect(day.open.find((row) => row.activityId === 'cook')?.minutes ?? 0).not.toBe(5 * 60 + 15);
    }
  });

  it('lists only what still has no day, once', () => {
    expect(agenda.pendingCounts.map((row) => [row.activityId, row.sessionCount, row.minutes])).toEqual([
      ['gym', 2, 2 * 60],
      ['football', 1, 90],
    ]);
    expect(agenda.weeklyHours.map((row) => [row.activityId, row.minutes])).toEqual([
      ['commute', 6 * 60],
      ['family', 6 * 60],
    ]);
    expect(agenda.pendingMinutes).toBe(15 * 60 + 30);
    expect(agenda.clockedMinutes).toBe(101 * 60);
    expect(agenda.unscheduledMinutes).toBe(28 * 60 + 45);
    expect(agenda.describedMinutes).toBe(129 * 60 + 45);
    expect(agenda.undescribedMinutes).toBe(38 * 60 + 15);
    expect(agenda.outsideClockMinutes).toBe(67 * 60);
    expect(agenda.outsideClockMinutes).not.toBe(agenda.undescribedMinutes);
  });

  it('moves one gym session onto the clock without changing the week total', () => {
    const gym = activities.find((row) => row.id === 'gym');
    if (!gym || gym.schedule.kind !== 'weekly_count') throw new Error('gym');
    const next = activities.map((row) =>
      row.id === 'gym' ? { ...row, schedule: setSessionClock(gym.schedule, 'gym-1', '19:00', '20:00') } : row,
    );
    const moved = projectAgenda(next);
    expect(moved.describedMinutes).toBe(agenda.describedMinutes);
    expect(moved.clockedMinutes).toBe(102 * 60);
    expect(moved.unscheduledMinutes).toBe(27 * 60 + 45);
    expect(moved.days[0].open.some((row) => row.activityId === 'gym')).toBe(false);
    expect(moved.days[0].clock.some((row) => row.activityId === 'gym' && row.sourceId === 'gym-1')).toBe(true);
    expect(moved.pendingCounts.find((row) => row.activityId === 'gym')?.sessionCount).toBe(2);
    const undone = projectAgenda(activities);
    expect(undone.clockedMinutes).toBe(101 * 60);
    expect(undone.days[0].open.some((row) => row.sourceId === 'gym-1')).toBe(true);
  });

  it('names the sessions that still have no day', () => {
    expect(distributeFinding(agenda)?.text).toBe('Te quedan 2 sesiones de Gimnasio y 1 de Fútbol sin día.');
  });
});

describe('sleep nights', () => {
  it('names the night each hour belongs to and leaves missing nights empty', () => {
    const ranges = [
      { id: 'a', days: [7, 1, 2, 3, 4], start: '23:00', end: '07:00', spansNextDay: true },
      { id: 'b', days: [5, 6], start: '23:30', end: '09:00', spansNextDay: true },
    ];
    expect(sleepNightIssues(ranges)).toEqual({ missing: [], overlap: [], partial: [] });
    expect(sleepRangeSummary(ranges[0])).toContain('23:00');
    expect(sleepRangeSummary(ranges[0])).toContain('07:00');
    expect(sleepRangeSummary(ranges[1])).toContain('viernes');
    const partial = sleepNightIssues([{ id: 'c', days: [1], start: '23:00', end: '', spansNextDay: false }]);
    expect(partial.partial).toEqual([{ id: 'c', field: 'end' }]);
    expect(partial.missing).toEqual([2, 3, 4, 5, 6, 7]);
    expect(sleepNightIssues([
      { id: 'd', days: [1], start: '23:00', end: '07:00', spansNextDay: true },
      { id: 'e', days: [1], start: '22:00', end: '06:00', spansNextDay: true },
    ]).overlap).toEqual([1]);
    expect(sleepClockOverlap([
      { id: 'thu', days: [4], start: '23:00', end: '07:00', spansNextDay: true },
      { id: 'fri', days: [5], start: '01:00', end: '09:00', spansNextDay: false },
    ])).toBe('El viernes coincide de 01:00 a 07:00.');
    expect(sleepClockOverlap([
      { id: 'thu', days: [4], start: '23:00', end: '07:00', spansNextDay: true },
      { id: 'fri', days: [5], start: '23:00', end: '08:30', spansNextDay: true },
    ])).toBeNull();
  });
});
