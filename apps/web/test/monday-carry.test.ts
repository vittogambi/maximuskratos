import { describe, expect, it } from 'vitest';
import { activityFromSuggestion, suggestionByKey } from '@/lib/life/catalog';
import { keepMondayCarryIn, projectAgenda } from '@/lib/life/agenda';
import { blocksOnDay } from '@/lib/life/blocks';
import type { Activity } from '@/lib/life/model';
import { analyzeWeek } from '@/lib/life/time';

function sleepWeek(): Activity {
  const suggestion = suggestionByKey('sleep');
  if (!suggestion) throw new Error('sleep');
  return {
    ...activityFromSuggestion(suggestion, 'sleep', 'INCORPORATED'),
    id: 'sleep',
    configured: true,
    schedule: {
      kind: 'weekly_count',
      times: 2,
      minutesEach: 8 * 60,
      daysAllowed: [],
      moment: null,
      anchors: [
        { id: 'prev-sun', day: 7, start: '23:00', end: '07:00', spansNextDay: true },
        { id: 'this-sun', day: 7, start: '23:00', end: '07:00', spansNextDay: true },
      ],
    },
  };
}

describe('Monday overnight carry', () => {
  it('shows only the Sunday that belongs to the previous week', () => {
    const sleep = sleepWeek();
    const projection = keepMondayCarryIn(projectAgenda([sleep], analyzeWeek([sleep]), { includeCarried: true }), new Set(['prev-sun']));
    const monday = projection.days[0]?.clock ?? [];
    expect(monday.some((row) => row.piece === 'until' && row.sourceId === 'prev-sun')).toBe(true);
    expect(monday.some((row) => row.piece === 'until' && row.sourceId === 'this-sun')).toBe(false);
    const blocks = blocksOnDay([sleep], 1, { includeCarried: true, carryInIds: new Set(['prev-sun']) });
    expect(blocks.some((block) => block.span.carriedFromPreviousWeek && block.span.sourceId === 'prev-sun')).toBe(true);
    expect(blocks.some((block) => block.span.carriedFromPreviousWeek && block.span.sourceId === 'this-sun')).toBe(false);
  });
});
