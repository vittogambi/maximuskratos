import { describe, expect, it } from 'vitest';
import { countDeclaredAnswers, filterDeclaredModules } from '@/lib/declared-response-search';
import type { DeclaredResponseModule } from '@/lib/api';

const sample: DeclaredResponseModule[] = [
  {
    moduleSlug: 'm1',
    moduleTitle: 'Hábitos',
    moduleOrder: 1,
    items: [
      {
        questionId: 'q1',
        sourceRef: null,
        territory: 'MENTAL',
        promptEs: '¿Confío en mí mismo para terminar lo que empiezo?',
        type: 'scale',
        scaleType: '1-5',
        options: [],
        selectedValues: ['2'],
        selectedLabels: ['2'],
        freeText: null,
        exceptionKind: null,
        skipped: false,
        revision: 1,
        answeredAt: '2026-01-01T00:00:00.000Z',
      },
    ],
  },
  {
    moduleSlug: 'm2',
    moduleTitle: 'Excusas',
    moduleOrder: 2,
    items: [
      {
        questionId: 'q2',
        sourceRef: null,
        territory: 'MENTAL',
        promptEs: '¿Qué tan seguido usas excusas?',
        type: 'choice',
        scaleType: null,
        options: [],
        selectedValues: ['a'],
        selectedLabels: ['Rara vez uso excusas'],
        freeText: null,
        exceptionKind: null,
        skipped: false,
        revision: 1,
        answeredAt: '2026-01-01T00:00:00.000Z',
      },
    ],
  },
];

describe('filterDeclaredModules', () => {
  it('matches prompt and selected label text', () => {
    const byPrompt = filterDeclaredModules(sample, 'confío');
    expect(countDeclaredAnswers(byPrompt)).toBe(1);

    const byAnswer = filterDeclaredModules(sample, 'rara vez');
    expect(countDeclaredAnswers(byAnswer)).toBe(1);
  });

  it('matches module title', () => {
    const filtered = filterDeclaredModules(sample, 'hábitos');
    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.moduleSlug).toBe('m1');
  });

  it('matches without accents', () => {
    const byTitle = filterDeclaredModules(sample, 'habitos');
    expect(byTitle).toHaveLength(1);
    expect(byTitle[0]?.moduleSlug).toBe('m1');

    const byPrompt = filterDeclaredModules(sample, 'confio');
    expect(countDeclaredAnswers(byPrompt)).toBe(1);
  });
});