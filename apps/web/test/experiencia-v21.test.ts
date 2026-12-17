import { describe, expect, it } from 'vitest';
import { projectAgenda } from '@/app/prototipos/vida/v4/agenda';
import { analyzeWeek, excessMinutes, remainingMinutes, weekLoadMinutes, WEEK_MINUTES } from '@/app/prototipos/vida/v4/time';
import { weekdayFromIso } from '@/lib/life-week';
import {
  applySessionOp,
  assessSleep,
  confirmLife,
  lifePhase,
  prepareWeek,
  projectLife,
  reportLife,
  sessionActions,
  v2Habitual,
  type SleepPattern,
} from '@/app/prototipos/experiencia/prototype-life';
import { compareReports } from '@/app/prototipos/experiencia/week-compare';
import { mondayOf } from '@/lib/life-week';

const SUNDAY = '2026-12-13';
const WEEK = mondayOf(SUNDAY);

function pattern(id: string, days: number[], start: string, end: string): SleepPattern {
  return { id, days, start, end };
}

describe('sleep nights and civil bedtime', () => {
  it('treats domingo a jueves 23:00 and viernes a sábado 01:00 as overlapping mornings', () => {
    const assessed = assessSleep([
      pattern('week', [7, 1, 2, 3, 4], '23:00', '07:00'),
      pattern('weekend', [5, 6], '01:00', '09:00'),
    ]);
    expect(assessed.issues.overlap).toEqual([]);
    expect(assessed.overlap).toMatch(/viernes/i);
    expect(assessed.distinct).toBe(false);
    expect(assessed.report.occupiedMinutes).toBeLessThan(assessed.declaredMinutes);
    expect(assessed.report.summedMinutes).toBe(assessed.declaredMinutes);
  });

  it('accepts seven distinct eight-hour rests when the weekend starts after the previous wake', () => {
    const assessed = assessSleep([
      pattern('week', [7, 1, 2, 3, 4], '23:00', '07:00'),
      pattern('weekend', [5, 6], '08:00', '16:00'),
    ]);
    expect(assessed.issues).toEqual({ missing: [], overlap: [], partial: [] });
    expect(assessed.overlap).toBeNull();
    expect(assessed.distinct).toBe(true);
    expect(assessed.report.occupiedMinutes).toBe(assessed.declaredMinutes);
    expect(assessed.report.occupiedMinutes).toBe(assessed.report.summedMinutes);
  });

  it('does not count an empty pattern as zero hours', () => {
    const assessed = assessSleep([
      pattern('week', [1, 2, 3, 4, 5, 6, 7], '23:00', '07:00'),
      pattern('empty', [], '', ''),
    ]);
    expect(assessed.distinct).toBe(true);
    expect(assessed.declaredMinutes).toBe(assessed.report.occupiedMinutes);
  });
});

