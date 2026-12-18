import { describe, expect, it } from 'vitest';
import { freeGaps } from '../lib/life/agenda';
import {
  actionsForDay,
  earliestRoutineEffectiveFrom,
  emptyDayMessage,
  historicalPlanningReliable,
  pastEmptyWeekNotice,
} from '../features/week/calendar/plan-day';
import { rowEditScope } from '../features/week/editor/row-scope';
import { creationOccurrenceKey, expectedRevisionOf, occurrenceKeyOf } from '../features/week/records/record-identity';
import { civilMonday, civilRangeLabel, exactWeekOffset, santiagoNowMinutes } from '../lib/life/life-week';

describe('free gaps', () => {
  it('does not treat an overlap as free time', () => {
    expect(freeGaps([
      { order: 9 * 60, minutes: 8 * 60, piece: 'whole' },
      { order: 13 * 60, minutes: 60, piece: 'whole' },
    ])).toEqual([]);
    expect(freeGaps([
      { order: 9 * 60, minutes: 3 * 60, piece: 'whole' },
      { order: 14 * 60, minutes: 3 * 60, piece: 'whole' },
    ])).toEqual([{ start: 12 * 60, end: 14 * 60, minutes: 120 }]);
  });
});

describe('record identity', () => {
  it('keeps an existing key and uses default only when it is free', () => {
    expect(occurrenceKeyOf({ occurrenceKey: '2026-12-17:1' })).toBe('2026-12-17:1');
    expect(occurrenceKeyOf(null)).toBe('default');
    expect(expectedRevisionOf({ revision: 0 })).toBe(0);
    expect(expectedRevisionOf(null)).toBe(null);
    expect(creationOccurrenceKey('2026-12-17', [])).toBe('default');
    expect(creationOccurrenceKey('2026-12-17', ['default'])).toBe('2026-12-17:1');
    expect(creationOccurrenceKey('2026-12-17', ['2026-12-17:1'])).toBe('default');
  });
});

describe('plan day and review week', () => {
  const action = { id: 'a1', title: 'Escribir', planId: 'p1', planTitle: 'Plan' };

  it('shows a historical record without inventing an occasion', () => {
    const rows = actionsForDay(
      [action],
      [{ actionId: 'a1', days: [], scheduleSource: 'PAUSE' }],
      [{ id: 'r1', actionId: 'a1', day: '2026-12-10', status: 'DONE', occurrenceKey: 'default', revision: 1, note: null }],
      '2026-12-10',
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.records).toHaveLength(1);
    expect(actionsForDay([action], [{ actionId: 'a1', days: [], scheduleSource: 'PAUSE' }], [], '2026-12-10')).toHaveLength(0);
  });

  it('treats a later plan change as an unreliable historical denominator', () => {
    expect(historicalPlanningReliable([{ actionId: 'a1', days: ['2026-12-10'], scheduleSource: 'REVIEW' }])).toBe(true);
    expect(historicalPlanningReliable([{ actionId: 'a1', days: [], scheduleSource: 'LEGACY_CURRENT' }])).toBe(false);
    expect(historicalPlanningReliable(undefined)).toBe(false);
  });

  it('normalizes a review week to its Monday', () => {
    expect(civilMonday('2026-12-17')).toBe('2026-12-14');
    expect(civilMonday('2026-02-31')).toBeNull();
    expect(civilMonday('abc')).toBeNull();
    expect(exactWeekOffset('2026-12-14', '2026-12-07')).toBe(-1);
    expect(civilRangeLabel('2026-12-14', '2026-12-20', '2026-12-18')).toBe('14–20 de diciembre');
    expect(civilRangeLabel('2026-09-28', '2026-10-04', '2026-12-18')).toBe('28 de septiembre–4 de octubre');
    expect(civilRangeLabel('2026-12-28', '2027-01-03', '2026-12-18')).toBe('28 dic 2026–3 ene 2027');
    expect(civilRangeLabel('2025-12-14', '2025-12-20', '2026-12-18')).toBe('14–20 dic 2025');
    expect(santiagoNowMinutes(new Date('2026-12-18T15:30:00Z'))).toBe(12 * 60 + 30);
  });
});

