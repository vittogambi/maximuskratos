import { describe, expect, it } from 'vitest';
import {
  formatDurationLabel,
  formatMinutesAsClock,
  parseClockToMinutes,
  resolveCurrentMinutesForToday,
} from '@/lib/dates/calendar-clock';
import { friendlyNetworkError } from '@/lib/utils/network-error';
import { buildDayTimeline, computeTimeDistribution, findCurrentOrNextBlock } from '@/lib/dates/day-timeline';
import { buildWeekAgenda } from '@/lib/life/week-agenda';
import type { WeekPlanPayload } from '@/lib/week-plan-api';

function basePayload(overrides: Partial<WeekPlanPayload> = {}): WeekPlanPayload {
  return {
    commitments: [],
    rest: { status: 'ANSWERED', windows: [{ id: 'r1', days: [1, 2, 3, 4, 5, 6, 7], sleep: '23:00', wake: '07:00', spansNextDay: true }] },
    focus: { area: 'TASKS', note: 'Tener las tardes despejadas.' },
    result: { outcome: 'Tener las tardes despejadas.', recognition: null, recognitionUnsure: false },
    newActions: [],
    references: [],
    spaces: null,
    obstacles: [],
    ...overrides,
  };
}

describe('calendar-clock', () => {
  it('never mixes a fixture date with the real clock of a different day', () => {
    const now = new Date('2026-12-02T15:30:00.000Z');
    const resolved = resolveCurrentMinutesForToday({
      apiToday: '2026-11-23',
      timezone: 'America/Santiago',
      now,
    });
    expect(resolved).toBeNull();
  });

  it('uses explicit overrideClock ONLY when allowed (local/demo/test)', () => {
    const allowed = resolveCurrentMinutesForToday({
      apiToday: '2026-11-23',
      timezone: 'America/Santiago',
      overrideClock: '16:42',
      allowOverride: true,
    });
    expect(allowed).toBe(16 * 60 + 42);

    const blocked = resolveCurrentMinutesForToday({
      apiToday: '2026-11-23',
      timezone: 'America/Santiago',
      now: new Date('2026-12-02T15:30:00.000Z'),
      overrideClock: '16:42',
      allowOverride: false,
    });
    expect(blocked).toBeNull();
  });

  it('formats durations and clocks accurately', () => {
    expect(parseClockToMinutes('09:30')).toBe(570);
    expect(parseClockToMinutes('24:00')).toBe(1440);
    expect(formatMinutesAsClock(16 * 60 + 42)).toBe('16:42');
    expect(formatDurationLabel(45)).toBe('45 min');
    expect(formatDurationLabel(90)).toBe('1 h 30 min');
    expect(formatDurationLabel(120)).toBe('2 h');
  });
});

describe('network-error', () => {
  it('replaces Failed to fetch with clear recoverable Spanish copy', () => {
    const msg = friendlyNetworkError(new TypeError('Failed to fetch'));
    expect(msg).not.toMatch(/failed to fetch/i);
    expect(msg).toMatch(/Sin conexión/i);
  });

  it('preserves meaningful domain messages', () => {
    expect(friendlyNetworkError(new Error('Esta semana ya terminó.'))).toBe('Esta semana ya terminó.');
  });
});

