import { fetchAuthed } from '@/lib/api';

export type PlanPlacementTime =
  | { kind: 'AT'; start: string }
  | { kind: 'MOMENT'; moment: 'MORNING' | 'AFTERNOON' | 'EVENING' }
  | { kind: 'ANY' };

export type PlanPlacement = {
  id: string;
  day: number;
  time: PlanPlacementTime;
};

export type PlanPlacementsActionDto = {
  actionId: string;
  planId: string;
  planTitle: string;
  title: string;
  doneWhen: string | null;
  occasionsPerWeek: number;
  minutesPerOccasion: number | null;
  cue: string | null;
  contractDigest: string;
};

export type PlanPlacementsRecordDto = {
  id: string;
  actionId: string;
  day: string;
  occasionKey: string;
  status: string;
  note: string | null;
};

export type PlanPlacementsWeekDto = {
  weekStart: string;
  weekEnd: string;
  today: string;
  revision: number;
  planNotFound: boolean;
  plans: Array<{ id: string; title: string; stage: string; territory: string | null }>;
  actions: PlanPlacementsActionDto[];
  placementsByActionId: Record<string, PlanPlacement[]>;
  records: PlanPlacementsRecordDto[];
};

export async function fetchPlanPlacements(
  token: string,
  weekStart: string,
  planId?: string | null,
): Promise<PlanPlacementsWeekDto | null> {
  const qs = planId ? `?planId=${encodeURIComponent(planId)}` : '';
  const res = await fetchAuthed(
    token,
    `/api/v1/journey/week-plans/weeks/${encodeURIComponent(weekStart)}/plan-placements${qs}`,
    { method: 'GET' },
  );
  if (!res.ok) return null;
  return (await res.json()) as PlanPlacementsWeekDto;
}

export async function savePlanPlacements(
  token: string,
  weekStart: string,
  body: {
    commandKey?: string;
    actionId: string;
    placements: PlanPlacement[];
    expectedRevision?: number;
  },
): Promise<{ ok: boolean; status: number; revision?: number; placements?: PlanPlacement[]; message?: string }> {
  const res = await fetchAuthed(
    token,
    `/api/v1/journey/week-plans/weeks/${encodeURIComponent(weekStart)}/plan-placements`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  );
  const data = (await res.json().catch(() => ({}))) as {
    revision?: number;
    placements?: PlanPlacement[];
    message?: string;
  };
  if (!res.ok) {
    return { ok: false, status: res.status, message: data.message ?? 'No pudimos guardar el horario.' };
  }
  return { ok: true, status: res.status, revision: data.revision, placements: data.placements };
}
