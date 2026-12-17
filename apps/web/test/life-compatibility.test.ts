import { describe, expect, it } from 'vitest';
import {
  areActivitiesCompatible,
  buildCompatibilityMap,
  compatibleActivityIdsOf,
  resolveOverlapKind,
} from '@/lib/life/life-compatibility';

describe('life-compatibility canonical resolver (F11)', () => {
  it('requires bilateral compatibility when activities are exclusive', () => {
    const work = { id: 'act-work', exclusive: true, compatibleWith: ['act-meal'] };
    const mealMutual = { id: 'act-meal', exclusive: true, compatibleWith: ['act-work'] };
    const mealUnilateral = { id: 'act-meal', exclusive: true, compatibleWith: [] };

    expect(areActivitiesCompatible(work, mealMutual)).toBe(true);
    expect(areActivitiesCompatible(work, mealUnilateral)).toBe(false);
  });

  it('reads compatibleActivityIds from ScheduleDoc as well as compatibleWith', () => {
    const work = { id: 'w', exclusive: true, schedule: { compatibleActivityIds: ['m'] } };
    const meal = { id: 'm', exclusive: true, schedule: { compatibleActivityIds: ['w'] } };
    const sleep = { id: 's', exclusive: true, schedule: { compatibleActivityIds: [] } };

    expect(compatibleActivityIdsOf(work)).toEqual(['m']);
    const map = buildCompatibilityMap([work, meal, sleep]);
    expect(resolveOverlapKind('w', 'm', map)).toBe('allowed');
    expect(resolveOverlapKind('w', 's', map)).toBe('conflict');
  });

  it('allows coexistence when both activities are non-exclusive without leaking to exclusive peers', () => {
    const a = { id: 'a', exclusive: false, compatibleWith: [] };
    const b = { id: 'b', exclusive: false, compatibleWith: [] };
    const c = { id: 'c', exclusive: true, compatibleWith: [] };

    expect(areActivitiesCompatible(a, b)).toBe(true);
    expect(areActivitiesCompatible(a, c)).toBe(false);
  });
});
