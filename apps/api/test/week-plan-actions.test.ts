import { describe, expect, it } from 'vitest';
import {
  WeekPlanReferenceError,
  buildAvailableActions,
  contractDigest,
  referenceStatus,
  validatePlacements,
  type PersonalPlanRow,
} from '../src/journey/week-plan/week-actions';

const weekStart = '2026-11-09';
const weekEnd = '2026-11-15';

function flexPlan(overrides: Partial<PersonalPlanRow['actions'][0]> = {}): PersonalPlanRow {
  return {
    id: 'plan-1',
    title: 'Plan prueba',
    stage: 'ACTIVE',
    status: 'ACTIVE',
    actions: [
      {
        id: 'act-flex',
        title: 'Caminar',
        doneWhen: 'Salí',
        cue: null,
        minimumVersion: null,
        minutesPerOccasion: 30,
        weekday: null,
        intervalDays: 7,
        occasionsPerWeek: 3,
        active: true,
        pausedAt: null,
        effectiveFrom: null,
        effectiveTo: null,
        replacesActionId: null,
        ...overrides,
      },
    ],
  };
}

describe('week-plan week-actions', () => {
  it('buildAvailableActions exposes flexible schedule count', () => {
    const catalog = buildAvailableActions([flexPlan()], [], weekStart);
    expect(catalog).toHaveLength(1);
    expect(catalog[0]?.schedule).toEqual({ kind: 'FLEXIBLE', occasions: 3 });
    expect(catalog[0]?.contractDigest).toHaveLength(40);
  });

  it('contractDigest changes when title changes', () => {
    const plan = flexPlan();
    const action = plan.actions[0]!;
    const schedule = { kind: 'FLEXIBLE' as const, occasions: 3 };
    const a = contractDigest(action, plan, schedule);
    const b = contractDigest({ ...action, title: 'Correr' }, plan, schedule);
    expect(a).not.toBe(b);
  });

  it('validatePlacements caps flexible placements', () => {
    const available = buildAvailableActions([flexPlan()], [], weekStart)[0]!;
    const placements = [
      { id: '1', day: 1, time: { kind: 'AT' as const, start: '09:00' } },
      { id: '2', day: 2, time: { kind: 'AT' as const, start: '10:00' } },
      { id: '3', day: 3, time: { kind: 'AT' as const, start: '11:00' } },
      { id: '4', day: 4, time: { kind: 'AT' as const, start: '12:00' } },
    ];
    expect(() => validatePlacements('references[0]', available, placements)).toThrow(WeekPlanReferenceError);
  });

  it('referenceStatus marks CHANGED when digest differs', () => {
    const plans = [flexPlan()];
    const catalog = buildAvailableActions(plans, [], weekStart);
    const status = referenceStatus('act-flex', 'stale-digest', catalog, plans, [], weekStart);
    expect(status.status).toBe('CHANGED');
    expect(status.title).toBe('Caminar');
  });

  it('referenceStatus marks PAUSED when plan paused', () => {
    const plans = [flexPlan()];
    plans[0]!.stage = 'PAUSED';
    const catalog = buildAvailableActions(plans, [], weekStart);
    const status = referenceStatus('act-flex', catalog[0]?.contractDigest, catalog, plans, [], weekStart);
    expect(status.status).toBe('PAUSED');
  });

  it('excludes actions with zero occasions in week', () => {
    const plans: PersonalPlanRow[] = [
      {
        id: 'p',
        title: 'T',
        stage: 'ACTIVE',
        status: 'ACTIVE',
        actions: [
          {
            id: 'fixed-off',
            title: 'X',
            doneWhen: 'Hecho',
            cue: null,
            minimumVersion: null,
            minutesPerOccasion: null,
            weekday: 2,
            intervalDays: 14,
            occasionsPerWeek: null,
            active: true,
            pausedAt: null,
            effectiveFrom: '2026-11-01',
            effectiveTo: null,
            replacesActionId: null,
          },
        ],
      },
    ];
    plans[0]!.actions[0]!.effectiveTo = '2026-11-08';
    const catalog = buildAvailableActions(plans, [], '2026-11-16');
    const status = referenceStatus('fixed-off', '', catalog, plans, [], '2026-11-16');
    expect(catalog).toHaveLength(0);
    expect(['NOT_IN_WEEK', 'ENDED']).toContain(status.status);
  });
});
