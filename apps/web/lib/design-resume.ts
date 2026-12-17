import { getAccessToken } from '@/lib/auth/auth-storage';

const KEY = 'mk-design-resume';

export type DesignResume = {
  accountId?: string | null;
  planId: string | null;
  territory: string;
  paso: number;
  goal: string | null;
  change: string;
  why: string;
};

function accountIdFromToken(): string | null {
  const token = getAccessToken();
  const part = token?.split('.')[1];
  if (!part) return null;
  try {
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'));
    const payload = JSON.parse(json) as { sub?: unknown };
    return typeof payload.sub === 'string' && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}

export function writeDesignResume(payload: DesignResume): void {
  if (typeof window === 'undefined') return;
  const accountId = payload.accountId ?? accountIdFromToken();
  const personal = payload.planId
    ? { change: '', why: '' }
    : { change: payload.change, why: payload.why };
  window.sessionStorage.setItem(KEY, JSON.stringify({ ...payload, accountId, ...personal }));
}

/** Pass an account id to check isolation. The default uses the session token. */
export function readDesignResume(accountId: string | null = accountIdFromToken()): DesignResume | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DesignResume;
    if (!parsed?.territory || !parsed.paso) return null;
    if (parsed.accountId && accountId && parsed.accountId !== accountId) {
      clearDesignResume();
      return null;
    }
    if (accountId && !parsed.accountId) {
      clearDesignResume();
      return null;
    }
    return { ...parsed, change: parsed.change ?? '', why: parsed.why ?? '' };
  } catch {
    return null;
  }
}

export function clearDesignResume(): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.removeItem(KEY);
}

export function designReturnPath(resume: Pick<DesignResume, 'planId' | 'territory' | 'paso'>): string {
  const params = new URLSearchParams();
  params.set('territorio', resume.territory);
  params.set('paso', String(resume.paso));
  if (resume.planId) return `/disenar/${resume.planId}?${params.toString()}`;
  return `/disenar?${params.toString()}`;
}

/** Href for a PREPARING plan on the territory screen. Honors a live resume without creating another plan. */
export function preparingPlanHref(planId: string, territory: string): string {
  const resume = readDesignResume();
  if (resume?.planId === planId) return designReturnPath(resume);
  return `/disenar/${planId}?territorio=${encodeURIComponent(territory)}`;
}
