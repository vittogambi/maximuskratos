import type { MeResponse } from '@/lib/api';
import { getPostAuthPath, safeNextPath } from '@/lib/auth-redirect';
import { getAccessToken } from '@/lib/auth-storage';
import { lifeSliceEnabled } from '@/lib/life-slice-gate';

export type FoundationAccessStatus =
  | 'off'
  | 'blocked'
  | 'allowed'
  | 'admin'
  | 'unauthenticated'
  | 'error'
  | 'mismatch';

export type FoundationAccess = {
  status: FoundationAccessStatus;
  allowed: boolean;
  confirmed: boolean;
};

export function foundationPath(next?: string | null): string {
  const safe = safeNextPath(next);
  if (!safe || safe === '/fundacion' || safe.startsWith('/fundacion/')) return '/fundacion';
  return `/fundacion?next=${encodeURIComponent(safe)}`;
}

export async function readFoundationAccess(token: string | null | undefined): Promise<FoundationAccess> {
  if (!token) {
    return { status: 'unauthenticated', allowed: false, confirmed: false };
  }
  const webOn = lifeSliceEnabled();
  let response: Response;
  try {
    response = await fetch('/api/v1/life/foundation/access', {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    return { status: webOn ? 'error' : 'off', allowed: !webOn, confirmed: !webOn };
  }
  if (response.status === 401) {
    return { status: 'unauthenticated', allowed: false, confirmed: false };
  }
  if (response.status === 404) {
    if (webOn) return { status: 'mismatch', allowed: false, confirmed: false };
    return { status: 'off', allowed: true, confirmed: true };
  }
  if (response.status >= 500) {
    return { status: 'error', allowed: false, confirmed: false };
  }
  const body = (await response.json().catch(() => ({}))) as {
    allowed?: boolean;
    reason?: string;
    confirmed?: boolean;
    code?: string;
  };
  if (response.status === 403 || body.code === 'FOUNDATION_REQUIRED' || body.reason === 'foundation') {
    return { status: 'blocked', allowed: false, confirmed: Boolean(body.confirmed) };
  }
  if (body.reason === 'admin') {
    return { status: 'admin', allowed: true, confirmed: true };
  }
  if (body.allowed) {
    return { status: 'allowed', allowed: true, confirmed: true };
  }
  return { status: 'blocked', allowed: false, confirmed: Boolean(body.confirmed) };
}

export async function resolvePostAuthPath(
  user: Pick<MeResponse, 'role' | 'onboardingStep' | 'access'> & {
    id?: string;
    welcome?: MeResponse['welcome'];
  },
  next?: string | null,
  token: string | null = getAccessToken(),
): Promise<string> {
  const base = getPostAuthPath(user, next);
  if (user.role === 'ADMIN') return base;
  const access = await readFoundationAccess(token);
  if (access.status === 'off' || access.allowed) return base;
  if (access.status === 'unauthenticated') return `/login${next ? `?next=${encodeURIComponent(next)}` : ''}`;
  if (base === '/bienvenida' || base.startsWith('/bienvenida/')) return base;
  if (access.status === 'mismatch' || access.status === 'error') return foundationPath(next ?? base);
  return foundationPath(next ?? base);
}
