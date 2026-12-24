'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, Suspense } from 'react';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { isAdminRole } from '@/lib/auth/roles';
import { AppTopBar } from './AppTopBar';
import { BottomTabBar } from './BottomTabBar';
import { MemberSideNav } from './MemberSideNav';
import { ScrollMemory } from './ScrollMemory';
import { LeaveGuardProvider } from './LeaveGuard';
import { MkMotionProvider } from '@/components/motion/MkMotion';
import { MemberRouteMotionProvider } from '@/components/motion/member-route-motion';
import { MemberLoading } from '@/components/member/MemberState';
import { GlobalSearch } from '@/features/search/GlobalSearch';
import { canUseMemberProduct } from '@/lib/member-access';
import { enterPortal, exitPortal, isDomainPath, shouldExitPortal } from '@/lib/portal-transition';
import { refreshAccessOnce } from '@/lib/api';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { foundationSkipsCinematicWelcome, readFoundationAccess } from '@/lib/foundation-access';
import { shouldHoldWelcomeOnHome, shouldOpenWelcome } from '@/lib/welcome';
import '@/styles/human-mastery.css';
import styles from './AppShell.module.css';

function normalizeNavTarget(href: string): string {
  try {
    const url = new URL(href, 'http://local');
    return `${url.pathname}${url.search}`;
  } catch {
    return href;
  }
}

