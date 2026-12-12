import {
  activityConfigured,
  overloadWarning,
  positiveDuration,
  type FoundationTimeReport,
  type TemporalActivity,
} from './foundation-time';

export type FoundationBlocker = {
  code: 'rest' | 'others' | 'conflict' | 'overload' | 'incomplete';
  text: string;
  step: number;
};

export function confirmationBlockers(
  activities: TemporalActivity[],
  report: FoundationTimeReport,
  overloadAccepted: boolean,
): FoundationBlocker[] {
  const incorporated = activities.filter((row) => row.incorporation === 'INCORPORATED' && row.role !== 'metric');
  const restOk = incorporated.some((row) => row.role === 'rest' && activityConfigured(row) && positiveDuration(row));
  const others = incorporated.filter(
    (row) => row.role !== 'rest' && activityConfigured(row) && positiveDuration(row),
  );
  const selectedOthers = incorporated.filter((row) => row.role !== 'rest');
  const pendingOthers = selectedOthers.filter((row) => !activityConfigured(row) || !positiveDuration(row));
  const blockers: FoundationBlocker[] = [];
  if (!restOk) {
    blockers.push({
      code: 'rest',
      text: 'Falta configurar tu descanso con una duración. Puede ser un horario habitual o una cantidad de horas, sin una hora fija.',
      step: 2,
    });
  }
  if (others.length < 2) {
    const missing = 2 - others.length;
    blockers.push({
      code: 'others',
      text:
        pendingOthers.length > 0
          ? missing === 1
            ? 'Configura una actividad más, además del descanso. Tienes actividades seleccionadas sin tiempo.'
            : `Configura al menos ${missing} actividades más, además del descanso. Tienes actividades seleccionadas sin tiempo.`
          : missing === 1
            ? 'Añade y configura al menos una actividad habitual más, además del descanso. Un deseo todavía no cuenta.'
            : `Añade y configura al menos ${missing} actividades habituales más, además del descanso. Un deseo todavía no cuenta.`,
      step: pendingOthers.length > 0 ? 2 : 1,
    });
  } else if (pendingOthers.length > 0) {
    blockers.push({
      code: 'incomplete',
      text:
        pendingOthers.length === 1
          ? 'Hay una actividad habitual seleccionada sin tiempo. Configúrala, retírala o déjala como deseo.'
          : `Hay ${pendingOthers.length} actividades habituales seleccionadas sin tiempo. Configúralas, retíralas o déjalas como deseo.`,
      step: 2,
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
