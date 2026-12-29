import { getLife, postLife } from './life-client';

export type PlanActionActivityLinkDto = {
  id: string;
  planActionId: string;
  planId: string;
  planTitle: string;
  planStage: string;
  actionTitle: string;
  territory: string | null;
  occasionsPerWeek: number | null;
  minutesPerOccasion: number | null;
  lifeActivityId: string;
  lifeActivityTitle: string;
  lifeActivityTypeKey: string;
  createdAt: string;
  unlinkedAt: string | null;
};

export type DailyReflectionFeeling = 'DIFFICULT' | 'NORMAL' | 'GOOD';
export type DailyReflectionFollowUp = 'KEEP' | 'ADJUST_ROUTINE' | 'MORE_SPACE';

export type DailyReflectionDto = {
  id: string;
  day: string;
  feeling: DailyReflectionFeeling | null;
  note: string | null;
  deepNote?: string | null;
  followUp: DailyReflectionFollowUp | null;
  linkedActivityId?: string | null;
  linkedPlanId?: string | null;
  linkedActionId?: string | null;
  linkedTerritory?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type LifeActivityLogDto = {
  id: string;
  day: string;
  source: 'HABITUAL' | 'SPONTANEOUS';
  lifeActivityId: string | null;
  occurrenceId: string | null;
  title: string;
  status: 'DONE' | 'PARTIAL' | 'SKIPPED';
  actualMinutes: number | null;
  start: string | null;
  note: string | null;
  linkedActionId: string | null;
  linkedPlanId: string | null;
  revision: number;
  createdAt: string;
  updatedAt: string;
};

export type LifeWeekReviewDecision =
  | 'KEEP'
  | 'ADJUST_NEXT_WEEK'
  | 'ADJUST_ROUTINE'
  | 'REVIEW_PLAN'
  | 'NO_CHANGE';

export type LifeWeekReviewDto = {
  id: string;
  weekStart: string;
  note: string | null;
  decision: LifeWeekReviewDecision | null;
  adjustmentSummary: string | null;
  appliedScope: 'NEXT_WEEK' | 'ROUTINE' | 'NONE' | null;
  savedAt: string;
  updatedAt: string;
};

export async function fetchActionLinks(
  token: string,
  includeUnlinked = false,
): Promise<PlanActionActivityLinkDto[]> {
  const res = await getLife(token, includeUnlinked ? '/life/action-links?includeUnlinked=1' : '/life/action-links');
  if (res.unknown || res.status >= 400) return [];
  return Array.isArray(res.body.links) ? (res.body.links as PlanActionActivityLinkDto[]) : [];
}

export async function linkPlanActionToActivity(
  token: string,
  planActionId: string,
  lifeActivityId: string,
): Promise<{ ok: boolean; links: PlanActionActivityLinkDto[]; message?: string }> {
  const res = await postLife(token, '/life/action-links', { planActionId, lifeActivityId });
  if (res.unknown || res.status >= 400) {
    return {
      ok: false,
      links: [],
      message: typeof res.body.message === 'string' ? res.body.message : 'No se pudo vincular la actividad.',
    };
  }
  return {
    ok: true,
    links: Array.isArray(res.body.links) ? (res.body.links as PlanActionActivityLinkDto[]) : [],
  };
}

export async function unlinkPlanActionActivity(
  token: string,
  linkId: string,
): Promise<{ ok: boolean; links: PlanActionActivityLinkDto[]; message?: string }> {
  const res = await postLife(token, `/life/action-links/${encodeURIComponent(linkId)}/unlink`, {});
  if (res.unknown || res.status >= 400) {
    return {
      ok: false,
      links: [],
      message: typeof res.body.message === 'string' ? res.body.message : 'No se pudo desvincular.',
    };
  }
  return {
    ok: true,
    links: Array.isArray(res.body.links) ? (res.body.links as PlanActionActivityLinkDto[]) : [],
  };
}

export async function readDailyReflections(
  token: string,
  params?: { from?: string; to?: string },
): Promise<{ ok: boolean; status: number; rows: DailyReflectionDto[] }> {
  const q = new URLSearchParams();
  if (params?.from) q.set('from', params.from);
  if (params?.to) q.set('to', params.to);
  const path = q.toString() ? `/life/reflections?${q.toString()}` : '/life/reflections';
  const res = await getLife(token, path);
  if (res.unknown || res.status >= 400) return { ok: false, status: res.status, rows: [] };
  return {
    ok: true,
    status: res.status,
    rows: Array.isArray(res.body.reflections) ? (res.body.reflections as DailyReflectionDto[]) : [],
  };
}

export async function fetchDailyReflections(
  token: string,
  params?: { from?: string; to?: string },
): Promise<DailyReflectionDto[]> {
  const result = await readDailyReflections(token, params);
  return result.ok ? result.rows : [];
}

export async function saveDailyReflection(
  token: string,
  payload: {
    day: string;
    feeling: DailyReflectionFeeling | null;
    note: string | null;
    deepNote?: string | null;
    followUp: DailyReflectionFollowUp | null;
    linkedActivityId?: string | null;
    linkedPlanId?: string | null;
    linkedActionId?: string | null;
    linkedTerritory?: string | null;
  },
): Promise<{ ok: boolean; reflection: DailyReflectionDto | null; message?: string }> {
  const res = await postLife(token, '/life/reflections', payload);
  if (res.unknown || res.status >= 400) {
    return {
      ok: false,
      reflection: null,
      message: typeof res.body.message === 'string' ? res.body.message : 'No se pudo guardar tu reflexión.',
    };
  }
  return {
    ok: true,
    reflection: (res.body.reflection as DailyReflectionDto) ?? null,
  };
}

export async function deleteDailyReflection(
  token: string,
  day: string,
): Promise<{ ok: boolean }> {
  const res = await postLife(token, `/life/reflections/${encodeURIComponent(day)}/delete`, {});
  return { ok: !res.unknown && res.status < 400 };
}

export async function readLifeActivityLogs(
  token: string,
  params?: { from?: string; to?: string },
): Promise<{ ok: boolean; status: number; rows: LifeActivityLogDto[] }> {
  const q = new URLSearchParams();
  if (params?.from) q.set('from', params.from);
  if (params?.to) q.set('to', params.to);
  const path = q.toString() ? `/life/activity-logs?${q.toString()}` : '/life/activity-logs';
  const res = await getLife(token, path);
  if (res.unknown || res.status >= 400) return { ok: false, status: res.status, rows: [] };
  return {
    ok: true,
    status: res.status,
    rows: Array.isArray(res.body.logs) ? (res.body.logs as LifeActivityLogDto[]) : [],
  };
}

export async function fetchLifeActivityLogs(
  token: string,
  params?: { from?: string; to?: string },
): Promise<LifeActivityLogDto[]> {
  const result = await readLifeActivityLogs(token, params);
  return result.ok ? result.rows : [];
}

export async function saveLifeActivityLog(
  token: string,
  payload: {
    id?: string;
    day: string;
    source: 'HABITUAL' | 'SPONTANEOUS';
    lifeActivityId?: string | null;
    occurrenceId?: string | null;
    title: string;
    status?: 'DONE' | 'PARTIAL' | 'SKIPPED';
    actualMinutes?: number | null;
    start?: string | null;
    note?: string | null;
    linkedActionId?: string | null;
    linkedPlanId?: string | null;
    expectedRevision?: number;
  },
): Promise<{ ok: boolean; status: number; log: LifeActivityLogDto | null; message?: string }> {
  const res = await postLife(token, '/life/activity-logs', payload);
  if (res.unknown || res.status >= 400) {
    return {
      ok: false,
      status: res.status,
      log: null,
      message: typeof res.body.message === 'string' ? res.body.message : 'No se pudo guardar el registro.',
    };
  }
  return {
    ok: true,
    status: res.status,
    log: (res.body.log as LifeActivityLogDto) ?? null,
  };
}

export async function deleteLifeActivityLog(
  token: string,
  id: string,
): Promise<{ ok: boolean }> {
  const res = await postLife(token, `/life/activity-logs/${encodeURIComponent(id)}/delete`, {});
  return { ok: !res.unknown && res.status < 400 };
}

export async function readLifeWeekReviews(
  token: string,
  weekStart?: string,
): Promise<{ ok: boolean; status: number; rows: LifeWeekReviewDto[] }> {
  const path = weekStart ? `/life/week-reviews?weekStart=${encodeURIComponent(weekStart)}` : '/life/week-reviews';
  const res = await getLife(token, path);
  if (res.unknown || res.status >= 400) return { ok: false, status: res.status, rows: [] };
  return {
    ok: true,
    status: res.status,
    rows: Array.isArray(res.body.reviews) ? (res.body.reviews as LifeWeekReviewDto[]) : [],
  };
}

export async function fetchLifeWeekReviews(
  token: string,
  weekStart?: string,
): Promise<LifeWeekReviewDto[]> {
  const result = await readLifeWeekReviews(token, weekStart);
  return result.ok ? result.rows : [];
}

export async function saveLifeWeekReview(
  token: string,
  payload: {
    weekStart: string;
    note?: string | null;
    decision?: LifeWeekReviewDecision | null;
    adjustmentSummary?: string | null;
    appliedScope?: 'NEXT_WEEK' | 'ROUTINE' | 'NONE' | null;
  },
): Promise<{ ok: boolean; review: LifeWeekReviewDto | null; message?: string }> {
  const res = await postLife(token, '/life/week-reviews', payload);
  if (res.unknown || res.status >= 400) {
    return {
      ok: false,
      review: null,
      message: typeof res.body.message === 'string' ? res.body.message : 'No se pudo guardar tu revisión semanal.',
    };
  }
  return {
    ok: true,
    review: (res.body.review as LifeWeekReviewDto) ?? null,
  };
}

export type RoutineSnapshotActivityEntry = {
  activityId: string;
  title: string;
  typeKey: string;
  territory: string | null;
  incorporation: string;
  commitment: string;
  scheduleKind: 'FIXED' | 'FLEXIBLE' | 'UNQUANTIFIED' | 'MIXED';
  days: number[];
  weeklyCount: number | null;
  weeklyMinutes: number | null;
  unknownDuration: boolean;
  summary: string;
};

export type RoutineSnapshotDto = {
  id: string;
  source: 'FOUNDATION_CONFIRMED' | 'TEMPLATE_CHANGED';
  capturedAt: string;
  activityCount: number;
  quantifiedMinutes: number;
  unknownDurationCount: number;
  payload: {
    version: 1;
    activities: RoutineSnapshotActivityEntry[];
  };
};

export async function fetchRoutineSnapshots(token: string, limit = 20): Promise<RoutineSnapshotDto[]> {
  const res = await getLife(token, `/life/routine-snapshots?limit=${limit}`);
  if (res.unknown || res.status >= 400 || !Array.isArray(res.body?.snapshots)) return [];
  return res.body.snapshots as RoutineSnapshotDto[];
}

export async function fetchRoutineSnapshotById(token: string, id: string): Promise<RoutineSnapshotDto | null> {
  const res = await getLife(token, `/life/routine-snapshots/${encodeURIComponent(id)}`);
  if (res.unknown || res.status >= 400 || !res.body?.snapshot) return null;
  return res.body.snapshot as RoutineSnapshotDto;
}
