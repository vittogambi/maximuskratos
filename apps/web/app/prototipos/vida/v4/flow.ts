import { organizeCopy } from './copy';
import type { Blocker } from './sufficiency';

export const PRODUCT_STEPS = [
  { step: 1, title: 'Qué forma parte de tu semana', cue: 'Reconocer' },
  { step: 2, title: 'Las actividades que sostienen tu semana', cue: 'Estructura' },
  { step: 3, title: 'Tu calendario', cue: 'Semana' },
  { step: 4, title: 'Cómo usas tu tiempo', cue: 'Tiempo' },
  { step: 5, title: 'Revisar y confirmar', cue: 'Revisar' },
] as const;

export type DockKind = 'start' | 'next' | 'resolve' | 'confirm' | 'blocked' | 'done';

export type DockAction = {
  kind: DockKind;
  label: string;
  variant: 'primary' | 'secondary';
  nextStep?: number;
};

export function progressIndex(step: number): number {
  if (step <= 0) return 0;
  if (step >= 6) return 5;
  return step;
}

export function progressLabel(step: number): string {
  if (step <= 0) return 'Tu semana';
  if (step >= 6) return 'Semana organizada';
  return `Paso ${step} de 5`;
}

export function dockAction(input: {
  step: number;
  confirmed: boolean;
  blockers: Blocker[];
  conflictCount: number;
  overloadNeedsAck: boolean;
  selectedCount?: number;
}): DockAction {
  const { step, confirmed, blockers, conflictCount, overloadNeedsAck, selectedCount = 0 } = input;
  if (confirmed || step >= 6) {
    return { kind: 'done', label: 'Ver mi semana', variant: 'secondary', nextStep: 3 };
  }
  if (step === 0) {
    return { kind: 'start', label: 'Organizar mi semana', variant: 'secondary', nextStep: 1 };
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
    return { kind: 'blocked', label: 'Completar lo que falta', variant: 'secondary', nextStep: elsewhere.step };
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
