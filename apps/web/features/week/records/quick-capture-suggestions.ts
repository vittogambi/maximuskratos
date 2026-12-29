import type { ActivityType } from '@/lib/life/model';
import type { LifeActivityLogDto } from '@/lib/life/life-records-api';
import type { QuickActivityOption, QuickPlanActionOption } from './QuickCaptureSheet';

export type CaptureSelection =
  | { kind: 'routine'; activity: QuickActivityOption }
  | { kind: 'plan'; action: QuickPlanActionOption }
  | { kind: 'spontaneous'; title: string };

export type RecentCaptureHint = {
  key: string;
  title: string;
  routineId?: string;
  routineType?: ActivityType;
  planActionId?: string;
};

const INITIAL_ROUTINE = 6;
const INITIAL_PLAN = 4;
const INITIAL_RECENT = 4;

export function buildRecentHints(logs: LifeActivityLogDto[]): RecentCaptureHint[] {
  const seen = new Set<string>();
  const rows: RecentCaptureHint[] = [];
  const sorted = [...logs].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  for (const log of sorted) {
    const title = log.title.trim();
    if (!title) continue;
    const key = log.lifeActivityId
      ? `routine:${log.lifeActivityId}`
      : log.linkedActionId
        ? `plan:${log.linkedActionId}`
        : `title:${title.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({
      key,
      title,
      routineId: log.lifeActivityId ?? undefined,
      planActionId: log.linkedActionId ?? undefined,
    });
    if (rows.length >= 12) break;
  }
  return rows;
}

export function normalizeQuery(q: string): string {
  return q.trim().toLowerCase();
}

export function matchesQuery(text: string, query: string): boolean {
  if (!query) return true;
  return text.toLowerCase().includes(query);
}

export function resolveRecentSelection(
  hint: RecentCaptureHint,
  activities: QuickActivityOption[],
  planActions: QuickPlanActionOption[],
): CaptureSelection | null {
  if (hint.planActionId) {
    const action = planActions.find((row) => row.actionId === hint.planActionId);
    if (action) return { kind: 'plan', action };
  }
  if (hint.routineId) {
    const activity = activities.find((row) => row.id === hint.routineId);
    if (activity) return { kind: 'routine', activity: { ...activity, name: hint.title } };
  }
  return { kind: 'spontaneous', title: hint.title };
}

export const CAPTURE_LIST_LIMITS = {
  routine: INITIAL_ROUTINE,
  plan: INITIAL_PLAN,
  recent: INITIAL_RECENT,
} as const;