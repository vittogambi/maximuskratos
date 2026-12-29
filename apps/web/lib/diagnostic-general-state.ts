import { apiDiagnosticDeclaredResponses, fetchAuthed, type DiagnosticState } from '@/lib/api';

export type GeneralQuestionnaireStatus = 'none' | 'continue' | 'complete';

export class DiagnosticReadError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'DiagnosticReadError';
    this.status = status;
  }
}

async function readActiveState(token: string): Promise<DiagnosticState | 'missing'> {
  const res = await fetchAuthed(token, '/api/v1/diagnostic/state');
  if (res.status === 404) return 'missing';
  if (res.status === 401) throw new DiagnosticReadError('Tu sesión expiró. Vuelve a iniciar sesión.', 401);
  if (!res.ok) throw new DiagnosticReadError('No pudimos consultar el cuestionario.', res.status);
  return res.json() as Promise<DiagnosticState>;
}

/** Reads the general questionnaire without starting or creating a session. */
export async function readGeneralQuestionnaireStatus(token: string): Promise<GeneralQuestionnaireStatus> {
  const state = await readActiveState(token);
  if (state !== 'missing') {
    if (state.nextStep.type === 'diagnostic_complete' || state.nextStep.type === 'phase_end') {
      return 'complete';
    }
    return 'continue';
  }

  const declared = await apiDiagnosticDeclaredResponses(token);
  if (declared.sessionId) return 'continue';
  return 'none';
}

export function questionnaireCtaLabel(status: GeneralQuestionnaireStatus): string {
  if (status === 'complete') return 'Revisar cuestionario';
  if (status === 'continue') return 'Continuar cuestionario';
  return 'Comenzar cuestionario';
}