describe('row edit scope', () => {
  const base = { today: '2026-12-18', planAssignment: false };

  it('asks to apply the routine before editing a preview date', () => {
    expect(rowEditScope({ ...base, mode: 'ABSENT', viewingCurrent: true, dayIso: '2026-12-18', hasSession: false })).toEqual({ kind: 'apply' });
    expect(rowEditScope({ ...base, mode: 'ABSENT', viewingCurrent: true, dayIso: '2026-12-17', hasSession: false }).kind).toBe('past-date');
  });

  it('opens the date editor only for a real session from today forward', () => {
    expect(rowEditScope({ ...base, mode: 'REALIZED', viewingCurrent: true, dayIso: '2026-12-18', hasSession: true }).kind).toBe('session');
    expect(rowEditScope({ ...base, mode: 'REALIZED', viewingCurrent: false, dayIso: '2026-12-11', hasSession: true }).kind).toBe('past-week');
    expect(rowEditScope({ ...base, mode: 'FORECAST', viewingCurrent: false, dayIso: '2026-12-25', hasSession: false }).kind).toBe('future-week');
  });
});

describe('past empty week and paused plan notices', () => {
  it('computes earliest active routine effectiveFrom date', () => {
    expect(
      earliestRoutineEffectiveFrom([
        { archivedAt: null, policy: { effectiveFrom: '2026-12-16T10:00:00.000Z' } },
        { archivedAt: null, policy: { effectiveFrom: '2026-12-14' } },
        { archivedAt: '2026-12-10', policy: { effectiveFrom: '2026-12-01' } },
      ]),
    ).toBe('2026-12-14');
  });

  it('distinguishes mid-week routine confirmation on an applied week from unapplied preview and realized free days', () => {
    // Mid-week confirmed (Wed Dec 16), week APPLIED (absent=false), Mon/Tue empty
    const midWeekApplied = pastEmptyWeekNotice({
      todayIso: '2026-12-18',
      absent: false,
      routineEffectiveFrom: '2026-12-16',
      emptyDayIsos: ['2026-12-14', '2026-12-15'],
    });
    expect(midWeekApplied?.message).toContain('anteriores al inicio de tu rutina');

    // Routine confirmed earlier (Dec 1), viewing current week in ABSENT preview, Mon-Thu empty
    const unappliedPreview = pastEmptyWeekNotice({
      todayIso: '2026-12-18',
      absent: true,
      routineEffectiveFrom: '2026-12-01',
      emptyDayIsos: ['2026-12-14', '2026-12-15'],
    });
    expect(unappliedPreview?.message).toContain('aún no se ha aplicado');
    expect(unappliedPreview?.message).not.toContain('confirmarla');

    // Realized week after routine confirmation with a free past day -> no false notice
    const realizedFreeDay = pastEmptyWeekNotice({
      todayIso: '2026-12-18',
      absent: false,
      routineEffectiveFrom: '2026-12-01',
      emptyDayIsos: ['2026-12-16'],
    });
    expect(realizedFreeDay).toBeNull();
    expect(
      emptyDayMessage({
        dayIso: '2026-12-16',
        dayLabelLower: 'miércoles',
        todayIso: '2026-12-18',
        absent: false,
        routineEffectiveFrom: '2026-12-01',
      }),
    ).toBe('Sin bloques con horario fijo guardados para el miércoles.');
  });

  it('marks paused plan rows with historical records as paused so writes stay blocked while records remain visible', () => {
    const rows = actionsForDay(
      [{ id: 'a1', title: 'Escribir', planId: 'p1', planTitle: 'Plan', planStage: 'PAUSED' }],
      [{ actionId: 'a1', days: [], scheduleSource: 'PAUSE' }],
      [{ id: 'r1', actionId: 'a1', day: '2026-12-17', status: 'DONE', occurrenceKey: 'default', revision: 1, note: null }],
      '2026-12-17',
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.paused).toBe(true);
    expect(rows[0]?.records[0]?.status).toBe('DONE');
  });
});
