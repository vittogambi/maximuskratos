import { hasClock, isPendingConfig } from './copy';
import type { Activity } from './model';
import { confirmationBlockers, type Blocker } from './sufficiency';
import { analyzeWeek, overloadWarning, type TimeReport } from './time';

export const OTHER_MINIMUM = 2;

export type StepTone = 'complete' | 'current' | 'pending' | 'needs_review';
export type RoutineKind = 'empty' | 'incomplete' | 'variable' | 'fixed' | 'mixed';

export function habitualTemporal(activities: Activity[]): Activity[] {
  return activities.filter(
    (activity) =>
      activity.incorporation === 'INCORPORATED' && activity.role !== 'metric' && activity.schedule.kind !== 'metric',
  );
}

export function restHabitual(activities: Activity[]): Activity | undefined {
  return habitualTemporal(activities).find((activity) => activity.role === 'rest');
}

export function otherHabitual(activities: Activity[]): Activity[] {
  return habitualTemporal(activities).filter((activity) => activity.role !== 'rest');
}

export function configuredTemporal(activities: Activity[]): Activity[] {
  return habitualTemporal(activities).filter((activity) => !isPendingConfig(activity));
}

export function pendingTemporal(activities: Activity[]): Activity[] {
  return habitualTemporal(activities).filter(isPendingConfig);
}

export function inventoryReady(activities: Activity[]): boolean {
  return Boolean(restHabitual(activities)) && otherHabitual(activities).length >= OTHER_MINIMUM;
}

export function setupReady(activities: Activity[]): boolean {
  const rest = restHabitual(activities);
  if (!rest || isPendingConfig(rest)) return false;
  const others = otherHabitual(activities);
  const configuredOthers = others.filter((activity) => !isPendingConfig(activity));
  return configuredOthers.length >= OTHER_MINIMUM && others.every((activity) => !isPendingConfig(activity));
}

export function weekReady(activities: Activity[], report: TimeReport): boolean {
  return setupReady(activities) && report.conflictMinutes === 0;
}

export function insightReady(activities: Activity[], report: TimeReport): boolean {
  return weekReady(activities, report);
}

export function confirmReady(
  activities: Activity[],
  report: TimeReport,
  overloadAccepted: boolean,
): boolean {
  return confirmationBlockers(activities, report).length === 0 && !(overloadWarning(report) && !overloadAccepted);
}

export function maxReachableStep(
  activities: Activity[],
  report: TimeReport,
): 1 | 2 | 3 | 4 | 5 {
  if (!inventoryReady(activities)) return 1;
  if (!setupReady(activities)) return 2;
  if (!weekReady(activities, report)) return 3;
  return 5;
}

export function firstIncompleteStep(
  activities: Activity[],
  report: TimeReport,
  overloadAccepted: boolean,
): 1 | 2 | 3 | 4 | 5 {
  if (!inventoryReady(activities)) return 1;
  if (!setupReady(activities)) return 2;
  if (!weekReady(activities, report)) return 3;
  if (!insightReady(activities, report)) return 4;
  if (!confirmReady(activities, report, overloadAccepted)) return 5;
  return 5;
}

export function clampStep(
  requested: number,
  activities: Activity[],
  report: TimeReport,
): number {
  if (requested <= 0) return 0;
  if (requested >= 6) return 6;
  const max = maxReachableStep(activities, report);
  return Math.min(requested, max);
}

export function stepComplete(
  step: number,
  activities: Activity[],
  report: TimeReport,
  overloadAccepted: boolean,
): boolean {
  if (step === 1) return inventoryReady(activities);
  if (step === 2) return setupReady(activities);
  if (step === 3) return weekReady(activities, report);
  if (step === 4) return insightReady(activities, report);
  if (step === 5) return confirmReady(activities, report, overloadAccepted);
  return false;
}

export function stepHasData(step: number, activities: Activity[], report: TimeReport): boolean {
  const temporal = habitualTemporal(activities);
  if (step === 1) return temporal.length > 0 || activities.some((activity) => activity.role === 'metric');
  if (step === 2) return configuredTemporal(activities).length > 0 || pendingTemporal(activities).length > 0;
  if (step === 3) return temporal.some((activity) => hasClock(activity)) || report.occupiedMinutes > 0;
  if (step === 4) return report.summedMinutes > 0 || report.estimatedMinutes > 0;
  if (step === 5) return true;
  return false;
}

