import type { Activity, PrototypeState, ReviewGroup } from './model';
import { REVIEW_GROUPS } from './catalog';
import { isPendingConfig, scheduleIsComplete } from './copy';
import { analyzeWeek, positiveDuration, type TimeReport } from './time';

export type GroupStatus = 'represented' | 'skipped' | 'pending';

export type Blocker = {
  code: 'rest' | 'others' | 'conflict' | 'incomplete';
  text: string;
  step: number;
  action?: string;
  activityId?: string;
};

export function groupStatuses(state: PrototypeState): { id: ReviewGroup; label: string; status: GroupStatus }[] {
  return REVIEW_GROUPS.map((group) => {
    const represented = state.activities.some(
      (activity) =>
        activity.incorporation === 'INCORPORATED' &&
        activity.reviewGroup === group.id &&
        activity.role !== 'metric' &&
        activity.configured &&
        scheduleIsComplete(activity),
    );
    if (represented) return { ...group, status: 'represented' as const };
    if (state.skippedGroups.includes(group.id)) return { ...group, status: 'skipped' as const };
    return { ...group, status: 'pending' as const };
  });
}

export function confirmationBlockers(activities: Activity[], report: TimeReport): Blocker[] {
  const incorporated = activities.filter((activity) => activity.incorporation === 'INCORPORATED');
  const rest = incorporated.find((activity) => activity.role === 'rest');
  const restOk = Boolean(rest && rest.configured && scheduleIsComplete(rest));
  const others = incorporated.filter(
    (activity) =>
      activity.role !== 'rest' &&
      activity.role !== 'metric' &&
      activity.schedule.kind !== 'metric' &&
      activity.configured &&
      scheduleIsComplete(activity),
  );
  const selectedOthers = incorporated.filter(
    (activity) => activity.role !== 'rest' && activity.role !== 'metric' && activity.schedule.kind !== 'metric',
  );
  const pendingOthers = selectedOthers.filter(isPendingConfig);
  const blockers: Blocker[] = [];
  if (!restOk) {
    blockers.push({
      code: 'rest',
      text: rest
        ? 'Reconoce tu descanso para continuar. Puede ser un horario habitual, unas horas aproximadas o indicar que varía.'
        : 'Falta incorporar tu descanso. Es necesario para confirmar, aunque todavía no tengas un horario fijo.',
      step: rest ? 2 : 1,
      action: rest ? 'Configurar descanso' : 'Añadir descanso',
      activityId: rest?.id,
    });
  }
  if (others.length < 2) {
    const missing = 2 - others.length;
    if (pendingOthers.length > 0) {
      blockers.push({
        code: 'others',
        text:
          missing === 1
            ? `Reconoce una actividad habitual más, además del descanso. Tienes ${pendingOthers.length === 1 ? '1 pendiente' : `${pendingOthers.length} pendientes`}.`
            : `Reconoce al menos ${missing} actividades habituales más, además del descanso. Tienes ${pendingOthers.length === 1 ? '1 pendiente' : `${pendingOthers.length} pendientes`}.`,
        step: 2,
        action: pendingOthers[0] ? `Organizar ${pendingOthers[0].name}` : 'Organizar actividades',
        activityId: pendingOthers[0]?.id,
      });
    } else {
      blockers.push({
        code: 'others',
        text:
          missing === 1
            ? 'Añade y reconoce al menos una actividad habitual más, además del descanso. Un deseo todavía no cuenta.'
            : `Añade y reconoce al menos ${missing} actividades habituales más, además del descanso. Un deseo todavía no cuenta.`,
        step: 1,
        action: 'Añadir actividades',
      });
    }
  } else if (pendingOthers.length > 0) {
    blockers.push({
      code: 'incomplete',
      text:
        pendingOthers.length === 1
          ? `${pendingOthers[0].name} está seleccionada. Indícale un horario o márcala sin duración por ahora.`
          : `${pendingOthers.length} actividades están seleccionadas. Indícales un horario o márcalas sin duración por ahora.`,
      step: 2,
      action: pendingOthers[0] ? `Configurar ${pendingOthers[0].name}` : 'Configurar pendientes',
      activityId: pendingOthers[0]?.id,
    });
  }
  if (report.conflictMinutes > 0) {
    blockers.push({
      code: 'conflict',
      text: 'Hay horarios que coinciden y no pueden ocurrir a la vez. Cámbialos o, si realmente ocurren juntos, indícalo.',
      step: 3,
      action: 'Resolver conflicto',
    });
  }
  return blockers;
}

export function canConfirm(state: PrototypeState): boolean {
  const report = analyzeWeek(state.activities);
  return confirmationBlockers(state.activities, report).length === 0;
}
