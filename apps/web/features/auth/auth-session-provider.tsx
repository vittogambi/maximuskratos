'use client';

import { useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { apiLogout, type MeResponse } from '@/lib/api';
import { clearAccessToken, getAccessToken } from '@/lib/auth/auth-storage';
import { invalidatePlansListCache } from '@/lib/plans-cache';
import { clearMemberSectionCache } from '@/lib/member-section-cache';
import { resetResolveSession, resolveSession } from '@/features/auth/resolve-session';
import { clearDirectionExploreHandoff } from '@/lib/direction-explore-handoff';
import { clearDesignResume } from '@/lib/design-resume';
import { clearStoredSession } from '@/lib/ikigai-ui/storage';
import { clearAllWelcomePasses } from '@/lib/welcome';
import { clearLifeFlights, setLifeSessionScope } from '@/lib/life/life-client';
import { invalidateFoundationAccessCache } from '@/lib/foundation-access';

const SESSION_ACCOUNT_KEY = 'mk-session-account';

const LOGOUT_API_TIMEOUT_MS = 4_000;

/** Routes that should leave immediately after logout. */
function postLogoutPath(): string | null {
  if (typeof window === 'undefined') return null;
  const path = window.location.pathname;
  const protectedPrefixes = [
    '/panel',
    '/semana',
    '/planes',
    '/disenar',
    '/mi-vida',
    '/proposito',
    '/fundacion',
    '/ambito',
    '/memoria',
    '/reevaluar',
    '/ruta',
    '/cuenta',
    '/diagnostico',
    '/admin',
    '/bienvenida',
    '/explorar',
  ];
  if (protectedPrefixes.some((p) => path.startsWith(p))) {
    return '/login';
  }
  return null;
}

function clearLocalSession(refreshIdRef: React.MutableRefObject<number>) {
  refreshIdRef.current++;
  clearAccessToken();
  resetResolveSession();
  invalidatePlansListCache();
  clearMemberSectionCache();
  clearDirectionExploreHandoff();
  clearDesignResume();
  clearStoredSession();
  clearAllWelcomePasses();
  setLifeSessionScope(null);
  clearLifeFlights();
  invalidateFoundationAccessCache();
  window.sessionStorage.removeItem(SESSION_ACCOUNT_KEY);
  try {
    for (let i = window.localStorage.length - 1; i >= 0; i--) {
      const key = window.localStorage.key(i);
      if (key && (key.startsWith('mk-life') || key.startsWith('mk_life') || key.startsWith('mk_foundation') || key.startsWith('mk-foundation'))) {
        window.localStorage.removeItem(key);
      }
    }
    for (let i = window.sessionStorage.length - 1; i >= 0; i--) {
      const key = window.sessionStorage.key(i);
      if (key && (key.startsWith('mk-life') || key.startsWith('mk_life') || key.startsWith('mk_foundation') || key.startsWith('mk-foundation'))) {
        window.sessionStorage.removeItem(key);
      }
    }
  } catch {
    /* ignore storage restrictions */
  }
}

type AuthStatus = 'loading' | 'guest' | 'authenticated';

type AuthSessionContextValue = {
  status: AuthStatus;
  user: MeResponse | null;
  refresh: (options?: { force?: boolean }) => Promise<boolean>;
  logout: () => Promise<void>;
};

const AuthSessionContext = createContext<AuthSessionContextValue | null>(null);

export function AuthSessionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<MeResponse | null>(null);
  const refreshIdRef = useRef(0);

  const refresh = useCallback(async (options?: { force?: boolean }) => {
    const refreshId = ++refreshIdRef.current;
    const me = await resolveSession(options);
    if (refreshId !== refreshIdRef.current) return false;
    if (me) {
      const previous = window.sessionStorage.getItem(SESSION_ACCOUNT_KEY);
      if (previous && previous !== me.id) {
        clearDesignResume();
        clearDirectionExploreHandoff();
        clearStoredSession();
        clearAllWelcomePasses();
        invalidatePlansListCache();
        clearMemberSectionCache();
      }
      setLifeSessionScope(me.id);
      window.sessionStorage.setItem(SESSION_ACCOUNT_KEY, me.id);
      setUser(me);
      setStatus('authenticated');
      return true;
    }
    if (getAccessToken()) {
      setStatus((current) => (current === 'authenticated' ? current : 'loading'));
      return false;
    }
    setUser(null);
    setStatus('guest');
    return false;
  }, []);

  useEffect(() => {
    let cancelled = false;
    let attempt = 0;
    let timer = 0;
    async function boot() {
      const ok = await refresh();
      if (cancelled || ok) return;
      if (!getAccessToken() || attempt >= 5) return;
      attempt += 1;
      timer = window.setTimeout(() => {
        void boot();
      }, 1200);
    }
    void boot();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [refresh]);

  const logout = useCallback(async () => {
    const redirectTo = postLogoutPath();
    const token = getAccessToken();
    const pushEndpoint = window.localStorage.getItem('mk_push_endpoint');
    if (token && pushEndpoint) {
      void fetch('/api/v1/notifications/push-subscriptions', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ endpoint: pushEndpoint }),
      }).catch(() => undefined);
      window.localStorage.removeItem('mk_push_endpoint');
    }

    // Clear local session immediately — never block UI on the logout API.
    clearLocalSession(refreshIdRef);
    setUser(null);
    setStatus('guest');

    if (redirectTo) {
      router.replace(redirectTo);
    }

    try {
      await Promise.race([
        apiLogout(),
        new Promise<void>((_, reject) => {
          window.setTimeout(
            () => reject(new Error('logout_timeout')),
            LOGOUT_API_TIMEOUT_MS,
          );
        }),
      ]);
    } catch {
      // Best-effort: refresh cookie may already be cleared server-side.
    }
  }, [router]);

  const value = useMemo(
    () => ({ status, user, refresh, logout }),
    [status, user, refresh, logout],
  );

  return (
    <AuthSessionContext.Provider value={value}>
      {children}
    </AuthSessionContext.Provider>
  );
}

export function useAuthSession(): AuthSessionContextValue {
  const ctx = useContext(AuthSessionContext);
  if (!ctx) {
    throw new Error('useAuthSession must be used within AuthSessionProvider');
  }
  return ctx;
}
