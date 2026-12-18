import { describe, expect, it } from 'vitest';
import { duplicateFixedDayRecord } from '../src/journey/action-schedule';

describe('fixed day record identity', () => {
  it('rejects a second key on a fixed day and allows another flexible key', () => {
    expect(duplicateFixedDayRecord('FIXED', 'default', [{ occurrenceKey: '2026-12-17:1' }])).toBe(true);
    expect(duplicateFixedDayRecord('FIXED', 'default', [{ occurrenceKey: 'default' }])).toBe(false);
    expect(duplicateFixedDayRecord('FLEXIBLE', 'default', [{ occurrenceKey: '2026-12-17:1' }])).toBe(false);
  });
});
