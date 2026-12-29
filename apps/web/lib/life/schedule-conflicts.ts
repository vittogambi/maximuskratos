import type { Activity } from '@/lib/life/model';
import { scheduleDocToV4 } from '@/lib/life/life-schedule-map';
import type { ScheduleDoc, TemplateActivity } from '@/lib/life/life-types';
import { toInventoryActivity } from '@/lib/life/present';
import { analyzeWeek, type ConflictPair } from '@/lib/life/time';

export type ScheduleDraftLike = {
  title: string;
  commitment: string;
  tracking: string;
  incorporation: 'INCORPORATED' | 'ASPIRATIONAL';
  schedule: ScheduleDoc;
};

export function inventoryWithScheduleDraft(
  activities: TemplateActivity[],
  activityId: string,
  draft: ScheduleDraftLike,
  opts?: { bilateralCompatPeerIds?: string[] },
): Activity[] {
  const compatPeers = new Set(opts?.bilateralCompatPeerIds ?? []);
  return activities
    .filter((row) => !row.archivedAt)
    .map((row) => {
      const base = toInventoryActivity(row);
      if (compatPeers.has(row.id) && row.id !== activityId) {
        const ids = new Set(base.compatibleWith);
        ids.add(activityId);
        return { ...base, compatibleWith: [...ids] };
      }
      if (row.id !== activityId) return base;
      if (draft.incorporation === 'ASPIRATIONAL') {
        return { ...base, incorporation: 'ASPIRATIONAL' };
      }
      return {
        ...base,
        name: draft.title,
        commitment: draft.commitment as Activity['commitment'],
        tracking: draft.tracking as Activity['tracking'],
        incorporation: draft.incorporation,
        schedule: scheduleDocToV4(draft.schedule),
        compatibleWith: [...(draft.schedule.compatibleActivityIds ?? base.compatibleWith)],
      };
    });
}

/** Exclusive clock overlaps for one activity's draft against the rest of the habitual template. */
export function scheduleDraftConflicts(
  activities: TemplateActivity[],
  activityId: string,
  draft: ScheduleDraftLike,
  opts?: { bilateralCompatPeerIds?: string[] },
): ConflictPair[] {
  if (draft.incorporation !== 'INCORPORATED') return [];
  const hasClock = draft.schedule.lines.some((line) => line.kind === 'CLOCK');
  if (!hasClock) return [];
  const inventory = inventoryWithScheduleDraft(activities, activityId, draft, opts);
  const report = analyzeWeek(inventory);
  return report.conflicts.filter((pair) => pair.a === activityId || pair.b === activityId);
}

export function titleForActivityId(activities: TemplateActivity[], id: string): string {
  return activities.find((row) => row.id === id)?.policy?.title ?? 'Actividad';
}

export function addDraftCompatibility<T extends ScheduleDraftLike>(draft: T, peerId: string): T {
  const ids = new Set(draft.schedule.compatibleActivityIds ?? []);
  ids.add(peerId);
  return {
    ...draft,
    schedule: {
      ...draft.schedule,
      compatibleActivityIds: [...ids],
    },
  };
}