import {
  excessMinutes,
  formatMinutes,
  remainingMinutes,
  weekLoadMinutes,
  type TimeReport,
} from '@/app/prototipos/vida/v4/time';

export type WeekDelta = {
  clocked: number;
  flexible: number;
  undescribed: number;
  described: number;
  excess: number;
  declaredGap: number;
  conflict: number;
};

export function compareReports(before: TimeReport, after: TimeReport): WeekDelta {
  const beforeGap = Math.max(0, before.summedMinutes - before.estimatedMinutes - before.occupiedMinutes);
  const afterGap = Math.max(0, after.summedMinutes - after.estimatedMinutes - after.occupiedMinutes);
  return {
    clocked: after.occupiedMinutes - before.occupiedMinutes,
    flexible: after.estimatedMinutes - before.estimatedMinutes,
    undescribed: remainingMinutes(after) - remainingMinutes(before),
    described: weekLoadMinutes(after) - weekLoadMinutes(before),
    excess: excessMinutes(after),
    declaredGap: afterGap - beforeGap,
    conflict: after.conflictMinutes - before.conflictMinutes,
  };
}

export function deltaCopy(delta: WeekDelta): string {
  if (delta.described === 0 && delta.clocked === 0 && delta.flexible === 0 && delta.declaredGap <= 0) {
    return 'Si la guardas, el tiempo descrito no cambia.';
  }
  const parts: string[] = [];
  if (delta.described > 0) parts.push(`El tiempo descrito aumenta en ${formatMinutes(delta.described)}.`);
  if (delta.described < 0) parts.push(`El tiempo descrito baja en ${formatMinutes(Math.abs(delta.described))}.`);
  if (delta.described === 0 && (delta.clocked !== 0 || delta.flexible !== 0)) {
    parts.push('El tiempo descrito no cambia. Cambia cómo se reparte.');
  }
  if (delta.declaredGap > 0 || delta.conflict > 0) {
    parts.push('Parte de la duración coincide con otro horario. El reloj ocupado no suma todo lo declarado.');
  }
  if (delta.excess > 0) parts.push(`La semana superaría las 168 h en ${formatMinutes(delta.excess)}.`);
  return parts.join(' ');
}
