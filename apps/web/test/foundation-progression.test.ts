import { describe, expect, it } from 'vitest';
import { activityFromSuggestion, suggestionByKey } from '../app/prototipos/vida/v4/catalog';
import {
  clampStep,
  dockAction,
  inventoryHint,
  inventoryReady,
  recoveryCopy,
  routineKind,
  setupReady,
} from '../app/prototipos/vida/v4/progression';
import type { Activity } from '../app/prototipos/vida/v4/model';
import { analyzeWeek } from '../app/prototipos/vida/v4/time';

function fromCatalog(key: string, patch: Partial<Activity> = {}): Activity {
  const suggestion = suggestionByKey(key);
  if (!suggestion) throw new Error(key);
  return { ...activityFromSuggestion(suggestion, key, 'INCORPORATED'), ...patch };
}

const restConfigured = fromCatalog('sleep', {
  configured: true,
  schedule: { kind: 'duration', days: [1, 2, 3, 4, 5, 6, 7], minutes: 450 },
});
const workConfigured = fromCatalog('work', {
  configured: true,
  schedule: {
    kind: 'clock',
    ranges: [{ id: 'r', days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', spansNextDay: false }],
  },
});
const familyConfigured = fromCatalog('family', {
  configured: true,
  schedule: { kind: 'weekly_hours', minutes: 360 },
});

describe('foundation progression gates', () => {
  it('does not let four metrics satisfy the inventory gate', () => {
    const activities = [
      fromCatalog('water'),
      fromCatalog('steps'),
      fromCatalog('caffeine'),
      fromCatalog('sleep-log'),
    ];
    expect(inventoryReady(activities)).toBe(false);
    expect(routineKind(activities)).toBe('empty');
    const report = analyzeWeek(activities);
    const action = dockAction({
      step: 1,
      confirmed: false,
      activities,
      report,
      overloadNeedsAck: false,
    });
    expect(action.kind).toBe('blocked');
    expect(action.nextStep).toBeUndefined();
    expect(action.label).toBe('Configurar actividades');
    expect(action.hint).toMatch(/duermes|descanso/i);
    expect(inventoryHint(activities)).toMatch(/duermes|descanso/i);
    expect(clampStep(5, activities, report)).toBe(1);
    expect(recoveryCopy(5, 1)).toMatch(/actividades necesarias/);
  });

  it('asks for two other habituals besides rest', () => {
    const activities = [fromCatalog('sleep')];
    expect(inventoryReady(activities)).toBe(false);
    expect(inventoryHint(activities)).toMatch(/al menos dos actividades/);
  });

  it('does not count wishes or metrics as the two extra activities', () => {
    const activities = [
      fromCatalog('sleep'),
      { ...fromCatalog('learn'), incorporation: 'ASPIRATIONAL' as const, schedule: { kind: 'unset' as const } },
      fromCatalog('water'),
    ];
    expect(inventoryReady(activities)).toBe(false);
  });

  it('blocks the week until every selected habitual is configured or resolved', () => {
    const activities = [restConfigured, workConfigured, fromCatalog('gym'), fromCatalog('family')];
    expect(setupReady(activities)).toBe(false);
    const action = dockAction({
      step: 2,
      confirmed: false,
      activities,
      report: analyzeWeek(activities),
      overloadNeedsAck: false,
    });
    expect(action.kind).toBe('configure');
    expect(action.nextStep).toBeUndefined();
  });

  it('allows a fully variable configured routine to reach confirmation', () => {
    const activities = [
      restConfigured,
      fromCatalog('work', { configured: true, schedule: { kind: 'weekly_hours', minutes: 1800 } }),
      familyConfigured,
    ];
    expect(setupReady(activities)).toBe(true);
    expect(routineKind(activities)).toBe('variable');
    const report = analyzeWeek(activities);
    expect(clampStep(5, activities, report)).toBe(5);
    const action = dockAction({
      step: 2,
      confirmed: false,
      activities,
      report,
      overloadNeedsAck: false,
    });
    expect(action.kind).toBe('next');
    expect(action.nextStep).toBe(3);
  });

  it('does not classify an empty draft as a variable routine', () => {
    expect(routineKind([])).toBe('empty');
    expect(routineKind([fromCatalog('water')])).toBe('empty');
    expect(routineKind([fromCatalog('sleep'), fromCatalog('work')])).toBe('incomplete');
  });

  it('uses the approved dock labels without changing gates', () => {
    const ready = [restConfigured, workConfigured, familyConfigured];
    const report = analyzeWeek(ready);
    expect(dockAction({ step: 3, confirmed: false, activities: ready, report, overloadNeedsAck: false }).label).toBe(
      'Ver cómo uso mi tiempo',
    );
    expect(dockAction({ step: 4, confirmed: false, activities: ready, report, overloadNeedsAck: false }).label).toBe(
      'Revisar mi rutina',
    );
    expect(dockAction({ step: 5, confirmed: false, activities: ready, report, overloadNeedsAck: false }).label).toBe(
      'Confirmar mi rutina',
    );
  });
});