export function stepTone(
  index: number,
  current: number,
  activities: Activity[],
  report: TimeReport,
  overloadAccepted: boolean,
): StepTone {
  if (index === current) return 'current';
  const complete = stepComplete(index, activities, report, overloadAccepted);
  if (complete && index < current) return 'complete';
  if (complete) return 'complete';
  if (!complete && current > index && stepHasData(index, activities, report)) return 'needs_review';
  return 'pending';
}

export function routineKind(activities: Activity[]): RoutineKind {
  const temporal = habitualTemporal(activities);
  const configured = configuredTemporal(activities);
  const pending = pendingTemporal(activities);
  if (configured.length === 0) return temporal.length === 0 ? 'empty' : 'incomplete';
  if (!setupReady(activities) || pending.length > 0) return 'incomplete';
  const clocked = configured.some((activity) => hasClock(activity));
  const flexible = configured.some((activity) => {
    const schedule = activity.schedule;
    return (
      schedule.kind === 'weekly_hours' ||
      schedule.kind === 'duration' ||
      schedule.kind === 'weekly_count' ||
      (schedule.kind === 'window' && schedule.anchor === null)
    );
  });
  if (clocked && flexible) return 'mixed';
  if (clocked) return 'fixed';
  return 'variable';
}

export function inventoryHint(activities: Activity[]): string {
  const rest = Boolean(restHabitual(activities));
  const others = otherHabitual(activities).length;
  const metrics = activities.filter(
    (activity) => activity.incorporation === 'INCORPORATED' && activity.role === 'metric',
  ).length;
  const missingOthers = Math.max(0, OTHER_MINIMUM - others);
  if (!rest && missingOthers > 0) {
    const extra =
      missingOthers === 1 ? 'y 1 actividad habitual más' : `y ${missingOthers} actividades habituales más`;
    return metrics > 0
      ? `Falta el descanso ${extra}. Los indicadores no ocupan tiempo en la semana.`
      : `Falta el descanso ${extra}.`;
  }
  if (!rest) return 'Falta el descanso.';
  if (missingOthers > 0) {
    const have = `${others} de ${OTHER_MINIMUM} actividades adicionales`;
    return `Descanso incluido · ${have}.`;
  }
  return `Descanso incluido · ${others} actividades adicionales.`;
}

export function setupHint(activities: Activity[]): string {
  const rest = restHabitual(activities);
  const pending = pendingTemporal(activities);
  const configured = configuredTemporal(activities);
  const temporal = habitualTemporal(activities);
  if (temporal.length === 0) {
    return 'Todavía no hay actividades de tiempo. Vuelve a identificar tu rutina.';
  }
  if (!rest) return 'Falta incorporar el descanso.';
  if (isPendingConfig(rest)) return 'Configura tu descanso para continuar.';
  if (pending.length > 0) {
    return `${configured.length} de ${temporal.length} actividades listas. Configura, retira o deja como deseo las que faltan.`;
  }
  return `${configured.length} de ${temporal.length} actividades listas.`;
}

export function recoveryCopy(persistedStep: number, targetStep: number): string | null {
  if (persistedStep <= targetStep) return null;
  if (targetStep === 1) {
    return 'Esta organización todavía no tiene las actividades necesarias. Empecemos por identificar tu rutina.';
  }
  if (targetStep === 2) {
    return 'Hay actividades sin configurar. Completa, retira o deja como deseo las que faltan antes de ver tu semana.';
  }
  if (targetStep === 3) {
    return 'Hay horarios que coinciden. Resuélvelos antes de continuar.';
  }
  return 'Hay algo pendiente de esta organización. Revisémoslo.';
}

export type DockKind = 'start' | 'next' | 'configure' | 'resolve' | 'confirm' | 'blocked' | 'done';

export type DockAction = {
  kind: DockKind;
  label: string;
  variant: 'primary' | 'secondary';
  nextStep?: number;
  editId?: string;
  hint?: string;
};

