import { describe, expect, it } from 'vitest';
import { LifeError } from '../src/journey/life/errors';
import { evaluateDraft, parseDraftPayload, type DraftPayload } from '../src/journey/life/foundation-draft';
import { v4ScheduleToDoc } from '../src/journey/life/foundation-bridge';
import { parseSchedule } from '../src/journey/life/schedule';
import { confirmationBlockers } from '../src/journey/life/foundation-sufficiency';

function activity(partial: Record<string, unknown>) {
  return {
    catalogKey: null,
    reviewGroup: 'transit_other',
    placement: 'flex',
    role: 'life',
    commitment: 'DESIRED',
    tracking: 'NONE',
    incorporation: 'INCORPORATED',
    exclusive: true,
    compatibleWith: [],
    territory: null,
    configured: true,
    existingActivityId: null,
    ...partial,
  };
}

function userCasePayload(count: number): DraftPayload {
  return parseDraftPayload({
    step: 5,
    view: 'week',
    focusDay: 1,
    skippedGroups: [],
    overloadAccepted: true,
    activities: [
      activity({
        id: 'sleep',
        catalogKey: 'sleep',
        name: 'Dormir',
        typeKey: 'sleep',
        role: 'rest',
        commitment: 'NON_NEGOTIABLE',
        schedule: {
          kind: 'clock',
          ranges: [{ id: 'sleep-r', days: [1, 2, 3, 4, 5, 6, 7], start: '09:00', end: '18:00', spansNextDay: false }],
        },
      }),
      activity({
        id: 'recover',
        catalogKey: 'recover',
        name: 'Recuperación',
        typeKey: 'sleep',
        role: 'life',
        reviewGroup: 'rest_care',
        schedule: {
          kind: 'weekly_count',
          times: count,
          minutesEach: 300,
          daysAllowed: [],
          moment: null,
          anchors: [],
        },
      }),
      activity({
        id: 'selfcare',
        catalogKey: 'selfcare',
        name: 'Cuidado personal',
        typeKey: 'care',
        role: 'life',
        reviewGroup: 'rest_care',
        schedule: { kind: 'duration', days: [1, 2, 3, 4, 5, 6, 7], minutes: 30 },
      }),
    ],
    metrics: [
      {
        id: 'water',
        catalogKey: 'water',
        title: 'Consumo de agua',
        unit: 'ml',
        aggregation: 'sum',
        period: 'daily',
        targetOp: 'at_least',
        targetValue: 2500,
        tracking: 'OPTIONAL',
      },
    ],
  });
}

describe('frequency 32 characterization (API, no production fix)', () => {
  it('accepts COUNT 1 and 21 and rejects 0, 22 and 32 with the observed message', () => {
    const line = (count: number) => ({
      version: 1,
      lines: [
        {
          key: 'count',
          kind: 'COUNT',
          count,
          minutesEach: 300,
          dayConstraint: 'ANY',
          days: [],
          moment: null,
        },
      ],
    });
    expect(parseSchedule(line(1)).lines[0]).toMatchObject({ kind: 'COUNT', count: 1 });
    expect(parseSchedule(line(21)).lines[0]).toMatchObject({ kind: 'COUNT', count: 21 });
    for (const count of [0, 22, 32]) {
      try {
        parseSchedule(line(count));
        throw new Error(`expected rejection for ${count}`);
      } catch (error) {
        expect(error).toBeInstanceOf(LifeError);
        expect((error as LifeError).code).toBe('SCHEDULE_SHAPE');
        expect((error as LifeError).message).toBe('Puedes elegir entre 1 y 21 veces por semana.');
      }
    }
  });

  it('lets parseDraftPayload keep weekly_count times 32, then evaluateDraft throws before save', () => {
    const parsed = userCasePayload(32);
    const recover = parsed.activities.find((row) => row.catalogKey === 'recover');
    expect(recover?.schedule).toMatchObject({ kind: 'weekly_count', times: 32, minutesEach: 300 });
    expect(() => evaluateDraft(parsed)).toThrow(LifeError);
    try {
      evaluateDraft(parsed);
    } catch (error) {
      expect((error as LifeError).code).toBe('SCHEDULE_SHAPE');
      expect((error as LifeError).message).toBe('Puedes elegir entre 1 y 21 veces por semana.');
    }
  });

  it('maps remaining sessions of a weekly_count 32 draft to a COUNT line of 32', () => {
    const doc = v4ScheduleToDoc({
      kind: 'weekly_count',
      times: 32,
      minutesEach: 300,
      daysAllowed: [],
      moment: null,
      anchors: [],
    });
    expect(doc.lines).toEqual([
      expect.objectContaining({ kind: 'COUNT', count: 32, minutesEach: 300, dayConstraint: 'ANY' }),
    ]);
  });

  it('evaluates the last persisted shape (sleep + unconfigured recover + unconfigured selfcare) as insufficient', () => {
    const lastSaved = parseDraftPayload({
      step: 2,
      view: 'week',
      focusDay: 1,
      skippedGroups: [],
      overloadAccepted: false,
      activities: [
        activity({
          id: 'sleep',
          catalogKey: 'sleep',
          name: 'Dormir',
          typeKey: 'sleep',
          role: 'rest',
          configured: true,
          schedule: {
            kind: 'clock',
            ranges: [{ id: 'sleep-r', days: [1, 2, 3, 4, 5, 6, 7], start: '09:00', end: '18:00', spansNextDay: false }],
          },
        }),
        activity({
          id: 'recover',
          catalogKey: 'recover',
          name: 'Recuperación',
          typeKey: 'sleep',
          role: 'life',
          configured: false,
          schedule: { kind: 'unset' },
        }),
        activity({
          id: 'selfcare',
          catalogKey: 'selfcare',
          name: 'Cuidado personal',
          typeKey: 'care',
          configured: false,
          schedule: { kind: 'duration', days: [1, 2, 3, 4, 5, 6, 7], minutes: 30 },
        }),
      ],
      metrics: [],
    });
    const evaluated = evaluateDraft(lastSaved);
    const texts = evaluated.blockers.map((row) => row.text);
    expect(texts.some((text) => text.includes('Configura al menos 2 actividades habituales más, además del descanso'))).toBe(true);
    expect(texts.some((text) => text.includes('No necesitas asignarles horario ni duración'))).toBe(true);
    expect(confirmationBlockers(evaluated.temporal, evaluated.figures, false).some((row) => row.code === 'others')).toBe(
      true,
    );
  });

  it('accepts the same payload when frequency is 3', () => {
    const evaluated = evaluateDraft(userCasePayload(3));
    expect(evaluated.payload.activities.find((row) => row.catalogKey === 'recover')?.schedule).toMatchObject({
      kind: 'weekly_count',
      times: 3,
    });
    const hard = evaluated.blockers.filter((row) => row.code !== 'overload');
    expect(hard).toEqual([]);
  });
});