describe('week lifecycle', () => {
  const habitual = v2Habitual();
  const life = confirmLife(habitual);

  it('keeps a confirmed routine as a preview until the week is prepared', () => {
    expect(lifePhase(life, WEEK)).toBe('unprepared');
    expect(lifePhase({ ...life, weeks: { [WEEK]: { weekStart: WEEK, prepared: false, occurrences: [] } } }, WEEK)).toBe('unprepared');
    const preview = projectAgenda(projectLife(life, WEEK, SUNDAY));
    const sunday = preview.days.find((day) => day.day === weekdayFromIso(SUNDAY));
    const monday = preview.days.find((day) => day.day === 1);
    expect(sunday?.clock.some((row) => row.name === 'Trabajar')).toBe(false);
    expect(monday?.clock.some((row) => row.name === 'Trabajar')).toBe(true);
    expect(sunday?.clock.some((row) => row.name === 'Dormir')).toBe(true);
  });

  it('prepares one week without writing the habitual template or another week', () => {
    const prepared = prepareWeek(life, WEEK);
    const other = mondayOf('2026-12-20');
    expect(lifePhase(prepared, WEEK)).toBe('prepared');
    expect(lifePhase(prepared, other)).toBe('unprepared');
    expect(prepared.habitual).toEqual(life.habitual);
    const before = reportLife(life, WEEK, SUNDAY);
    const after = reportLife(prepared, WEEK, SUNDAY);
    expect(after.occupiedMinutes).toBe(before.occupiedMinutes);
    expect(after.estimatedMinutes).toBe(before.estimatedMinutes);
    const reloaded = JSON.parse(JSON.stringify(prepared)) as typeof prepared;
    expect(lifePhase(reloaded, WEEK)).toBe('prepared');
    expect(reportLife(reloaded, WEEK, SUNDAY).occupiedMinutes).toBe(before.occupiedMinutes);
  });

  it('moves one gym hour from flexible to clocked and leaves the template intact', () => {
    const prepared = prepareWeek(life, WEEK);
    const gym = prepared.weeks[WEEK].occurrences.find((row) => row.activityId === 'gym');
    expect(gym).toBeTruthy();
    const before = reportLife(prepared, WEEK, SUNDAY);
    const placed = applySessionOp(prepared, WEEK, gym!.id, 'place', { day: 1, start: '19:00' });
    const after = reportLife(placed, WEEK, SUNDAY);
    expect(after.occupiedMinutes - before.occupiedMinutes).toBe(60);
    expect(after.estimatedMinutes - before.estimatedMinutes).toBe(-60);
    expect(remainingMinutes(after)).toBe(remainingMinutes(before));
    expect(weekLoadMinutes(after)).toBe(weekLoadMinutes(before));
    expect(placed.habitual).toEqual(prepared.habitual);
    expect(lifePhase(placed, WEEK)).toBe('modified');
    const template = analyzeWeek(placed.habitual);
    expect(template.occupiedMinutes).toBe(before.occupiedMinutes);
    const gymTemplate = placed.habitual.find((row) => row.id === 'gym');
    expect(gymTemplate?.schedule.kind === 'weekly_count' && gymTemplate.schedule.anchors).toEqual([]);
  });

  it('distinguishes clear hour, clear day and omit on the same session', () => {
    const prepared = prepareWeek(life, WEEK);
    const gym = prepared.weeks[WEEK].occurrences.find((row) => row.activityId === 'gym')!;
    const activity = prepared.habitual.find((row) => row.id === 'gym')!;
    expect(sessionActions(activity, gym)).toMatchObject({ place: true, clearHour: false, clearDay: false, omit: true });
    const placed = applySessionOp(prepared, WEEK, gym.id, 'place', { day: 1, start: '19:00' });
    const placedRow = placed.weeks[WEEK].occurrences.find((row) => row.id === gym.id)!;
    expect(sessionActions(activity, placedRow)).toMatchObject({ clearHour: true, clearDay: true, omit: true });
    expect(placedRow.plannedStart).toBe('19:00');
    expect(placedRow.plannedEnd).toBe('20:00');

    const clearedHour = applySessionOp(placed, WEEK, gym.id, 'clear-hour');
    const hourRow = clearedHour.weeks[WEEK].occurrences.find((row) => row.id === gym.id)!;
    expect(hourRow.plannedDay).toBe(placedRow.plannedDay);
    expect(hourRow.plannedStart).toBeNull();
    const hourReport = reportLife(clearedHour, WEEK, SUNDAY);
    const base = reportLife(prepared, WEEK, SUNDAY);
    expect(hourReport.occupiedMinutes).toBe(base.occupiedMinutes);
    expect(hourReport.estimatedMinutes).toBe(base.estimatedMinutes);
    const monday = projectAgenda(projectLife(clearedHour, WEEK, SUNDAY)).days[0];
    expect(monday.open.some((row) => row.activityId === 'gym')).toBe(true);

    const clearedDay = applySessionOp(placed, WEEK, gym.id, 'clear-day');
    const dayRow = clearedDay.weeks[WEEK].occurrences.find((row) => row.id === gym.id)!;
    expect(dayRow.plannedDay).toBeNull();
    expect(dayRow.plannedStart).toBeNull();
    expect(dayRow.status).toBe('EXPECTED');
    const pending = projectAgenda(projectLife(clearedDay, WEEK, SUNDAY)).pendingCounts.find((row) => row.activityId === 'gym');
    expect(pending?.sessionCount).toBe(3);

    const omitted = applySessionOp(placed, WEEK, gym.id, 'omit');
    const omittedRow = omitted.weeks[WEEK].occurrences.find((row) => row.id === gym.id)!;
    expect(omittedRow.status).toBe('CANCELLED');
    const omittedReport = reportLife(omitted, WEEK, SUNDAY);
    expect(omittedReport.occupiedMinutes).toBe(base.occupiedMinutes);
    expect(omittedReport.estimatedMinutes).toBe(base.estimatedMinutes - 60);
    expect(remainingMinutes(omittedReport)).toBe(remainingMinutes(base) + 60);
    expect(omitted.habitual).toEqual(prepared.habitual);
    const piano = prepared.habitual.find((row) => row.id === 'piano')!;
    expect(sessionActions(piano, null).place).toBe(false);
  });

  it('does not add occupied time when the new hour sits inside work', () => {
    const prepared = prepareWeek(life, WEEK);
    const gym = prepared.weeks[WEEK].occurrences.find((row) => row.activityId === 'gym')!;
    const before = reportLife(prepared, WEEK, SUNDAY);
    const placed = applySessionOp(prepared, WEEK, gym.id, 'place', { day: 1, start: '17:00' });
    const after = reportLife(placed, WEEK, SUNDAY);
    const delta = compareReports(before, after);
    expect(delta.clocked).toBe(0);
    expect(delta.flexible).toBe(-60);
    expect(delta.described).toBe(-60);
    expect(delta.conflict).toBeGreaterThan(0);
  });

  it('shows overload as time past 168 hours', () => {
    const base = reportLife(life, WEEK, SUNDAY);
    const extraMinutes = WEEK_MINUTES - weekLoadMinutes(base) + 8 * 60;
    const overloaded = confirmLife([
      ...habitual,
      {
        ...habitual[2],
        id: 'extra',
        name: 'Bloque extra',
        schedule: { kind: 'weekly_hours', minutes: extraMinutes },
      },
    ]);
    const report = reportLife(overloaded, WEEK, SUNDAY);
    expect(excessMinutes(report)).toBe(8 * 60);
    expect(weekLoadMinutes(report)).toBe(WEEK_MINUTES + 8 * 60);
    expect(remainingMinutes(report)).toBe(0);
  });
});

describe('editing an answer can reduce the described week', () => {
  it('compares the saved week with the hypothetical one', () => {
    const saved = analyzeWeek(v2Habitual());
    const fewer = v2Habitual().map((activity) =>
      activity.id === 'gym' && activity.schedule.kind === 'weekly_count'
        ? { ...activity, schedule: { ...activity.schedule, times: 1 } }
        : activity,
    );
    const delta = compareReports(saved, analyzeWeek(fewer));
    expect(delta.described).toBeLessThan(0);
    expect(delta.flexible).toBeLessThan(0);
    expect(delta.clocked).toBe(0);
  });
});
