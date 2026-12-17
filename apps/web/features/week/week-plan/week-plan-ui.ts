import type { WeekAgendaCatalog } from '@/lib/life/week-agenda';
import type { AvailableAction, DraftReferenceView, WeekPlanDraftView, WeekPlanPayload } from '@/lib/week-plan-api';

export function newLocalId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

export function catalogForWeek(view: WeekPlanDraftView, weekStart: string): WeekAgendaCatalog {
  const available = view.availableActions?.[weekStart] ?? [];
  const references = view.draftReferences ?? [];
  return { available, references };
}

export function groupAvailableByPlan(actions: AvailableAction[]): Map<string, AvailableAction[]> {
  const map = new Map<string, AvailableAction[]>();
  for (const row of actions) {
    const key = row.planId;
    const list = map.get(key) ?? [];
    list.push(row);
    map.set(key, list);
  }
  return map;
}

export function referenceRow(
  draftReferences: DraftReferenceView[],
  actionId: string,
): DraftReferenceView | undefined {
  return draftReferences.find((r) => r.actionId === actionId);
}

export function totalPlacedMinutes(payload: Pick<WeekPlanPayload, 'newActions' | 'references'>, catalog: AvailableAction[]): number {
  let total = 0;
  for (const action of payload.newActions) {
    const mins = action.minutesPerOccasion ?? 0;
    const count = action.placements.filter((p) => p.time.kind === 'AT').length;
    total += mins * count;
  }
  for (const ref of payload.references) {
    const meta = catalog.find((a) => a.actionId === ref.actionId);
    const mins = meta?.minutesPerOccasion ?? 0;
    const count = ref.placements.filter((p) => p.time.kind === 'AT').length;
    total += mins * count;
  }
  return total;
}
