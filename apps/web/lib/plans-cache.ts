import { journeyPlans, type PlanRow } from '@/lib/journey-api';
import { invalidateMemberSectionCache } from '@/lib/member-section-cache';

type Entry = { at: number; userId: string; rows: PlanRow[] };

let cache: Entry | null = null;
let generation = 0;
const TTL_MS = 20_000;

export async function fetchPlansList(
  token: string,
  options?: { force?: boolean; userId?: string | null },
): Promise<PlanRow[]> {
  const userId = options?.userId;
  if (!userId) {
    return journeyPlans(token);
  }
  if (!options?.force && cache && cache.userId === userId && Date.now() - cache.at < TTL_MS) {
    return cache.rows;
  }
  const gen = generation;
  const rows = await journeyPlans(token);
  if (gen === generation) {
    cache = { at: Date.now(), userId, rows };
  }
  return rows;
}

export function peekPlansListCache(userId?: string | null): PlanRow[] | null {
  if (!userId || !cache || cache.userId !== userId) return null;
  if (Date.now() - cache.at >= TTL_MS) return null;
  return cache.rows;
}

export function invalidatePlansListCache() {
  generation += 1;
  cache = null;
  invalidateMemberSectionCache();
}
