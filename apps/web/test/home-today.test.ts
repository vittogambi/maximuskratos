import { describe, expect, it } from 'vitest';
import { homeHeroUsesOccasion, selectHomeOccasions } from '@/lib/home-today';
import type { CalendarPayload } from '@/lib/journey-api';

function calendar(partial: Partial<CalendarPayload> & Pick<CalendarPayload, 'today' | 'plans'>): CalendarPayload {
  return {
    timezone: 'America/Santiago',
    weekStart: '2026-11-09',
    records: [],
    schedules: [],
    ...partial,
  };
}

const plan = {
  id: 'p1',
  title: 'Una promesa pequeña',
  outcome: 'Terminar lo que empiezo',
  priorityNote: null,
  linkKind: null,
  valueRef: null,
  purposeRevisionId: null,
  status: 'ACTIVE' as const,
  stage: 'ACTIVE',
  territory: 'MENTALIDAD',
  actions: [
    {
      id: 'a-flex',
      title: 'Pausa antes del correo',
      doneWhen: 'Me detuve antes de abrir el correo.',
      weekday: null,
      domain: null,
      active: true,
      pausedAt: null,
    },
    {
      id: 'a-tue',
      title: 'Revisar la lista',
      doneWhen: 'La lista quedó cerrada.',
      weekday: 2,
      domain: null,
      active: true,
      pausedAt: null,
    },
  ],
};

describe('selectHomeOccasions', () => {
  it('puts a flexible action on today and a later weekday in upcoming', () => {
    const selected = selectHomeOccasions(calendar({ today: '2026-11-09', plans: [plan] }));
    expect(selected.today.map((row) => row.actionId)).toEqual(['a-flex']);
    expect(selected.today[0]?.flexible).toBe(true);
    expect(selected.upcoming.map((row) => row.actionId)).toEqual(['a-tue']);
    expect(selected.upcoming[0]?.day).toBe('2026-11-10');
  });

  it('does not offer an action already marked done today', () => {
    const selected = selectHomeOccasions(calendar({
      today: '2026-11-10',
      plans: [plan],
      records: [{ id: 'r1', actionId: 'a-tue', day: '2026-11-10', status: 'DONE', note: null }],
    }));
    expect(selected.today.map((row) => row.actionId)).toEqual(['a-flex']);
  });

  it('keeps a repeated flexible action on today after an earlier day was done', () => {
    const repeated = {
      ...plan,
      actions: plan.actions.map((action) => action.id === 'a-flex' ? { ...action, occasionsPerWeek: 5 } : action),
    };
    const selected = selectHomeOccasions(calendar({
      today: '2026-11-11',
      plans: [repeated],
      records: [{ id: 'r1', actionId: 'a-flex', day: '2026-11-09', status: 'DONE', note: null }],
    }));
    expect(selected.today.map((row) => row.actionId)).toEqual(['a-flex']);
  });

  it('keeps pause and draft heroes ahead of a today occasion', () => {
    expect(homeHeroUsesOccasion('paused', 2)).toBe(false);
    expect(homeHeroUsesOccasion('active', 1)).toBe(true);
    expect(homeHeroUsesOccasion('active', 0)).toBe(false);
  });
});
