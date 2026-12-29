import type { SnapshotResponse, TemplateResponse } from '@/lib/life/life-types';
import type { WeekMode } from '@/features/week/editor/row-scope';

export type DatedWeekCacheEntry = {
  snapshot: SnapshotResponse;
  mode: 'REALIZED' | 'VIRTUAL' | 'FORECAST' | 'ABSENT';
};

export const WEEK_CACHE_LIMIT = 14;

export function inferDatedWeekMode(weekStart: string, currentMonday: string | null): DatedWeekCacheEntry['mode'] | null {
  if (!currentMonday) return null;
  if (weekStart > currentMonday) return 'FORECAST';
  if (weekStart < currentMonday) return 'VIRTUAL';
  return 'REALIZED';
}

export function emptyWeekSnapshot(weekStart: string, template: TemplateResponse): SnapshotResponse {
  const inferred = inferDatedWeekMode(weekStart, template.weekStart) ?? 'FORECAST';
  return {
    today: template.today,
    weekStart,
    mode: inferred === 'ABSENT' ? 'VIRTUAL' : inferred,
    activities: [],
  };
}

export function setWeekCacheEntry(
  cache: Map<string, DatedWeekCacheEntry>,
  key: string,
  value: DatedWeekCacheEntry,
) {
  if (cache.has(key)) cache.delete(key);
  cache.set(key, value);
  while (cache.size > WEEK_CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (!oldest) break;
    cache.delete(oldest);
  }
}

export function weekModeHint(mode: WeekMode | null | undefined): 'FORECAST' | 'VIRTUAL' | null {
  if (mode === 'FORECAST') return 'FORECAST';
  if (mode === 'VIRTUAL' || mode === 'ABSENT') return 'VIRTUAL';
  return null;
}