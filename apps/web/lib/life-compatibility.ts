/**
 * Single canonical compatibility resolver shared across Foundation, Semana,
 * HabitualLibrary, SessionEditor, and NextWeekAdjustCard.
 *
 * Distinguishes:
 * 1. Authorized habitual compatibility (bilateral compatibleWith OR non-exclusive pair).
 * 2. Pending exclusive conflict (blocks Foundation confirm; warns on dated occurrence move).
 */

export type CompatibilitySubject = {
  id: string;
  exclusive?: boolean;
  compatibleWith?: readonly string[] | null;
  schedule?: unknown;
};

/** Extract the normalized list of compatible peer IDs from either a V4 Activity or API Policy/ScheduleDoc. */
export function compatibleActivityIdsOf(subject: CompatibilitySubject | null | undefined): string[] {
  if (!subject) return [];
  const direct = subject.compatibleWith ?? [];
  const rawSched = subject.schedule;
  const fromSchedule =
    rawSched &&
    typeof rawSched === 'object' &&
    'compatibleActivityIds' in rawSched &&
    Array.isArray((rawSched as { compatibleActivityIds?: unknown }).compatibleActivityIds)
      ? ((rawSched as { compatibleActivityIds: unknown[] }).compatibleActivityIds.filter(
          (id): id is string => typeof id === 'string',
        ))
      : [];
  if (direct.length === 0 && fromSchedule.length === 0) return [];
  return [...new Set([...direct, ...fromSchedule])].filter((id) => Boolean(id) && id !== subject.id);
}

/**
 * Bilateral habitual compatibility check:
 * - Same activity never counts as inter-activity compatibility here.
 * - If BOTH activities are non-exclusive (`exclusive === false`), they can coexist.
 * - Otherwise, BOTH activities must mutually list each other's canonical ID.
 */
export function areActivitiesCompatible(
  a: CompatibilitySubject | null | undefined,
  b: CompatibilitySubject | null | undefined,
): boolean {
  if (!a || !b || a.id === b.id) return false;
  if (a.exclusive === false && b.exclusive === false) return true;
  const aIds = compatibleActivityIdsOf(a);
  const bIds = compatibleActivityIdsOf(b);
  return aIds.includes(b.id) && bIds.includes(a.id);
}

/** Build a lookup map by activity ID from any list of activities or template rows. */
export function buildCompatibilityMap<T extends CompatibilitySubject>(items: readonly T[]): Map<string, T> {
  const map = new Map<string, T>();
  for (const item of items) {
    map.set(item.id, item);
  }
  return map;
}

/**
 * Resolve whether an overlap between two activity IDs is authorized (`'allowed'`)
 * or a pending exclusive overlap (`'conflict'`).
 */
export function resolveOverlapKind(
  activityAId: string,
  activityBId: string,
  byId: ReadonlyMap<string, CompatibilitySubject>,
): 'allowed' | 'conflict' {
  const a = byId.get(activityAId);
  const b = byId.get(activityBId);
  return areActivitiesCompatible(a, b) ? 'allowed' : 'conflict';
}
