'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { Logo } from '@/components/logo';
import { AppIcon } from '@/components/app-icon';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { isAdminRole } from '@/lib/auth/roles';
import { UnsavedChangesProvider, useUnsavedChanges } from '@/features/admin/unsaved-changes';
import { BottomSheet, Button, ButtonLink } from '@/components/ui';
import styles from './admin-shell.module.css';

const PRIMARY = [
  { href: '/admin', label: 'Resumen', icon: 'layout-dashboard', exact: true },
  { href: '/admin/users', label: 'Miembros', icon: 'users' },
  { href: '/admin/alertas', label: 'Alertas', icon: 'shield' },
  { href: '/admin/leads', label: 'Contactos', icon: 'mail' },
] as const;

const MORE = [
  { href: '/admin/planes', label: 'Catálogo', icon: 'layout-grid' },
] as const;

const NAV = [...PRIMARY, ...MORE] as const;

export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <UnsavedChangesProvider>
      <AdminShellInner>{children}</AdminShellInner>
    </UnsavedChangesProvider>
  );
}

function AdminShellInner({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { tryNavigate, tryLeave } = useUnsavedChanges();
  const { status, user, logout: sessionLogout } = useAuthSession();
  const [loggingOut, setLoggingOut] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  useLayoutEffect(() => {
    if (status === 'guest') {
      router.replace('/login');
    }
  }, [status, router]);

  useEffect(() => {
    if (status === 'loading') return;
    if (status === 'guest') return;
    if (!isAdminRole(user?.role)) {
      router.replace('/');
    }
  }, [status, user, router]);

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  const ready = status === 'authenticated' && isAdminRole(user?.role);
  const email = user?.email ?? '';

  async function handleLogout() {
    if (loggingOut) return;
    if (
      !tryLeave(() => {
        void runLogout();
      })
    ) {
      return;
    }
    await runLogout();
  }

  async function runLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await sessionLogout();
    } finally {
      setLoggingOut(false);
    }
  }

  function guardClick(href: string, event: { preventDefault: () => void }) {
    if (pathname === href) return;
    if (!tryNavigate(href)) event.preventDefault();
  }

  if (status === 'guest') {
    return null;
  }

  if (!ready) {
    return (
      <div className="admin-shell">
        <div className="admin-body admin-body--centered">
          <div className="admin-loading">
            <span className="auth-spinner" aria-hidden />
            <p>Verificando acceso…</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar" aria-label="Navegación admin">
        <div className="admin-sidebar__brand">
          <Logo
            href="/admin"
            size="md"
            hideTagline
            mark="brand"
            className="admin-sidebar__logo"
            onClick={(event) => guardClick('/admin', event)}
          />
        </div>

        <nav className="admin-sidebar__nav">
          {NAV.map((item) => {
            const active =
              'exact' in item && item.exact
                ? pathname === item.href
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`admin-sidebar__link${active ? ' is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={(event) => guardClick(item.href, event)}
              >
                <AppIcon name={item.icon} size={18} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="admin-sidebar__footer">
          <p className="admin-sidebar__user" title={email}>
            {email}
          </p>
          <div className={styles.footerActions}>
            <ButtonLink href="/" variant="ghost" onClick={(event) => guardClick('/', event)}>
              <AppIcon name="globe" size={14} />
              Sitio
            </ButtonLink>
            <Button variant="ghost" onClick={handleLogout} loading={loggingOut} loadingLabel="Cerrando sesión…">
              <AppIcon name="log-out" size={14} />
              Cerrar sesión
            </Button>
          </div>
        </div>
      </aside>

      <div className="admin-body">
        <header className="admin-mobile-bar">
          <Logo
            href="/admin"
            size="md"
            hideTagline
            mark="brand"
            className="admin-sidebar__logo"
            onClick={(event) => guardClick('/admin', event)}
          />
        </header>
        <main key={user?.id ?? 'admin'} className="admin-main">{children}</main>
        <nav className={styles.tabbar} aria-label="Admin móvil">
          {PRIMARY.map((item) => {
            const active = 'exact' in item && item.exact ? pathname === item.href : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={styles.tab}
                aria-current={active ? 'page' : undefined}
                onClick={(event) => guardClick(item.href, event)}
              >
                <AppIcon name={item.icon} size={20} />
                <span>{item.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            className={
              moreOpen || MORE.some((item) => pathname.startsWith(item.href))
                ? `${styles.tab} ${styles.tabActive}`
                : styles.tab
            }
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((open) => !open)}
          >
            <AppIcon name={moreOpen ? 'x' : 'menu'} size={20} />
            <span>Más</span>
          </button>
        </nav>
        <BottomSheet
          open={moreOpen}
          onOpenChange={setMoreOpen}
          title="Más secciones"
          actions={
            <Button block onClick={() => setMoreOpen(false)}>
              Cerrar menú
            </Button>
          }
        >
          <div className={styles.sheetNav}>
            {MORE.map((item) => (
              <ButtonLink
                key={item.href}
                href={item.href}
                variant="ghost"
                block
                onClick={(event) => {
                  setMoreOpen(false);
                  guardClick(item.href, event);
                }}
              >
                <AppIcon name={item.icon} size={18} />
                <span>{item.label}</span>
              </ButtonLink>
            ))}
            <ButtonLink
              href="/"
              variant="ghost"
              block
              onClick={(event) => {
                setMoreOpen(false);
                guardClick('/', event);
              }}
            >
              <AppIcon name="globe" size={18} />
              Sitio
            </ButtonLink>
            <Button variant="ghost" block onClick={handleLogout} loading={loggingOut} loadingLabel="Cerrando sesión…">
              <AppIcon name="log-out" size={18} />
              Cerrar sesión
            </Button>
          </div>
        </BottomSheet>
      </div>
    </div>
  );
}
