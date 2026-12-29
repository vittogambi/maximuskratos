import { describe, expect, it } from 'vitest';
import {
  PERSONAL_EXPLORE_DESCRIPTIVE,
  PERSONAL_EXPLORE_TOPICS,
  personalModuleSlugs,
  topicProgressFor,
} from '@/features/territories/personal-explore-topics';
import type { ModuleProgressDto } from '@/lib/api';

describe('personal explore topics', () => {
  it('cubre todos los módulos e-per del catálogo personal', () => {
    const slugs = personalModuleSlugs();
    expect(slugs).toContain('e-per-origen');
    expect(slugs).toContain('e-per-huella');
    expect(PERSONAL_EXPLORE_DESCRIPTIVE).toHaveLength(4);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('calcula progreso y módulo de entrada', () => {
    const topic = PERSONAL_EXPLORE_TOPICS[1]!;
    const modules: ModuleProgressDto[] = [
      {
        slug: 'e-per-valores',
        titleEs: 'Valores',
        iconKey: null,
        status: 'IN_PROGRESS',
        estimatedMinutes: 10,
        answeredQuestions: 2,
        totalQuestions: 5,
      },
      {
        slug: 'e-per-estandares',
        titleEs: 'Estándares',
        iconKey: null,
        status: 'LOCKED',
        estimatedMinutes: 8,
        answeredQuestions: 0,
        totalQuestions: 4,
      },
    ];
    const progress = topicProgressFor(topic, modules);
    expect(progress.kind).toBe('progress');
    expect(progress.entryModule).toBe('e-per-valores');
    expect(progress.statusLabel).toContain('2 de');
  });
});