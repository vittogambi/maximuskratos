import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { payloadHash } from '../src/journey/life/command';
import { distributeActivity, distributeTemplate, overlapUnion, templateTotals } from '../src/journey/life/distribution';
import { isDeclaredAuditDatabase, lifeLabEnabled, lifeSliceEnabled, parseDatabaseTarget } from '../src/journey/life/life-slice-gate';
import type { OccurrenceRow } from '../src/journey/life/model';
import { hadExecutionToday, policyStartsOn, type PolicyRow } from '../src/journey/life/policy';
import { isImmutable, occupiesHabitualSlot, reconcileActivityWeek, virtualWeekItems } from '../src/journey/life/reconcile';
import { gymSchedule, mixedHabitualSchedule, parseSchedule, sleepSchedule, wishSchedule, workSchedule } from '../src/journey/life/schedule';
import {
  civilDayLengthMinutes,
  civilWeekMinutes,
  classifyWallClock,
  elapsedMinutes,
  occupationPieces,
  TEMPLATE_WEEK_MINUTES,
} from '../src/journey/life/time';

function policy(partial: Partial<PolicyRow> & Pick<PolicyRow, 'id' | 'schedule' | 'effectiveFrom'>): PolicyRow {
  return {
    activityId: 'act',
    revision: 1,
    effectiveTo: null,
    title: 'Trabajo',
    typeKey: 'work',
    territory: null,
    commitment: 'REQUIRED',
    tracking: 'NONE',
    incorporation: 'INCORPORATED',
    exclusive: true,
    ...partial,
  };
}

function occ(partial: Partial<OccurrenceRow> & Pick<OccurrenceRow, 'id' | 'slot' | 'habitualKey' | 'lineOrdinal'>): OccurrenceRow {
  return {
    activityId: 'act',
    policyId: 'p1',
    weekStart: '2026-12-07',
    origin: 'PROJECTED',
    shield: null,
    nominalMinutes: 60,
    plannedDay: null,
    plannedStart: null,
    plannedEnd: null,
    spansNextDay: false,
    status: 'EXPECTED',
    revision: 0,
    ...partial,
  };
}

describe('life temporal contract', () => {
  it('keeps the independently verified September 2026 night', () => {
    expect(civilDayLengthMinutes('2026-09-05')).toBe(1440);
    expect(civilDayLengthMinutes('2026-09-06')).toBe(1380);
    expect(elapsedMinutes('2026-09-05', 22 * 60, 6 * 60, true)).toBe(420);
    expect(occupationPieces('2026-09-05', 22 * 60, 6 * 60, true)).toEqual([
      { day: '2026-09-05', minutes: 120 },
      { day: '2026-09-06', minutes: 300 },
    ]);
    expect(classifyWallClock('2026-09-06', 0)).toBe('nonexistent');
  });

  it('measures the April 2026 night with the same library', () => {
    expect(civilDayLengthMinutes('2026-04-04')).toBe(1500);
    expect(civilDayLengthMinutes('2026-04-05')).toBe(1440);
    expect(elapsedMinutes('2026-04-04', 22 * 60, 6 * 60, true)).toBe(540);
    expect(occupationPieces('2026-04-04', 22 * 60, 6 * 60, true)).toEqual([
      { day: '2026-04-04', minutes: 180 },
      { day: '2026-04-05', minutes: 360 },
    ]);
    expect(classifyWallClock('2026-04-04', 23 * 60)).toBe('ambiguous');
  });

  it('splits a normal night across two weeks without duplicating nominal time', () => {
    expect(elapsedMinutes('2026-12-06', 22 * 60, 6 * 60, true)).toBe(480);
    expect(occupationPieces('2026-12-06', 22 * 60, 6 * 60, true)).toEqual([
      { day: '2026-12-06', minutes: 120 },
      { day: '2026-12-07', minutes: 360 },
    ]);
    expect(civilWeekMinutes('2026-03-30')).toBe(10140);
    expect(TEMPLATE_WEEK_MINUTES).toBe(10080);
  });
});

