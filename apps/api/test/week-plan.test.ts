import { describe, expect, it } from 'vitest';
import {
  WEEK_PLAN_VERSION_V1,
  WeekPlanConfirmError,
  WeekPlanInputError,
  assertConfirmable,
  assertCrossRefs,
  confirmContentHash,
  emptyPayload,
  parseClock,
  parseCommitments,
  parseFocus,
  parseNewActions,
  parseRest,
  readPayload,
  suggestTerritory,
  suggestedWeekStart,
  validateWeekStart,
} from '../src/journey/week-plan/week-plan';

describe('week-plan domain', () => {
  it('parseClock accepts valid times and rejects invalid', () => {
    expect(parseClock('09:00', 't')).toBe('09:00');
    expect(parseClock('23:59', 't')).toBe('23:59');
    expect(() => parseClock('24:00', 't')).toThrow(WeekPlanInputError);
    expect(() => parseClock('9:00', 't')).toThrow(WeekPlanInputError);
  });

  it('rejects equal start and end on commitments', () => {
    expect(() =>
      parseCommitments([
        {
          id: 'a',
          kind: 'WORK',
          label: 'Trabajo',
          days: [1],
          time: { kind: 'AT', start: '09:00', end: '09:00' },
        },
      ]),
    ).toThrow(WeekPlanInputError);
  });

  it('rejects duplicate days and empty day list', () => {
    expect(() =>
      parseCommitments([
        { id: 'a', kind: 'WORK', label: 'X', days: [], time: { kind: 'VARIES' } },
      ]),
    ).toThrow(WeekPlanInputError);
    expect(() =>
      parseCommitments([
        { id: 'a', kind: 'WORK', label: 'X', days: [1, 1], time: { kind: 'VARIES' } },
      ]),
    ).toThrow(WeekPlanInputError);
  });

  it('accepts empty commitments list', () => {
    expect(parseCommitments([])).toEqual([]);
  });

  it('limits commitments and rest windows', () => {
    const many = Array.from({ length: 21 }, (_, i) => ({
      id: `c${i}`,
      kind: 'OTHER' as const,
      label: 'X',
      days: [1],
      time: { kind: 'VARIES' as const },
    }));
    expect(() => parseCommitments(many)).toThrow(WeekPlanInputError);
    const windows = Array.from({ length: 11 }, (_, i) => ({
      id: `w${i}`,
      days: [1],
      sleep: '23:00',
      wake: '07:00',
    }));
    expect(() => parseRest({ status: 'ANSWERED', windows })).toThrow(WeekPlanInputError);
  });

  it('allows multiple rest windows on the same day', () => {
    const rest = parseRest({
      status: 'ANSWERED',
      windows: [
        { id: '1', days: [6], sleep: '23:00', wake: '07:00' },
        { id: '2', days: [6], sleep: '14:00', wake: '15:00' },
      ],
    });
    expect(rest).toMatchObject({ status: 'ANSWERED' });
  });

  it('suggestedWeekStart by weekday', () => {
    expect(suggestedWeekStart('2026-11-09', null, false)).toBe('2026-11-09');
    expect(suggestedWeekStart('2026-11-13', null, false)).toBe('2026-11-09');
    expect(suggestedWeekStart('2026-11-14', null, false)).toBe('2026-11-16');
    expect(suggestedWeekStart('2026-11-15', null, false)).toBe('2026-11-16');
    expect(suggestedWeekStart('2026-11-13', '2026-11-16', false)).toBe('2026-11-16');
    expect(suggestedWeekStart('2026-11-13', '2026-11-09', true)).toBe('2026-11-09');
  });

  it('readPayload upgrades v1 drafts', () => {
    const raw = { commitments: [], rest: null };
    const payload = readPayload(raw, WEEK_PLAN_VERSION_V1);
    expect(payload.newActions).toEqual([]);
    expect(payload.focus).toBeNull();
    expect(payload.commitments).toEqual([]);
  });

  it('parseFocus and cross refs', () => {
    const focus = parseFocus({ area: 'RELATIONSHIPS', note: 'Llamar a mamá' });
    expect(focus?.area).toBe('RELATIONSHIPS');
    const payload = {
      ...emptyPayload(),
      newActions: parseNewActions([{ key: 'a1', title: 'Correr', doneWhen: null, frequency: null, minutesPerOccasion: null, placements: [] }]),
      spaces: {
        relationship: { kind: 'COVERED' as const, by: { kind: 'NEW' as const, key: 'a1' } },
        personal: null,
      },
    };
    expect(() => assertCrossRefs(payload)).not.toThrow();
    expect(() =>
      assertCrossRefs({
        ...payload,
        spaces: { relationship: { kind: 'COVERED', by: { kind: 'NEW', key: 'missing' } }, personal: null },
      }),
    ).toThrow(WeekPlanInputError);
  });

  it('validateWeekStart', () => {
    expect(validateWeekStart('2026-11-10', '2026-11-11')).toEqual({ code: 'INVALID_WEEK_START' });
    expect(validateWeekStart('2026-11-02', '2026-11-11')).toEqual({
      code: 'WEEK_PASSED',
      currentWeekStart: '2026-11-09',
    });
    expect(validateWeekStart('2026-11-23', '2026-11-11')).toEqual({ code: 'WEEK_TOO_FAR' });
    expect(validateWeekStart('2026-12-28', '2026-12-29')).toBeNull();
    expect(validateWeekStart('2027-01-04', '2026-12-29')).toBeNull();
  });

  it('suggestTerritory maps focus areas', () => {
    expect(suggestTerritory('TASKS')).toBe('MENTALIDAD');
    expect(suggestTerritory('REST_BODY')).toBe('SALUD_FISICA');
    expect(suggestTerritory('MONEY')).toBe('FINANZAS');
    expect(suggestTerritory(null)).toBeNull();
  });

  it('assertConfirmable blocks continue with new actions', () => {
    const payload = emptyPayload();
    payload.newActions.push({
      key: 'a',
      title: 'X',
      doneWhen: 'Listo',
      frequency: { kind: 'WEEKLY', occasionsPerWeek: 1 },
      minutesPerOccasion: 10,
      placements: [],
    });
    expect(() =>
      assertConfirmable({
        payload,
        weekStart: '2026-11-09',
        territory: 'MENTALIDAD',
        reviewOn: '2026-11-15',
        continuePlanId: 'plan-1',
        newPriority: false,
      }),
    ).toThrow(WeekPlanConfirmError);
  });

  it('confirmContentHash is stable', () => {
    const payload = emptyPayload();
    const a = confirmContentHash({
      weekStart: '2026-11-09',
      payload,
      territory: null,
      reviewOn: '2026-11-15',
      continuePlanId: null,
    });
    const b = confirmContentHash({
      weekStart: '2026-11-09',
      payload,
      territory: null,
      reviewOn: '2026-11-15',
      continuePlanId: null,
    });
    expect(a).toBe(b);
  });
});
