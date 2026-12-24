import type { IkigaiMemberSessionSummary } from '@/lib/ikigai-api';

export type IkigaiProfileStatus = 'loading' | 'error' | 'none' | 'in_progress' | 'completed' | 'completed_and_in_progress';

export type IkigaiProfileState = {
  status: IkigaiProfileStatus;
  inProgressId: string | null;
  completedId: string | null;
};

function isCompletedStatus(status: string): boolean {
  return status === 'COMPLETED' || status === 'FOLLOW_UP';
}

function isOpenStatus(status: string): boolean {
  return status === 'NEW' || status === 'IN_PROGRESS';
}

function activityStamp(session: IkigaiMemberSessionSummary): string {
  return session.lastActivityAt || session.completedAt || session.startedAt || '';
}

/** Sessions from `listMine` arrive newest-first; re-sort locally so presentation never depends on array position alone. */
export function resolveIkigaiProfileState(sessions: IkigaiMemberSessionSummary[]): IkigaiProfileState {
  const ordered = [...sessions].sort((a, b) => activityStamp(b).localeCompare(activityStamp(a)));
  const inProgress = ordered.find((row) => isOpenStatus(row.status)) ?? null;
  const completed = ordered.find((row) => isCompletedStatus(row.status)) ?? null;

  if (inProgress && completed && inProgress.id !== completed.id) {
    return { status: 'completed_and_in_progress', inProgressId: inProgress.id, completedId: completed.id };
  }
  if (inProgress) {
    return { status: 'in_progress', inProgressId: inProgress.id, completedId: null };
  }
  if (completed) {
    return { status: 'completed', inProgressId: null, completedId: completed.id };
  }
  return { status: 'none', inProgressId: null, completedId: null };
}
