import { describe, expect, it } from 'vitest';
import { buildExecutionView } from '@/lib/week-execution-view';
import type { OccasionSummaryPayload } from '@/lib/journey-api';

const sample: OccasionSummaryPayload = {
  weekStart: '2026-10-12',
  weekEnd: '2026-10-18',
  planId: 'p1',
  scope: 'plan',
  done: 2,
  skipped: 1,
  noInformation: 1,
  dueUnmarked: 0,
  upcoming: 1,
  notApplicable: 1,
  totalCounted: 5,
  countingVersion: 'conteo-semanal@1',
};

describe('buildExecutionView', () => {
  it('builds scope line and legend without percent', () => {
    const view = buildExecutionView(sample);
    expect(view.scopeLine).toContain('Solo este plan');
    expect(view.headline).toBe('2 de 5 acciones realizadas');
    expect(view.legend.some((row) => row.label.includes('omitida'))).toBe(true);
    expect(view.notApplicableNote).toContain('No aplica');
    expect(view.accessibleSummary).not.toMatch(/%/);
  });
});
