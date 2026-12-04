'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useLayoutEffect, type ReactNode, Suspense } from 'react';
import { useAuthSession } from '@/components/auth-session-provider';
import { AppTopBar } from './AppTopBar';
import { BottomTabBar } from './BottomTabBar';
import { MemberSideNav } from './MemberSideNav';
import { ScrollMemory } from './ScrollMemory';
import { LeaveGuardProvider } from './LeaveGuard';
import { canUseMemberProduct } from '@/lib/member-access';
import { enterPortal, exitPortal, isDomainPath, shouldExitPortal } from '@/lib/portal-transition';
import { shouldOpenWelcome } from '@/lib/welcome';
import '@/styles/human-mastery.css';

function AppShellInner({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { status, user } = useAuthSession();
  const member = canUseMemberProduct(user);
  const stage = pathname === '/panel';
  const flow = pathname.startsWith('/semana/organizar');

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
    if (user?.role === 'ADMIN') router.replace('/admin');
  }, [status, user, router]);

  const holdWelcome = Boolean(
    status === 'authenticated' &&
      user &&
      pathname === '/panel' &&
      user.welcome?.status === 'unseen' &&
      shouldOpenWelcome(user.welcome, user.id),
  );

  useLayoutEffect(() => {
    if (!holdWelcome) return;
    router.replace('/bienvenida');
  }, [holdWelcome, router]);

  useEffect(() => {
    if (status !== 'authenticated') return;
    for (const href of ['/panel', '/semana', '/disenar', '/planes', '/proposito', '/memoria', '/cuenta']) {
      router.prefetch(href);
    }
  }, [status, router]);

  if (status === 'loading' || holdWelcome) {
    return (
      <div className="mk-app-shell">
        <div className="mk-app-loading">
          <span className="auth-spinner" aria-hidden />
        </div>
      </div>
    );
  }

  if (status === 'guest' || user?.role === 'ADMIN') {
    return null;
  }

  return (
    <LeaveGuardProvider>
      <ScrollMemory />
      <div
        data-mk-surface="member"
        className={['mk-app-shell', member ? 'mk-app-shell--flat' : '', stage ? 'mk-app-shell--stage' : '', flow ? 'mk-app-shell--flow' : ''].filter(Boolean).join(' ')}
      >
        <MemberSideNav />
        <div className="mk-app-main">
          <AppTopBar />
          <main className="mk-app-content">
            {children}
          </main>
          <BottomTabBar />
        </div>
      </div>
    </LeaveGuardProvider>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <AppShellInner>{children}</AppShellInner>
    </Suspense>
  );
}
