import { fetchAuthed, type MeResponse } from '@/lib/api';
import { getPostAuthPath, safeNextPath } from '@/lib/auth/auth-redirect';
import { isAdminRole } from '@/lib/auth/roles';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { lifeSliceEnabled } from '@/lib/life/life-slice-gate';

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

export function foundationSkipsCinematicWelcome(access: FoundationAccess): boolean {
  return access.status === 'allowed' || access.status === 'admin';
}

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
    response = await fetchAuthed(token, '/api/v1/life/foundation/access');
  } catch {
    return { status: 'error', allowed: false, confirmed: false };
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

function isExplicitWelcome(path: string | null): boolean {
  if (!path) return false;
  const [pathname, search] = path.split('?');
  if (pathname !== '/bienvenida' && !pathname?.startsWith('/bienvenida/')) return false;
  return Boolean(search && /(^|&)repaso=1(&|$)/.test(search));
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
  if (isAdminRole(user.role)) return base;
  const access = await readFoundationAccess(token);
  if (access.status === 'unauthenticated') return `/login${next ? `?next=${encodeURIComponent(next)}` : ''}`;
  if (access.status === 'off') return base;
  if (access.allowed) {
    const explicit = safeNextPath(next);
    if (isExplicitWelcome(explicit)) return explicit as string;
    if (explicit && explicit !== '/bienvenida' && !explicit.startsWith('/bienvenida')) return explicit;
    if (explicit === '/fundacion' || explicit?.startsWith('/fundacion/')) return '/panel';
    return '/panel';
  }
  return foundationPath(next ?? base);
}