describe('life schedule', () => {
  it('accepts the gym slice and mixed habitual lines', () => {
    expect(parseSchedule(gymSchedule()).lines).toHaveLength(1);
    expect(parseSchedule(mixedHabitualSchedule()).lines).toHaveLength(3);
  });

  it('rejects metric as an unsupported type, not as a block', () => {
    try {
      parseSchedule({ kind: 'metric', unit: 'ml', aggregation: 'sum', targetOp: 'at_least', targetValue: 2500 });
      throw new Error('expected metric rejection');
    } catch (error) {
      expect(error).toMatchObject({ code: 'METRIC_NOT_IN_PHASE' });
    }
    try {
      parseSchedule({
        version: 1,
        lines: [{ key: 'water', kind: 'METRIC', unit: 'ml' }],
      });
      throw new Error('expected metric line rejection');
    } catch (error) {
      expect(error).toMatchObject({ code: 'METRIC_NOT_IN_PHASE' });
    }
  });

  it('rejects equal clocks, extra keys and self overlap', () => {
    expect(() =>
      parseSchedule({
        version: 1,
        lines: [{ key: 'a', kind: 'CLOCK', days: [1], start: '09:00', end: '09:00', spansNextDay: false }],
      }),
    ).toThrow();
    expect(() =>
      parseSchedule({
        version: 1,
        lines: [{ key: 'a', kind: 'COUNT', count: 3, minutesEach: 60, dayConstraint: 'ONLY', days: [1], moment: null, extra: 1 }],
      }),
    ).toThrow();
  });
});

describe('life policy start', () => {
  it('starts today without execution and tomorrow with a shielded execution', () => {
    expect(policyStartsOn('2026-12-07', false)).toBe('2026-12-07');
    expect(policyStartsOn('2026-12-07', true)).toBe('2026-12-08');
    expect(hadExecutionToday([occ({ id: '1', slot: 0, habitualKey: 'gym', lineOrdinal: 0, plannedDay: '2026-12-07', shield: 'EXECUTED' })], '2026-12-07')).toBe(true);
  });
});

