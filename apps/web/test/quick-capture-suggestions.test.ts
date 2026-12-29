import { describe, expect, it } from 'vitest';
import {
  buildRecentHints,
  matchesQuery,
  resolveRecentSelection,
} from '@/features/week/records/quick-capture-suggestions';

describe('quick-capture suggestions', () => {
  it('deduplicates recent logs by stable keys and keeps newest first', () => {
    const rows = buildRecentHints([
      {
        id: '1',
        day: '2026-12-20',
        source: 'HABITUAL',
        lifeActivityId: 'act-1',
        occurrenceId: null,
        title: 'Caminar',
        status: 'DONE',
        actualMinutes: null,
        start: null,
        note: null,
        linkedActionId: null,
        linkedPlanId: null,
        revision: 1,
        createdAt: '2026-12-20T10:00:00.000Z',
        updatedAt: '2026-12-20T10:00:00.000Z',
      },
      {
        id: '2',
        day: '2026-12-21',
        source: 'HABITUAL',
        lifeActivityId: 'act-1',
        occurrenceId: null,
        title: 'Caminar',
        status: 'DONE',
        actualMinutes: null,
        start: null,
        note: null,
        linkedActionId: null,
        linkedPlanId: null,
        revision: 1,
        createdAt: '2026-12-21T10:00:00.000Z',
        updatedAt: '2026-12-21T11:00:00.000Z',
      },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.routineId).toBe('act-1');
  });

  it('filters by query and resolves routine selections', () => {
    expect(matchesQuery('Leer en voz alta', 'leer')).toBe(true);
    const selection = resolveRecentSelection(
      { key: 'routine:a', title: 'Meditar', routineId: 'a' },
      [{ id: 'a', name: 'Meditar' }],
      [],
    );
    expect(selection).toEqual({ kind: 'routine', activity: { id: 'a', name: 'Meditar' } });
  });
});