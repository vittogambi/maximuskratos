import { describe, expect, it } from 'vitest';
import { activityFromSuggestion, suggestionByKey } from '@/lib/life/catalog';
import { projectAgenda } from '@/lib/life/agenda';
import type { Activity } from '@/lib/life/model';
import {
  analyzeWeek,
  excessMinutes,
  formatMinutes,
  remainingMinutes,
  weekLoadMinutes,
  WEEK_MINUTES,
} from '@/lib/life/time';
import { mondayOf, weekdayFromIso } from '@/lib/life/life-week';
import {
  applySchedule,
  askTitle,
  buildTimeObservations,
  clockSchedule,
  commuteEstimateMinutes,
  initialAsk,
  rangeMinutes,
  reviewActivitySummary,
  sleepBedtimeSentence,
  visibleHabitualActivities,
  scheduleFromAsk,
} from '@/lib/life/experience-model';
import {
  applySessionOp,
  assessSleep,
  clockRange,
  confirmLife,
  incorporated,
  lifePhase,
  prepareWeek,
  projectLife,
  reportLife,
  sessionActions,
  v2Habitual,
  type SleepPattern,
} from '@/lib/life/life-patterns';
import { compareReports } from '@/lib/life/week-compare';

function sleepPattern(id: string, days: number[], start: string, end: string): SleepPattern {
  return { id, days, start, end };
}

function customActivity(id: string, name: string, minutes: number, overrides: Partial<Activity> = {}): Activity {
  return {
    id,
    catalogKey: null,
    name,
    type: 'other',
    reviewGroup: 'transit_other',
    placement: 'flex',
    role: 'life',
    commitment: 'DESIRED',
    tracking: 'NONE',
    incorporation: 'INCORPORATED',
    schedule: { kind: 'weekly_hours', minutes },
    exclusive: true,
    compatibleWith: [],
    territory: null,
    configured: true,
    ...overrides,
  };
}

describe('V3 sleep patterns and midnight / week crossings', () => {
  it('handles 5 nights 23:00-07:00 and 2 nights 23:30-07:30 as 7 distinct 8h rests (56 h) without overlap', () => {
    const assessed = assessSleep([
      sleepPattern('week', [7, 1, 2, 3, 4], '23:00', '07:00'),
      sleepPattern('weekend', [5, 6], '23:30', '07:30'),
    ]);
    expect(assessed.issues).toEqual({ missing: [], overlap: [], partial: [] });
    expect(assessed.overlap).toBeNull();
    expect(assessed.distinct).toBe(true);
    expect(assessed.report.occupiedMinutes).toBe(56 * 60);
    expect(assessed.declaredMinutes).toBe(56 * 60);
  });

  it('handles daytime sleep (08:00-16:00) cleanly without overnight wrap', () => {
    const assessed = assessSleep([sleepPattern('day', [1, 2, 3, 4, 5, 6, 7], '08:00', '16:00')]);
    expect(assessed.distinct).toBe(true);
    expect(assessed.report.occupiedMinutes).toBe(56 * 60);
  });

  it('projects Sunday 23:00-07:00 across the week boundary onto Monday morning', () => {
    const sleep = incorporated('sleep', 'sleep', {
      kind: 'clock',
      ranges: [clockRange('s', [7], '23:00', '07:00')],
    });
    const agenda = projectAgenda([sleep]);
    expect(agenda.days[6].clock.some((row) => row.piece === 'from' && row.label === '23:00')).toBe(true);
    expect(agenda.days[0].clock.some((row) => row.piece === 'until' && row.label === '07:00')).toBe(true);
  });

  it('supports variable flexible sleep with hours and minutes (7 h 30 min/day = 52 h 30 min/week)', () => {
    const sleep = incorporated('sleep', 'sleep', { kind: 'weekly_hours', minutes: 450 * 7 });
    const report = analyzeWeek([sleep]);
    expect(report.estimatedMinutes).toBe(52 * 60 + 30);
    expect(formatMinutes(weekLoadMinutes(report))).toBe('52 h 30 min');
  });
});

