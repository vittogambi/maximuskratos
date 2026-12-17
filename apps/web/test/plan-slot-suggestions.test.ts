import { describe, expect, it } from 'vitest';
import type { Activity } from '@/app/prototipos/vida/v4/model';
import { suggestPlanSlots } from '@/lib/plan-slot-suggestions';

function clockAct(id: string, name: string, type: Activity['type'], days: number[], start: string, end: string, spansNextDay = false): Activity {
  return {
    id,
    catalogKey: null,
    name,
    type,
    reviewGroup: 'work_study',
    placement: 'flex',
    role: type === 'sleep' ? 'rest' : 'life',
    commitment: 'REQUIRED',
    tracking: 'NONE',
    incorporation: 'INCORPORATED',
    schedule: { kind: 'clock', ranges: [{ id: `${id}-r`, days, start, end, spansNextDay }] },
    exclusive: true,
    compatibleWith: [],
    territory: null,
    configured: true,
  };
}

describe('plan-slot-suggestions (F15 deterministic gap finder)', () => {
  it('finds non-overlapping candidate slots after work and avoids sleep and past days', () => {
    const sleep = clockAct('s', 'Descanso', 'sleep', [1, 2, 3, 4, 5, 6, 7], '23:00', '07:00', true);
    const work = clockAct('w', 'Trabajo', 'work', [1, 2, 3, 4, 5], '09:00', '18:00', false);

    const slots = suggestPlanSlots({
      activities: [sleep, work],
      weekStart: '2026-12-07',
      todayIso: '2026-12-09', // Wednesday
      durationMinutes: 15,
      maxSlots: 3,
    });

    expect(slots.length).toBe(3);
    // Must not suggest Monday or Tuesday (past relative to Wed 2026-12-09)
    expect(slots.every((s) => s.dayIso >= '2026-12-09')).toBe(true);
    // Suggestions must fall within waking window without overlapping sleep (00-07) or work (09-18)
    expect(slots[0].day).toBe(3);
    expect(slots[0].start).toBe('07:00');
    expect(slots[0].end).toBe('07:15');
  });

  it('returns empty when day is completely packed within waking window', () => {
    const packed = clockAct('p', 'Bloqueado', 'work', [1, 2, 3, 4, 5, 6, 7], '07:00', '22:00', false);
    const slots = suggestPlanSlots({
      activities: [packed],
      weekStart: '2026-12-07',
      todayIso: '2026-12-07',
      durationMinutes: 30,
    });
    expect(slots).toEqual([]);
  });
});
