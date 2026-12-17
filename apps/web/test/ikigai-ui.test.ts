import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  contrastReady,
  contrastScreens,
  COVERAGE_LABELS,
  emptyUiDraft,
  filledCount,
  hypothesesReady,
  LENS_ICONS,
} from '@/lib/ikigai-ui/format';
import { FIELD_UI, HYPOTHESIS_PLACEHOLDER, REVIEW_LABEL } from '@/lib/ikigai-ui/copy';
import {
  IDEA_BANK,
  IDEA_CATEGORIES,
  ideasForField,
  libraryForField,
} from '@/lib/ikigai-ui/idea-bank';
import type { IkigaiDraft } from '@/lib/ikigai-api';

const empty: IkigaiDraft = {
  ...emptyUiDraft(),
  items: {
    PASION: [
      { id: '1', text: 'abc', evidence: null, order: 0 },
      { id: '2', text: 'def', evidence: null, order: 1 },
    ],
    CAPACIDAD: [],
    NECESIDAD: [],
    VALOR: [],
  },
};

describe('ikigai ui helpers', () => {
  it('speaks of the current direction instead of numbered hypotheses', async () => {
    const { speakOfDirection } = await import('@/lib/ikigai-ui/format');
    expect(speakOfDirection('¿Qué de lo que amas entra en la hipótesis 1?')).toBe(
      '¿Qué de lo que amas entra en esta dirección?',
    );
    expect(speakOfDirection('La hipótesis 2 no toca lo que amas.')).toBe(
      'Esta dirección no toca lo que amas.',
    );
    expect(speakOfDirection('Esta hipótesis utiliza actividades que podría sostener durante años.')).toBe(
      'Esta dirección utiliza actividades que podría sostener durante años.',
    );
    expect(speakOfDirection('Todavía no aparece una hipótesis suficientemente clara.')).toBe(
      'Todavía no aparece una hipótesis suficientemente clara.',
    );
  });

  it('groups repeated field gaps and keeps distinct signals', async () => {
    const { clusterSignals } = await import('@/lib/ikigai-ui/format');
    const definition = {
      fields: [
        { key: 'PASION', title: 'Lo que amas' },
        { key: 'CAPACIDAD', title: 'En lo que eres bueno' },
        { key: 'NECESIDAD', title: 'Lo que el mundo necesita' },
        { key: 'VALOR', title: 'Por lo que te pueden pagar' },
      ],
    } as never;
    const blocks = clusterSignals(
      [
        { ruleId: 'T_FIELD_EMPTY', fieldKey: 'PASION', text: 'No anotaste nada en Lo que amas.' },
        { ruleId: 'T_FIELD_EMPTY', fieldKey: 'CAPACIDAD', text: 'No anotaste nada en En lo que eres bueno.' },
        { ruleId: 'T_FIELD_EMPTY', fieldKey: 'NECESIDAD', text: 'No anotaste nada en Lo que el mundo necesita.' },
        { ruleId: 'T_FIELD_THIN', fieldKey: 'VALOR', text: 'Por lo que te pueden pagar tiene poco material.' },
        {
          ruleId: 'T_ALL_UNLINKED',
          text: 'Tus hipótesis no unen campos distintos. Todavía son listas, no direcciones.',
        },
        {
          ruleId: 'T_HYP_CRITERION_LOW',
          text: 'En esta dirección respondiste en desacuerdo a: Sustento o intercambio.',
        },
      ],
      definition,
    );
    expect(blocks).toEqual([
      {
        kind: 'areas',
        lead: 'Todavía no hay piezas en:',
        titles: ['Lo que amas', 'En lo que eres bueno', 'Lo que el mundo necesita'],
      },
      { kind: 'note', key: 'T_FIELD_THIN-VALOR-', text: 'Por lo que te pueden pagar tiene poco material.' },
      {
        kind: 'note',
        key: 'T_ALL_UNLINKED--',
        text: 'Tus hipótesis no unen campos distintos. Todavía son listas, no direcciones.',
      },
      {
        kind: 'note',
        key: 'T_HYP_CRITERION_LOW--',
        text: 'En esta dirección respondiste en desacuerdo a: Sustento o intercambio.',
      },
    ]);
  });

  it('counts filled items and hypothesis readiness', () => {
    expect(filledCount(empty.items.PASION)).toBe(2);
    expect(hypothesesReady(empty)).toBe(false);
    expect(hypothesesReady({ ...empty, noHypothesisYet: true })).toBe(true);
    expect(
      hypothesesReady({
        ...empty,
        hypotheses: [
          {
            id: 'h',
            text: 'Una dirección que quiero explorar ahora.',
            itemIds: ['1'],
            criteria: {},
            order: 0,
          },
        ],
      }),
    ).toBe(true);
  });

  it('only requires six criteria on the selected hypothesis', () => {
    const draft: IkigaiDraft = {
      ...empty,
      selectedHypothesisId: 'h',
      hypotheses: [
        {
          id: 'h',
          text: 'Una dirección que quiero explorar ahora.',
          itemIds: ['1'],
          criteria: {
            DISFRUTE_SOSTENIBLE: 4,
            CAPACIDAD_DEMOSTRABLE: 4,
            UTILIDAD_REAL: 4,
            VALOR_ECONOMICO: 4,
            COHERENCIA_MORAL: 4,
          },
          order: 0,
        },
        {
          id: 'h2',
          text: 'Otra dirección escrita con suficientes palabras.',
          itemIds: ['2'],
          criteria: {},
          order: 1,
        },
      ],
    };
    expect(contrastReady(draft)).toBe(false);
    draft.hypotheses[0].criteria.FACTIBILIDAD = null;
    expect(contrastReady(draft)).toBe(true);
  });
});

