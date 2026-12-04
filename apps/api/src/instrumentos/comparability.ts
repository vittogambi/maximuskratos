export type CutIdentity = {
  methodVersion: string;
  definitionSha: string;
  catalogVersion: string;
  scope: string;
  signalIds: string[];
  capturedAt: string;
};

export type CutSignal = { id: string; value: number | null };

export type CutComparison =
  | { allowed: false; reason: string; trend: false; causality: false }
  | {
      allowed: true;
      kind: 'difference';
      trend: false;
      causality: false;
      points: 2;
      signals: { id: string; from: number; to: number; delta: number }[];
      omitted: string[];
    };

function sameSet(left: string[], right: string[]): boolean {
  if (left.length !== right.length) return false;
  const a = [...left].sort();
  const b = [...right].sort();
  return a.every((id, index) => id === b[index]);
}

/**
 * Two compatible cuts describe a difference. They do not establish a trend,
 * a cause, or a zero for a missing answer.
 */
export function compareCuts(
  previous: { identity: CutIdentity; signals: CutSignal[] },
  next: { identity: CutIdentity; signals: CutSignal[] },
): CutComparison {
  const refused = (reason: string): CutComparison => ({ allowed: false, reason, trend: false, causality: false });
  if (previous.identity.methodVersion !== next.identity.methodVersion) return refused('El método no coincide.');
  if (previous.identity.definitionSha !== next.identity.definitionSha) return refused('La definición de la medición no coincide.');
  if (previous.identity.catalogVersion !== next.identity.catalogVersion) return refused('El catálogo no coincide.');
  if (previous.identity.scope !== next.identity.scope) return refused('El alcance no coincide.');
  if (!sameSet(previous.identity.signalIds, next.identity.signalIds)) return refused('Las señales de la medición no coinciden.');
  if (previous.identity.capturedAt === next.identity.capturedAt) return refused('Los dos cortes tienen la misma fecha.');
  const before = new Map(previous.signals.map((signal) => [signal.id, signal.value]));
  const after = new Map(next.signals.map((signal) => [signal.id, signal.value]));
  const signals: { id: string; from: number; to: number; delta: number }[] = [];
  const omitted: string[] = [];
  for (const id of [...previous.identity.signalIds].sort()) {
    const from = before.get(id);
    const to = after.get(id);
    if (typeof from !== 'number' || typeof to !== 'number' || !Number.isFinite(from) || !Number.isFinite(to)) {
      omitted.push(id);
      continue;
    }
    signals.push({ id, from, to, delta: Math.round((to - from) * 10000) / 10000 });
  }
  if (signals.length === 0) return refused('No hay señales con valor en los dos cortes.');
  return { allowed: true, kind: 'difference', trend: false, causality: false, points: 2, signals, omitted };
}