function AppShellInner({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchString = searchParams.toString();
  const currentLocationKey = `${pathname}${searchString ? `?${searchString}` : ''}`;
  const routeSegmentKey = `/${pathname.split('/').filter(Boolean)[0] ?? 'panel'}`;
  const { status, user } = useAuthSession();
  const member = canUseMemberProduct(user);
  const stage = pathname === '/panel';
  const flow = pathname.startsWith('/semana/organizar');
  const [foundationCheck, setFoundationCheck] = useState<'pending' | 'confirmed' | 'open'>('pending');
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const pendingTimerRef = useRef<number | null>(null);
  const routeFrameRef = useRef<HTMLDivElement>(null);
  const [enteredKey, setEnteredKey] = useState<string | null>(null);
  const routeEnter = enteredKey === routeSegmentKey;

  const clearPendingNav = useCallback(() => {
    if (pendingTimerRef.current !== null) {
      window.clearTimeout(pendingTimerRef.current);
      pendingTimerRef.current = null;
    }
    setPendingHref(null);
  }, []);

  const beginNav = useCallback(
    (href: string) => {
      const target = normalizeNavTarget(href);
      if (target === currentLocationKey) {
        clearPendingNav();
        return;
      }
      if (pendingTimerRef.current !== null) {
        window.clearTimeout(pendingTimerRef.current);
      }
      setPendingHref(target);
      // Safety net so cancelled/errored navigations can never strand an indicator.
      pendingTimerRef.current = window.setTimeout(() => {
        pendingTimerRef.current = null;
        setPendingHref(null);
      }, 8000);
    },
    [currentLocationKey, clearPendingNav],
  );

  // Clear pending navigation state whenever route or query params settle, or on history/tab recovery.
  useEffect(() => {
    clearPendingNav();
  }, [currentLocationKey, clearPendingNav]);

  useLayoutEffect(() => {
    const frame = routeFrameRef.current;
    if (!frame) return;
    const sync = () => {
      const waiting = frame.querySelector('[aria-busy="true"], [data-ready="0"], [data-gate="loading"], .mk-mx-skeleton');
      setEnteredKey(waiting ? null : routeSegmentKey);
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(frame, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-busy', 'data-ready', 'data-gate'],
    });
    return () => observer.disconnect();
  }, [routeSegmentKey]);

  useEffect(() => {
    const onRecover = () => clearPendingNav();
    window.addEventListener('popstate', onRecover);
    document.addEventListener('visibilitychange', onRecover);
    return () => {
      window.removeEventListener('popstate', onRecover);
      document.removeEventListener('visibilitychange', onRecover);
      if (pendingTimerRef.current !== null) {
        window.clearTimeout(pendingTimerRef.current);
      }
    };
  }, [clearPendingNav]);

  useLayoutEffect(() => {
    if (status !== 'guest') return;
    const search = searchParams.toString();
    const returnTo = `${pathname}${search ? `?${search}` : ''}`;
    router.replace(`/login?next=${encodeURIComponent(returnTo)}`);
  }, [status, pathname, searchParams, router]);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.('a');
      if (!anchor || anchor.getAttribute('target') === '_blank') return;
      let path = '';
      try {
        path = new URL(anchor.href, window.location.origin).pathname;
      } catch {
        return;
      }
      const metric = anchor.closest('a.mk-metric');
      if (metric instanceof HTMLElement && isDomainPath(path)) {
        event.preventDefault();
        enterPortal(path, metric, router);
        return;
      }
      if (path === '/panel' && isDomainPath(window.location.pathname) && shouldExitPortal(window.location.pathname)) {
        event.preventDefault();
        exitPortal(router);
      }
    }
    document.addEventListener('click', onClick, true);
    function onWarm(event: Event) {
      const metric = (event.target as Element | null)?.closest?.('a.mk-metric');
      if (!(metric instanceof HTMLAnchorElement)) return;
      try {
        const path = new URL(metric.href, window.location.origin).pathname;
        if (isDomainPath(path)) router.prefetch(path);
      } catch {
        /* ignore */
      }
    }
    document.addEventListener('pointerover', onWarm, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('pointerover', onWarm, true);
    };
  }, [router]);

  useEffect(() => {
    if (status === 'loading') return;
    if (status === 'guest') return;
    if (isAdminRole(user?.role)) router.replace('/admin');
  }, [status, user, router]);

  useEffect(() => {
    if (status !== 'authenticated') {
      setFoundationCheck('open');
      return;
    }
    if (pathname !== '/panel') return;
    if (user?.welcome?.status === 'skipped' || user?.welcome?.status === 'completed') {
      setFoundationCheck('open');
      return;
    }
    setFoundationCheck('pending');
    let cancelled = false;
    void (async () => {
      let token = getAccessToken();
      if (!token) token = await refreshAccessOnce();
      if (cancelled) return;
      const access = await readFoundationAccess(token);
      if (cancelled) return;
      if (foundationSkipsCinematicWelcome(access) || access.status === 'error') {
        setFoundationCheck('confirmed');
        return;
      }
      setFoundationCheck('open');
    })().catch(() => {
      if (!cancelled) setFoundationCheck('open');
    });
    return () => {
      cancelled = true;
    };
  }, [status, pathname, user?.id, user?.welcome?.status]);

  const waitWelcomeDecision = Boolean(
    status === 'authenticated' &&
      pathname === '/panel' &&
      foundationCheck === 'pending' &&
      shouldOpenWelcome(user?.welcome, user?.id),
  );

  const holdWelcome = Boolean(
    status === 'authenticated' &&
      user &&
      shouldHoldWelcomeOnHome({
        pathname,
        welcome: user.welcome,
        userId: user.id,
        foundationConfirmed: foundationCheck === 'confirmed',
        lifeSlice: true,
      }) &&
      !waitWelcomeDecision,
  );

  useLayoutEffect(() => {
    if (!holdWelcome) return;
    router.replace('/bienvenida');
  }, [holdWelcome, router]);

  useEffect(() => {
    if (status !== 'authenticated') return;
    for (const href of ['/panel', '/semana', '/disenar', '/planes', '/explorar', '/proposito', '/memoria', '/perfil', '/cuenta']) {
      router.prefetch(href);
    }
  }, [status, router]);

  if (status === 'loading' || holdWelcome || waitWelcomeDecision) {
    return (
      <div data-mk-surface="member" className="mk-app-shell mk-app-shell--flat">
        <div className={styles.shellSkeletonSide} aria-hidden="true">
          <span className={styles.shellSkeletonLine} style={{ width: '48px', height: '32px' }} />
          <span className={styles.shellSkeletonLine} />
          <span className={styles.shellSkeletonLine} />
          <span className={styles.shellSkeletonLine} />
          <span className={styles.shellSkeletonLine} />
        </div>
        <div className="mk-app-main">
          <main className="mk-app-content">
            <MemberLoading label="Cargando tu espacio" lines={3} />
          </main>
        </div>
      </div>
    );
  }

  if (status === 'guest' || isAdminRole(user?.role)) {
    return null;
  }

  const surfaceFamily: 'operational' | 'contemplative' | 'immersive' =
    pathname.startsWith('/perfil') || pathname.startsWith('/proposito') || pathname.startsWith('/memoria')
      ? 'contemplative'
      : pathname.startsWith('/fundacion') || pathname.startsWith('/diagnostico') || pathname.startsWith('/ikigai') || pathname.startsWith('/disenar')
        ? 'immersive'
        : 'operational';

  return (
    <MkMotionProvider>
      <MemberRouteMotionProvider>
        <LeaveGuardProvider>
          <ScrollMemory />
          <div
            data-mk-surface="member"
            data-mk-family={surfaceFamily}
            className={['mk-app-shell', member ? 'mk-app-shell--flat' : '', stage ? 'mk-app-shell--stage' : '', flow ? 'mk-app-shell--flow' : ''].filter(Boolean).join(' ')}
          >
            {pendingHref ? (
              <p className="mk-mx-sr-only" role="status" aria-live="polite">
                Cargando sección
              </p>
            ) : null}
            <div className={styles.sideRail}>
              <MemberSideNav pendingHref={pendingHref} onNavigateStart={beginNav} />
            </div>
            <div className="mk-app-main">
              <AppTopBar />
              <main className="mk-app-content">
                <div
                  key={routeSegmentKey}
                  ref={routeFrameRef}
                  className={routeEnter ? `${styles.routeFrame} ${styles.routeFrameEnter}` : styles.routeFrame}
                >
                  {children}
                </div>
              </main>
              <BottomTabBar pendingHref={pendingHref} onNavigateStart={beginNav} />
            </div>
            <GlobalSearch />
          </div>
        </LeaveGuardProvider>
      </MemberRouteMotionProvider>
    </MkMotionProvider>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <AppShellInner>{children}</AppShellInner>
    </Suspense>
  );
}
