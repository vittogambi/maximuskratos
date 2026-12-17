import { describe, expect, it } from 'vitest';
import { mondayOf } from '../lib/life/life-week';

describe('mondayOf', () => {
  it('keeps a monday and walks back from sunday', () => {
    expect(mondayOf('2026-12-07')).toBe('2026-12-07');
    expect(mondayOf('2026-12-13')).toBe('2026-12-07');
  });

  it('crosses a month and a year from the civil date, not the process timezone', () => {
    expect(mondayOf('2026-03-01')).toBe('2026-02-23');
    expect(mondayOf('2027-01-01')).toBe('2026-12-28');
  });
});
