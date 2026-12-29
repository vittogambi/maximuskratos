import { describe, expect, it } from 'vitest';
import {
  availableCatalogSuggestions,
  filterAvailableCatalog,
  filterRoutine,
} from '@/features/week/editor/add-activity-catalog';
import type { PolicyView, TemplateActivity } from '@/lib/life/life-types';

function defaultPolicy(id: string, overrides: Partial<PolicyView> = {}): PolicyView {
  return {
    id: `pol-${id}`,
    title: 'Actividad',
    typeKey: 'other',
    commitment: 'DESIRED',
    tracking: 'NONE',
    incorporation: 'INCORPORATED',
    exclusive: false,
    territory: null,
    schedule: { version: 1, lines: [] },
    effectiveFrom: '2026-01-01',
    effectiveTo: null,
    ...overrides,
  };
}

function row(partial: Partial<TemplateActivity> & { id: string }): TemplateActivity {
  return {
    id: partial.id,
    catalogKey: partial.catalogKey ?? null,
    archivedAt: partial.archivedAt ?? null,
    policyRevision: partial.policyRevision ?? 1,
    policy: partial.policy ?? defaultPolicy(partial.id),
    lineKeys: [],
    figures: { reservedMinutes: 0, estimatedMinutes: 0, totalMinutes: 0 },
  };
}

describe('add-activity-catalog', () => {
  it('excludes catalog keys already in routine from disponibles', () => {
    const existing = [row({ id: 'a1', catalogKey: 'read', policy: defaultPolicy('a1', { title: 'Leer' }) })];
    const available = availableCatalogSuggestions(existing);
    expect(available.some((s) => s.key === 'read')).toBe(false);
    expect(available.some((s) => s.key === 'meditate')).toBe(true);
  });

  it('sorts disponibles by name ascending with Spanish locale', () => {
    const sorted = filterAvailableCatalog([], '', 'ALL', 'name-asc');
    const names = sorted.map((s) => s.name);
    const copy = [...names].sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
    expect(names).toEqual(copy);
  });

  it('filters mi rutina by search without dropping incorporated rows', () => {
    const existing = [
      row({ id: 'w1', catalogKey: null, policy: defaultPolicy('w1', { title: 'Yoga matutino', typeKey: 'sport' }) }),
      row({ id: 'w2', catalogKey: 'work', policy: defaultPolicy('w2', { title: 'Trabajo', typeKey: 'work' }) }),
    ];
    const mine = filterRoutine(existing, 'yoga', 'ALL', 'name-asc');
    expect(mine).toHaveLength(1);
    expect(mine[0]?.policy?.title).toBe('Yoga matutino');
  });
});