describe('life reconcile', () => {
  it('projects three gym sessions and keeps ids when nothing changed', () => {
    const gym = policy({
      id: 'p1',
      title: 'Gimnasio',
      typeKey: 'sport',
      commitment: 'DESIRED',
      tracking: 'OPTIONAL',
      effectiveFrom: '2026-12-07',
      schedule: gymSchedule(),
    });
    const first = reconcileActivityWeek({
      today: '2026-12-07',
      weekStart: '2026-12-07',
      changeFrom: '2026-12-07',
      policies: [gym],
      occurrences: [],
      activityId: 'act',
      allocate: { id: () => randomUUID() },
    });
    expect(first.occurrences.filter((row) => row.status !== 'CANCELLED')).toHaveLength(3);
    const second = reconcileActivityWeek({
      today: '2026-12-07',
      weekStart: '2026-12-07',
      changeFrom: '2026-12-07',
      policies: [gym],
      occurrences: first.occurrences,
      activityId: 'act',
      allocate: { id: () => randomUUID() },
    });
    expect(second.createdIds).toEqual([]);
    expect(second.occurrences.map((row) => row.id)).toEqual(first.occurrences.map((row) => row.id));
  });

  it('keeps Monday to Wednesday clocks when Thursday hours change', () => {
    const oldLine = {
      version: 1 as const,
      lines: [{ key: 'work', kind: 'CLOCK' as const, days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00', spansNextDay: false }],
    };
    const newLine = {
      version: 1 as const,
      lines: [{ key: 'work', kind: 'CLOCK' as const, days: [1, 2, 3, 4, 5], start: '10:00', end: '16:00', spansNextDay: false }],
    };
    const v1 = policy({ id: 'p1', effectiveFrom: '2026-12-07', effectiveTo: '2026-12-10', schedule: oldLine });
    const v2 = policy({ id: 'p2', revision: 2, effectiveFrom: '2026-12-10', schedule: newLine });
    const seed = reconcileActivityWeek({
      today: '2026-12-07',
      weekStart: '2026-12-07',
      changeFrom: '2026-12-07',
      policies: [{ ...v1, effectiveTo: null }],
      occurrences: [],
      activityId: 'act',
      allocate: { id: () => randomUUID() },
    });
    const monday = seed.occurrences.find((row) => row.plannedDay === '2026-12-07')!;
    const thursday = seed.occurrences.find((row) => row.plannedDay === '2026-12-10')!;
    const after = reconcileActivityWeek({
      today: '2026-12-10',
      weekStart: '2026-12-07',
      changeFrom: '2026-12-10',
      policies: [v1, v2],
      occurrences: seed.occurrences,
      activityId: 'act',
      allocate: { id: () => randomUUID() },
    });
    const mondayAfter = after.occurrences.find((row) => row.id === monday.id)!;
    const thursdayAfter = after.occurrences.find((row) => row.id === thursday.id)!;
    expect(mondayAfter.plannedStart).toBe('09:00');
    expect(mondayAfter.policyId).toBe('p1');
    expect(isImmutable(mondayAfter, '2026-12-10')).toBe(true);
    expect(thursdayAfter.plannedStart).toBe('10:00');
    expect(thursdayAfter.policyId).toBe('p2');
  });

  it('keeps three week exceptions when the habitual count drops to one', () => {
    const three = policy({ id: 'p1', effectiveFrom: '2026-12-07', effectiveTo: '2026-12-10', schedule: gymSchedule() });
    const one = policy({
      id: 'p2',
      revision: 2,
      effectiveFrom: '2026-12-10',
      schedule: {
        version: 1,
        lines: [{ key: 'gym', kind: 'COUNT', count: 1, minutesEach: 60, dayConstraint: 'ONLY', days: [1, 2, 3, 4, 5], moment: null }],
      },
    });
    const placed = [0, 1, 2].map((slot) =>
      occ({
        id: `w${slot}`,
        slot,
        habitualKey: 'gym',
        lineOrdinal: slot,
        origin: 'WEEK',
        plannedDay: `2026-12-0${7 + slot}`,
        plannedStart: '19:00',
        plannedEnd: '20:00',
      }),
    );
    const after = reconcileActivityWeek({
      today: '2026-12-10',
      weekStart: '2026-12-07',
      changeFrom: '2026-12-10',
      policies: [three, one],
      occurrences: placed,
      activityId: 'act',
      allocate: { id: () => randomUUID() },
    });
    const live = after.occurrences.filter((row) => row.status !== 'CANCELLED');
    expect(live).toHaveLength(3);
    expect(live.every((row) => row.origin === 'WEEK')).toBe(true);
    expect(after.createdIds).toEqual([]);
  });

  it('cancels unexecuted projections when archived today without creating replacements', () => {
    const gym = policy({
      id: 'p1',
      title: 'Gimnasio',
      typeKey: 'sport',
      commitment: 'DESIRED',
      tracking: 'OPTIONAL',
      effectiveFrom: '2026-12-07',
      effectiveTo: '2026-12-08',
      schedule: gymSchedule(),
    });
    const seed = reconcileActivityWeek({
      today: '2026-12-07',
      weekStart: '2026-12-07',
      changeFrom: '2026-12-07',
      policies: [{ ...gym, effectiveTo: null }],
      occurrences: [],
      activityId: 'act',
      allocate: { id: () => randomUUID() },
    });
    const executed = seed.occurrences[0];
    executed.shield = 'EXECUTED';
    executed.plannedDay = '2026-12-07';
    executed.nominalMinutes = 60;
    const after = reconcileActivityWeek({
      today: '2026-12-07',
      weekStart: '2026-12-07',
      changeFrom: '2026-12-07',
      policies: [gym],
      occurrences: seed.occurrences,
      activityId: 'act',
      allocate: { id: () => randomUUID() },
      archivedAt: '2026-12-07',
    });
    const live = after.occurrences.filter((row) => row.status !== 'CANCELLED');
    expect(live.map((row) => row.id)).toEqual([executed.id]);
    expect(after.createdIds).toEqual([]);
  });

  it('keeps four shielded sessions when the count drops from five to three', () => {
    const five = policy({
      id: 'p1',
      effectiveFrom: '2026-12-07',
      effectiveTo: '2026-12-10',
      schedule: {
        version: 1,
        lines: [{ key: 'gym', kind: 'COUNT', count: 5, minutesEach: 60, dayConstraint: 'ONLY', days: [1, 2, 3, 4, 5], moment: null }],
      },
    });
    const three = policy({ id: 'p2', revision: 2, effectiveFrom: '2026-12-10', schedule: gymSchedule() });
    const rows = [0, 1, 2, 3, 4].map((slot) =>
      occ({
        id: `s${slot}`,
        slot,
        habitualKey: 'gym',
        lineOrdinal: slot,
        shield: slot < 4 ? 'EXECUTED' : null,
        plannedDay: slot < 4 ? `2026-12-0${7 + slot}` : null,
        nominalMinutes: 60,
      }),
    );
    const after = reconcileActivityWeek({
      today: '2026-12-10',
      weekStart: '2026-12-07',
      changeFrom: '2026-12-10',
      policies: [five, three],
      occurrences: rows,
      activityId: 'act',
      allocate: { id: () => randomUUID() },
    });
    const live = after.occurrences.filter((row) => row.status !== 'CANCELLED');
    expect(live).toHaveLength(4);
    expect(live.map((row) => row.id).sort()).toEqual(['s0', 's1', 's2', 's3']);
    expect(after.occurrences.find((row) => row.id === 's4')?.status).toBe('CANCELLED');
    expect(after.createdIds).toEqual([]);
  });
});

describe('life figures', () => {
  it('moves one anchored gym hour out of the estimate', () => {
    const gym = policy({ id: 'p1', effectiveFrom: '2026-12-07', schedule: gymSchedule(), title: 'Gimnasio', typeKey: 'sport' });
    const rows = [
      occ({ id: 'a', slot: 0, habitualKey: 'gym', lineOrdinal: 0, plannedDay: '2026-12-07', plannedStart: '19:00', plannedEnd: '20:00', origin: 'WEEK' }),
      occ({ id: 'b', slot: 1, habitualKey: 'gym', lineOrdinal: 1 }),
      occ({ id: 'c', slot: 2, habitualKey: 'gym', lineOrdinal: 2 }),
    ];
    const figures = distributeActivity({ weekStart: '2026-12-07', occurrences: rows, policies: [gym], territories: [null] });
    expect(figures.reservedMinutes).toBe(60);
    expect(figures.estimatedMinutes).toBe(120);
    expect(figures.totalMinutes).toBe(180);
    expect(figures.territoryCoverage).toBe('none');
  });

  it('keeps a cancelled week exception so count does not recreate it', () => {
    const gym = policy({
      id: 'p1',
      title: 'Gimnasio',
      typeKey: 'sport',
      commitment: 'DESIRED',
      tracking: 'OPTIONAL',
      effectiveFrom: '2026-12-07',
      schedule: gymSchedule(),
    });
    const first = reconcileActivityWeek({
      today: '2026-12-07',
      weekStart: '2026-12-07',
      changeFrom: '2026-12-07',
      policies: [gym],
      occurrences: [],
      activityId: 'act',
      allocate: { id: () => randomUUID() },
    });
    const cancelled = { ...first.occurrences[0], status: 'CANCELLED' as const, origin: 'WEEK' as const };
    expect(occupiesHabitualSlot(cancelled)).toBe(true);
    const after = reconcileActivityWeek({
      today: '2026-12-07',
      weekStart: '2026-12-07',
      changeFrom: '2026-12-07',
      policies: [gym],
      occurrences: [cancelled, ...first.occurrences.slice(1)],
      activityId: 'act',
      allocate: { id: () => randomUUID() },
    });
    expect(after.createdIds).toEqual([]);
    expect(after.occurrences.filter((row) => row.status !== 'CANCELLED')).toHaveLength(2);
    expect(after.occurrences.find((row) => row.id === cancelled.id)?.status).toBe('CANCELLED');
  });

  it('counts mixed habitual as 60 reserved and 120 estimated on one activity', () => {
    const mixed = policy({ id: 'p1', effectiveFrom: '2026-12-07', schedule: mixedHabitualSchedule(), title: 'Gimnasio', typeKey: 'sport' });
    const projected = reconcileActivityWeek({
      today: '2026-12-07',
      weekStart: '2026-12-07',
      changeFrom: '2026-12-07',
      policies: [mixed],
      occurrences: [],
      activityId: 'act',
      allocate: { id: () => randomUUID() },
    });
    const figures = distributeActivity({
      weekStart: '2026-12-07',
      occurrences: projected.occurrences,
      policies: [mixed],
      territories: [null],
    });
    expect(projected.occurrences.filter((row) => row.status !== 'CANCELLED')).toHaveLength(3);
    expect(figures.reservedMinutes).toBe(60);
    expect(figures.estimatedMinutes).toBe(120);
    expect(figures.totalMinutes).toBe(180);
  });

  it('reads the 168 hour template without doubling a night shift', () => {
    const sleep = distributeTemplate(sleepSchedule());
    const work = distributeTemplate(workSchedule());
    const gym = distributeTemplate(mixedHabitualSchedule());
    expect(sleep).toEqual({ reservedMinutes: 56 * 60, estimatedMinutes: 0, totalMinutes: 56 * 60 });
    expect(work).toEqual({ reservedMinutes: 40 * 60, estimatedMinutes: 0, totalMinutes: 40 * 60 });
    expect(gym).toEqual({ reservedMinutes: 60, estimatedMinutes: 120, totalMinutes: 180 });
    const totals = templateTotals([
      { incorporation: 'INCORPORATED', schedule: sleepSchedule() },
      { incorporation: 'INCORPORATED', schedule: workSchedule() },
      { incorporation: 'INCORPORATED', schedule: mixedHabitualSchedule() },
      { incorporation: 'ASPIRATIONAL', schedule: wishSchedule() },
    ]);
    expect(totals).toEqual({
      reservedMinutes: 97 * 60,
      estimatedMinutes: 2 * 60,
      totalMinutes: 99 * 60,
      unblockedMinutes: 71 * 60,
      remainderMinutes: 69 * 60,
      unknownDurationCount: 0,
    });
  });

  it('reports union 9, conflict 1 and margin 15 for exclusive overlap', () => {
    const work = { start: 9 * 60, end: 18 * 60 };
    const train = { start: 15 * 60, end: 16 * 60 };
    const { occupied, conflict } = overlapUnion([work, train]);
    expect(occupied).toBe(9 * 60);
    expect(conflict).toBe(60);
    expect(1440 - occupied).toBe(15 * 60);
  });
});

describe('life virtual week', () => {
  it('is deterministic and has no persisted ids', () => {
    const gym = policy({ id: 'p1', effectiveFrom: '2026-12-07', schedule: gymSchedule(), title: 'Gimnasio', typeKey: 'sport' });
    const a = virtualWeekItems({ weekStart: '2026-11-30', activityId: 'act', policies: [gym] });
    const b = virtualWeekItems({ weekStart: '2026-11-30', activityId: 'act', policies: [gym] });
    expect(a).toEqual(b);
    expect(a.every((item) => item.id === null && item.ref.startsWith('virtual:'))).toBe(true);
  });
});

describe('life command hash', () => {
  it('is stable regardless of key order and ignores commandKey', () => {
    const a = payloadHash({ op: 'place', day: '2026-12-07', commandKey: 'x', expectedRevision: 0 });
    const b = payloadHash({ expectedRevision: 0, op: 'place', day: '2026-12-07', commandKey: 'y' });
    expect(a).toBe(b);
    expect(payloadHash({ op: 'move', day: '2026-12-07' })).not.toBe(a);
  });
});

describe('life slice gate', () => {
  it('opens only on the authorized local database', () => {
    expect(parseDatabaseTarget('postgresql://mk:secret@127.0.0.1:5433/mk_life_phase1')).toEqual({
      host: '127.0.0.1',
      port: '5433',
      name: 'mk_life_phase1',
    });
    expect(
      lifeSliceEnabled({
        MK_LIFE_SLICE: '1',
        MK_LIFE_DATABASE: 'mk_life_phase1',
        DATABASE_URL: 'postgresql://mk:secret@127.0.0.1:5433/mk_life_phase1',
      }),
    ).toBe(true);
    expect(
      lifeSliceEnabled({
        MK_LIFE_SLICE: '1',
        MK_LIFE_DATABASE: 'mk_life_phase1',
        DATABASE_URL: 'postgresql://mk:secret@127.0.0.1:5433/maximuskratos',
      }),
    ).toBe(false);
    expect(lifeSliceEnabled({ MK_LIFE_SLICE: '1', MK_LIFE_DATABASE: 'mk_life_phase1' })).toBe(false);
    expect(
      lifeSliceEnabled({
        MK_LIFE_SLICE: '1',
        MK_LIFE_DATABASE: 'mk_life_phase2c',
        DATABASE_URL: 'postgresql://mk:secret@127.0.0.1:5433/mk_life_phase2c',
      }),
    ).toBe(true);
    expect(
      lifeSliceEnabled({
        MK_LIFE_SLICE: '1',
        MK_LIFE_DATABASE: 'mk_life_phase3',
        DATABASE_URL: 'postgresql://mk:secret@127.0.0.1:5433/mk_life_phase3',
      }),
    ).toBe(true);
    expect(
      lifeSliceEnabled({
        MK_LIFE_SLICE: '1',
        MK_LIFE_SUITE: '1',
        MK_LIFE_DATABASE: 'mk_life_test',
        DATABASE_URL: 'postgresql://mk:secret@127.0.0.1:5433/mk_life_test',
      }),
    ).toBe(true);
    expect(
      lifeSliceEnabled({
        MK_LIFE_SLICE: '1',
        MK_LIFE_DATABASE: 'mk_life_test',
        DATABASE_URL: 'postgresql://mk:secret@127.0.0.1:5433/mk_life_test',
      }),
    ).toBe(false);
    expect(
      lifeLabEnabled({
        MK_LIFE_SLICE: '1',
        MK_LIFE_LAB: '1',
        MK_LIFE_DATABASE: 'mk_life_phase3',
        DATABASE_URL: 'postgresql://mk:secret@127.0.0.1:5433/mk_life_phase3',
      }),
    ).toBe(true);
    expect(
      lifeLabEnabled({
        MK_LIFE_SLICE: '1',
        MK_LIFE_DATABASE: 'mk_life_phase3',
        DATABASE_URL: 'postgresql://mk:secret@127.0.0.1:5433/mk_life_phase3',
      }),
    ).toBe(false);
    const audit = {
      MK_LIFE_SLICE: '1',
      MK_LIFE_PROFILE: 'isolated',
      MK_LIFE_DATABASE: 'mk_browser_audit',
      DATABASE_URL: 'postgresql://mk:secret@127.0.0.1:5433/mk_browser_audit',
    };
    expect(lifeSliceEnabled(audit)).toBe(true);
    expect(lifeSliceEnabled({ ...audit, DATABASE_URL: 'postgresql://mk:secret@127.0.0.1:5433/mk_life_phase3' })).toBe(false);
    expect(lifeSliceEnabled({ ...audit, MK_LIFE_DATABASE: 'mk_life_phase3' })).toBe(false);
    expect(lifeSliceEnabled({ ...audit, NODE_ENV: 'production' })).toBe(false);
    expect(lifeSliceEnabled({ ...audit, RAILWAY_ENVIRONMENT: 'staging' })).toBe(false);
    expect(lifeSliceEnabled({ MK_LIFE_SLICE: '1', MK_LIFE_DATABASE: 'mk_browser_audit' })).toBe(false);
    expect(isDeclaredAuditDatabase(audit)).toBe(true);
    expect(isDeclaredAuditDatabase({ ...audit, MK_LIFE_DATABASE: 'mk_life_phase3' })).toBe(false);
    expect(isDeclaredAuditDatabase({ MK_AUDIT_STACK: '1' })).toBe(false);
  });

  it('resolves all 1440 wall-clock minutes accurately across normal, spring-forward and fall-back DST days in America/Santiago', () => {
    // 2026-09-06: Santiago springs forward 00:00 -> 01:00 (00:00..00:59 nonexistent, 1380 min day)
    for (let m = 0; m < 1440; m += 1) {
      const kind = classifyWallClock('2026-09-06', m);
      expect(kind).toBe(m < 60 ? 'nonexistent' : 'ok');
    }
    // 2026-04-04: Santiago falls back 24:00 -> 23:00 (23:00..23:59 ambiguous, 1500 min day)
    for (let m = 0; m < 1440; m += 1) {
      const kind = classifyWallClock('2026-04-04', m);
      expect(kind).toBe(m >= 23 * 60 ? 'ambiguous' : 'ok');
    }
    // 2026-12-07: normal 1440-minute day
    for (let m = 0; m < 1440; m += 1) {
      expect(classifyWallClock('2026-12-07', m)).toBe('ok');
    }
  });
});
