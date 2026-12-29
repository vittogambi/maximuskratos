import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DiagnosticState } from '@/lib/api';

const outroSeen = vi.fn();
const state = vi.fn();

vi.mock('@/lib/api', () => ({
  apiDiagnosticOutroSeen: (...args: unknown[]) => outroSeen(...args),
  apiDiagnosticState: (...args: unknown[]) => state(...args),
}));

import { ambitoPathForTerritory, questionnaireHomeHref, routeDiagnosticFromState, settleModuleOutro } from '@/lib/diagnostic-continue';

describe('routeDiagnosticFromState', () => {
  it('sends territory_complete to the ámbito screen', () => {
    const paths: string[] = [];
    const state = {
      sessionState: { showWelcomeScreen: false, currentModuleSlug: null },
      nextStep: { type: 'territory_complete' as const, data: { territory: 'FINANZAS' } },
    } as DiagnosticState;
    routeDiagnosticFromState(state, { replace: (path) => paths.push(path) });
    expect(paths).toEqual([ambitoPathForTerritory('FINANZAS', 'territory_complete')]);
  });

  it('returns a finished personal-depth pass to Exploración personal', () => {
    const paths: string[] = [];
    const state = {
      sessionState: { showWelcomeScreen: false, currentModuleSlug: null, personalDepth: true },
      nextStep: { type: 'phase_end' as const, data: { phase: 'EXPLORACION', completionPct: 12, selfKnowledgePct: 12 } },
    } as DiagnosticState;
    routeDiagnosticFromState(state, { replace: (path) => paths.push(path) });
    expect(paths).toEqual(['/explorar/profundizar']);
  });

  it('sends a finished questionnaire to the stored-answers screen, not a profile', () => {
    const paths: string[] = [];
    const state = {
      sessionState: { showWelcomeScreen: false, currentModuleSlug: null },
      nextStep: { type: 'diagnostic_complete' as const, data: { archetypePrimary: 'sin-clasificar', selfKnowledgePct: 100 } },
    } as DiagnosticState;
    routeDiagnosticFromState(state, { replace: (path) => paths.push(path) });
    expect(paths).toEqual(['/diagnostico/resultado']);
  });

  it('exits each questionnaire to its origin', () => {
    expect(questionnaireHomeHref({ focusTerritory: 'SALUD_FISICA' })).toBe('/ambito/SALUD_FISICA');
    expect(questionnaireHomeHref({ personalDepth: true })).toBe('/explorar/profundizar');
    expect(questionnaireHomeHref({ currentModuleSlug: 'e-per-origen' })).toBe('/explorar/profundizar');
    expect(questionnaireHomeHref({})).toBe('/explorar');
  });
});

describe('settleModuleOutro', () => {
  beforeEach(() => {
    outroSeen.mockReset().mockResolvedValue({ success: true });
    state.mockReset();
  });

  it('closes consecutive finished modules and stops at territory completion', async () => {
    const outro = (slug: string) => ({
      sessionState: { showWelcomeScreen: false, currentModuleSlug: slug },
      nextStep: { type: 'module_outro', data: { moduleSlug: slug } },
    }) as DiagnosticState;
    const done = {
      sessionState: { showWelcomeScreen: false, currentModuleSlug: null },
      nextStep: { type: 'territory_complete', data: { territory: 'RELACIONES' } },
    } as DiagnosticState;
    state
      .mockResolvedValueOnce(outro('f-rad-002-s4'))
      .mockResolvedValueOnce(done);

    const next = await settleModuleOutro('token', outro('f-rad-002-s3'));
    expect(outroSeen.mock.calls.map((call) => call[1])).toEqual(['f-rad-002-s3', 'f-rad-002-s4']);
    expect(next.nextStep.type).toBe('territory_complete');
  });
});
