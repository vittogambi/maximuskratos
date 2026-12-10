import { describe, expect, it } from 'vitest';
import { evaluateDraft, parseDraftPayload, type DraftPayload } from '../src/journey/life/foundation-draft';
import { confirmationBlockers } from '../src/journey/life/foundation-sufficiency';

const days = [1, 2, 3, 4, 5, 6, 7];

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

function acceptance(anchors: unknown[] = []): DraftPayload {
  return parseDraftPayload({
    step: 5,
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
        commitment: 'NON_NEGOTIABLE',
        schedule: { kind: 'duration', days, minutes: 450 },
      }),
      activity({
        id: 'work',
        catalogKey: null,
        name: 'Trabajo principal',
        typeKey: 'work',
        commitment: 'REQUIRED',
        schedule: {
          kind: 'clock',
          ranges: [{ id: 'work', days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', spansNextDay: false }],
        },
      }),
      activity({
        id: 'freelance',
        name: 'Proyecto freelance',
        typeKey: 'work',
        schedule: { kind: 'weekly_hours', minutes: 480 },
      }),
      activity({
        id: 'gym',
        catalogKey: 'gym',
        name: 'Gimnasio',
        typeKey: 'sport',
        tracking: 'OPTIONAL',
        schedule: {
          kind: 'weekly_count',
          times: 3,
          minutesEach: 60,
          daysAllowed: [1, 2, 3, 4, 5],
          moment: 'evening',
          anchors,
        },
      }),
      activity({
        id: 'football',
        catalogKey: 'football',
        name: 'Fútbol',
        typeKey: 'sport',
        tracking: 'REQUIRED',
        schedule: {
          kind: 'clock',
          ranges: [{ id: 'fb', days: [7], start: '11:00', end: '13:00', spansNextDay: false }],
        },
      }),
      activity({
        id: 'cook',
        catalogKey: 'cook',
        name: 'Cocinar',
        typeKey: 'food',
        commitment: 'REQUIRED',
        schedule: { kind: 'duration', days, minutes: 30 },
      }),
      activity({
        id: 'italian',
        catalogKey: 'learn',
        name: 'Aprender italiano',
        typeKey: 'learning',
        incorporation: 'ASPIRATIONAL',
        configured: false,
        schedule: { kind: 'unset' },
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
        tracking: 'REQUIRED',
      },
    ],
  });
}

describe('foundation domain', () => {
  it('computes A-H figures before distributing gym', () => {
    const evaluated = evaluateDraft(acceptance());
    expect(evaluated.figures.temporalCount).toBe(6);
    expect(evaluated.figures.metricCount).toBe(1);
    expect(evaluated.figures.wishCount).toBe(1);
    expect(evaluated.figures.reservedMinutes).toBe(42 * 60);
    expect(evaluated.figures.estimatedMinutes).toBe(67 * 60);
    expect(evaluated.figures.totalMinutes).toBe(109 * 60);
    expect(evaluated.figures.unblockedMinutes).toBe(126 * 60);
    expect(evaluated.figures.conflictMinutes).toBe(0);
    expect(evaluated.blockers).toEqual([]);
  });

  it('moves one gym hour from estimated to reserved without changing the total', () => {
    const evaluated = evaluateDraft(
      acceptance([{ id: 'g1', day: 1, start: '18:00', end: '19:00', spansNextDay: false }]),
    );
    expect(evaluated.figures.reservedMinutes).toBe(43 * 60);
    expect(evaluated.figures.estimatedMinutes).toBe(66 * 60);
    expect(evaluated.figures.totalMinutes).toBe(109 * 60);
    expect(evaluated.figures.unblockedMinutes).toBe(125 * 60);
    expect(evaluated.figures.conflictMinutes).toBe(0);
  });

  it('blocks exclusive clock overlap and ignores wishes and metrics as temporal activities', () => {
    const evaluated = evaluateDraft(
      acceptance([{ id: 'g1', day: 1, start: '15:00', end: '16:00', spansNextDay: false }]),
    );
    expect(evaluated.figures.conflictMinutes).toBe(60);
    expect(evaluated.blockers.some((row) => row.code === 'conflict')).toBe(true);
    const wishOnly = evaluateDraft(
      parseDraftPayload({
        step: 1,
        activities: [
          activity({
            id: 'wish',
            name: 'Italiano',
            typeKey: 'learning',
            incorporation: 'ASPIRATIONAL',
            configured: false,
            schedule: { kind: 'unset' },
          }),
        ],
        metrics: [
          {
            id: 'water',
            catalogKey: 'water',
            title: 'Agua',
            unit: 'ml',
            aggregation: 'sum',
            period: 'daily',
            targetOp: 'at_least',
            targetValue: 2500,
            tracking: 'REQUIRED',
          },
        ],
      }),
    );
    expect(wishOnly.figures.temporalCount).toBe(0);
    expect(wishOnly.figures.totalMinutes).toBe(0);
    expect(confirmationBlockers(wishOnly.temporal, wishOnly.figures, false).some((row) => row.code === 'rest')).toBe(
      true,
    );
  });

  it('accepts a variable rest routine without a fixed clock', () => {
    const evaluated = evaluateDraft(
      parseDraftPayload({
        step: 5,
        activities: [
          activity({
            id: 'sleep',
            typeKey: 'sleep',
            role: 'rest',
            name: 'Dormir',
            schedule: { kind: 'duration', days, minutes: 450 },
          }),
          activity({
            id: 'a',
            name: 'Uno',
            typeKey: 'work',
            schedule: { kind: 'weekly_hours', minutes: 120 },
          }),
          activity({
            id: 'b',
            name: 'Dos',
            typeKey: 'sport',
            schedule: { kind: 'weekly_count', times: 2, minutesEach: 60, daysAllowed: [], moment: null, anchors: [] },
          }),
        ],
        metrics: [],
      }),
    );
    expect(evaluated.blockers).toEqual([]);
  });
});
