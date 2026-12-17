import type { Activity } from '@/lib/life/model';
import {
  dockAction as progressionDock,
  stepComplete,
  type DockAction,
  type DockKind,
} from '@/lib/life/progression';
import type { Blocker } from '@/lib/life/sufficiency';
import { analyzeWeek, type TimeReport } from '@/lib/life/time';

export const PRODUCT_STEPS = [
  { step: 1, title: 'Tu rutina', cue: 'Reconocer' },
  { step: 2, title: 'Tus horarios', cue: 'Estructura' },
  { step: 3, title: 'Tu semana', cue: 'Semana' },
  { step: 4, title: 'Tu tiempo', cue: 'Tiempo' },
  { step: 5, title: 'Revisa tu rutina', cue: 'Revisar' },
] as const;

export type { DockAction, DockKind };

export function progressIndex(step: number): number {
  if (step <= 0) return 0;
  if (step >= 6) return 5;
  return step;
}

export function progressLabel(step: number): string {
  if (step <= 0) return 'Tu rutina';
  if (step >= 6) return 'Punto de partida';
  const purpose = PRODUCT_STEPS[step - 1]?.title ?? '';
  return `${step} de 5 · ${purpose}`;
}

export function stepPurpose(step: number): string {
  if (step <= 0) return 'Antes de comenzar, organiza cómo es una semana habitual para ti.';
  return PRODUCT_STEPS[step - 1]?.title ?? '';
}

export function stepWorkDone(
  step: number,
  activities: Activity[],
  _blockers: Blocker[],
  conflictCount: number,
  overloadNeedsAck = false,
): boolean {
  const report = {
    conflictMinutes: conflictCount,
  } as TimeReport;
  return stepComplete(step, activities, report, !overloadNeedsAck);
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
  activities?: Activity[];
  report?: TimeReport;
}): DockAction {
  if (input.activities) {
    return progressionDock({
      step: input.step,
      confirmed: input.confirmed,
      activities: input.activities,
      report: input.report ?? analyzeWeek(input.activities),
      overloadNeedsAck: input.overloadNeedsAck,
      hasDraft: input.hasDraft,
      nextPendingId: input.nextPendingId,
      blockers: input.blockers,
    });
  }
  return progressionDock({
    step: input.step,
    confirmed: input.confirmed,
    activities: [],
    report: {
      summedMinutes: 0,
      occupiedMinutes: 0,
      conflictMinutes: input.conflictCount,
      sharedMinutes: 0,
      estimatedMinutes: 0,
      unassignedMinutes: 0,
      undurationIds: [],
      byActivity: {},
      byType: {},
      byGroup: {},
      byCommitment: {},
      unscopedReserved: 0,
      days: [],
      conflicts: [],
    },
    overloadNeedsAck: input.overloadNeedsAck,
    hasDraft: input.hasDraft,
    nextPendingId: input.nextPendingId,
    blockers: input.blockers,
  });
}
