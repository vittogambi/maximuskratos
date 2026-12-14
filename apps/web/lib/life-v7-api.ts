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
  followUp: DailyReflectionFollowUp | null;
  createdAt: string;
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

export async function fetchDailyReflections(
  token: string,
  params?: { from?: string; to?: string },
): Promise<DailyReflectionDto[]> {
  const q = new URLSearchParams();
  if (params?.from) q.set('from', params.from);
  if (params?.to) q.set('to', params.to);
  const path = q.toString() ? `/life/reflections?${q.toString()}` : '/life/reflections';
  const res = await getLife(token, path);
  if (res.unknown || res.status >= 400) return [];
  return Array.isArray(res.body.reflections) ? (res.body.reflections as DailyReflectionDto[]) : [];
}

export async function saveDailyReflection(
  token: string,
  payload: {
    day: string;
    feeling: DailyReflectionFeeling | null;
    note: string | null;
    followUp: DailyReflectionFollowUp | null;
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
