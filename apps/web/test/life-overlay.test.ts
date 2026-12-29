import { describe, expect, it } from 'vitest';
import { activityFromSuggestion, suggestionByKey } from '@/lib/life/catalog';
import type { Activity } from '@/lib/life/model';
import { projectAgenda } from '@/lib/life/agenda';
import { analyzeWeek, clockPieces, formatSpanRange, overlapRanges } from '@/lib/life/time';
import type { OccurrenceView, SnapshotResponse } from '@/lib/life/life-types';
import { draftSnapshot, occurrenceApplied, overlayWeek } from '../lib/life/life-overlay';
import { glanceWhenLabel, isoFromWeekday, longCivilDay, shortWeekRange } from '../lib/life/life-week';
import { commandKeyForAttempt, editorAfterAttempt } from '@/features/week/life-save';

function fromCatalog(key: string, patch: Partial<Activity> = {}): Activity {
  const suggestion = suggestionByKey(key);
  if (!suggestion) throw new Error(key);
  return { ...activityFromSuggestion(suggestion, key, 'INCORPORATED'), configured: true, ...patch };
}

const ALL = [1, 2, 3, 4, 5, 6, 7];
const WEEKDAYS = [1, 2, 3, 4, 5];
const WEEK = '2026-12-07';

function reference(): Activity[] {
  return [
    fromCatalog('sleep', {
      id: 'sleep',
      schedule: { kind: 'clock', ranges: [{ id: 'sleep-r', days: ALL, start: '23:00', end: '07:00', spansNextDay: true }] },
    }),
    fromCatalog('work', {
      id: 'work',
      schedule: { kind: 'clock', ranges: [{ id: 'work-r', days: WEEKDAYS, start: '09:00', end: '18:00', spansNextDay: false }] },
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

function occ(partial: Partial<OccurrenceView> & Pick<OccurrenceView, 'id' | 'habitualKey'>): OccurrenceView {
  return {
    slot: 0,
    lineOrdinal: 0,
    plannedDay: null,
    plannedStart: null,
    plannedEnd: null,
    spansNextDay: false,
    origin: 'PROJECTED',
    status: 'EXPECTED',
    revision: 1,
    nominalMinutes: 60,
    shield: null,
    ...partial,
  };
}

function snapshot(activities: Activity[], gymStart: string | null): SnapshotResponse {
  const rows = activities.map((activity) => {
    const occurrences: OccurrenceView[] = [];
    if (activity.id === 'sleep') {
      for (let day = 1; day <= 7; day += 1) {
        occurrences.push(occ({
          id: `sleep-${day}`,
          habitualKey: 'sleep',
          slot: day,
          plannedDay: isoFromWeekday(WEEK, day),
          plannedStart: '23:00',
          plannedEnd: '07:00',
          spansNextDay: true,
          nominalMinutes: 480,
        }));
      }
    }
    if (activity.id === 'work') {
      for (const day of WEEKDAYS) {
        occurrences.push(occ({
          id: `work-${day}`,
          habitualKey: 'work',
          slot: day,
          plannedDay: isoFromWeekday(WEEK, day),
          plannedStart: '09:00',
          plannedEnd: '18:00',
          nominalMinutes: 540,
        }));
      }
    }
    if (activity.id === 'eat' || activity.id === 'cook') {
      const minutes = activity.id === 'eat' ? 60 : 45;
      for (let day = 1; day <= 7; day += 1) {
        occurrences.push(occ({
          id: `${activity.id}-${day}`,
          habitualKey: activity.id,
          slot: day,
          plannedDay: isoFromWeekday(WEEK, day),
          nominalMinutes: minutes,
        }));
      }
    }
    if (activity.id === 'gym') {
      occurrences.push(occ({
        id: 'gym-mon',
        habitualKey: 'gym',
        slot: 0,
        plannedDay: isoFromWeekday(WEEK, 1),
        plannedStart: gymStart,
        plannedEnd: gymStart ? '20:00' : null,
        nominalMinutes: 60,
      }));
      occurrences.push(occ({ id: 'gym-b', habitualKey: 'gym', slot: 1, nominalMinutes: 60 }));
      occurrences.push(occ({ id: 'gym-c', habitualKey: 'gym', slot: 2, nominalMinutes: 60 }));
    }
    if (activity.id === 'football') {
      occurrences.push(occ({ id: 'football-1', habitualKey: 'football', nominalMinutes: 90 }));
    }
    return {
      id: activity.id,
      catalogKey: activity.catalogKey,
      archivedAt: null,
      policyRevision: 1,
      policy: null,
      occurrences,
      allOccurrences: occurrences,
      figures: { reservedMinutes: 0, estimatedMinutes: 0, totalMinutes: 0 },
    };
  });
  return { today: WEEK, weekStart: WEEK, mode: 'REALIZED', activities: rows };
}

describe('civil labels', () => {
  it('names the contract Monday without shifting the day', () => {
    expect(longCivilDay('2026-12-07')).toBe('Lunes 7 de diciembre');
    expect(shortWeekRange('2026-12-07')).toBe('7–13 dic');
    expect(glanceWhenLabel('2026-12-26', '23:00', '07:00', true)).toBe('Sáb 26 dic · 23:00–07:00 (+1 día)');
    expect(glanceWhenLabel('2026-12-26', '09:00', '17:00', false)).toBe('Sáb 26 dic · 09:00–17:00');
  });
});

describe('editor close', () => {
  it('closes only when the read confirms the write', () => {
    expect(editorAfterAttempt('confirmed', false)).toBe('close');
    expect(editorAfterAttempt('confirmed', true)).toBe('keep');
    expect(editorAfterAttempt('absent', false)).toBe('keep');
    expect(editorAfterAttempt('unread', false)).toBe('keep');
  });

  it('reuses a command key only while the body stays the same', () => {
    expect(commandKeyForAttempt('place-1', false, 'place-2')).toBe('place-1');
    expect(commandKeyForAttempt('place-1', true, 'place-2')).toBe('place-2');
    expect(commandKeyForAttempt(null, false, 'place-2')).toBe('place-2');
  });
});

describe('realized week projection', () => {
  const activities = reference();
  const habit = projectAgenda(activities, analyzeWeek(activities));

  it('matches the routine before a clock is placed', () => {
    const dated = projectAgenda(overlayWeek(activities, snapshot(activities, null)));
    expect(dated.clockedMinutes).toBe(101 * 60);
    expect(dated.unscheduledMinutes).toBe(28 * 60 + 45);
    expect(dated.undescribedMinutes).toBe(38 * 60 + 15);
    expect(dated.describedMinutes).toBe(129 * 60 + 45);
    expect(dated.days[0]?.clockedMinutes).toBe(17 * 60);
    expect(dated.days[0]?.openMinutes).toBe(2 * 60 + 45);
    expect(dated.days[0]?.undescribedMinutes).toBe(4 * 60 + 15);
    expect(dated.pendingMinutes).toBe(15 * 60 + 30);
    expect(habit.clockedMinutes).toBe(dated.clockedMinutes);
  });

  it('moves one Monday gym hour onto the clock and leaves the routine alone', () => {
    const dated = projectAgenda(overlayWeek(activities, snapshot(activities, '19:00')));
    const still = projectAgenda(activities);
    expect(dated.clockedMinutes).toBe(102 * 60);
    expect(dated.unscheduledMinutes).toBe(27 * 60 + 45);
    expect(dated.undescribedMinutes).toBe(38 * 60 + 15);
    expect(dated.describedMinutes).toBe(129 * 60 + 45);
    expect(dated.days[0]?.clockedMinutes).toBe(18 * 60);
    expect(dated.days[0]?.openMinutes).toBe(1 * 60 + 45);
    expect(dated.days[0]?.undescribedMinutes).toBe(4 * 60 + 15);
    expect(dated.pendingCounts.find((row) => row.activityId === 'gym')?.sessionCount).toBe(2);
    expect(dated.pendingCounts.find((row) => row.activityId === 'football')?.sessionCount).toBe(1);
    expect(still.clockedMinutes).toBe(101 * 60);
    expect(still.days[0]?.open.some((row) => row.sourceId === 'gym-1')).toBe(true);
  });

  it('treats a draft clock as preview and a saved read as applied', () => {
    const base = snapshot(activities, null);
    const preview = draftSnapshot(base, 'gym-mon', { day: WEEK, start: '19:00', end: '20:00', spansNextDay: false });
    const shown = projectAgenda(overlayWeek(activities, preview));
    expect(shown.days[0]?.clockedMinutes).toBe(18 * 60);
    expect(occurrenceApplied(base, 'gym-mon', { day: WEEK, start: null })).toBe(true);
    expect(occurrenceApplied(preview, 'gym-mon', { day: WEEK, start: '19:00' })).toBe(true);
    expect(occurrenceApplied(base, 'gym-mon', { day: WEEK, start: '19:00' })).toBe(false);
  });
});

describe('midnight and overlap', () => {
  it('marks the Sunday morning piece as next week', () => {
    const pieces = clockPieces(7, 23 * 60, 7 * 60, true, 'sleep');
    expect(pieces[1]?.carriedFromPreviousWeek).toBe(true);
    const sleep = {
      ...fromCatalog('sleep'),
      configured: true,
      schedule: {
        kind: 'clock' as const,
        ranges: [{ id: 'night', days: ALL, start: '23:00', end: '07:00', spansNextDay: true }],
      },
    };
    const dated = projectAgenda([sleep], analyzeWeek([sleep]), { includeCarried: false });
    expect(dated.days[0]?.clock.some((row) => row.order === 0)).toBe(false);
    expect(dated.days[5]?.clock.some((row) => row.order === 0)).toBe(true);
    const repeating = projectAgenda([sleep]);
    expect(repeating.days[0]?.clock.some((row) => row.order === 0)).toBe(true);
  });

  it('names only the real overlap of an overnight session', () => {
    const ranges = overlapRanges(18 * 60, 8 * 60, [
      { start: 23 * 60, end: 24 * 60 },
      { start: 24 * 60, end: 31 * 60 },
    ]);
    expect(ranges).toEqual([{ start: 23 * 60, end: 26 * 60 }]);
    expect(formatSpanRange(ranges[0])).toBe('23:00 a 02:00');
  });
});
