import {
  activityConfigured,
  overloadWarning,
  positiveDuration,
  type FoundationTimeReport,
  type TemporalActivity,
} from './foundation-time';

export type FoundationBlocker = {
  code: 'rest' | 'others' | 'conflict' | 'overload';
  text: string;
  step: number;
};

export function confirmationBlockers(
  activities: TemporalActivity[],
  report: FoundationTimeReport,
  overloadAccepted: boolean,
): FoundationBlocker[] {
  const incorporated = activities.filter((row) => row.incorporation === 'INCORPORATED' && row.role !== 'metric');
  const restOk = incorporated.some((row) => row.role === 'rest' && positiveDuration(row));
  const others = incorporated.filter(
    (row) => row.role !== 'rest' && activityConfigured(row) && positiveDuration(row),
  );
  const blockers: FoundationBlocker[] = [];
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
  if (overloadWarning(report) && !overloadAccepted) {
    blockers.push({
      code: 'overload',
      text: 'La estimación supera las 168 h. Confirma solo si esa es tu semana.',
      step: 5,
    });
  }
  return blockers;
}
