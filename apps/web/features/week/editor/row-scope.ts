export type WeekMode = 'ABSENT' | 'REALIZED' | 'VIRTUAL' | 'FORECAST';

export type RowScope =
  | { kind: 'session' }
  | { kind: 'apply' }
  | { kind: 'past-date' }
  | { kind: 'past-week' }
  | { kind: 'future-week' }
  | { kind: 'no-session'; allowRoutine: boolean };

export function rowEditScope(input: {
  mode: WeekMode | null;
  viewingCurrent: boolean;
  dayIso: string | null;
  today: string;
  hasSession: boolean;
  planAssignment: boolean;
}): RowScope {
  const { mode, viewingCurrent, dayIso, today, hasSession, planAssignment } = input;
  if (viewingCurrent && dayIso && dayIso < today) return { kind: 'past-date' };
  if (hasSession && mode === 'REALIZED' && viewingCurrent) return { kind: 'session' };
  if (mode === 'ABSENT' && viewingCurrent) return { kind: 'apply' };
  if (!viewingCurrent && (mode === 'FORECAST' || (dayIso != null && dayIso > today))) return { kind: 'future-week' };
  if (!viewingCurrent) return { kind: 'past-week' };
  return { kind: 'no-session', allowRoutine: !planAssignment };
}
