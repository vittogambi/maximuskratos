import { describe, expect, it } from 'vitest';
import {
  groupEquivalentSessions,
  pickEligibleOccurrence,
  pickOccurrenceForSlot,
  sessionOpenForSlot,
  sessionsDifferForChoice,
} from '@/features/week/editor/slot-sessions';
import type { WeekSession } from '@/lib/life/life-overlay';

function session(partial: Partial<WeekSession> & Pick<WeekSession, 'id' | 'name'>): WeekSession {
  return {
    activityId: 'gym',
    type: 'sport',
    minutes: 60,
    day: null,
    iso: null,
    start: null,
    end: null,
    spansNextDay: false,
    revision: 0,
    shield: null,
    status: 'PLANNED',
    ...partial,
  };
}

describe('slot session grouping', () => {
  it('groups equivalent sessions and picks one occurrence by id', () => {
    const groups = groupEquivalentSessions([
      session({ id: 'c', name: 'Gimnasio' }),
      session({ id: 'a', name: 'Gimnasio' }),
      session({ id: 'b', name: 'Gimnasio' }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toHaveLength(3);
    expect(sessionsDifferForChoice(groups[0])).toBe(false);
    expect(pickEligibleOccurrence(groups[0])?.id).toBe('a');
  });

  it('picks the next unused weekly session after one day is already recorded', () => {
    const group = [
      session({ id: 'a', name: 'Gimnasio' }),
      session({ id: 'b', name: 'Gimnasio' }),
      session({ id: 'c', name: 'Gimnasio' }),
    ];
    const logs = [{ occurrenceId: 'a', day: '2026-12-23' }];
    expect(sessionOpenForSlot(group[0], '2026-12-24', logs)).toBe(false);
    expect(sessionOpenForSlot(group[0], '2026-12-23', logs)).toBe(true);
    expect(pickOccurrenceForSlot(group, '2026-12-24', logs)?.id).toBe('b');
    expect(pickOccurrenceForSlot(group, '2026-12-23', logs)?.id).toBe('a');
  });

  it('keeps sessions apart when duration differs', () => {
    const groups = groupEquivalentSessions([
      session({ id: 'a', name: 'Gimnasio', minutes: 60 }),
      session({ id: 'b', name: 'Gimnasio', minutes: 45 }),
    ]);
    expect(groups).toHaveLength(2);
  });
});
