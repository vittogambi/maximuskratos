'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { freezeRouteFrame, SettledRouteFrame } from '@/components/app-shell/SettledRouteFrame';
import { scrollRouteTop } from '@/lib/scroll-route-top';
import { useEffect, useLayoutEffect, useState, useTransition, type ReactNode } from 'react';
import { Logo } from '@/components/logo';
import { AppIcon } from '@/components/app-icon';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { isAdminRole, isSuperAdminRole, shortRoleLabel } from '@/lib/auth/roles';
import { UnsavedChangesProvider, useUnsavedChanges } from '@/features/admin/unsaved-changes';
import { Badge, BottomSheet, Button, ButtonLink } from '@/components/ui';
import styles from './admin-shell.module.css';

export type AdminNavItem = {
  href: string;
  label: string;
  icon: 'layout-dashboard' | 'users' | 'shield' | 'mail' | 'layout-grid' | 'user-check' | 'activity' | 'book-open';
  exact?: boolean;
};

const OPERATION_NAV: readonly AdminNavItem[] = [
  { href: '/admin', label: 'Resumen', icon: 'layout-dashboard', exact: true },
  { href: '/admin/users', label: 'Miembros', icon: 'users' },
  { href: '/admin/alertas', label: 'Alertas', icon: 'shield' },
  { href: '/admin/leads', label: 'Contactos', icon: 'mail' },
  { href: '/admin/planes', label: 'Catálogo', icon: 'layout-grid' },
];

const SUPER_ADMIN_NAV: readonly AdminNavItem[] = [
  { href: '/admin/acceso-beta', label: 'Acceso beta', icon: 'user-check' },
  { href: '/admin/operadores', label: 'Operadores', icon: 'user-check' },
  { href: '/admin/auditoria', label: 'Auditoría', icon: 'book-open' },
  { href: '/admin/sistema', label: 'Sistema', icon: 'activity' },
];