describe('V3 smart activity configuration and UX writing invariants', () => {
  it('never uses awkward infinitive concatenations for meals or commute', () => {
    const eat = activityFromSuggestion(suggestionByKey('eat')!, 'eat', 'INCORPORATED');
    const title = askTitle(eat, { kind: 'daily', days: [], minutes: 0, suggestion: true }, false);
    expect(title).not.toMatch(/alimentarme/i);
    expect(title).toMatch(/comidas/i);
  });

  it('starts commute at zero without injecting 40h or any automatic answer', () => {
    const commute = activityFromSuggestion(suggestionByKey('commute')!, 'commute', 'INCORPORATED');
    const ask = initialAsk(commute);
    expect(ask.kind).toBe('weekly');
    if (ask.kind === 'weekly') {
      expect(ask.minutes).toBe(0);
    }
    expect(scheduleFromAsk(ask)).toBeNull();
    expect(commuteEstimateMinutes(30, 2, 5)).toBe(300);
  });

  it('starts work as an editable weekday suggestion the person can confirm', () => {
    const work = activityFromSuggestion(suggestionByKey('work')!, 'work', 'INCORPORATED');
    const ask = initialAsk(work);
    expect(ask).toEqual({
      kind: 'clock',
      days: [1, 2, 3, 4, 5],
      start: '09:00',
      end: '17:00',
      suggestion: true,
    });
    expect(scheduleFromAsk(ask)).toEqual({
      kind: 'clock',
      ranges: [{ id: 'range', days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', spansNextDay: false }],
    });
  });

  it('shows the meal catalog proposal without enabling save until it is accepted', () => {
    const eat = activityFromSuggestion(suggestionByKey('eat')!, 'eat', 'INCORPORATED');
    const ask = initialAsk(eat);
    expect(ask).toEqual({ kind: 'daily', days: [], minutes: 0, suggestion: true });
    expect(scheduleFromAsk(ask)).toBeNull();
    expect(scheduleFromAsk({ kind: 'daily', days: [1, 2, 3, 4, 5, 6, 7], minutes: 60, suggestion: false })).toMatchObject({
      kind: 'duration',
      days: [1, 2, 3, 4, 5, 6, 7],
      minutes: 60,
    });
  });
});

describe('V3 168-hour boundary cases and routine profiles', () => {
  it('handles 0 hours, sleep-only (56 h), 100% flexible, 115 h, 129 h 45 min, 168 h, and 176 h', () => {
    expect(weekLoadMinutes(analyzeWeek([]))).toBe(0);
    expect(remainingMinutes(analyzeWeek([]))).toBe(WEEK_MINUTES);

    const onlySleep = analyzeWeek([
      incorporated('sleep', 'sleep', { kind: 'clock', ranges: [clockRange('s', [1, 2, 3, 4, 5, 6, 7], '23:00', '07:00')] }),
    ]);
    expect(weekLoadMinutes(onlySleep)).toBe(56 * 60);

    const allFlex = analyzeWeek([
      incorporated('sleep', 'sleep', { kind: 'weekly_hours', minutes: 56 * 60 }),
      customActivity('c1', 'Freelance', 35 * 60),
      customActivity('c2', 'Familia', 14 * 60),
    ]);
    expect(allFlex.occupiedMinutes).toBe(0);
    expect(allFlex.estimatedMinutes).toBe(105 * 60);
    expect(projectAgenda([incorporated('sleep', 'sleep', { kind: 'weekly_hours', minutes: 56 * 60 })]).days.every((d) => d.clock.length === 0)).toBe(true);

    const v2 = analyzeWeek(v2Habitual());
    expect(weekLoadMinutes(v2)).toBe(115 * 60);

    const odd = analyzeWeek([
      ...v2Habitual(),
      customActivity('odd', 'Práctica instrumental', 14 * 60 + 45),
    ]);
    expect(formatMinutes(weekLoadMinutes(odd))).toBe('129 h 45 min');

    const exact168 = analyzeWeek([
      ...v2Habitual(),
      customActivity('fill', 'Proyecto personal', 53 * 60),
    ]);
    expect(weekLoadMinutes(exact168)).toBe(168 * 60);
    expect(remainingMinutes(exact168)).toBe(0);
    expect(excessMinutes(exact168)).toBe(0);

    const over176 = analyzeWeek([
      ...v2Habitual(),
      customActivity('over', 'Carga adicional', 61 * 60),
    ]);
    expect(weekLoadMinutes(over176)).toBe(176 * 60);
    expect(excessMinutes(over176)).toBe(8 * 60);
  });

  it('handles 20 activities and differentiates allowed overlaps from exclusive conflicts', () => {
    const twenty: Activity[] = [
      incorporated('sleep', 'sleep', { kind: 'clock', ranges: [clockRange('s', [1, 2, 3, 4, 5, 6, 7], '23:00', '07:00')] }),
      ...Array.from({ length: 19 }, (_, idx) =>
        customActivity(`a-${idx}`, `Actividad habitual número ${idx + 1} con nombre extenso`, 120),
      ),
    ];
    const report20 = analyzeWeek(twenty);
    expect(Object.keys(report20.byActivity)).toHaveLength(20);
    expect(weekLoadMinutes(report20)).toBe(56 * 60 + 19 * 120);

    // Allowed overlap (mutually compatible)
    const commute = applySchedule(
      { ...activityFromSuggestion(suggestionByKey('commute')!, 'commute', 'INCORPORATED'), compatibleWith: ['podcast'] },
      clockSchedule([1], '08:00', '09:00'),
    );
    const podcast = customActivity('podcast', 'Escuchar pódcast', 0, {
      schedule: clockSchedule([1], '08:00', '09:00'),
      compatibleWith: ['commute'],
    });
    const allowed = analyzeWeek([commute, podcast]);
    expect(allowed.occupiedMinutes).toBe(60);
    expect(allowed.sharedMinutes).toBe(60);
    expect(allowed.conflictMinutes).toBe(0);
    expect(allowed.summedMinutes).toBe(120);

    // Exclusive conflict
    const conflictA = customActivity('ca', 'Trabajo A', 0, { schedule: clockSchedule([1], '09:00', '11:00'), exclusive: true });
    const conflictB = customActivity('cb', 'Reunión B', 0, { schedule: clockSchedule([1], '10:00', '12:00'), exclusive: true });
    const conflicted = analyzeWeek([conflictA, conflictB]);
    expect(conflicted.occupiedMinutes).toBe(180);
    expect(conflicted.conflictMinutes).toBe(60);
    expect(conflicted.conflicts).toHaveLength(1);
  });

  it('preserves full week lifecycle, reload, and template isolation across weeks', () => {
    const monday = mondayOf('2026-12-07');
    const nextMonday = mondayOf('2026-12-14');
    const life = confirmLife(v2Habitual());
    expect(lifePhase(life, monday)).toBe('unprepared');
    const prepared = prepareWeek(life, monday);
    expect(lifePhase(prepared, monday)).toBe('prepared');
    expect(lifePhase(prepared, nextMonday)).toBe('unprepared');

    const gym = prepared.weeks[monday].occurrences.find((row) => row.activityId === 'gym')!;
    const placed = applySessionOp(prepared, monday, gym.id, 'place', { day: 1, start: '19:00' });
    const delta = compareReports(reportLife(prepared, monday, '2026-12-07'), reportLife(placed, monday, '2026-12-07'));
    expect(delta.clocked).toBe(60);
    expect(delta.flexible).toBe(-60);
    expect(delta.undescribed).toBe(0);
    expect(delta.described).toBe(0);

    const piano = prepared.habitual.find((row) => row.id === 'piano')!;
    expect(sessionActions(piano, null)).toEqual({ place: false, clearHour: false, clearDay: false, omit: false });

    const sundayProjection = projectAgenda(projectLife(placed, monday, '2026-12-13'));
    expect(sundayProjection.days[weekdayFromIso('2026-12-13') - 1].clock.some((r) => r.name === 'Trabajar')).toBe(false);
    expect(rangeMinutes('23:00', '07:00')).toBe(480);
    expect(sleepBedtimeSentence([1, 2, 3, 4, 5, 6, 7], '23:00', '07:00')).toBe(
      'Te acuestas el lunes a las 23:00 y te levantas el martes a las 07:00. Son 8 horas de descanso.',
    );
    expect(sleepBedtimeSentence([2], '01:00', '08:00')).toBe(
      'Te acuestas el martes a las 01:00 y te levantas el martes a las 08:00. Son 7 horas de descanso.',
    );
  });

  it('counts only configured habitual activities, not indicators or wishes', () => {
    const sleep = activityFromSuggestion(suggestionByKey('sleep')!, 'sleep', 'INCORPORATED');
    const work = activityFromSuggestion(suggestionByKey('work')!, 'work', 'INCORPORATED');
    const water = activityFromSuggestion(suggestionByKey('water')!, 'water', 'INCORPORATED');
    const wish = activityFromSuggestion(suggestionByKey('work')!, 'wish', 'ASPIRATIONAL');
    const counted = visibleHabitualActivities([
      { ...sleep, configured: true },
      { ...work, configured: true },
      { ...water, configured: true },
      { ...wish, configured: true },
      { ...work, id: 'draft', configured: false },
    ]);
    expect(counted.map((item) => item.id)).toEqual(['sleep', 'work']);
  });
});

describe('V3.1 non-repetitive review summaries and factual observations', () => {
  it('produces a single clean semantic summary per modality without duplicated phrases', () => {
    const routine = v2Habitual();
    const summaries = Object.fromEntries(routine.map((item) => [item.id, reviewActivitySummary(item)]));
    expect(summaries.sleep).toBe('Todas las noches, 23:00 a 07:00 (día siguiente)');
    expect(summaries.sleep).not.toMatch(/cualquier día/i);
    expect(summaries.work).toBe('Horario fijo: Lunes a viernes, 09:00 a 18:00');
    expect(summaries.work.match(/09:00/g)?.length).toBe(1);
    expect(summaries.gym).toBe('Por sesiones: 3 sesiones de 1 h por semana');
    expect(summaries.gym).not.toMatch(/veces por semana/i);
    expect(summaries.eat).toBe('Sin hora fija: 1 h por día (L)');
    expect(summaries.commute).toBe('Duración flexible: 5 h en la semana, sin día fijo');
    expect(summaries.commute.match(/5 h/g)?.length).toBe(1);
  });

  it('derives purely descriptive relational observations from real domain data without wellness judgments', () => {
    const routine = v2Habitual();
    const report = analyzeWeek(routine);
    const obs = buildTimeObservations(routine, report);
    expect(obs.length).toBe(3);
    expect(obs[0]).toBe('Descanso y trabajo concentran juntos 101 h.');
    expect(obs[1]).toMatch(/8 h.*17 h/i);
    expect(obs[2]).toMatch(/14 h.*flexibl/i);
    for (const line of obs) {
      expect(line).not.toMatch(/ideal|saludable|deberías|puntaje|excelente/i);
    }
  });
});
