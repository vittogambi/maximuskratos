import { describe, expect, it } from 'vitest';
import { clocksOverlap, parseSchedule } from '../src/journey/life/schedule';
import { analyzeFoundation } from '../src/journey/life/foundation-time';
import { confirmationBlockers } from '../src/journey/life/foundation-sufficiency';

describe('Canonical Backend Routine Interval Engine (V11.6 ROUTINE01–ROUTINE06 & ROUTINE09)', () => {
  it('ROUTINE01 — allows 23:00-07:00 (7 nights) + 17:00-18:00 (7 days) with labels preserved (56h + 7h = 63h)', () => {
    const doc = parseSchedule({
      version: 1,
      lines: [
        { key: 'noche', kind: 'CLOCK', days: [1, 2, 3, 4, 5, 6, 7], start: '23:00', end: '07:00', spansNextDay: true, label: 'Descanso nocturno' },
        { key: 'siesta', kind: 'CLOCK', days: [1, 2, 3, 4, 5, 6, 7], start: '17:00', end: '18:00', spansNextDay: false, label: 'Siesta' },
      ],
    });
    expect(doc.lines).toHaveLength(2);
    expect((doc.lines[0] as { label?: string }).label).toBe('Descanso nocturno');
    expect((doc.lines[1] as { label?: string }).label).toBe('Siesta');

    const report = analyzeFoundation({
      metricCount: 0,
      activities: [
        {
          id: 'rest-1',
          role: 'rest',
          incorporation: 'INCORPORATED',
          configured: true,
          exclusive: true,
          compatibleWith: [],
          schedule: doc,
        },
      ],
    });
    expect(report.occupiedMinutes).toBe(63 * 60);
    expect(report.conflictMinutes).toBe(0);
  });

  it('ROUTINE03 & ROUTINE05 — handles daytime main rest + evening complement, contiguous intervals, and Sun->Mon midnight bleed', () => {
    // Daytime main rest 09:00-16:00 + evening complement 22:00-23:00 (same 7 days) -> valid!
    expect(
      clocksOverlap(
        { key: 'a', kind: 'CLOCK', days: [1, 2, 3, 4, 5, 6, 7], start: '09:00', end: '16:00', spansNextDay: false },
        { key: 'b', kind: 'CLOCK', days: [1, 2, 3, 4, 5, 6, 7], start: '22:00', end: '23:00', spansNextDay: false },
      ),
    ).toBe(false);

    // Contiguous [17:00, 18:00) and [18:00, 19:00) -> NO overlap!
    expect(
      clocksOverlap(
        { key: 'a', kind: 'CLOCK', days: [1, 2, 3, 4, 5], start: '17:00', end: '18:00', spansNextDay: false },
        { key: 'b', kind: 'CLOCK', days: [1, 2, 3, 4, 5], start: '18:00', end: '19:00', spansNextDay: false },
      ),
    ).toBe(false);

    // Partial overlap [17:00, 18:00) and [17:30, 18:30) -> OVERLAP!
    expect(
      clocksOverlap(
        { key: 'a', kind: 'CLOCK', days: [1], start: '17:00', end: '18:00', spansNextDay: false },
        { key: 'b', kind: 'CLOCK', days: [1], start: '17:30', end: '18:30', spansNextDay: false },
      ),
    ).toBe(true);

    // Sunday 23:00-07:00 bleeds into Monday 00:00-07:00 -> collides with Monday 06:00-07:30!
    expect(
      clocksOverlap(
        { key: 'sun', kind: 'CLOCK', days: [7], start: '23:00', end: '07:00', spansNextDay: true },
        { key: 'mon', kind: 'CLOCK', days: [1], start: '06:00', end: '07:30', spansNextDay: false },
      ),
    ).toBe(true);
  });

  it('ROUTINE04 & ROUTINE06 — 112h cumulative vs 107h occupied without double counting (and concrete blocker when exclusive)', () => {
    const restDoc = parseSchedule({
      version: 1,
      lines: [
        { key: 'noche', kind: 'CLOCK', days: [1, 2, 3, 4, 5, 6, 7], start: '23:00', end: '07:00', spansNextDay: true, label: 'Descanso principal' },
        { key: 'siesta', kind: 'CLOCK', days: [1, 2, 3, 4, 5, 6, 7], start: '17:00', end: '18:00', spansNextDay: false, label: 'Siesta' },
      ],
    });
    const work1Doc = parseSchedule({
      version: 1,
      lines: [{ key: 'w1', kind: 'CLOCK', days: [1, 2, 3, 4, 5], start: '10:00', end: '19:00', spansNextDay: false }],
    });
    const work2Doc = parseSchedule({
      version: 1,
      lines: [{ key: 'w2', kind: 'CLOCK', days: [6, 7], start: '10:00', end: '12:00', spansNextDay: false }],
    });

    // Exclusive: detects 5h conflict (Mon-Fri 17:00-18:00)
    const exclusiveActivities = [
      { id: 'rest', title: 'Descanso', role: 'rest' as const, incorporation: 'INCORPORATED' as const, configured: true, exclusive: true, compatibleWith: [], schedule: restDoc },
      { id: 'w1', title: 'Trabajo', role: 'life' as const, incorporation: 'INCORPORATED' as const, configured: true, exclusive: true, compatibleWith: [], schedule: work1Doc },
      { id: 'w2', title: 'Segundo trabajo', role: 'life' as const, incorporation: 'INCORPORATED' as const, configured: true, exclusive: true, compatibleWith: [], schedule: work2Doc },
    ];
    const exclusiveReport = analyzeFoundation({ metricCount: 0, activities: exclusiveActivities });
    expect(exclusiveReport.occupiedMinutes).toBe(107 * 60);
    expect(exclusiveReport.conflictMinutes).toBe(5 * 60);
    const blockers = confirmationBlockers(exclusiveActivities, exclusiveReport, false);
    const conflictBlocker = blockers.find((b) => b.code === 'conflict');
    expect(conflictBlocker?.text).toBe(
      'Descanso y Trabajo coinciden durante 5 h a la semana. Cambia un horario o indica si pueden ocurrir al mismo tiempo.',
    );

    // When allowed together: 0 conflict, 107h occupied, 61h without fixed blocks (never 112h occupied!)
    const allowedReport = analyzeFoundation({
      metricCount: 0,
      activities: [
        { ...exclusiveActivities[0]!, compatibleWith: ['w1'] },
        { ...exclusiveActivities[1]!, compatibleWith: ['rest'] },
        exclusiveActivities[2]!,
      ],
    });
    expect(allowedReport.occupiedMinutes).toBe(107 * 60);
    expect(allowedReport.conflictMinutes).toBe(0);
    expect(7 * 1440 - allowedReport.occupiedMinutes).toBe(61 * 60);
  });

  it('ROUTINE09 — allows two non-overlapping tramos on non-rest activity (two gym/work shifts same day)', () => {
    const workSplit = parseSchedule({
      version: 1,
      lines: [
        { key: 'morning', kind: 'CLOCK', days: [1, 2, 3, 4, 5], start: '09:00', end: '13:00', spansNextDay: false, label: 'Mañana' },
        { key: 'afternoon', kind: 'CLOCK', days: [1, 2, 3, 4, 5], start: '15:00', end: '19:00', spansNextDay: false, label: 'Tarde' },
      ],
    });
    expect(workSplit.lines).toHaveLength(2);
  });
});
