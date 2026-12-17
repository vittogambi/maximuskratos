import { describe, expect, it } from 'vitest';
import { explainConflicts } from '../app/prototipos/vida/v4/conflict-copy';
import type { Activity } from '../app/prototipos/vida/v4/model';
import { analyzeWeek } from '../app/prototipos/vida/v4/time';

function clock(id: string, name: string, role: Activity['role'], days: number[], start: string, end: string): Activity {
  return {
    id,
    catalogKey: null,
    name,
    type: role === 'rest' ? 'sleep' : 'work',
    reviewGroup: role === 'rest' ? 'rest_care' : 'work_study',
    placement: 'pillar',
    role,
    commitment: 'REQUIRED',
    tracking: 'NONE',
    incorporation: 'INCORPORATED',
    schedule: { kind: 'clock', ranges: [{ id: `${id}-r`, days, start, end, spansNextDay: false }] },
    exclusive: true,
    compatibleWith: [],
    territory: null,
    configured: true,
  };
}

describe('explainConflicts', () => {
  it('names the weekday overlap between rest and work', () => {
    const activities = [
      clock('rest', 'Descanso', 'rest', [1, 2, 3, 4, 5, 6, 7], '17:00', '18:00'),
      clock('work', 'Trabajo', 'life', [1, 2, 3, 4, 5], '10:00', '19:00'),
    ];
    const report = analyzeWeek(activities);
    expect(explainConflicts(activities, report.conflicts)[0]?.sentence).toBe(
      'De lunes a viernes, Descanso y Trabajo coinciden de 17:00 a 18:00.',
    );
  });
});
