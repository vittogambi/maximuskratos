import {
  activityConfigured,
  overloadWarning,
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
  const restOk = incorporated.some((row) => row.role === 'rest' && activityConfigured(row));
  const others = incorporated.filter(
    (row) => row.role !== 'rest' && activityConfigured(row),
  );
  const selectedOthers = incorporated.filter((row) => row.role !== 'rest');
  const pendingOthers = selectedOthers.filter((row) => !activityConfigured(row));
  const blockers: FoundationBlocker[] = [];
  if (!restOk) {
    blockers.push({
      code: 'rest',
      text: 'Reconoce tu descanso para continuar. Puede ser un horario habitual, unas horas aproximadas o indicar que varía.',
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
            ? 'Reconoce una actividad habitual más, además del descanso. Puedes dejarla sin horario ni duración.'
            : `Reconoce al menos ${missing} actividades habituales más, además del descanso. Puedes dejarlas sin horario ni duración.`
          : missing === 1
            ? 'Añade y reconoce al menos una actividad habitual más, además del descanso. Un deseo todavía no cuenta.'
            : `Añade y reconoce al menos ${missing} actividades habituales más, además del descanso. Un deseo todavía no cuenta.`,
      step: pendingOthers.length > 0 ? 2 : 1,
    });
  } else if (pendingOthers.length > 0) {
    blockers.push({
      code: 'incomplete',
      text:
        pendingOthers.length === 1
          ? 'Hay una actividad habitual seleccionada pendiente de reconocer. Indícale un horario, márcala sin duración o déjala como deseo.'
          : `Hay ${pendingOthers.length} actividades habituales pendientes de reconocer. Indícales un horario, márcalas sin duración o déjalas como deseo.`,
      step: 2,
    });
  }
  if (report.conflictMinutes > 0) {
    const byId = new Map(incorporated.map((row) => [row.id, row]));
    const first = report.conflicts[0];
    const nameA = first ? ((byId.get(first.a) as { title?: string } | undefined)?.title ?? 'Una actividad') : null;
    const nameB = first ? ((byId.get(first.b) as { title?: string } | undefined)?.title ?? 'otra actividad') : null;
    const mins = first?.minutes ?? report.conflictMinutes;
    const dur = mins % 60 === 0 ? `${Math.round(mins / 60)} h` : `${Math.floor(mins / 60)} h ${mins % 60} min`;
    blockers.push({
      code: 'conflict',
      text:
        first && nameA && nameB
          ? `${nameA} y ${nameB} coinciden ${dur} en tu semana y no pueden ocurrir a la vez. Edita uno de los dos o indica que pueden ocurrir juntos.`
          : 'Hay horarios que coinciden y no pueden ocurrir a la vez. Cámbialos o, si realmente ocurren juntos, indícalo.',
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
