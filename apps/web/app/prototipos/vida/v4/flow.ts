import { isPendingConfig, organizeCopy } from './copy';
import type { Activity } from './model';
import type { Blocker } from './sufficiency';

export const PRODUCT_STEPS = [
  { step: 1, title: 'Tu rutina', cue: 'Reconocer' },
  { step: 2, title: 'Tus horarios', cue: 'Estructura' },
  { step: 3, title: 'Tu semana', cue: 'Semana' },
  { step: 4, title: 'Tu tiempo', cue: 'Tiempo' },
  { step: 5, title: 'Confirmación', cue: 'Revisar' },
] as const;

export type DockKind = 'start' | 'next' | 'configure' | 'resolve' | 'confirm' | 'blocked' | 'done';

export type DockAction = {
  kind: DockKind;
  label: string;
  variant: 'primary' | 'secondary';
  nextStep?: number;
  editId?: string;
};

export function progressIndex(step: number): number {
  if (step <= 0) return 0;
  if (step >= 6) return 5;
  return step;
}

export function progressLabel(step: number): string {
  if (step <= 0) return 'Tu semana';
  if (step >= 6) return 'Punto de partida';
  const purpose = PRODUCT_STEPS[step - 1]?.title ?? '';
  return `Paso ${step} de 5 · ${purpose}`;
}

export function stepPurpose(step: number): string {
  if (step <= 0) return 'Antes de comenzar, organiza cómo es una semana habitual para ti.';
  return PRODUCT_STEPS[step - 1]?.title ?? '';
}

export function stepWorkDone(
  step: number,
  activities: Activity[],
  blockers: Blocker[],
  conflictCount: number,
  overloadNeedsAck = false,
): boolean {
  const temporal = activities.filter(
    (activity) => activity.incorporation === 'INCORPORATED' && activity.role !== 'metric',
  );
  const pending = temporal.filter(isPendingConfig);
  if (step === 1) return temporal.length > 0;
  if (step === 2) return temporal.length > 0 && pending.length === 0;
  if (step === 3) return conflictCount === 0;
  if (step === 4) return pending.length === 0 && !overloadNeedsAck;
  if (step === 5) return blockers.length === 0 && !overloadNeedsAck;
  return false;
}

export function dockAction(input: {
  step: number;
  confirmed: boolean;
  blockers: Blocker[];
  conflictCount: number;
  overloadNeedsAck: boolean;
  selectedCount?: number;
  nextPendingId?: string | null;
  nextPendingName?: string | null;
  hasDraft?: boolean;
}): DockAction {
  const {
    step,
    confirmed,
    blockers,
    conflictCount,
    overloadNeedsAck,
    selectedCount = 0,
    nextPendingId,
    nextPendingName,
    hasDraft = false,
  } = input;
  if (confirmed || step >= 6) {
    return { kind: 'done', label: 'Ver mi semana', variant: 'secondary', nextStep: 3 };
  }
  if (step === 0) {
    return {
      kind: 'start',
      label: hasDraft ? 'Continuar mi organización' : 'Organizar mi semana',
      variant: 'secondary',
      nextStep: 1,
    };
  }
  if (conflictCount > 0 && step >= 3) {
    return { kind: 'resolve', label: 'Resolver conflicto', variant: 'secondary', nextStep: 3 };
  }
  if (step === 1) return { kind: 'next', label: organizeCopy(selectedCount), variant: 'secondary', nextStep: 2 };
  if (step === 2) return { kind: 'next', label: 'Ver mi semana', variant: 'secondary', nextStep: 3 };
  if (step === 3) return { kind: 'next', label: 'Revisar mi tiempo', variant: 'secondary', nextStep: 4 };
  if (step === 4) return { kind: 'next', label: 'Revisar y confirmar', variant: 'secondary', nextStep: 5 };
  const elsewhere = blockers.find((blocker) => blocker.step !== 5);
  if (elsewhere) {
    return {
      kind: 'blocked',
      label: elsewhere.code === 'rest' ? 'Configurar descanso' : 'Completar lo que falta',
      variant: 'secondary',
      nextStep: elsewhere.step,
      editId: elsewhere.activityId,
    };
  }
  if (blockers.some((blocker) => blocker.code === 'conflict')) {
    return { kind: 'resolve', label: 'Resolver conflicto', variant: 'secondary', nextStep: 3 };
  }
  if (overloadNeedsAck) {
    return { kind: 'blocked', label: 'Revisar la sobrecarga', variant: 'secondary' };
  }
  if (blockers.length > 0) {
    return { kind: 'blocked', label: 'Completar lo que falta', variant: 'secondary' };
  }
  return { kind: 'confirm', label: 'Confirmar mi semana', variant: 'primary' };
}
