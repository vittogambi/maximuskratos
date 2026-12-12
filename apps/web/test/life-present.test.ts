import { describe, expect, it } from 'vitest';
import { isCanonicalRest, toInventoryActivity } from '../app/prototipos/vida/present';
import type { PolicyView, TemplateActivity } from '../app/prototipos/vida/life-types';
import { restHabitual, routineKind } from '../app/prototipos/vida/v4/progression';

function policy(partial: Partial<PolicyView> & Pick<PolicyView, 'title' | 'typeKey'>): PolicyView {
  return {
    id: 'policy-1',
    commitment: 'DESIRED',
    tracking: 'NONE',
    incorporation: 'INCORPORATED',
    exclusive: true,
    territory: null,
    schedule: { version: 1, lines: [] },
    effectiveFrom: '2026-01-01',
    effectiveTo: null,
    ...partial,
  };
}

function row(partial: Partial<TemplateActivity> & Pick<TemplateActivity, 'id' | 'catalogKey'>): TemplateActivity {
  return {
    archivedAt: null,
    policyRevision: 1,
    policy: policy({ title: 'Actividad', typeKey: 'other' }),
    lineKeys: [],
    figures: { reservedMinutes: 0, estimatedMinutes: 0, totalMinutes: 0 },
    ...partial,
  };
}

describe('toInventoryActivity rest identity', () => {
  it('keeps catalog sleep as rest', () => {
    const activity = toInventoryActivity(
      row({
        id: 'sleep-1',
        catalogKey: 'sleep',
        policy: policy({ title: 'Dormir', typeKey: 'sleep', commitment: 'NON_NEGOTIABLE' }),
      }),
    );
    expect(isCanonicalRest({ catalogKey: 'sleep', policy: { typeKey: 'sleep' } })).toBe(true);
    expect(activity.role).toBe('rest');
    expect(activity.type).toBe('sleep');
    expect(restHabitual([activity])?.id).toBe('sleep-1');
    expect(routineKind([activity])).not.toBe('empty');
  });

  it('keeps Recuperación as a life activity even though its type is sleep', () => {
    const activity = toInventoryActivity(
      row({
        id: 'recover-1',
        catalogKey: 'recover',
        policy: policy({ title: 'Recuperación', typeKey: 'sleep' }),
      }),
    );
    expect(isCanonicalRest({ catalogKey: 'recover', policy: { typeKey: 'sleep' } })).toBe(false);
    expect(activity.role).toBe('life');
    expect(restHabitual([activity])).toBeUndefined();
  });

  it('treats a custom sleep-type activity as rest', () => {
    const activity = toInventoryActivity(
      row({
        id: 'custom-rest',
        catalogKey: null,
        policy: policy({ title: 'Siesta', typeKey: 'sleep' }),
      }),
    );
    expect(activity.role).toBe('rest');
    expect(restHabitual([activity])?.name).toBe('Siesta');
  });

  it('does not infer rest from the visible name Dormir', () => {
    const activity = toInventoryActivity(
      row({
        id: 'named',
        catalogKey: 'work',
        policy: policy({ title: 'Dormir', typeKey: 'work' }),
      }),
    );
    expect(activity.role).toBe('life');
    expect(restHabitual([activity])).toBeUndefined();
  });

  it('does not turn work into rest', () => {
    const activity = toInventoryActivity(
      row({
        id: 'work-1',
        catalogKey: 'work',
        policy: policy({ title: 'Trabajo', typeKey: 'work' }),
      }),
    );
    expect(activity.role).toBe('life');
  });
});
