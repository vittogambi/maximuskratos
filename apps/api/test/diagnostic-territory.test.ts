import { describe, expect, it } from 'vitest';
import {
  moduleFullySettled,
  moduleMatchesTerritory,
  modulePositionInScope,
  parseTerritoryParam,
  questionMatchesTerritory,
  readFocusTerritory,
  selectPlayable,
  territoryQuestionsSettled,
  uniqueTerritoryForQuestions,
  withFocusTerritory,
  withoutFocusTerritory,
  withPersonalDepthScope,
  readPersonalDepthScope,
  progressForPersonalDepth,
  isPersonalDepthModuleSlug,
} from '../src/diagnostic/diagnostic-territory';
import { questionNavMeta } from '../src/diagnostic/player-navigation';

describe('diagnostic-territory', () => {
  it('parses known territories', () => {
    expect(parseTerritoryParam('finanzas')).toBe('FINANZAS');
  });

  it('exposes a unique presentation territory only when every catalogued question agrees', () => {
    expect(uniqueTerritoryForQuestions([
      { sourceRef: 'formulario-v1:E-AUD-001!R6' },
      { sourceRef: 'formulario-v1:E-AUD-001!R7' },
    ])).toBe('MENTALIDAD');
    expect(uniqueTerritoryForQuestions([
      { sourceRef: 'formulario-v1:E-AUD-001!R16' },
      { sourceRef: 'formulario-v1:E-AUD-001!R19' },
    ])).toBeNull();
    expect(uniqueTerritoryForQuestions([
      { sourceRef: 'formulario-v1:E-PER-000!R7' },
    ])).toBeNull();
  });

  it('matches audit rows to salud', () => {
    expect(
      moduleMatchesTerritory(
        [{ sourceRef: 'formulario-v1:E-AUD-001!R16' }],
        'SALUD_FISICA',
      ),
    ).toBe(true);
    expect(questionMatchesTerritory('formulario-v1:E-AUD-001!R6', 'FINANZAS')).toBe(false);
  });

  it('does not finish a shared module when only one territory is settled', () => {
    const shared = {
      status: 'IN_PROGRESS',
      outroSeen: false,
      module: {
        questions: [
          { id: 's16', sourceRef: 'formulario-v1:E-AUD-001!R16' },
          { id: 's17', sourceRef: 'formulario-v1:E-AUD-001!R17' },
          { id: 's18', sourceRef: 'formulario-v1:E-AUD-001!R18' },
          { id: 'm19', sourceRef: 'formulario-v1:E-AUD-001!R19' },
          { id: 'm20', sourceRef: 'formulario-v1:E-AUD-001!R20' },
        ],
      },
    };
    const saludSettled = new Set(['s16', 's17', 's18']);
    expect(moduleFullySettled(shared.module.questions, saludSettled)).toBe(false);
    expect(territoryQuestionsSettled([shared], saludSettled, 'SALUD_FISICA')).toBe(true);
    expect(selectPlayable([shared], saludSettled, 'SALUD_FISICA')).toBeNull();
    expect(selectPlayable([shared], saludSettled, 'MENTALIDAD')?.module.questions.map((q) => q.id)).toEqual([
      's16', 's17', 's18', 'm19', 'm20',
    ]);
    const both = new Set(['s16', 's17', 's18', 'm19', 'm20']);
    expect(moduleFullySettled(shared.module.questions, both)).toBe(true);
    expect(selectPlayable([shared], both, 'MENTALIDAD')).toBe(shared);
  });

  it('keeps an exception settled and a pending answer open', () => {
    const shared = {
      status: 'COMPLETE',
      outroSeen: true,
      module: {
        questions: [
          { id: 'rel', sourceRef: 'formulario-v1:E-AUD-001!R28' },
          { id: 'men', sourceRef: 'formulario-v1:E-AUD-001!R26' },
        ],
      },
    };
    const settled = new Set(['rel']);
    expect(territoryQuestionsSettled([shared], settled, 'RELACIONES')).toBe(true);
    expect(selectPlayable([shared], settled, 'MENTALIDAD')).toBe(shared);
    expect(selectPlayable([shared], settled, 'RELACIONES')).toBeNull();
    expect(moduleFullySettled(shared.module.questions, settled)).toBe(false);
  });

  it('resumes the module that still has an open question after leaving', () => {
    const first = {
      status: 'IN_PROGRESS',
      outroSeen: false,
      module: { questions: [{ id: 'done', sourceRef: 'formulario-v1:E-AUD-001!R6' }] },
    };
    const second = {
      status: 'AVAILABLE',
      outroSeen: false,
      module: { questions: [{ id: 'open', sourceRef: 'formulario-v1:E-AUD-001!R7' }] },
    };
    expect(selectPlayable([first, second], new Set(['done']), 'MENTALIDAD')).toBe(first);
  });

  it('numbers personal depth against that pass, not the 31-module catalog', () => {
    const catalog = [
      { slug: 'e-aud-s1', questions: [{ sourceRef: 'formulario-v1:E-AUD-001!R6' }] },
      { slug: 'e-per-origen', questions: [{ sourceRef: 'formulario-v1:E-PER-000!R7' }] },
      { slug: 'e-per-valores', questions: [{ sourceRef: 'formulario-v1:E-PER-001!R1' }] },
      { slug: 'e-per-vision', questions: [{ sourceRef: 'formulario-v1:E-PER-002!R1' }] },
    ];
    expect(modulePositionInScope(catalog, 'e-per-valores', null)).toEqual({ order: 3, total: 4 });
    expect(modulePositionInScope(catalog, 'e-per-valores', null, true)).toEqual({ order: 2, total: 3 });
  });

  it('flags personal depth scope on session metadata', () => {
    expect(isPersonalDepthModuleSlug('e-per-origen')).toBe(true);
    expect(isPersonalDepthModuleSlug('e-aud-s4')).toBe(false);
    const scoped = withPersonalDepthScope({ source: 'panel' });
    expect(readPersonalDepthScope(scoped)).toBe(true);
    const rows = progressForPersonalDepth([
      { module: { slug: 'e-aud-s1' } },
      { module: { slug: 'e-per-vision' } },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.module.slug).toBe('e-per-vision');
  });

  it('drops the territory focus without touching other metadata', () => {
    const focused = withFocusTerritory({ source: 'panel' }, 'MENTALIDAD');
    expect(readFocusTerritory(focused)).toBe('MENTALIDAD');
    const general = withoutFocusTerritory(focused);
    expect(readFocusTerritory(general)).toBeNull();
    expect(general.source).toBe('panel');
  });

  it('only points previousQuestionId to settled navigable questions (direct e-aud-s3 access and exceptions)', () => {
    const trail = [
      { id: 's1-q1', moduleSlug: 'e-aud-s1' },
      { id: 's2-q1', moduleSlug: 'e-aud-s2' },
      { id: 's3-q1', moduleSlug: 'e-aud-s3' },
      { id: 's3-q2', moduleSlug: 'e-aud-s3' },
    ];
    // Entering e-aud-s3 directly with s1/s2 unanswered: previousQuestionId must be null (no 400 on Back)
    expect(questionNavMeta(trail, 's3-q1', new Set())).toEqual({
      previousQuestionId: null,
      isFirstInModule: true,
    });
    // After answering or settling an exception on s3-q1, Back from s3-q2 returns s3-q1
    expect(questionNavMeta(trail, 's3-q2', new Set(['s3-q1']))).toEqual({
      previousQuestionId: 's3-q1',
      isFirstInModule: false,
    });
    // When s1-q1 was settled (e.g. exception) but s2-q1 was not, Back from s3-q1 skips unsettled s2-q1
    expect(questionNavMeta(trail, 's3-q1', new Set(['s1-q1']))).toEqual({
      previousQuestionId: 's1-q1',
      isFirstInModule: true,
    });
  });
});
