import { describe, expect, it } from 'vitest';
import { readProfileLife, readWeekFocus } from '../src/journey/profile-life';

const empty = {
  today: '2026-11-11',
  purpose: null,
  currentWeek: null,
  organizedWeekCount: 0,
  plans: [],
  outcomes: [],
  reviewedWeekStart: null,
  reviewedNote: null,
  latestActivityOn: null,
};

describe('readProfileLife', () => {
  it('no inventa dirección, semana ni planes', () => {
    const life = readProfileLife(empty);
    expect(life.direction).toBeNull();
    expect(life.week).toBeNull();
    expect(life.activePlans).toEqual([]);
    expect(life.learnings).toEqual([]);
    expect(life.pause).toBeNull();
  });

  it('lee la prioridad semanal declarada y descarta un área desconocida', () => {
    expect(readWeekFocus({ focus: { area: 'MONEY', note: ' Cuentas ' } })).toEqual({ area: 'MONEY', note: 'Cuentas' });
    expect(readWeekFocus({ focus: { area: 'LIBRE', note: '' } })).toEqual({ area: null, note: null });
    const life = readProfileLife({
      ...empty,
      currentWeek: {
        weekStart: '2026-11-09',
        status: 'CONFIRMED',
        payload: { focus: { area: 'REST_BODY', note: 'Dormir' } },
        reviewCompletedAt: null,
      },
      organizedWeekCount: 1,
    });
    expect(life.week).toMatchObject({ weekStart: '2026-11-09', confirmed: true, focusArea: 'REST_BODY', focusNote: 'Dormir', reviewed: false });
  });

  it('solo lista planes abiertos y aprendizajes con estado LEARNING', () => {
    const life = readProfileLife({
      ...empty,
      plans: [
        { id: 'draft', title: 'Borrador', territory: 'MENTALIDAD', stage: 'PREPARING', status: 'DRAFT', isFocus: false },
        { id: 'on', title: 'Caminar', territory: 'SALUD_FISICA', stage: 'ACTIVE', status: 'ACTIVE', isFocus: true },
      ],
      outcomes: [
        { id: 'n', planId: 'on', planTitle: 'Caminar', status: 'NOTE', text: 'No es aprendizaje', createdAt: '2026-11-10T00:00:00.000Z' },
        { id: 'l', planId: 'on', planTitle: 'Caminar', status: 'LEARNING', text: ' Dormí mejor ', createdAt: '2026-11-11T00:00:00.000Z' },
      ],
    });
    expect(life.activePlans.map((plan) => plan.id)).toEqual(['on']);
    expect(life.learnings).toEqual([
      expect.objectContaining({ id: 'l', text: 'Dormí mejor', planId: 'on' }),
    ]);
  });

  it('una pausa de 21 días no aparece si hay una semana confirmada reciente', () => {
    const quiet = readProfileLife({
      ...empty,
      today: '2026-12-07',
      reviewedWeekStart: '2026-11-09',
      latestActivityOn: '2026-11-09',
    });
    expect(quiet.pause).toEqual({ days: 28, weekStart: '2026-11-09' });
    const back = readProfileLife({
      ...empty,
      today: '2026-12-07',
      reviewedWeekStart: '2026-11-09',
      latestActivityOn: '2026-11-09',
      currentWeek: { weekStart: '2026-11-30', status: 'CONFIRMED', payload: {}, reviewCompletedAt: null },
    });
    expect(back.pause).toBeNull();
  });
});
