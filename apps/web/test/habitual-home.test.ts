import { describe, expect, it } from 'vitest';
import { habitualHomeSummary, pendingSessionPhrase } from '../lib/habitual-home';
import type { ScheduleLine, TemplateResponse } from '../app/prototipos/vida/life-types';

function activity(title: string, scheduleLine: ScheduleLine): TemplateResponse['activities'][number] {
  return {
    id: title,
    catalogKey: title,
    archivedAt: null,
    policyRevision: 1,
    lineKeys: [scheduleLine.key],
    figures: { reservedMinutes: 0, estimatedMinutes: 0, totalMinutes: 0 },
    policy: {
      id: title,
      title,
      typeKey: 'life',
      commitment: 'DESIRED',
      tracking: 'NONE',
      incorporation: 'INCORPORATED',
      exclusive: true,
      territory: null,
      effectiveFrom: '2026-12-14',
      effectiveTo: null,
      schedule: { version: 1, lines: [scheduleLine] },
    },
  };
}

describe('habitual home summary', () => {
  it('reads the confirmed routine without treating the undescribed time as free', () => {
    const template: TemplateResponse = {
      today: '2026-12-14',
      weekStart: '2026-12-14',
      templateMinutes: 10080,
      figures: {
        reservedMinutes: 101 * 60,
        estimatedMinutes: 28 * 60 + 45,
        totalMinutes: 129 * 60 + 45,
        remainderMinutes: 38 * 60 + 15,
      },
      incorporatedCount: 8,
      wishCount: 0,
      realizationCount: 0,
      activities: [
        activity('Gimnasio', { kind: 'COUNT', key: 'g', count: 2, minutesEach: 60, dayConstraint: 'ONLY', days: [1, 2, 3, 4, 5], moment: null }),
        activity('Fútbol', { kind: 'COUNT', key: 'f', count: 1, minutesEach: 90, dayConstraint: 'ANY', days: [], moment: null }),
        activity('Trasladarme', { kind: 'WEEKLY_HOURS', key: 't', minutes: 6 * 60 }),
        activity('Tiempo en familia', { kind: 'WEEKLY_HOURS', key: 'm', minutes: 6 * 60 }),
      ],
    };
    const summary = habitualHomeSummary(template);
    expect(summary.activities).toBe(8);
    expect(summary.reservedMinutes).toBe(101 * 60);
    expect(summary.undescribedMinutes).toBe(38 * 60 + 15);
    expect(pendingSessionPhrase(summary.pendingSessions)).toBe('Quedan 2 sesiones de Gimnasio y 1 de Fútbol sin día.');
    expect(summary.weeklyBudgets.map((row) => row.minutes)).toEqual([360, 360]);
  });
});
