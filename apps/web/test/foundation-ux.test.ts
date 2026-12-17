import { describe, expect, it } from 'vitest';
import { activityFromSuggestion, suggestionByKey } from '../app/prototipos/vida/v4/catalog';
import { catalogProposal, isFlexibleKnown, isPendingConfig, organizeCopy, scheduleIsComplete } from '../app/prototipos/vida/v4/copy';
import { dockAction, progressLabel } from '../app/prototipos/vida/v4/flow';
import { emptyState, type Activity } from '../app/prototipos/vida/v4/model';
import { confirmationBlockers, groupStatuses } from '../app/prototipos/vida/v4/sufficiency';
import { analyzeWeek } from '../app/prototipos/vida/v4/time';

function fromCatalog(key: string, patch: Partial<Activity> = {}): Activity {
  const suggestion = suggestionByKey(key);
  if (!suggestion) throw new Error(key);
  return { ...activityFromSuggestion(suggestion, key, 'INCORPORATED'), ...patch };
}

describe('foundation copy and sufficiency', () => {
  it('keeps catalog schedules as pending until the person confirms them', () => {
    const gym = fromCatalog('gym');
    expect(isPendingConfig(gym)).toBe(true);
    expect(isFlexibleKnown(gym)).toBe(false);
    expect(isPendingConfig({ ...gym, configured: true })).toBe(false);
    expect(catalogProposal(gym)?.headline).toMatch(/3 veces por semana/);
    expect(catalogProposal(gym)?.constraint).toMatch(/noche/);
    expect(catalogProposal({ ...gym, configured: true })).toBeNull();
  });

  it('does not treat an unconfigured selection as flexible time', () => {
    const errand = fromCatalog('errand');
    expect(isFlexibleKnown(errand)).toBe(false);
    expect(isPendingConfig(errand)).toBe(true);
  });

  it('asks to configure selected activities instead of treating them as organized', () => {
    expect(organizeCopy(6)).toBe('Definir horarios y duración');
    expect(progressLabel(2)).toBe('2 de 5 · Tus horarios');
  });

  it('blocks confirmation when rest is missing and counts remaining others correctly', () => {
    const activities = [
      fromCatalog('errand', {
        configured: true,
        schedule: {
          kind: 'clock',
          ranges: [{ id: 'r', days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00', spansNextDay: false }],
        },
      }),
      fromCatalog('second-job'),
      fromCatalog('business'),
      fromCatalog('family'),
      fromCatalog('friends'),
    ];
    const blockers = confirmationBlockers(activities, analyzeWeek(activities));
    expect(blockers.some((row) => row.code === 'rest')).toBe(true);
    expect(blockers.some((row) => row.code === 'others' && /actividad habitual más|actividades habituales más|actividad que ya forme parte/.test(row.text))).toBe(true);
    expect(blockers.some((row) => row.text.includes('Hacen falta al menos dos'))).toBe(false);
  });

  it('does not mark a review group as included because of unconfigured activities', () => {
    const state = emptyState();
    state.activities = [fromCatalog('errand'), fromCatalog('second-job')];
    const rest = groupStatuses(state).find((group) => group.id === 'rest_care');
    const work = groupStatuses(state).find((group) => group.id === 'work_study');
    expect(rest?.status).toBe('pending');
    expect(work?.status).toBe('pending');
  });

  it('does not treat a clock range without days as a complete schedule', () => {
    const work = fromCatalog('work', {
      schedule: {
        kind: 'clock',
        ranges: [
          { id: 'r1', days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', spansNextDay: false },
          { id: 'r2', days: [], start: '18:00', end: '18:40', spansNextDay: false },
        ],
      },
    });
    expect(scheduleIsComplete(work)).toBe(false);
  });

  it('does not open the week while selected habituals are still pending', () => {
    const action = dockAction({
      step: 2,
      confirmed: false,
      blockers: [],
      conflictCount: 0,
      overloadNeedsAck: false,
      selectedCount: 7,
      nextPendingId: 'a1',
      nextPendingName: 'Segundo trabajo',
      activities: [fromCatalog('sleep'), fromCatalog('work'), fromCatalog('gym')],
    });
    expect(action.kind).not.toBe('next');
    expect(action.nextStep).not.toBe(3);
  });
});