describe('public copy sources', () => {
  const definitionPath = resolve(process.cwd(), '../../packages/ikigai-engine/definitions/ikigai-v0.1.json');
  const definition = JSON.parse(readFileSync(definitionPath, 'utf8')) as {
    fields: Array<{ key: keyof typeof FIELD_UI; title: string; prompt: string; help: string; placeholder: string }>;
    criteria: Array<{ key: string; text: string; matrixId: string }>;
  };

  it('does not expose the legacy purpose formula', async () => {
    const format = await import('@/lib/ikigai-ui/format');
    expect(format).not.toHaveProperty('purposeFormula');
    expect(HYPOTHESIS_PLACEHOLDER).toBe('Una dirección que quiero explorar es…');
    expect(HYPOTHESIS_PLACEHOLDER).not.toMatch(/Mi propósito/);
    const scanned = [
      'lib/ikigai-ui/copy.ts',
      'lib/ikigai-ui/format.ts',
      'features/ikigai/relate-step.tsx',
      'features/ikigai/field-step.tsx',
      'features/ikigai/result-view.tsx',
      'features/marketing/pages/ikigai-content.tsx',
    ].map((file) => readFileSync(resolve(process.cwd(), file), 'utf8'));
    for (const source of scanned) {
      expect(source).not.toMatch(/Mi propósito es/);
      expect(source).not.toMatch(/purposeFormula/);
    }
  });

  it('keeps FIELD_UI as chrome and matches definition titles', () => {
    for (const field of definition.fields) {
      expect(Object.keys(FIELD_UI[field.key]).sort()).toEqual(['adoptQuestion', 'editorLabel', 'writeEmpty']);
      const chrome = Object.values(FIELD_UI[field.key]).join(' ');
      expect(chrome).not.toContain(field.prompt);
      expect(chrome).not.toContain(field.help);
      expect(COVERAGE_LABELS[field.key]).toBe(field.title);
      expect(LENS_ICONS[field.key]).toBeTruthy();
    }
  });

  it('keeps the six criteria without a global score', () => {
    expect(definition.criteria.map((row) => row.matrixId)).toEqual([
      'P-PRO-071',
      'P-PRO-072',
      'P-PRO-073',
      'P-PRO-074',
      'P-PRO-075',
      'P-PRO-076',
    ]);
    const draft: IkigaiDraft = {
      ...empty,
      selectedHypothesisId: 'h',
      hypotheses: [
        {
          id: 'h',
          text: 'Una dirección que quiero explorar ahora.',
          itemIds: ['1'],
          criteria: {
            DISFRUTE_SOSTENIBLE: 4,
            CAPACIDAD_DEMOSTRABLE: 4,
            UTILIDAD_REAL: 4,
            VALOR_ECONOMICO: 4,
            COHERENCIA_MORAL: 4,
            FACTIBILIDAD: 4,
          },
          order: 0,
        },
      ],
    };
    expect(contrastScreens(draft)).toHaveLength(6);
    expect(JSON.stringify(draft)).not.toMatch(/purpose_score/);
  });

  it('tracks player routes needed for staging', () => {
    expect(existsSync(resolve(process.cwd(), 'app/ikigai/empezar/page.tsx'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'app/ikigai/s/[sessionId]/page.tsx'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'app/ikigai/s/[sessionId]/resultado/page.tsx'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'app/ikigai/layout.tsx'))).toBe(true);
  });

  it('does not promise Perfil Maestro or a depth index on the IKIGAI landing', () => {
    const landing = readFileSync(resolve(process.cwd(), 'features/marketing/pages/ikigai-content.tsx'), 'utf8');
    const seo = readFileSync(resolve(process.cwd(), 'app/(public)/ikigai/page.tsx'), 'utf8');
    expect(landing).not.toMatch(/Perfil Maestro/);
    expect(landing).not.toMatch(/[Íí]ndice de profundidad/);
    expect(seo).not.toMatch(/Perfil Maestro/);
    expect(landing).toContain('Versión en revisión');
    expect(landing).toContain('Empezar mi mapa');
    expect(landing).not.toContain('Construir mi mapa');
    expect(landing).not.toMatch(/No calculamos tu propósito/);
    expect(REVIEW_LABEL).toBe('Versión en revisión');
    for (const field of definition.fields) {
      expect(landing).toContain(field.title);
      expect(landing).toContain(field.prompt);
    }
  });
});

describe('ikigai idea library', () => {
  it('recatalogs Excel ideas onto Matrix fields without old column names', () => {
    const labels = IDEA_BANK.map((row) => row.label).join(' ');
    expect(labels).not.toMatch(/Vocación|Misión|Profesión|Project Management|purpose_score/i);
    expect(ideasForField('PASION').some((row) => row.id === 'ensenar')).toBe(true);
    expect(ideasForField('CAPACIDAD').some((row) => row.id === 'ensenar')).toBe(true);
    expect(ideasForField('VALOR').some((row) => row.id === 'ensenar')).toBe(true);
    expect(ideasForField('CAPACIDAD').some((row) => row.id === 'crear-comunidad')).toBe(false);
    expect(ideasForField('NECESIDAD').some((row) => row.id === 'crear-comunidad')).toBe(true);
    expect(libraryForField('PASION').map((g) => g.label)).toContain('Conexión y servicio');
    expect(libraryForField('PASION', 'ensenar').some((g) => g.ideas.some((row) => row.id === 'ensenar'))).toBe(
      true,
    );
  });

  it('keeps every placement on a known category', () => {
    for (const row of IDEA_BANK) {
      expect(row.placements.length).toBeGreaterThan(0);
      for (const placement of row.placements) {
        expect(IDEA_CATEGORIES[placement.field].some((c) => c.id === placement.categoryId)).toBe(true);
      }
    }
  });
});
