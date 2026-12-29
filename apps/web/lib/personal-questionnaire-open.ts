import {
  apiDiagnosticStart,
  apiDiagnosticState,
} from '@/lib/api';
import { settleModuleOutro, routeDiagnosticFromState } from '@/lib/diagnostic-continue';

type Router = { replace: (path: string) => void; push?: (path: string) => void };

/** Opens the general diagnostic and navigates to the first playable question in a module. */
export async function openPersonalQuestionnaireModule(
  token: string,
  moduleSlug: string,
  router: Router,
): Promise<void> {
  let state = await apiDiagnosticStart(token, { general: true });
  state = await settleModuleOutro(token, state, { personalDepthOnly: true });
  state = await apiDiagnosticState(token, { module: moduleSlug });
  routeDiagnosticFromState(state, router, 'push');
}