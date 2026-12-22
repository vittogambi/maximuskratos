'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronLeft, Search } from 'lucide-react';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { Logo } from '@/components/logo';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { openGlobalSearch } from '@/features/search/GlobalSearch';
import styles from './AppTopBar.module.css';

type BackAction = { href: string; label: string };

function resolveContextualBack(pathname: string): BackAction | null {
  if (/^\/planes\/[^/]+$/.test(pathname)) return { href: '/planes', label: 'Planes' };
  if (/^\/planes\/[^/]+\/(logro|mantener|preparar)$/.test(pathname)) {
    const planId = pathname.split('/')[2];
    return { href: `/planes/${planId}`, label: 'Ficha del plan' };
  }
  if (pathname === '/semana/revision' || pathname === '/semana/organizacion' || pathname === '/semana/ajustar') {
    return { href: '/semana', label: 'Semana' };
  }
  if (pathname === '/cuenta/membresia' || pathname === '/cuenta/notificaciones') {
    return { href: '/cuenta', label: 'Cuenta' };
  }
  return null;
}

export function AppTopBar() {
  const pathname = usePathname();
  const { user } = useAuthSession();
  const initial = user?.email?.[0]?.toUpperCase() ?? 'M';
  const back = resolveContextualBack(pathname);
  const onAccount = pathname === '/cuenta';

  return (
    <header className={`mk-top-bar ${styles.contextual}`}>
      <div className={styles.leading}>
        {back ? (
          <Link href={back.href} className={styles.backLink}>
            <ChevronLeft size={18} aria-hidden="true" />
            <span>{back.label}</span>
          </Link>
        ) : (
          <span className={styles.brand}>
            <Logo href="/panel" size="sm" mark="brand" markOnly className="mk-top-bar__logo" />
          </span>
        )}
      </div>
      <div className="mk-top-bar__tools">
        <button
          type="button"
          className={styles.searchBtn}
          aria-label="Buscar"
          onClick={() => openGlobalSearch()}
        >
          <Search size={18} aria-hidden="true" />
          <span className={styles.searchHint}>Buscar</span>
        </button>
        <NotificationBell />
        {onAccount ? null : (
          <Link href="/cuenta" className="mk-top-bar__avatar" aria-label="Cuenta">
            {initial}
          </Link>
        )}
      </div>
    </header>
  );
}
