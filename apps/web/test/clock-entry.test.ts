import { describe, expect, it } from 'vitest';
import { nextClockDigits } from '@/components/time/TimeControls';

describe('24h clock typing', () => {
  it('commits a high first digit and a two-digit hour without changing other rules', () => {
    expect(nextClockDigits('hour', '', '9')).toEqual({ draft: '', commit: '09', clear: false });
    expect(nextClockDigits('hour', '', '2')).toEqual({ draft: '2', commit: null, clear: false });
    expect(nextClockDigits('hour', '2', '3')).toEqual({ draft: '', commit: '23', clear: false });
    expect(nextClockDigits('hour', '2', '9')).toEqual({ draft: '', commit: '09', clear: false });
  });

  it('keeps minutes inside 00–59 and lets a value be cleared', () => {
    expect(nextClockDigits('minute', '', '6')).toEqual({ draft: '', commit: '06', clear: false });
    expect(nextClockDigits('minute', '4', '5')).toEqual({ draft: '', commit: '45', clear: false });
    expect(nextClockDigits('minute', '45', 'Backspace')).toEqual({ draft: '4', commit: null, clear: false });
    expect(nextClockDigits('minute', '4', 'Backspace')).toEqual({ draft: '', commit: null, clear: true });
  });
});
