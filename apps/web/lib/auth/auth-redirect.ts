import type { MeResponse } from '@/lib/api';
import { isAdminRole } from '@/lib/auth/roles';
import { canUseMemberProduct } from '@/lib/member-access';
import type { WelcomeState } from '@/lib/welcome';

const MEMBER_ROUTE_PREFIXES = [
  '/panel',
  '/semana',
  '/disenar',
  '/planes',
  '/proposito',
  '/memoria',
  '/cuenta',
  '/ambito',
  '/explorar',
  '/bienvenida',
  '/fundacion',
  '/vida',
] as const;

/** Validates an internal post-auth path (member surface only). */
export function safeNextPath(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  let decoded = raw.trim();
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    return null;
  }
  if (!decoded.startsWith('/') || decoded.startsWith('//')) return null;
  if (decoded.includes('\\') || /:\/\//.test(decoded)) return null;
  const pathOnly = decoded.split('?')[0] ?? '';
  const allowed = MEMBER_ROUTE_PREFIXES.some(
    (prefix) => pathOnly === prefix || pathOnly.startsWith(`${prefix}/`),
  );
  if (!allowed) return null;
  if (
    pathOnly === '/login' ||
    pathOnly.startsWith('/login/') ||
    pathOnly === '/register' ||
    pathOnly.startsWith('/register/') ||
    pathOnly === '/admin' ||
    pathOnly.startsWith('/admin/')
  ) {
    return null;
  }
  return decoded;
}

/** Post-login/register destination based on role, access and optional ?next=. */
export function getPostAuthPath(
  user: Pick<MeResponse, 'role' | 'onboardingStep' | 'access'> & {
    id?: string;
    welcome?: WelcomeState | null;
  },
  next?: string | null,
): string {
  if (isAdminRole(user.role)) return '/admin';
  const safe = safeNextPath(next);
  if (safe && safe !== '/bienvenida' && !safe.startsWith('/bienvenida?') && !safe.startsWith('/bienvenida/')) return safe;
  if (!canUseMemberProduct(user)) return '/panel';
  return '/panel';
}
