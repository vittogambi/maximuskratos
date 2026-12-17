import type { Activity, PrototypeState, ReviewGroup } from '@/lib/life/model';
import { REVIEW_GROUPS } from '@/lib/life/catalog';
import { isPendingConfig, scheduleIsComplete } from '@/lib/life/copy';
import { analyzeWeek, positiveDuration, type TimeReport } from '@/lib/life/time';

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
      text: 'Indica cómo descansas habitualmente. Puedes elegir un horario, una duración aproximada o una rutina variable.',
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
            ? 'Configura una actividad habitual más, además del descanso. No necesitas asignarle horario ni duración.'
            : `Configura al menos ${missing} actividades habituales más, además del descanso. No necesitas asignarles horario ni duración.`,
        step: 2,
        action: pendingOthers[0] ? `Organizar ${pendingOthers[0].name}` : 'Organizar actividades',
        activityId: pendingOthers[0]?.id,
      });
    } else {
      blockers.push({
        code: 'others',
        text:
          missing === 1
            ? 'Añade una actividad que ya forme parte de tu rutina, además del descanso. Los deseos se guardan por separado.'
            : `Añade al menos ${missing} actividades que ya formen parte de tu rutina, además del descanso. Los deseos se guardan por separado.`,
        step: 1,
        action: 'Añadir actividades',
      });
    }
  } else if (pendingOthers.length > 0) {
    blockers.push({
      code: 'incomplete',
      text:
        pendingOthers.length === 1
          ? 'Te falta configurar una actividad. Elige su horario, deja la duración sin definir o guárdala como deseo.'
          : `Te falta configurar ${pendingOthers.length} actividades. Elige sus horarios, deja sus duraciones sin definir o guárdalas como deseos.`,
      step: 2,
      action: pendingOthers[0] ? `Configurar ${pendingOthers[0].name}` : 'Configurar pendientes',
      activityId: pendingOthers[0]?.id,
    });
  }
  if (report.conflictMinutes > 0) {
    const first = report.conflicts[0];
    const byId = new Map(activities.map((row) => [row.id, row]));
    const nameA = first ? byId.get(first.a)?.name ?? 'Una actividad' : null;
    const nameB = first ? byId.get(first.b)?.name ?? 'otra actividad' : null;
    const mins = first?.minutes ?? report.conflictMinutes;
    const dur = mins % 60 === 0 ? `${Math.round(mins / 60)} h` : `${Math.floor(mins / 60)} h ${mins % 60} min`;
    blockers.push({
      code: 'conflict',
      text: first && nameA && nameB
        ? `${nameA} y ${nameB} coinciden durante ${dur} a la semana. Cambia un horario o indica si pueden ocurrir al mismo tiempo.`
        : 'Algunos horarios coinciden. Revísalos o indica qué actividades pueden ocurrir al mismo tiempo.',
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
