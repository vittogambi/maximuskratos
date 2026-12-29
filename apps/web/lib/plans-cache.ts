import { journeyPlans, type PlanRow } from '@/lib/journey-api';
import { invalidateMemberSectionCache } from '@/lib/member-section-cache';

type Entry = { at: number; userId: string; rows: PlanRow[] };

let cache: Entry | null = null;
let generation = 0;
const TTL_MS = 20_000;
const STORE_KEY = 'mk_section_plans';

function readStored(): Entry | null {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as Entry) : null;
  } catch {
    return null;
  }
}

function writeStored(entry: Entry | null): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    if (!entry) sessionStorage.removeItem(STORE_KEY);
    else sessionStorage.setItem(STORE_KEY, JSON.stringify(entry));
  } catch {
    /* ignore quota */
  }
}

export async function fetchPlansList(
  token: string,
  options?: { force?: boolean; userId?: string | null },
): Promise<PlanRow[]> {
  const userId = options?.userId;
  if (!userId) {
    return journeyPlans(token);
  }
  if (!cache) cache = readStored();
  if (!options?.force && cache && cache.userId === userId && Date.now() - cache.at < TTL_MS) {
    return cache.rows;
  }
  const gen = generation;
  const rows = await journeyPlans(token);
  if (gen === generation) {
    cache = { at: Date.now(), userId, rows };
    writeStored(cache);
  }
  return rows;
}

export function peekPlansListCache(userId?: string | null): PlanRow[] | null {
  if (!userId) return null;
  if (!cache) cache = readStored();
  if (!cache || cache.userId !== userId) return null;
  return cache.rows;
}

export function invalidatePlansListCache() {
  generation += 1;
  cache = null;
  writeStored(null);
  invalidateMemberSectionCache();
}