export function dockAction(input: {
  step: number;
  confirmed: boolean;
  activities: Activity[];
  report: TimeReport;
  overloadNeedsAck: boolean;
  hasDraft?: boolean;
  nextPendingId?: string | null;
  blockers?: Blocker[];
}): DockAction {
  const { step, confirmed, activities, report, overloadNeedsAck, hasDraft = false, nextPendingId } = input;
  const blockers = input.blockers ?? confirmationBlockers(activities, report);

  if (confirmed || step >= 6) {
    return { kind: 'done', label: 'Ver mi semana', variant: 'secondary', nextStep: 3 };
  }
  if (step === 0) {
    return {
      kind: 'start',
      label: hasDraft ? 'Continúa organizando tu semana' : 'Organizar mi semana',
      variant: 'secondary',
      nextStep: 1,
    };
  }
  if (step === 1) {
    if (!inventoryReady(activities)) {
      return {
        kind: 'blocked',
        label: 'Configurar mis actividades',
        variant: 'secondary',
        hint: inventoryHint(activities),
      };
    }
    return {
      kind: 'next',
      label: 'Configurar mis actividades',
      variant: 'secondary',
      nextStep: 2,
      hint: inventoryHint(activities),
    };
  }
  if (step === 2) {
    if (!setupReady(activities)) {
      const rest = restHabitual(activities);
      const pending = pendingTemporal(activities);
      return {
        kind: pending[0] ? 'configure' : 'blocked',
        label: rest && isPendingConfig(rest) ? 'Configurar descanso' : pending[0] ? `Configurar ${pending[0].name}` : 'Completar lo que falta',
        variant: 'secondary',
        editId: rest && isPendingConfig(rest) ? rest.id : pending[0]?.id ?? nextPendingId ?? undefined,
        hint: setupHint(activities),
      };
    }
    return { kind: 'next', label: 'Ver mi semana', variant: 'secondary', nextStep: 3, hint: setupHint(activities) };
  }
  if (report.conflictMinutes > 0 && step >= 3) {
    return {
      kind: 'resolve',
      label: 'Resolver conflicto',
      variant: 'secondary',
      nextStep: 3,
      hint: 'Hay horarios que coinciden y no pueden ocurrir a la vez.',
    };
  }
  if (step === 3) {
    if (!weekReady(activities, report)) {
      return {
        kind: 'blocked',
        label: 'Organizar mi semana',
        variant: 'secondary',
        hint: setupReady(activities) ? 'Resuelve los horarios que coinciden para continuar.' : setupHint(activities),
        nextStep: setupReady(activities) ? undefined : 2,
      };
    }
    return { kind: 'next', label: 'Revisar mi tiempo', variant: 'secondary', nextStep: 4 };
  }
  if (step === 4) {
    if (!insightReady(activities, report)) {
      return {
        kind: 'blocked',
        label: 'Revisar mi tiempo',
        variant: 'secondary',
        hint: 'Este análisis es parcial. Completa las actividades pendientes para ver cifras reales.',
        nextStep: 2,
      };
    }
    return { kind: 'next', label: 'Revisar y confirmar', variant: 'secondary', nextStep: 5 };
  }
  const elsewhere = blockers.find((blocker) => blocker.step !== 5);
  if (elsewhere) {
    return {
      kind: 'blocked',
      label: elsewhere.code === 'rest' ? 'Configurar descanso' : 'Completar lo que falta',
      variant: 'secondary',
      nextStep: elsewhere.step,
      editId: elsewhere.activityId,
      hint: elsewhere.text,
    };
  }
  if (blockers.some((blocker) => blocker.code === 'conflict')) {
    return { kind: 'resolve', label: 'Resolver conflicto', variant: 'secondary', nextStep: 3 };
  }
  if (overloadNeedsAck) {
    return {
      kind: 'blocked',
      label: 'Revisar la sobrecarga',
      variant: 'secondary',
      hint: 'Tu estimación supera las 168 h. Edítala o acéptala conscientemente.',
    };
  }
  if (blockers.length > 0) {
    return { kind: 'blocked', label: 'Completar lo que falta', variant: 'secondary', hint: blockers[0]?.text };
  }
  return { kind: 'confirm', label: 'Confirmar mi semana', variant: 'primary' };
}
