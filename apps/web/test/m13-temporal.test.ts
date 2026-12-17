import { describe, expect, it } from 'vitest';
import { buildDayTimeline, computeTimeDistribution, computeWeekTimeDistribution } from '@/lib/dates/day-timeline';
import {
  civilDayLengthMinutes,
  commitmentConflicts,
  elapsedMinutes,
  resolveClockRange,
} from '@/lib/dates/temporal-range';
import { buildWeekAgenda, firstDstChangeDayInYear } from '@/lib/life/week-agenda';
import type { Commitment, WeekPlanPayload } from '@/lib/week-plan-api';

const WEEK = '2026-11-09';

function payload(commitments: Commitment[], rest: WeekPlanPayload['rest'] = { status: 'SKIPPED' }): WeekPlanPayload {
  return {
    commitments,
    rest,
    focus: null,
    result: null,
    newActions: [],
    references: [],
    spaces: null,
    obstacles: [],
  };
}

function work(partial: Partial<Commitment> & Pick<Commitment, 'id' | 'days' | 'time'>): Commitment {
  return { kind: 'WORK', label: 'Trabajo', ...partial };
}

describe('M13 contrato temporal', () => {
  it('A. 09:00 a 18:00 dura nueve horas el mismo día', () => {
    expect(resolveClockRange('09:00', '18:00')).toMatchObject({ overnight: false, durationMin: 540 });
    const monday = buildWeekAgenda(payload([work({ id: 'a', days: [1, 2, 3, 4, 5], time: { kind: 'AT', start: '09:00', end: '18:00' } })]), WEEK, WEEK)[0];
    const block = monday.timed.find((row) => row.label === 'Trabajo');
    expect(block).toMatchObject({ start: '09:00', end: '18:00' });
    expect(block?.continuesMonday).toBeFalsy();
  });

  it('B. un término anterior sin confirmación no se vuelve nocturno', () => {
    expect(resolveClockRange('10:02', '09:00')).toBeNull();
    const days = buildWeekAgenda(payload([work({ id: 'a', days: [1, 2, 3, 4, 5], time: { kind: 'AT', start: '10:02', end: '09:00' } })]), WEEK, WEEK);
    expect(days.every((day) => day.timed.length === 0)).toBe(true);
    const dist = computeWeekTimeDistribution(days);
    expect(dist?.occupiedMinutes).toBe(0);
  });

  it('C. horas iguales no son un día completo', () => {
    expect(resolveClockRange('09:00', '09:00')).toBeNull();
    expect(resolveClockRange('09:00', '09:00', true)).toBeNull();
  });

  it('D. un horario a medias no produce duración', () => {
    expect(resolveClockRange('10:02', '')).toBeNull();
    expect(resolveClockRange('', '18:00')).toBeNull();
  });

  it('E. un nocturno explícito cruza la medianoche civil', () => {
    const range = resolveClockRange('22:00', '06:00', true);
    expect(range).toMatchObject({ overnight: true, durationMin: 480 });
    const friday = buildWeekAgenda(
      payload([work({ id: 'n', days: [5], time: { kind: 'AT', start: '22:00', end: '06:00', spansNextDay: true } })]),
      WEEK,
      WEEK,
    );
    expect(friday[4].timed[0]).toMatchObject({ start: '22:00', end: '24:00', continuesMonday: true });
    expect(friday[5].timed[0]).toMatchObject({ start: '00:00', end: '06:00', fromSunday: true });
    expect(friday[5].timed[0].continuesMonday).toBeFalsy();
  });

  it('F y G. viernes sigue al sábado y domingo sigue al lunes', () => {
    const days = buildWeekAgenda(
      payload([
        work({ id: 'v', label: 'Turno', days: [5, 7], time: { kind: 'AT', start: '22:00', end: '06:00', spansNextDay: true } }),
      ]),
      WEEK,
      WEEK,
    );
    const friday = days.find((day) => day.day === '2026-11-13');
    const saturday = days.find((day) => day.day === '2026-11-14');
    const sunday = days.find((day) => day.day === '2026-11-15');
    expect(friday?.timed.some((row) => row.end === '24:00' && row.continuesMonday)).toBe(true);
    expect(saturday?.timed.some((row) => row.start === '00:00' && row.fromSunday)).toBe(true);
    expect(sunday?.timed.some((row) => row.continuesMonday && row.end === '24:00')).toBe(true);
  });

  it('H. el fragmento del domingo no aparece como ocurrencia del lunes siguiente dentro de la misma semana', () => {
    const days = buildWeekAgenda(
      payload([work({ id: 'd', days: [7], time: { kind: 'AT', start: '22:00', end: '06:00', spansNextDay: true } })]),
      WEEK,
      WEEK,
    );
    expect(days[0].timed.some((row) => row.label === 'Trabajo' && !row.fromSunday)).toBe(false);
  });

  it('I. cambia de mes y de año sin perder la continuación', () => {
    const dec = buildWeekAgenda(
      payload([work({ id: 'd', days: [7], time: { kind: 'AT', start: '22:00', end: '06:00', spansNextDay: true } })]),
      '2026-12-28',
      '2026-12-28',
    );
    expect(dec.find((day) => day.day === '2027-01-03')?.timed.some((row) => row.end === '24:00')).toBe(true);
    expect(dec.find((day) => day.day === '2026-12-28')?.timed.some((row) => row.fromSunday)).toBe(true);
  });

  it('J. la duración civil y la transcurrida se distinguen en un cambio de hora', () => {
    const dst = firstDstChangeDayInYear(2026);
    expect(civilDayLengthMinutes('2026-11-12')).toBe(1440);
    expect(elapsedMinutes('2026-11-12', 9 * 60, 18 * 60, false)).toBe(540);
    if (dst) {
      const length = civilDayLengthMinutes(dst);
      expect(length === 1380 || length === 1500).toBe(true);
    }
  });

  it('K L M N O. parcial, total, duplicado, contiguo y tres simultáneos', () => {
    const rows = [
      work({ id: 'a', label: 'A', days: [1], time: { kind: 'AT', start: '09:00', end: '12:00' } }),
      work({ id: 'b', kind: 'STUDY', label: 'B', days: [1], time: { kind: 'AT', start: '11:00', end: '13:00' } }),
      work({ id: 'c', label: 'C', days: [1], time: { kind: 'AT', start: '09:00', end: '12:00' } }),
      work({ id: 'd', label: 'D', days: [1], time: { kind: 'AT', start: '10:00', end: '11:00' } }),
      work({ id: 'e', label: 'E', days: [1], time: { kind: 'AT', start: '13:00', end: '14:00' } }),
    ];
    const conflicts = commitmentConflicts(rows[1], rows);
    expect(conflicts.some((row) => row.otherId === 'a' && row.kind === 'partial')).toBe(true);
    expect(commitmentConflicts(rows[2], [rows[0]]).some((row) => row.kind === 'exact')).toBe(true);
    expect(commitmentConflicts(rows[3], [rows[0]]).some((row) => row.kind === 'contained')).toBe(true);
    expect(commitmentConflicts(rows[4], [rows[1]])).toEqual([]);
    const day = buildWeekAgenda(payload(rows.slice(0, 3)), WEEK, WEEK)[0];
    expect(day.overlaps.length).toBeGreaterThan(0);
    const dist = computeTimeDistribution(day);
    expect(dist?.occupiedMinutes).toBe(240);
    expect(dist?.grossMinutes).toBe(180 + 120 + 180);
    expect(dist?.grossMinutes).toBeGreaterThan(dist?.occupiedMinutes ?? 0);
    const mixed = buildWeekAgenda(payload(
      [work({ id: 'w', days: [1], time: { kind: 'AT', start: '09:00', end: '12:00' } })],
      { status: 'ANSWERED', windows: [{ id: 'r', days: [1], sleep: '11:00', wake: '13:00' }] },
    ), WEEK, WEEK)[0];
    const mixedDist = computeTimeDistribution(mixed);
    expect(mixedDist?.occupiedMinutes).toBe(240);
    expect(mixedDist?.overlapMinutes).toBe(60);
    expect(mixedDist?.segments.find((row) => row.category === 'commitment')?.minutes).toBe(120);
    expect(mixedDist?.segments.find((row) => row.category === 'rest')?.minutes).toBe(60);
  });

  it('P y Q. una excepción de un día no mueve el resto del patrón', () => {
    const days = buildWeekAgenda(payload([
      work({
        id: 'a',
        days: [1, 2, 3, 4, 5],
        time: { kind: 'AT', start: '09:00', end: '18:00' },
        exceptions: [{ day: 5, kind: 'OVERRIDE', time: { kind: 'AT', start: '15:02', end: '21:00' } }],
      }),
    ]), WEEK, '2026-11-13');
    expect(days[0].timed.find((row) => row.label === 'Trabajo')).toMatchObject({ start: '09:00', end: '18:00' });
    expect(days[4].timed.find((row) => row.label === 'Trabajo')).toMatchObject({ start: '15:02', end: '21:00' });
  });

  it('R. saltar un día lo quita sin borrar el patrón', () => {
    const days = buildWeekAgenda(payload([
      work({
        id: 'a',
        days: [1, 2, 3, 4, 5],
        time: { kind: 'AT', start: '09:00', end: '18:00' },
        exceptions: [{ day: 5, kind: 'SKIP' }],
      }),
    ]), WEEK, WEEK);
    expect(days[4].timed.some((row) => row.sourceId === 'a')).toBe(false);
    expect(days[3].timed.some((row) => row.sourceId === 'a')).toBe(true);
  });

  it('V. Ahora queda después de un bloque que ya empezó', () => {
    const agenda = buildWeekAgenda(payload([
      work({ id: 'a', days: [5], time: { kind: 'AT', start: '10:02', end: '21:00' } }),
      work({ id: 'b', label: 'Luego', days: [5], time: { kind: 'AT', start: '21:30', end: '22:00' } }),
    ]), WEEK, '2026-11-13');
    const friday = agenda[4];
    const timeline = buildDayTimeline({
      dayIso: '2026-11-13',
      isToday: true,
      nowMin: 15 * 60 + 43,
      agendaDay: friday,
      planActions: [],
    });
    const current = timeline.timed.find((row) => row.label === 'Trabajo');
    const later = timeline.timed.find((row) => row.label === 'Luego');
    expect(current?.phase).toBe('current');
    expect(later?.phase).toBe('next');
    expect(timeline.nowInsertIndex).toBe(timeline.timed.findIndex((row) => row.id === later?.id));
    expect(timeline.nowInsertIndex).toBeGreaterThan(timeline.timed.findIndex((row) => row.id === current?.id));
  });

  it('X e Y. una semana sin prioridad ni plan sigue teniendo agenda', () => {
    const days = buildWeekAgenda(payload([
      work({ id: 'a', days: [1], time: { kind: 'VARIES' } }),
    ]), WEEK, WEEK);
    expect(days[0].untimed).toHaveLength(1);
    expect(days[0].summary).toContain('sin hora');
  });

  it('la repetición laboral nocturna no crea un sábado de patrón', () => {
    const days = buildWeekAgenda(payload([
      work({ id: 'a', days: [1, 2, 3, 4, 5], time: { kind: 'AT', start: '22:00', end: '06:00', spansNextDay: true } }),
    ]), WEEK, WEEK);
    const saturday = days[5];
    expect(saturday.timed.filter((row) => row.start === '22:00')).toHaveLength(0);
    expect(saturday.timed.some((row) => row.start === '00:00' && row.fromSunday)).toBe(true);
  });
});