describe('day-timeline & time distribution', () => {
  it('builds chronological timeline with temporal phases, overnight blocks, and zero action duplication', () => {
    const payload = basePayload({
      commitments: [
        { id: 'c-early', kind: 'OTHER', label: 'Entreno temprano', days: [1], time: { kind: 'AT', start: '05:00', end: '05:45' } },
        { id: 'c-work', kind: 'WORK', label: 'Trabajo en oficina', days: [1], time: { kind: 'AT', start: '09:00', end: '13:00' } },
      ],
      references: [
        { actionId: 'act-timed', placements: [{ id: 'p1', day: 1, time: { kind: 'AT', start: '17:30' } }], contractDigest: 'd1' },
      ],
    });
    const weekStart = '2026-11-23';
    const agenda = buildWeekAgenda(payload, weekStart, weekStart, { available: [], references: [] }, null, {
      hideRegistrableActionIds: new Set(['act-timed', 'act-flex']),
    });
    const monday = agenda[0];

    const timeline = buildDayTimeline({
      dayIso: weekStart,
      isToday: true,
      nowMin: 16 * 60 + 42,
      agendaDay: monday,
      planActions: [
        {
          id: 'act-timed',
          title: 'Cerrar pendientes laborales',
          doneWhen: 'Bandeja cerrada antes de las 18:00.',
          status: 'PENDING',
          note: null,
          busy: false,
          error: null,
          readOnly: false,
        },
        {
          id: 'act-flex',
          title: 'Leer 10 páginas',
          doneWhen: 'Al menos diez páginas.',
          status: 'PENDING',
          note: null,
          busy: false,
          error: null,
          readOnly: false,
        },
      ],
      weekPayload: payload,
      minutesPerOccasionByActionId: new Map([['act-timed', 30]]),
    });

    // Early morning event before 06:00 is present
    expect(timeline.timed.some((b) => b.label === 'Entreno temprano' && b.start === '05:00')).toBe(true);
    // Linked timed action appears ONCE in timed and NOT in flexible
    expect(timeline.timed.filter((b) => b.planAction?.id === 'act-timed')).toHaveLength(1);
    expect(timeline.flexible.filter((b) => b.planAction?.id === 'act-timed')).toHaveLength(0);
    // Flexible action appears ONCE in flexible with no invented clock hour
    const flex = timeline.flexible.find((b) => b.planAction?.id === 'act-flex');
    expect(flex).toBeTruthy();
    expect(flex?.start).toBeNull();
    // Temporal phases around 16:42
    const work = timeline.timed.find((b) => b.label === 'Trabajo en oficina');
    const timedAction = timeline.timed.find((b) => b.planAction?.id === 'act-timed');
    expect(work?.phase).toBe('past');
    expect(timedAction?.phase).toBe('next');
    expect(timeline.nextBlockId).toBe(timedAction?.id);
    expect(timeline.nowInsertIndex).not.toBeNull();
  });

  it('does not double-count overlapping blocks in occupiedMinutes', () => {
    const payload = basePayload({
      commitments: [
        { id: 'c1', kind: 'WORK', label: 'Bloque A', days: [1], time: { kind: 'AT', start: '09:00', end: '12:00' } },
        { id: 'c2', kind: 'STUDY', label: 'Bloque B', days: [1], time: { kind: 'AT', start: '11:00', end: '13:00' } },
      ],
      rest: { status: 'ANSWERED', windows: [{ id: 'r1', days: [2], sleep: '23:00', wake: '07:00', spansNextDay: true }] },
    });
    const monday = buildWeekAgenda(payload, '2026-11-23', '2026-11-23')[0];
    const dist = computeTimeDistribution(monday);
    expect(dist).not.toBeNull();
    // 09:00-13:00 union = 240 min (NOT 180 + 120 = 300 min!)
    expect(dist?.occupiedMinutes).toBe(240);
    expect(dist?.hasOverlaps).toBe(true);
  });

  it('handles completely contained intervals, overnight rest, untimed/unknown duration, and empty days honestly', () => {
    // 1. Completely contained interval (10:00-11:00 inside 09:00-13:00 -> still 240 min)
    const containedPayload = basePayload({
      commitments: [
        { id: 'c1', kind: 'WORK', label: 'Jornada', days: [1], time: { kind: 'AT', start: '09:00', end: '13:00' } },
        { id: 'c2', kind: 'OTHER', label: 'Llamada interna', days: [1], time: { kind: 'AT', start: '10:00', end: '11:00' } },
      ],
      rest: { status: 'ANSWERED', windows: [{ id: 'r1', days: [2], sleep: '23:00', wake: '07:00', spansNextDay: true }] },
    });
    const containedDay = buildWeekAgenda(containedPayload, '2026-11-23', '2026-11-23')[0];
    const containedDist = computeTimeDistribution(containedDay);
    expect(containedDist?.occupiedMinutes).toBe(240);
    expect(containedDist?.hasOverlaps).toBe(true);

    // 2. Overnight rest crossing midnight (23:00-07:00 on Tue = 00:00-07:00 + 23:00-24:00 = 480 min)
    const overnightPayload = basePayload({ commitments: [] });
    const tuesday = buildWeekAgenda(overnightPayload, '2026-11-23', '2026-11-24')[1];
    const overnightDist = computeTimeDistribution(tuesday);
    expect(overnightDist?.occupiedMinutes).toBe(480);
    expect(overnightDist?.unassignedMinutes).toBe(1440 - 480);
    expect(overnightDist?.incomplete).toBe(false);

    // 3. Untimed / flexible block marks distribution incomplete
    const untimedPayload = basePayload({
      commitments: [{ id: 'u1', kind: 'OTHER', label: 'Trámites', days: [1], time: { kind: 'MOMENT', moment: 'AFTERNOON' } }],
    });
    const untimedDay = buildWeekAgenda(untimedPayload, '2026-11-23', '2026-11-23')[0];
    const untimedDist = computeTimeDistribution(untimedDay);
    expect(untimedDist?.incomplete).toBe(true);
    expect(untimedDist?.unassignedMinutes).toBeNull();

    // 4. Action with unknown duration (minutesPerOccasion = null) becomes untimed -> incomplete
    const unknownDurPayload = basePayload({
      newActions: [{
        key: 'a1',
        title: 'Ordenar escritorio',
        doneWhen: 'Escritorio despejado.',
        frequency: { kind: 'ONCE' },
        minutesPerOccasion: null,
        placements: [{ id: 'p1', day: 1, time: { kind: 'AT', start: '18:00' } }],
      }],
    });
    const unknownDay = buildWeekAgenda(unknownDurPayload, '2026-11-23', '2026-11-23')[0];
    const unknownDist = computeTimeDistribution(unknownDay);
    expect(unknownDist?.incomplete).toBe(true);

    // 5. Empty day with no rest or commitments
    const emptyPayload = basePayload({ commitments: [], rest: null });
    const emptyDay = buildWeekAgenda(emptyPayload, '2026-11-23', '2026-11-23')[0];
    const emptyDist = computeTimeDistribution(emptyDay);
    expect(emptyDist?.occupiedMinutes).toBe(0);
    expect(emptyDist?.segments).toHaveLength(0);
    expect(emptyDist?.incomplete).toBe(true);
  });

  it('identifies current or next block for Inicio strip', () => {
    const payload = basePayload({
      commitments: [
        { id: 'c1', kind: 'WORK', label: 'Trabajo en oficina', days: [1], time: { kind: 'AT', start: '09:00', end: '13:00' } },
      ],
    });
    const monday = buildWeekAgenda(payload, '2026-11-23', '2026-11-23')[0];
    const during = findCurrentOrNextBlock(monday, 10 * 60 + 30);
    expect(during).toMatchObject({ mode: 'current', label: 'Trabajo en oficina' });
    const before = findCurrentOrNextBlock(monday, 8 * 60);
    expect(before).toMatchObject({ mode: 'next', label: 'Trabajo en oficina' });
  });
});
