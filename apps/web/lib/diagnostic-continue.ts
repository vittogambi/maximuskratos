import { apiDiagnosticOutroSeen, apiDiagnosticState, type DiagnosticState } from '@/lib/api';

export function ambitoPathForTerritory(
  territory: string,
  hint?: 'territory_complete' | 'territory_pause',
): string {
  const base = `/ambito/${encodeURIComponent(territory)}`;
  if (hint === 'territory_complete') return `${base}?cuestionario=completo`;
  if (hint === 'territory_pause') return `${base}?cuestionario=pausa`;
  return base;
}

/** Where to return after leaving or finishing the current questionnaire, not the 31-module catalog. */
export function questionnaireHomeHref(session: {
  focusTerritory?: string | null;
  personalDepth?: boolean;
  currentModuleSlug?: string | null;
}): string {
  if (session.focusTerritory) return `/ambito/${encodeURIComponent(session.focusTerritory)}`;
  if (session.personalDepth || session.currentModuleSlug?.startsWith('e-per-')) {
    return '/explorar/profundizar';
  }
  return '/explorar';
}

/** Marks the finished module seen and returns the next real step. */
export async function continuePastModule(token: string, moduleSlug: string): Promise<DiagnosticState> {
  await apiDiagnosticOutroSeen(token, moduleSlug);
  return apiDiagnosticState(token);
}

type SettleModuleOutroOptions = {
  /** When true, only closes outros of personal depth modules (e-per-*). */
  personalDepthOnly?: boolean;
};

/** Closes every finished module that is already answered, until a question, pause or completion. */
export async function settleModuleOutro(
  token: string,
  state: DiagnosticState,
  options?: SettleModuleOutroOptions,
): Promise<DiagnosticState> {
  const seen = new Set<string>();
  let current = state;
  while (current.nextStep.type === 'module_outro' && current.nextStep.data.moduleSlug !== 'e-aud-s6') {
    const slug = current.nextStep.data.moduleSlug;
    if (options?.personalDepthOnly && !slug.startsWith('e-per-')) break;
    if (seen.has(slug)) {
      throw new Error('No pudimos cerrar la sección.');
    }
    seen.add(slug);
    current = await continuePastModule(token, slug);
  }
  return current;
}

type DiagnosticRouter = { replace: (path: string) => void; push?: (path: string) => void };

export function routeDiagnosticFromState(
  state: DiagnosticState,
  router: DiagnosticRouter,
  mode: 'replace' | 'push' = 'replace',
) {
  const go = mode === 'push' && router.push ? router.push.bind(router) : router.replace.bind(router);

  if (state.sessionState.showWelcomeScreen) {
    go('/diagnostico/bienvenida');
    return;
  }

  const { nextStep, sessionState } = state;

  if (nextStep.type === 'territory_complete' || nextStep.type === 'territory_pause') {
    go(ambitoPathForTerritory(nextStep.data.territory, nextStep.type));
    return;
  }
  if (nextStep.type === 'phase_end') {
    go(sessionState.personalDepth ? '/explorar/profundizar' : '/diagnostico/resultado');
    return;
  }
  if (nextStep.type === 'question' && sessionState.currentModuleSlug) {
    go(`/diagnostico/modulo/${sessionState.currentModuleSlug}/pregunta`);
    return;
  }
  if (nextStep.type === 'module_outro') {
    go(`/diagnostico/outro/${nextStep.data.moduleSlug}`);
    return;
  }
  if (nextStep.type === 'diagnostic_complete') {
    go('/diagnostico/resultado');
    return;
  }
  go('/diagnostico/bienvenida');
}
