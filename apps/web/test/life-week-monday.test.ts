import { describe, expect, it } from 'vitest';
import { mondayOf, weekToolbarRangeLabel } from '../lib/life/life-week';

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

describe('weekToolbarRangeLabel', () => {
  const today = '2026-12-28';

  it('compact same month in the current year', () => {
    expect(weekToolbarRangeLabel('2026-12-28', '2027-01-03', today)).toBe('28 dic - 3 ene 2027');
    expect(weekToolbarRangeLabel('2026-12-22', '2026-12-28', today)).toBe('22-28 dic');
    expect(weekToolbarRangeLabel('2026-12-28', '2026-12-31', today)).toBe('28-31 dic');
  });

  it('adds a single year when the week is outside the current year', () => {
    expect(weekToolbarRangeLabel('2027-01-04', '2027-01-10', today)).toBe('4-10 ene 2027');
    expect(weekToolbarRangeLabel('2026-12-28', '2027-01-03', '2027-01-02')).toBe('28 dic 2026 - 3 ene');
  });
});
