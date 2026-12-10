import type { MeResponse } from '@/lib/api';
import { getPostAuthPath, safeNextPath } from '@/lib/auth-redirect';
import { getAccessToken } from '@/lib/auth-storage';

export type FoundationAccess = {
  status: 'off' | 'blocked' | 'allowed' | 'admin';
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
    return { status: 'off', allowed: false, confirmed: false };
  }
  const response = await fetch('/api/v1/life/foundation/access', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (response.status === 404) {
    return { status: 'off', allowed: true, confirmed: true };
  }
  const body = (await response.json().catch(() => ({}))) as {
    allowed?: boolean;
    reason?: string;
    confirmed?: boolean;
  };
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
  if (base === '/bienvenida' || base.startsWith('/bienvenida/')) return base;
  return foundationPath(next ?? base);
}
