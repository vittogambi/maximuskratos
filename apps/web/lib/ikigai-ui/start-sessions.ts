import type { IkigaiDraft, IkigaiMemberSessionSummary } from '@/lib/ikigai-api';

export function countExploredCircles(draft: IkigaiDraft): number {
  const keys = ['PASION', 'CAPACIDAD', 'NECESIDAD', 'VALOR'] as const;
  return keys.filter((k) => (draft.items[k]?.length ?? 0) > 0 || draft.fieldClarity?.[k] === 'UNCLEAR').length;
}

export function synthesisFromDraft(draft: IkigaiDraft): string | null {
  const chosen = draft.selectedHypothesisId
    ? draft.hypotheses.find((h) => h.id === draft.selectedHypothesisId)
    : draft.hypotheses[0];
  const text = chosen?.text?.trim();
  return text || null;
}

export const IKIGAI_LIST_LIMIT = 20;

export const IKIGAI_FIELD_LABELS: Record<string, string> = {
  PASION: 'Lo que amas',
  CAPACIDAD: 'En lo que eres bueno',
  NECESIDAD: 'Lo que el mundo necesita',
  VALOR: 'Por lo que te pueden pagar',
};

export function activityStamp(session: IkigaiMemberSessionSummary): string {
  return session.lastActivityAt || session.completedAt || session.startedAt || '';
}

export function sortSessionsByActivity(sessions: IkigaiMemberSessionSummary[]): IkigaiMemberSessionSummary[] {
  return [...sessions].sort((a, b) => activityStamp(b).localeCompare(activityStamp(a)));
}

export function isOpenIkigaiStatus(status: string): boolean {
  return status === 'NEW' || status === 'IN_PROGRESS';
}

export function isCompletedIkigaiStatus(status: string): boolean {
  return status === 'COMPLETED' || status === 'FOLLOW_UP';
}

export function pickPrimarySession(sessions: IkigaiMemberSessionSummary[]): {
  primary: IkigaiMemberSessionSummary | null;
  rest: IkigaiMemberSessionSummary[];
} {
  const ordered = sortSessionsByActivity(sessions);
  const inProgress = ordered.find((row) => isOpenIkigaiStatus(row.status)) ?? null;
  if (inProgress) {
    return { primary: inProgress, rest: ordered.filter((row) => row.id !== inProgress.id) };
  }
  const completed = ordered.find((row) => isCompletedIkigaiStatus(row.status)) ?? null;
  if (completed) {
    return { primary: completed, rest: ordered.filter((row) => row.id !== completed.id) };
  }
  return { primary: null, rest: ordered };
}