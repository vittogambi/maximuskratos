import { describe, expect, it } from 'vitest';
import { sleepClockOverlap, sleepNightIssues } from '../app/prototipos/vida/v4/agenda';
import { explainConflicts } from '../app/prototipos/vida/v4/conflict-copy';
import { analyzeWeek, WEEK_MINUTES } from '../app/prototipos/vida/v4/time';
import { restRangeTitle } from '../app/prototipos/experiencia/experience-model';
import type { Activity } from '../app/prototipos/vida/v4/model';

describe('Frontend Sleep & Routine Semantics (V11.6 ROUTINE01–ROUTINE06)', () => {
  it('ROUTINE01 & ROUTINE03 — sharing civil days without clock overlap is valid and preserves custom labels', () => {
    const ranges = [
      { id: 'noche', days: [1, 2, 3, 4, 5, 6, 7], start: '23:00', end: '07:00', spansNextDay: true, label: 'Descanso nocturno' },
      { id: 'siesta', days: [1, 2, 3, 4, 5, 6, 7], start: '17:00', end: '18:00', spansNextDay: false, label: 'Siesta' },
    ];
    expect(sleepNightIssues(ranges).overlap).toEqual([]);
    expect(sleepClockOverlap(ranges)).toBeNull();
    expect(restRangeTitle(ranges[0]!, 0, 2)).toBe('Descanso nocturno');
    expect(restRangeTitle(ranges[1]!, 1, 2)).toBe('Siesta');

    // Daytime main rest is NOT mislabeled as "Descanso nocturno"
    expect(
      restRangeTitle({ start: '09:00', end: '16:00', spansNextDay: false }, 0, 2),
    ).toBe('Descanso principal');
  });

  it('ROUTINE04 & ROUTINE06 — explains 5 grouped Siesta/Trabajo conflicts and distinguishes 112h cumulative vs 107h occupied', () => {
    const activities: Activity[] = [
      {
        id: 'rest',
        catalogKey: 'sleep',
        name: 'Dormir',
        type: 'sleep',
        reviewGroup: 'rest_care',
        placement: 'pillar',
        role: 'rest',
        commitment: 'NON_NEGOTIABLE',
        tracking: 'NONE',
        incorporation: 'INCORPORATED',
        schedule: {
          kind: 'clock',
          ranges: [
            { id: 'noche', days: [1, 2, 3, 4, 5, 6, 7], start: '23:00', end: '07:00', spansNextDay: true, label: 'Descanso principal' },
            { id: 'siesta', days: [1, 2, 3, 4, 5, 6, 7], start: '17:00', end: '18:00', spansNextDay: false, label: 'Siesta' },
          ],
        },
        exclusive: true,
        compatibleWith: [],
        territory: null,
        configured: true,
      },
      {
        id: 'work1',
        catalogKey: 'work',
        name: 'Trabajar',
        type: 'work',
        reviewGroup: 'work_study',
        placement: 'pillar',
        role: 'life',
        commitment: 'REQUIRED',
        tracking: 'NONE',
        incorporation: 'INCORPORATED',
        schedule: {
          kind: 'clock',
          ranges: [{ id: 'w1', days: [1, 2, 3, 4, 5], start: '10:00', end: '19:00', spansNextDay: false }],
        },
        exclusive: true,
        compatibleWith: [],
        territory: null,
        configured: true,
      },
      {
        id: 'work2',
        catalogKey: 'second-job',
        name: 'Segundo trabajo',
        type: 'work',
        reviewGroup: 'work_study',
        placement: 'pillar',
        role: 'life',
        commitment: 'REQUIRED',
        tracking: 'NONE',
        incorporation: 'INCORPORATED',
        schedule: {
          kind: 'clock',
          ranges: [{ id: 'w2', days: [6, 7], start: '10:00', end: '12:00', spansNextDay: false }],
        },
        exclusive: true,
        compatibleWith: [],
        territory: null,
        configured: true,
      },
    ];

    const report = analyzeWeek(activities);
    expect(report.summedMinutes).toBe(112 * 60);
    expect(report.occupiedMinutes).toBe(107 * 60);
    expect(report.conflictMinutes).toBe(5 * 60);
    expect(WEEK_MINUTES - report.occupiedMinutes).toBe(61 * 60);

    const explanations = explainConflicts(activities, report.conflicts);
    expect(explanations).toHaveLength(1);
    expect(explanations[0]!.occurrences).toBe(5);
    expect(explanations[0]!.minutesEach).toBe(60);
    expect(explanations[0]!.sentence).toContain('De lunes a viernes');
    expect(explanations[0]!.sentence).toContain('Siesta (17:00 a 18:00)');
    expect(explanations[0]!.sentence).toContain('Trabajo');
    expect(explanations[0]!.sentence).toContain('5 coincidencias de 1 h');
  });
});
