import { briefActionTitle } from '@/lib/catalog-presentation';
import type { PlanPlacementsWeekDto } from '@/lib/plan-placements-api';

export type PlanCalendarBlock = {
  id: string;
  actionId: string;
  planId: string;
  territory: string | null;
  title: string;
  day: number;
  startMin: number;
  minutes: number;
};

export function planTerritoriesByPlanId(
  data: PlanPlacementsWeekDto | null | undefined,
): Record<string, string | null> {
  const map: Record<string, string | null> = {};
  if (!data) return map;
  for (const plan of data.plans) map[plan.id] = plan.territory;
  return map;
}

export function clockStartMinutes(start: string): number | null {
  const [hours, minutes] = start.split(':').map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  return hours * 60 + minutes;
}

export function planCalendarBlocks(data: PlanPlacementsWeekDto | null | undefined): PlanCalendarBlock[] {
  if (!data) return [];
  const territoryByPlanId = planTerritoriesByPlanId(data);
  const blocks: PlanCalendarBlock[] = [];
  for (const action of data.actions) {
    const minutes = action.minutesPerOccasion;
    if (!minutes || minutes < 1) continue;
    for (const slot of data.placementsByActionId[action.actionId] ?? []) {
      if (slot.time.kind !== 'AT') continue;
      const startMin = clockStartMinutes(slot.time.start);
      if (startMin == null) continue;
      blocks.push({
        id: slot.id,
        actionId: action.actionId,
        planId: action.planId,
        territory: territoryByPlanId[action.planId] ?? null,
        title: briefActionTitle(action.title),
        day: slot.day,
        startMin,
        minutes,
      });
    }
  }
  return blocks;
}
