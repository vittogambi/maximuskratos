import { describe, expect, it } from 'vitest';
import { addIsoDays, buildWeekAgenda, firstDstChangeDayInYear } from '@/lib/life/week-agenda';
import type { WeekPlanPayload } from '@/lib/week-plan-api';

function isoWeekday(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return w === 0 ? 7 : w;
}

const baseWeek = '2026-11-09';

function emptyPs2(): Pick<WeekPlanPayload, 'focus' | 'result' | 'newActions' | 'references' | 'spaces' | 'obstacles'> {
  return {
    focus: null,
    result: null,
    newActions: [],
    references: [],
    spaces: null,
    obstacles: [],
  };
}

describe('week-agenda', () => {
  it('orders weekday 9-18 blocks', () => {
    const payload: WeekPlanPayload = {
      commitments: [
        { id: 'w', kind: 'WORK', label: 'Trabajo', days: [1, 2, 3, 4, 5], time: { kind: 'AT', start: '09:00', end: '18:00' } },
      ],
      rest: { status: 'ANSWERED', windows: [{ id: 'r', days: [1, 2, 3, 4, 5, 6, 7], sleep: '23:00', wake: '07:00', spansNextDay: true }] },
      ...emptyPs2(),
    };
    const monday = buildWeekAgenda(payload, baseWeek, '2026-11-11').find((d) => d.day === baseWeek);
    expect(monday?.timed.find((t) => t.label === 'Trabajo')).toMatchObject({ start: '09:00', end: '18:00' });
  });

  it('splits sunday night shift across week boundary', () => {
    const payload: WeekPlanPayload = {
      commitments: [{ id: 't', kind: 'OTHER', label: 'Turno', days: [7], time: { kind: 'AT', start: '22:00', end: '06:00', spansNextDay: true } }],
      rest: { status: 'SKIPPED' },
      ...emptyPs2(),
    };
    const days = buildWeekAgenda(payload, baseWeek, '2026-11-11');
    const sunday = days.find((d) => d.day === '2026-11-15');
    const monday = days.find((d) => d.day === baseWeek);
    expect(sunday?.timed.some((t) => t.continuesMonday && t.end === '24:00')).toBe(true);
    expect(monday?.timed.some((t) => t.fromSunday)).toBe(true);
    expect(monday?.timed.some((t) => t.label === 'Turno' && !t.fromSunday)).toBe(false);
  });

  it('handles month and year boundaries', () => {
    const payload: WeekPlanPayload = {
      commitments: [{ id: 'd', kind: 'OTHER', label: 'Dom', days: [7], time: { kind: 'AT', start: '22:00', end: '06:00', spansNextDay: true } }],
      rest: { status: 'SKIPPED' },
      ...emptyPs2(),
    };
    const nov = buildWeekAgenda(payload, '2026-11-30', '2026-11-30');
    const sunday = nov.find((d) => d.day === '2026-12-06');
    expect(sunday?.timed.some((t) => t.continuesMonday)).toBe(true);
    const dec = buildWeekAgenda(payload, '2026-12-28', '2026-12-28');
    const sun = dec.find((d) => d.day === '2027-01-03');
    expect(sun?.timed.some((t) => t.continuesMonday)).toBe(true);
    const mon = dec.find((d) => d.day === '2026-12-28');
    expect(mon?.timed.some((t) => t.fromSunday)).toBe(true);
  });

  it('union busy minutes for overlaps', () => {
    const payload: WeekPlanPayload = {
      commitments: [
        { id: 'a', kind: 'WORK', label: 'A', days: [1], time: { kind: 'AT', start: '09:00', end: '12:00' } },
        { id: 'b', kind: 'WORK', label: 'B', days: [1], time: { kind: 'AT', start: '11:00', end: '13:00' } },
      ],
      rest: { status: 'ANSWERED', windows: [{ id: 'r', days: [2], sleep: '23:00', wake: '07:00', spansNextDay: true }] },
      ...emptyPs2(),
    };
    const monday = buildWeekAgenda(payload, baseWeek, baseWeek)[0];
    expect(monday.unassigned.kind).toBe('MINUTES');
    if (monday.unassigned.kind === 'MINUTES') {
      expect(monday.unassigned.minutes).toBe(1440 - 240);
    }
    expect(monday.overlaps.length).toBeGreaterThan(0);
  });

  it('moment blocks disable unassigned figure', () => {
    const payload: WeekPlanPayload = {
      commitments: [{ id: 'm', kind: 'WORK', label: 'X', days: [1], time: { kind: 'MOMENT', moment: 'MORNING' } }],
      rest: { status: 'ANSWERED', windows: [{ id: 'r', days: [1], sleep: '23:00', wake: '07:00', spansNextDay: true }] },
      ...emptyPs2(),
    };
    const day = buildWeekAgenda(payload, baseWeek, baseWeek)[0];
    expect(day.unassigned.kind).toBe('NONE_UNTIMED');
  });

  it('missing rest disables figure', () => {
    const payload: WeekPlanPayload = { commitments: [], rest: null, ...emptyPs2() };
    const day = buildWeekAgenda(payload, baseWeek, baseWeek)[0];
    expect(day.unassigned.kind).toBe('NONE_REST');
  });

  it('marks past days', () => {
    const payload: WeekPlanPayload = { commitments: [], rest: { status: 'SKIPPED' }, ...emptyPs2() };
    const days = buildWeekAgenda(payload, baseWeek, '2026-11-13');
    expect(days.find((d) => d.day === '2026-11-09')?.past).toBe(true);
    expect(days.find((d) => d.day === '2026-11-15')?.past).toBe(false);
  });

  it('shows new action block with duration', () => {
    const payload: WeekPlanPayload = {
      commitments: [],
      rest: { status: 'ANSWERED', windows: [{ id: 'r', days: [1], sleep: '23:00', wake: '07:00', spansNextDay: true }] },
      ...emptyPs2(),
      newActions: [
        {
          key: 'a1',
          title: 'Correr',
          doneWhen: null,
          frequency: { kind: 'ONCE' },
          minutesPerOccasion: 30,
          placements: [{ id: 'p1', day: 1, time: { kind: 'AT', start: '07:00' } }],
        },
      ],
    };
    const monday = buildWeekAgenda(payload, baseWeek, baseWeek)[0];
    expect(monday.timed.some((t) => t.label === 'Correr' && t.start === '07:00' && t.end === '07:30')).toBe(true);
  });

  it('uses catalog duration for existing reference', () => {
    const catalog = {
      available: [
        {
          actionId: 'ex1',
          planId: 'p',
          planTitle: 'Plan',
          title: 'Leer',
          doneWhen: 'x',
          cue: null,
          minimumVersion: null,
          minutesPerOccasion: 20,
          schedule: { kind: 'FLEXIBLE' as const, occasions: 3 },
          windowEndsThisWeek: false,
          contractDigest: 'd',
        },
      ],
      references: [{ actionId: 'ex1', status: 'AVAILABLE' as const, title: 'Leer', planTitle: 'Plan' }],
    };
    const payload: WeekPlanPayload = {
      commitments: [],
      rest: { status: 'ANSWERED', windows: [{ id: 'r', days: [1], sleep: '23:00', wake: '07:00', spansNextDay: true }] },
      ...emptyPs2(),
      references: [{ actionId: 'ex1', placements: [{ id: 'p1', day: 1, time: { kind: 'AT', start: '08:00' } }], contractDigest: 'd' }],
    };
    const monday = buildWeekAgenda(payload, baseWeek, baseWeek, catalog)[0];
    expect(monday.timed.some((t) => t.label === 'Leer' && t.end === '08:20')).toBe(true);
  });

  it('reserved space adds timed block', () => {
    const payload: WeekPlanPayload = {
      commitments: [],
      rest: { status: 'ANSWERED', windows: [{ id: 'r', days: [1], sleep: '23:00', wake: '07:00', spansNextDay: true }] },
      ...emptyPs2(),
      spaces: {
        relationship: null,
        personal: {
          kind: 'RESERVED',
          id: 's1',
          label: 'Caminar',
          days: [1],
          time: { kind: 'AT', start: '18:00', end: '19:00' },
        },
      },
    };
    const monday = buildWeekAgenda(payload, baseWeek, baseWeek)[0];
    expect(monday.timed.some((t) => t.label === 'Caminar')).toBe(true);
    expect(monday.timed.find((t) => t.label === 'Caminar')?.marks).toContain('Espacio reservado');
  });

  it('unavailable reference is not timed but adds review note', () => {
    const catalog = {
      available: [],
      references: [{ actionId: 'ex1', status: 'PAUSED' as const, title: 'Yoga', planTitle: 'Plan' }],
    };
    const payload: WeekPlanPayload = {
      commitments: [],
      rest: { status: 'SKIPPED' },
      ...emptyPs2(),
      references: [{ actionId: 'ex1', placements: [{ id: 'p1', day: 1, time: { kind: 'AT', start: '08:00' } }], contractDigest: 'd' }],
    };
    const monday = buildWeekAgenda(payload, baseWeek, baseWeek, catalog)[0];
    expect(monday.timed.some((t) => t.label === 'Yoga')).toBe(false);
    expect(monday.reviewNotes.some((n) => n.includes('Yoga'))).toBe(true);
  });

  it('dst change day skips figure when detectable', () => {
    const dst = firstDstChangeDayInYear(2026);
    if (!dst) {
      console.info('omit: no DST offset change in America/Santiago for 2026 in this environment');
      return;
    }
    const weekStart = addIsoDays(dst, -isoWeekday(dst) + 1);
    const payload: WeekPlanPayload = {
      commitments: [{ id: 'w', kind: 'WORK', label: 'Trabajo', days: [isoWeekday(dst)], time: { kind: 'AT', start: '09:00', end: '10:00' } }],
      rest: { status: 'ANSWERED', windows: [{ id: 'r', days: [isoWeekday(dst)], sleep: '23:00', wake: '07:00', spansNextDay: true }] },
      ...emptyPs2(),
    };
    const day = buildWeekAgenda(payload, weekStart, dst).find((d) => d.day === dst);
    expect(day?.unassigned.kind).toBe('NONE_UNTIMED');
  });
});
