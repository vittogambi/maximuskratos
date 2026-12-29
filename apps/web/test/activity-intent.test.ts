import { describe, expect, it } from 'vitest';
import {
  habitualPlanningSummary,
  inferOrganizeModality,
  parseSemanaActivityAction,
  semanaActivityHref,
} from '@/features/week/editor/activity-intent';

describe('semanaActivityHref', () => {
  it('builds habitual view with action', () => {
    expect(semanaActivityHref('act-1', 'organizar')).toBe(
      '/semana?vista=habitual&actividad=act-1&accion=organizar',
    );
  });
});

describe('parseSemanaActivityAction', () => {
  it('accepts known actions only', () => {
    expect(parseSemanaActivityAction('ver')).toBe('ver');
    expect(parseSemanaActivityAction('organizar')).toBe('organizar');
    expect(parseSemanaActivityAction('editar')).toBe('editar');
    expect(parseSemanaActivityAction('foo')).toBeNull();
  });
});

describe('habitualPlanningSummary', () => {
  it('describes unquantified incorporated activity', () => {
    const text = habitualPlanningSummary({
      schedule: { version: 1, lines: [{ key: 'l1', kind: 'UNQUANTIFIED', days: [] }] },
      incorporation: 'INCORPORATED',
    } as unknown as Parameters<typeof habitualPlanningSummary>[0]);
    expect(text).toContain('Sin horario fijo');
  });
});

describe('inferOrganizeModality', () => {
  it('maps schedule kinds', () => {
    expect(
      inferOrganizeModality({ version: 1, lines: [{ key: 'l1', kind: 'UNQUANTIFIED', days: [] }] }),
    ).toBe('open');
    expect(
      inferOrganizeModality({
        version: 1,
        lines: [{ key: 'l1', kind: 'COUNT', count: 2, minutesEach: 30, dayConstraint: 'ANY', days: [], moment: null }],
      }),
    ).toBe('flex');
    expect(
      inferOrganizeModality({
        version: 1,
        lines: [{ key: 'l1', kind: 'CLOCK', days: [1], start: '09:00', end: '10:00', spansNextDay: false }],
      }),
    ).toBe('clock');
  });
});