import type { Activity, PrototypeState, ReviewGroup } from './model';
import { REVIEW_GROUPS } from './catalog';
import { analyzeWeek, positiveDuration, type TimeReport } from './time';

export type GroupStatus = 'represented' | 'skipped' | 'pending';

export type Blocker = {
  code: 'rest' | 'others' | 'conflict';
  text: string;
  step: number;
};

export function groupStatuses(state: PrototypeState): { id: ReviewGroup; label: string; status: GroupStatus }[] {
  return REVIEW_GROUPS.map((group) => {
    const represented = state.activities.some(
      (activity) => activity.incorporation === 'INCORPORATED' && activity.reviewGroup === group.id && activity.role !== 'metric',
    );
    if (represented) return { ...group, status: 'represented' as const };
    if (state.skippedGroups.includes(group.id)) return { ...group, status: 'skipped' as const };
    return { ...group, status: 'pending' as const };
  });
}

export function confirmationBlockers(activities: Activity[], report: TimeReport): Blocker[] {
  const incorporated = activities.filter((activity) => activity.incorporation === 'INCORPORATED');
  const restOk = incorporated.some((activity) => activity.role === 'rest' && positiveDuration(activity));
  const others = incorporated.filter(
    (activity) =>
      activity.role !== 'rest' &&
      activity.role !== 'metric' &&
      activity.schedule.kind !== 'metric' &&
      activity.configured &&
      positiveDuration(activity),
  );
  const blockers: Blocker[] = [];
  if (!restOk) {
    blockers.push({
      code: 'rest',
      text: 'Falta el descanso con una duración. Puede ser un horario habitual o una cantidad de horas, sin una hora fija.',
      step: 2,
    });
  }
  if (others.length < 2) {
    blockers.push({
      code: 'others',
      text: 'Hacen falta al menos dos actividades más, ya configuradas. Un deseo todavía no cuenta.',
      step: 1,
    });
  }
  if (report.conflictMinutes > 0) {
    blockers.push({
      code: 'conflict',
      text: 'Hay horarios que coinciden y no pueden ocurrir a la vez. Cámbialos o, si realmente ocurren juntos, indícalo.',
      step: 3,
    });
  }
  return blockers;
}

export function canConfirm(state: PrototypeState): boolean {
  const report = analyzeWeek(state.activities);
  return confirmationBlockers(state.activities, report).length === 0;
}
