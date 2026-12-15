import { describe, expect, it } from 'vitest';
import {
  enumerateCivilDays,
  evaluateExecutionDatePolicy,
  isValidCivilDate,
} from '../src/journey/execution-date-policy';

describe('execution-date-policy (V10.1)', () => {
  it('validates real Gregorian civil dates including leap years', () => {
    expect(isValidCivilDate('2026-12-07')).toBe(true);
    expect(isValidCivilDate('2024-02-29')).toBe(true);
    expect(isValidCivilDate('2026-02-29')).toBe(false);
    expect(isValidCivilDate('2026-02-30')).toBe(false);
    expect(isValidCivilDate('2026-13-01')).toBe(false);
    expect(isValidCivilDate('not-a-date')).toBe(false);
  });

  it('allows past and today execution dates', () => {
    expect(evaluateExecutionDatePolicy('2026-12-01', '2026-12-07')).toEqual({ ok: true, day: '2026-12-01' });
    expect(evaluateExecutionDatePolicy('2026-12-07', '2026-12-07')).toEqual({ ok: true, day: '2026-12-07' });
    // Year boundary retrospective date
    expect(evaluateExecutionDatePolicy('2026-12-31', '2027-01-01')).toEqual({ ok: true, day: '2026-12-31' });
  });

  it('strictly rejects future execution dates with FUTURE_EXECUTION_DATE', () => {
    const res = evaluateExecutionDatePolicy('2026-12-08', '2026-12-07', { status: 'DONE' });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe('FUTURE_EXECUTION_DATE');

    const partial = evaluateExecutionDatePolicy('2026-12-12', '2026-12-07', { status: 'PARTIAL' });
    expect(partial.ok).toBe(false);
    if (!partial.ok) expect(partial.error.code).toBe('FUTURE_EXECUTION_DATE');

    // Year boundary future date
    const nextYear = evaluateExecutionDatePolicy('2027-01-01', '2026-12-31', { status: 'DONE' });
    expect(nextYear.ok).toBe(false);
    if (!nextYear.ok) expect(nextYear.error.code).toBe('FUTURE_EXECUTION_DATE');
  });

  it('allows internal PENDING planning status when explicitly opted in', () => {
    expect(
      evaluateExecutionDatePolicy('2026-12-12', '2026-12-07', { allowPendingForPlanning: true, status: 'PENDING' }),
    ).toEqual({ ok: true, day: '2026-12-12' });
  });

  it('enumerates inclusive civil days capped safely across year boundaries', () => {
    expect(enumerateCivilDays('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
    expect(enumerateCivilDays('2026-01-01', '2026-12-31', 10)).toHaveLength(10);
  });
});