const MOBILE_PRIMARY = OPERATION_NAV.slice(0, 4);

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
  const [navPending, startNavTransition] = useTransition();

  useLayoutEffect(() => {
    if (status === 'guest') {
      router.replace('/login');
    }
  }, [status, router]);

  useEffect(() => {
    if (status === 'loading' || status === 'guest') return;
    if (!isAdminRole(user?.role)) {
      router.replace('/');
    }
  }, [status, user, router]);

  useEffect(() => {
    setMoreOpen(false);
    scrollRouteTop();
  }, [pathname]);

  const ready = status === 'loading' || (status === 'authenticated' && isAdminRole(user?.role));
  const isSuper = isSuperAdminRole(user?.role);
  const email = user?.email ?? '';
  const superNav = isSuper ? SUPER_ADMIN_NAV : [];
  const mobileMore = [...OPERATION_NAV.slice(4), ...superNav];

  async function handleLogout() {
    if (loggingOut) return;
    if (!tryLeave(() => void runLogout())) return;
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

  function navigateAdmin(href: string) {
    if (pathname === href) return;
    freezeRouteFrame();
    startNavTransition(() => router.push(href));
  }

  function guardClick(href: string, event: { preventDefault: () => void }) {
    if (pathname === href) return;
    if (!tryNavigate(href)) {
      event.preventDefault();
      return;
    }
    event.preventDefault();
    navigateAdmin(href);
  }

  if (status === 'guest') return null;

  if (!ready) {
    return (
      <div className={`admin-shell ${styles.shell}`}>
        <div className={`admin-body admin-body--centered ${styles.body}`}>
          <div className="admin-loading">
            <span className="auth-spinner" aria-hidden="true" />
            <p>Verificando acceso…</p>
          </div>
        </div>
      </div>
    );
  }

  const isActive = (item: AdminNavItem) =>
    item.exact ? pathname === item.href : pathname.startsWith(item.href);

  return (
    <div className={`admin-shell ${styles.shell}`}>
      <aside className={`admin-sidebar ${styles.sidebar}`} aria-label="Navegación administrativa">
        <div className={styles.sidebarInner}>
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
            <div className={styles.navGroup}>
              <p className={styles.navHeading}>Operación</p>
              {OPERATION_NAV.map((item) => {
                const active = isActive(item);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`admin-sidebar__link${active ? ' is-active' : ''}`}
                    aria-current={active ? 'page' : undefined}
                    onClick={(event) => guardClick(item.href, event)}
                  >
                    <AppIcon name={item.icon} size={17} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>

            {superNav.length > 0 ? (
              <div className={styles.navGroup}>
                <p className={styles.navHeading}>Administración</p>
                {superNav.map((item) => {
                  const active = isActive(item);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`admin-sidebar__link${active ? ' is-active' : ''}`}
                      aria-current={active ? 'page' : undefined}
                      onClick={(event) => guardClick(item.href, event)}
                    >
                      <AppIcon name={item.icon} size={17} />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            ) : null}
          </nav>

          <div className="admin-sidebar__footer">
            <div className={styles.footerIdentity}>
              <p className={styles.footerEmail} title={email}>
                {email}
              </p>
              <div>
                <Badge variant="admin">{shortRoleLabel(user?.role)}</Badge>
              </div>
            </div>
            <div className={styles.footerActions}>
              <ButtonLink href="/" variant="ghost" onClick={(event) => guardClick('/', event)}>
                <AppIcon name="globe" size={14} />
                Ver sitio web
              </ButtonLink>
              <Button
                variant="ghost"
                onClick={handleLogout}
                loading={loggingOut}
                loadingLabel="Cerrando sesión…"
              >
                <AppIcon name="log-out" size={14} />
                Cerrar sesión
              </Button>
            </div>
          </div>
        </div>
      </aside>

      <div className={`admin-body ${styles.body}`}>
        <header className="admin-mobile-bar">
          <Logo
            href="/admin"
            size="md"
            hideTagline
            mark="brand"
            className="admin-sidebar__logo"
            onClick={(event) => guardClick('/admin', event)}
          />
          <Badge variant="admin">{shortRoleLabel(user?.role)}</Badge>
        </header>

        <main key={user?.id ?? 'admin'} className={`admin-main ${styles.main}`}>
          <SettledRouteFrame locationKey={pathname} pending={navPending}>
            {children}
          </SettledRouteFrame>
        </main>

        <nav className={styles.tabbar} aria-label="Navegación administrativa móvil">
          {MOBILE_PRIMARY.map((item) => {
            const active = isActive(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={styles.tab}
                aria-current={active ? 'page' : undefined}
                onClick={(event) => guardClick(item.href, event)}
              >
                <AppIcon name={item.icon} size={19} />
                <span>{item.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            className={
              moreOpen || mobileMore.some(isActive)
                ? `${styles.tab} ${styles.tabActive}`
                : styles.tab
            }
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((open) => !open)}
          >
            <AppIcon name={moreOpen ? 'x' : 'menu'} size={19} />
            <span>Más</span>
          </button>
        </nav>

        <BottomSheet
          open={moreOpen}
          onOpenChange={setMoreOpen}
          title="Más secciones"
          description={`${email} · ${shortRoleLabel(user?.role)}`}
          actions={
            <Button block onClick={() => setMoreOpen(false)}>
              Cerrar menú
            </Button>
          }
        >
          <div className={styles.sheetNav}>
            {mobileMore.map((item) => (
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
              Ver sitio web
            </ButtonLink>
            <Button
              variant="ghost"
              block
              onClick={handleLogout}
              loading={loggingOut}
              loadingLabel="Cerrando sesión…"
            >
              <AppIcon name="log-out" size={18} />
              Cerrar sesión
            </Button>
          </div>
        </BottomSheet>
      </div>
    </div>
  );
}
