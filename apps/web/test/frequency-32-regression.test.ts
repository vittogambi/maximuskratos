import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { activityFromSuggestion, suggestionByKey } from '../app/prototipos/vida/v4/catalog';
import { isPendingConfig, scheduleIsComplete } from '../app/prototipos/vida/v4/copy';
import { payloadToState, stateToPayload } from '../app/prototipos/vida/draft-map';
import {
  clampStep,
  confirmReady,
  maxReachableStep,
  setupReady,
  stepTone,
} from '../app/prototipos/vida/v4/progression';
import { confirmationBlockers } from '../app/prototipos/vida/v4/sufficiency';
import { firstBusyDay } from '../app/prototipos/vida/v4/blocks';
import { assignSessionDay, removeClockDay } from '../app/prototipos/vida/v4/schedule-edit';
import { analyzeWeek, formatMinutes } from '../app/prototipos/vida/v4/time';
import { emptyState, type Activity } from '../app/prototipos/vida/v4/model';

function fromCatalog(key: string, patch: Partial<Activity> = {}): Activity {
  const suggestion = suggestionByKey(key);
  if (!suggestion) throw new Error(key);
  return { ...activityFromSuggestion(suggestion, key, 'INCORPORATED'), ...patch };
}

function invalidLocal(): Activity[] {
  return [
    fromCatalog('sleep', {
      configured: true,
      schedule: {
        kind: 'clock',
        ranges: [{ id: 'sleep-r', days: [1, 2, 3, 4, 5, 6, 7], start: '09:00', end: '18:00', spansNextDay: false }],
      },
    }),
    fromCatalog('recover', {
      configured: true,
      schedule: {
        kind: 'weekly_count',
        times: 32,
        minutesEach: 300,
        daysAllowed: [],
        moment: null,
        anchors: [],
      },
    }),
    fromCatalog('selfcare', {
      configured: true,
      schedule: { kind: 'duration', days: [1, 2, 3, 4, 5, 6, 7], minutes: 30 },
    }),
  ];
}

describe('frequency 32 regression', () => {
  it('does not treat weekly_count 32 as complete or enough to reach confirm', () => {
    const activities = invalidLocal();
    const recover = activities.find((row) => row.catalogKey === 'recover')!;
    expect(scheduleIsComplete(recover)).toBe(false);
    expect(isPendingConfig(recover)).toBe(true);
    expect(setupReady(activities)).toBe(false);
    const report = analyzeWeek(activities);
    expect(report.byActivity.recover?.estimated ?? 0).toBe(0);
    expect(maxReachableStep(activities, report)).toBe(2);
    expect(clampStep(5, activities, report)).toBe(2);
    expect(confirmationBlockers(activities, report).length).toBeGreaterThan(0);
    expect(confirmReady(activities, report, true)).toBe(false);
  });

  it('does not light future progress segments', () => {
    const rest = fromCatalog('sleep', {
      configured: true,
      schedule: { kind: 'duration', days: [1, 2, 3, 4, 5, 6, 7], minutes: 450 },
    });
    const work = fromCatalog('work', {
      configured: true,
      schedule: {
        kind: 'clock',
        ranges: [{ id: 'r', days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', spansNextDay: false }],
      },
    });
    const family = fromCatalog('family', {
      configured: true,
      schedule: { kind: 'weekly_hours', minutes: 360 },
    });
    const activities = [rest, work, family];
    const report = analyzeWeek(activities);
    expect(stepTone(4, 3, activities, report, false)).toBe('pending');
    expect(stepTone(2, 3, activities, report, false)).toBe('complete');
  });

  it('keeps existingActivityId on the activity instead of a module map', () => {
    const sleep = fromCatalog('sleep', { existingActivityId: 'life-sleep-1', configured: true });
    const state = payloadToState(
      stateToPayload(
        {
          ...emptyState(),
          step: 2,
          activities: [sleep],
        },
        null,
      ),
    );
    expect(state.activities[0]?.existingActivityId).toBe('life-sleep-1');
  });

  it('counts overlapping exclusive activities unless both mark compatibility', () => {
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
      compatibleWith: [],
      schedule: {
        kind: 'clock',
        ranges: [{ id: 'g', days: [1], start: '18:00', end: '19:00', spansNextDay: false }],
      },
    });
    expect(analyzeWeek([work, gym]).conflictMinutes).toBeGreaterThan(0);
    const bilateral = { ...gym, compatibleWith: ['work'] };
    expect(analyzeWeek([work, bilateral]).conflictMinutes).toBe(0);
  });

  it('does not impose a numeric goal when selecting a new metric', () => {
    const water = fromCatalog('water');
    expect(water.schedule.kind).toBe('metric');
    if (water.schedule.kind === 'metric') {
      expect(water.schedule.targetValue).toBeNull();
      expect(water.schedule.targetOp).toBeNull();
      expect(water.schedule.unit).toBe('ml');
    }
  });

  it('opens a day that already has clock blocks', () => {
    const sleep = fromCatalog('sleep', {
      configured: true,
      schedule: {
        kind: 'clock',
        ranges: [{ id: 's', days: [6], start: '23:00', end: '07:00', spansNextDay: true }],
      },
    });
    expect(firstBusyDay([sleep], 1)).toBe(6);
  });

  it('assigns one weekly session without inventing a clock and can drop a clock day', () => {
    const count = {
      kind: 'weekly_count' as const,
      times: 3,
      minutesEach: 60,
      daysAllowed: [],
      moment: null,
      anchors: [],
    };
    const assigned = assignSessionDay(count, 'gym', 2);
    expect(assigned).toMatchObject({ kind: 'weekly_count', times: 3 });
    if (assigned.kind === 'weekly_count') {
      expect(assigned.anchors).toEqual([expect.objectContaining({ day: 2, start: '' })]);
    }
    const sleep = {
      kind: 'clock' as const,
      ranges: [{ id: 's', days: [1, 2, 3, 4, 5, 6, 7], start: '23:00', end: '07:00', spansNextDay: true }],
    };
    const withoutMonday = removeClockDay(sleep, 1);
    expect(withoutMonday.kind).toBe('clock');
    if (withoutMonday.kind === 'clock') expect(withoutMonday.ranges[0].days).toEqual([2, 3, 4, 5, 6, 7]);
  });

  it('no longer fills 09:00-18:00 when choosing days and no longer coerces times with || 0', () => {
    const sheet = readFileSync('app/prototipos/vida/v4/ActivitySheet.tsx', 'utf8');
    expect(sheet).not.toContain("times: Number(event.target.value) || 0");
    expect(sheet).not.toContain("start: range.start || '09:00'");
    expect(sheet).not.toContain("setSessionClock(schedule, anchor.id, '18:00', '19:00')");
    expect(formatMinutes(9 * 60 * 7)).toBe('63 h');
  });
});
