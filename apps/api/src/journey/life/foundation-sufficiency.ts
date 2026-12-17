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
      text: 'Indica cómo descansas habitualmente. Puedes elegir un horario, una duración aproximada o una rutina variable.',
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
            ? 'Configura una actividad habitual más, además del descanso. No necesitas asignarle horario ni duración.'
            : `Configura al menos ${missing} actividades habituales más, además del descanso. No necesitas asignarles horario ni duración.`
          : missing === 1
            ? 'Añade una actividad que ya forme parte de tu rutina, además del descanso. Los deseos se guardan por separado.'
            : `Añade al menos ${missing} actividades que ya formen parte de tu rutina, además del descanso. Los deseos se guardan por separado.`,
      step: pendingOthers.length > 0 ? 2 : 1,
    });
  } else if (pendingOthers.length > 0) {
    blockers.push({
      code: 'incomplete',
      text:
        pendingOthers.length === 1
          ? 'Te falta configurar una actividad. Elige su horario, deja la duración sin definir o guárdala como deseo.'
          : `Te falta configurar ${pendingOthers.length} actividades. Elige sus horarios, deja sus duraciones sin definir o guárdalas como deseos.`,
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
          ? `${nameA} y ${nameB} coinciden durante ${dur} a la semana. Cambia un horario o indica si pueden ocurrir al mismo tiempo.`
          : 'Algunos horarios coinciden. Revísalos o indica qué actividades pueden ocurrir al mismo tiempo.',
      step: 3,
    });
  }
  if (overloadWarning(report) && !overloadAccepted) {
    blockers.push({
      code: 'overload',
      text: 'Has indicado más de 168 h de actividades en la semana. Revisa la distribución o confirma que representa tu rutina.',
      step: 5,
    });
  }
  return blockers;
}
