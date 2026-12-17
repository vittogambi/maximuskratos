import { describe, expect, it } from 'vitest';
import { buildWeekAgenda } from '@/lib/life/week-agenda';
import { buildDayTimeline, computeTimelineGaps, computeWeekTimeDistribution } from '@/lib/dates/day-timeline';
import { emptyWeekPlanPayload } from '@/lib/week-plan-api';
import { dashboardNextStep } from '@/lib/dashboard-next';

describe('M9.1 StartDashboard coherence (Checkpoint A)', () => {
  it('returns kind=organized (never empty onboarding) when week is organized without any PersonalPlan', () => {
    const emptyMatrix = [
      { territory: 'MENTALIDAD', label: 'Mentalidad', discover: { state: 'UNEXPLORED' }, design: { state: 'NONE' }, act: { state: 'NONE' }, planCount: 0, plan: null },
      { territory: 'FINANZAS', label: 'Finanzas', discover: { state: 'UNEXPLORED' }, design: { state: 'NONE' }, act: { state: 'NONE' }, planCount: 0, plan: null },
      { territory: 'RELACIONES', label: 'Relaciones', discover: { state: 'UNEXPLORED' }, design: { state: 'NONE' }, act: { state: 'NONE' }, planCount: 0, plan: null },
      { territory: 'SALUD_FISICA', label: 'Salud física', discover: { state: 'UNEXPLORED' }, design: { state: 'NONE' }, act: { state: 'NONE' }, planCount: 0, plan: null },
    ] as unknown as Parameters<typeof dashboardNextStep>[0];

    const next = dashboardNextStep(emptyMatrix, null, { reviewAt: null }, {
      draftOpen: false,
      currentWeekOrganized: true,
      reviewDueWeekStarts: [],
      primaryEntry: 'semana',
    });

    expect(next.kind).toBe('organized');
    expect(next.primaryHref).toBe('/semana');
    expect(next.title).toContain('organizada');
  });
});

describe('M9 Commitment exceptions, timeline gaps & weekly distribution', () => {
  it('applies SKIP and OVERRIDE exceptions without duplicating or mutating other weekdays', () => {
    const payload = {
      ...emptyWeekPlanPayload(),
      commitments: [
        {
          id: 'c-work',
          kind: 'WORK' as const,
          label: 'Trabajo',
          days: [1, 2, 3],
          time: { kind: 'AT' as const, start: '09:00', end: '17:00' },
          exceptions: [
            { day: 2, kind: 'SKIP' as const },
            { day: 3, kind: 'OVERRIDE' as const, label: 'Trabajo media jornada', time: { kind: 'AT' as const, start: '09:00', end: '13:00' } },
          ],
        },
      ],
    };

    const days = buildWeekAgenda(payload, '2026-11-23', '2026-11-23');
    // Monday (1): normal 09:00-17:00
    expect(days[0]!.timed).toHaveLength(1);
    expect(days[0]!.timed[0]!.label).toBe('Trabajo');
    expect(days[0]!.timed[0]!.end).toBe('17:00');
    // Tuesday (2): skipped
    expect(days[1]!.timed).toHaveLength(0);
    // Wednesday (3): overridden 09:00-13:00
    expect(days[2]!.timed).toHaveLength(1);
    expect(days[2]!.timed[0]!.label).toBe('Trabajo media jornada');
    expect(days[2]!.timed[0]!.end).toBe('13:00');
    expect(days[2]!.timed[0]!.sourceId).toBe('c-work');
  });

  it('computes unscheduled gaps (>=60m) and unioned weekly distribution without double-counting overlaps', () => {
    const payload = {
      ...emptyWeekPlanPayload(),
      commitments: [
        {
          id: 'c-1',
          kind: 'WORK' as const,
          label: 'Bloque A',
          days: [1],
          time: { kind: 'AT' as const, start: '09:00', end: '11:00' },
        },
        {
          id: 'c-2',
          kind: 'STUDY' as const,
          label: 'Bloque B solapado',
          days: [1],
          time: { kind: 'AT' as const, start: '10:00', end: '12:00' },
        },
        {
          id: 'c-3',
          kind: 'WORK' as const,
          label: 'Bloque C tarde',
          days: [1],
          time: { kind: 'AT' as const, start: '15:00', end: '17:00' },
        },
      ],
    };

    const days = buildWeekAgenda(payload, '2026-11-23', '2026-11-23');
    const dist = computeWeekTimeDistribution(days);
    // Union of [09:00-11:00, 10:00-12:00] = 3h (180m) + [15:00-17:00] = 2h (120m) => 300m total, NOT 360m!
    expect(dist?.occupiedMinutes).toBe(300);
    expect(dist?.hasOverlaps).toBe(true);
    expect(dist?.overlapDaysCount).toBe(1);

    const tl = buildDayTimeline({
      dayIso: '2026-11-23',
      isToday: true,
      nowMin: 600,
      agendaDay: days[0]!,
      planActions: [],
    });
    const gaps = computeTimelineGaps(tl.timed, 60);
    // Gap between 12:00 (after Bloque B at index 1) and 15:00 (Bloque C at index 2) = 180 min
    expect(gaps.size).toBe(1);
    const gap = gaps.get(1);
    expect(gap?.start).toBe('12:00');
    expect(gap?.end).toBe('15:00');
    expect(gap?.durationMin).toBe(180);
  });
});
