'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition, type ReactNode, Suspense } from 'react';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { isAdminRole } from '@/lib/auth/roles';
import { AppTopBar } from './AppTopBar';
import { BottomTabBar } from './BottomTabBar';
import { MemberSideNav } from './MemberSideNav';
import { ScrollMemory } from './ScrollMemory';
import { LeaveGuardProvider } from './LeaveGuard';
import { MkMotionProvider } from '@/components/motion/MkMotion';
import { MemberRouteMotionProvider } from '@/components/motion/member-route-motion';
import { isMemberShellPath, isMiVidaTabPath } from '@/lib/member-nav';
import { freezeRouteFrame, SettledRouteFrame } from '@/components/app-shell/SettledRouteFrame';
import { warmMemberSections } from '@/lib/warm-member-sections';
import { GlobalSearch } from '@/features/search/GlobalSearch';
import { canUseMemberProduct } from '@/lib/member-access';
import { enterPortal, exitPortal, isDomainPath, shouldExitPortal } from '@/lib/portal-transition';
import { getAccessToken } from '@/lib/auth/auth-storage';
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
  const { status, user } = useAuthSession();
  const member = canUseMemberProduct(user) || status === 'loading';
  const stage = pathname === '/panel';
  const flow = pathname.startsWith('/semana/organizar');
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const pendingTimerRef = useRef<number | null>(null);
  const [navPending, startNavTransition] = useTransition();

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
      const currentPath = currentLocationKey.split('?')[0] ?? currentLocationKey;
      const targetPath = target.split('?')[0] ?? target;
      if (!(isMiVidaTabPath(currentPath) && isMiVidaTabPath(targetPath))) {
        freezeRouteFrame();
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

  const navigateMember = useCallback(
    (href: string) => {
      const target = normalizeNavTarget(href);
      if (target === currentLocationKey) {
        clearPendingNav();
        return;
      }
      beginNav(href);
      startNavTransition(() => {
        router.push(href);
      });
    },
    [beginNav, clearPendingNav, currentLocationKey, router],
  );

  // Pending tab indicator stays until the transition finishes (URL can update before the new tree is ready).
  useEffect(() => {
    if (navPending) return;
    clearPendingNav();
  }, [currentLocationKey, navPending, clearPendingNav]);

  useEffect(() => {
    const onRecover = () => {
      const nextPath = window.location.pathname;
      if (!(isMiVidaTabPath(pathname) && isMiVidaTabPath(nextPath))) {
        freezeRouteFrame();
      }
      clearPendingNav();
    };
    window.addEventListener('popstate', onRecover);
    document.addEventListener('visibilitychange', onRecover);
    return () => {
      window.removeEventListener('popstate', onRecover);
      document.removeEventListener('visibilitychange', onRecover);
      if (pendingTimerRef.current !== null) {
        window.clearTimeout(pendingTimerRef.current);
      }
    };
  }, [clearPendingNav, pathname]);

  useLayoutEffect(() => {
    if (status !== 'guest') return;
    router.replace('/login');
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
        return;
      }
      if (isMemberShellPath(path) && isMemberShellPath(window.location.pathname)) {
        const href = anchor.getAttribute('href');
        if (!href || href.startsWith('http')) return;
        const target = normalizeNavTarget(href);
        if (target === currentLocationKey) return;
        event.preventDefault();
        event.stopPropagation();
        navigateMember(href);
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
  }, [router, currentLocationKey, navigateMember]);

  useEffect(() => {
    if (status === 'loading') return;
    if (status === 'guest') return;
    if (isAdminRole(user?.role)) router.replace('/admin');
  }, [status, user, router]);

  useEffect(() => {
    if (status !== 'authenticated') return;
    for (const href of ['/panel', '/semana', '/disenar', '/planes', '/explorar', '/proposito', '/memoria', '/cuenta']) {
      router.prefetch(href);
    }
    const token = getAccessToken();
    if (token && user?.id) warmMemberSections(token, user.id);
  }, [status, router, user?.id]);

  if (status === 'guest' || isAdminRole(user?.role)) {
    return null;
  }

  const surfaceFamily: 'operational' | 'contemplative' | 'immersive' =
    pathname.startsWith('/explorar') || pathname.startsWith('/reevaluar') || pathname.startsWith('/proposito') || pathname.startsWith('/memoria')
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
              <MemberSideNav pendingHref={pendingHref} onMemberNavigate={navigateMember} />
            </div>
            <div className="mk-app-main">
              <AppTopBar />
              <main className="mk-app-content">
                <SettledRouteFrame
                  className={styles.routeFrame}
                  locationKey={currentLocationKey}
                  pending={navPending}
                >
                  {children}
                </SettledRouteFrame>
              </main>
              <BottomTabBar pendingHref={pendingHref} onMemberNavigate={navigateMember} />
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
    <Suspense
      fallback={
        <div data-mk-surface="member" className="mk-app-shell mk-app-shell--flat">
          <div className="mk-app-main">
            <AppTopBar />
            <main className="mk-app-content" />
            <BottomTabBar />
          </div>
        </div>
      }
    >
      <AppShellInner>{children}</AppShellInner>
    </Suspense>
  );
}
