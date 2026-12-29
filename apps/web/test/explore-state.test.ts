import { describe, expect, it } from 'vitest';
import { buildExploreTerritories, pickContinueTerritory, territoryExploreAction } from '@/features/territories/explore-state';
import { findingsFromDeclared, presentDeclaredSample } from '@/features/profile/personal-knowledge';
import { habitualRealityFromTemplate } from '@/features/profile/habitual-reality';
import { isMemberNavActive, isMiVidaTabPath } from '@/lib/member-nav';
import type { TemplateResponse } from '@/lib/life/life-types';

describe('exploración y perfil', () => {
  it('adapta la acción del ámbito al estado real', () => {
    expect(territoryExploreAction('FINANZAS', 0, 19).kind).toBe('idle');
    expect(territoryExploreAction('FINANZAS', 0, 19).primary.label).toBe('Explorar');
    expect(territoryExploreAction('FINANZAS', 0, 19).status).toBe('');
    expect(territoryExploreAction('FINANZAS', 4, 19).kind).toBe('progress');
    expect(territoryExploreAction('FINANZAS', 4, 19).primary.label).toBe('Continuar');
    expect(territoryExploreAction('FINANZAS', 4, 19).status).toBe('4 de 19 preguntas respondidas');
    expect(territoryExploreAction('FINANZAS', 19, 19).kind).toBe('ready');
    expect(territoryExploreAction('FINANZAS', 19, 19).status).toBe('Exploración completada');
    expect(territoryExploreAction('FINANZAS', 19, 19).primary).toEqual({
      label: 'Ver descubrimientos',
      href: '/ambito/FINANZAS',
    });
  });

  it('marca Mi vida como sección activa en explorar y reevaluar', () => {
    expect(isMemberNavActive('/explorar', '/explorar')).toBe(true);
    expect(isMemberNavActive('/ambito/FINANZAS', '/explorar')).toBe(true);
    expect(isMemberNavActive('/reevaluar', '/explorar')).toBe(true);
    expect(isMiVidaTabPath('/explorar')).toBe(true);
    expect(isMiVidaTabPath('/reevaluar')).toBe(false);
  });

  it('arma descubrimientos solo con respuestas declaradas', () => {
    const findings = findingsFromDeclared({
      sessionId: 's1',
      totalAnswered: 1,
      modules: [
        {
          moduleSlug: 'fin',
          moduleTitle: 'Finanzas',
          moduleOrder: 1,
          items: [
            {
              questionId: 'q1',
              sourceRef: 'x',
              territory: 'FINANZAS',
              promptEs: '¿Cómo registras tus gastos?',
              type: 'text',
              scaleType: null,
              options: [],
              selectedValues: [],
              selectedLabels: [],
              freeText: 'Anoto lo esencial cada semana.',
              exceptionKind: null,
              skipped: false,
              revision: 1,
              answeredAt: '2026-12-20T12:00:00.000Z',
            },
          ],
        },
      ],
    });
    expect(findings).toHaveLength(1);
    expect(findings[0]?.samples[0]?.answer).toBe('Anoto lo esencial cada semana.');
    expect(presentDeclaredSample('¿Planifico mi semana?  1. Solo reacciono. 5. Planifico.', '2')).toEqual({
      question: '¿Planifico mi semana?',
      answer: '2 de 5',
    });
  });

  it('resume la rutina habitual con datos del template', () => {
    const template = {
      today: '2026-12-28',
      weekStart: '2026-12-28',
      templateMinutes: 10080,
      figures: { reservedMinutes: 2400, estimatedMinutes: 180, totalMinutes: 2580 },
      incorporatedCount: 2,
      wishCount: 1,
      realizationCount: 0,
      activities: [
        {
          id: 'sleep',
          catalogKey: 'sleep',
          archivedAt: null,
          policyRevision: 1,
          lineKeys: ['sleep'],
          figures: { reservedMinutes: 2400, estimatedMinutes: 0, totalMinutes: 2400 },
          policy: {
            id: 'p1',
            title: 'Dormir',
            typeKey: 'sleep',
            commitment: 'NON_NEGOTIABLE',
            tracking: 'NONE',
            incorporation: 'INCORPORATED',
            exclusive: true,
            territory: null,
            effectiveFrom: '2026-12-01',
            effectiveTo: null,
            schedule: {
              version: 1,
              lines: [{ key: 'sleep', kind: 'CLOCK', days: [1, 2, 3, 4, 5, 6, 7], start: '23:00', end: '07:00', spansNextDay: true }],
            },
          },
        },
        {
          id: 'read',
          catalogKey: null,
          archivedAt: null,
          policyRevision: 1,
          lineKeys: ['read'],
          figures: { reservedMinutes: 0, estimatedMinutes: 0, totalMinutes: 0 },
          policy: {
            id: 'p2',
            title: 'Leer',
            typeKey: 'other',
            commitment: 'DESIRED',
            tracking: 'NONE',
            incorporation: 'INCORPORATED',
            exclusive: true,
            territory: null,
            effectiveFrom: '2026-12-01',
            effectiveTo: null,
            schedule: { version: 1, lines: [{ key: 'read', kind: 'UNQUANTIFIED' }] },
          },
        },
      ],
    } as TemplateResponse;
    const reality = habitualRealityFromTemplate(template);
    expect(reality.count).toBe(2);
    expect(reality.unknownDurationCount).toBe(1);
    expect(reality.activities.map((row) => row.name)).toEqual(['Dormir', 'Leer']);
    expect(reality.activities[0]?.detail).toBe('Todos los días, 23:00 a 07:00');
    expect(reality.activities[1]?.detail).toBe('Sin duración indicada');
    expect(reality.reservedMinutes).toBe(2400);
    expect(reality.estimatedMinutes).toBe(180);
    expect(reality.week.fixedMinutes).toBe(2400);
    expect(reality.week.flexibleMinutes).toBe(180);
    expect(reality.week.unknownMinutes).toBe(10080 - 2580);
    expect(reality.activities[0]?.typeKey).toBe('sleep');
  });

  it('prioriza una sola continuación en el mapa', () => {
    const stats = new Map([
      ['FINANZAS', { coverage: { settled: 4, required: 19 } }],
      ['MENTALIDAD', { coverage: { settled: 0, required: 12 } }],
    ]);
    const rows = buildExploreTerritories(stats);
    expect(pickContinueTerritory(rows)?.code).toBe('FINANZAS');
    stats.set('MENTALIDAD', { coverage: { settled: 2, required: 12 } });
    expect(pickContinueTerritory(buildExploreTerritories(stats))).toBeNull();
  });
});
