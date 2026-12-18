'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AppIcon } from '@/components/app-icon';
import { Logo } from '@/components/logo';
import { isMemberNavActive } from '@/lib/member-nav';
import { cn } from '@/lib/utils/cn';
import shellStyles from './AppShell.module.css';

const LINKS = [
  { href: '/panel', label: 'Inicio', icon: 'layout-dashboard' },
  { href: '/semana', label: 'Semana', icon: 'calendar' },
  { href: '/planes', label: 'Planes', icon: 'layout-grid' },
  { href: '/explorar', label: 'Mi vida', icon: 'brain' },
  { href: '/proposito', label: 'Mi dirección', icon: 'compass' },
  { href: '/memoria', label: 'Mi recorrido', icon: 'fingerprint' },
  { href: '/perfil', label: 'Perfil Maestro', icon: 'target' },
  { href: '/cuenta', label: 'Cuenta', icon: 'user-check' },
] as const;

type SideLink = { href: string; label: string; icon: (typeof LINKS)[number]['icon']; externalNote?: string };

export function MemberSideNav({
  links = LINKS,
  activePath,
  pendingHref,
  onNavigateStart,
  onSelect,
}: {
  links?: readonly SideLink[];
  activePath?: string;
  pendingHref?: string | null;
  onNavigateStart?: (href: string) => void;
  onSelect?: (href: string) => boolean;
} = {}) {
  const pathname = usePathname();
  const currentPath = activePath ?? pathname;
  const pendingPath = pendingHref ? pendingHref.split('?')[0] : null;
  return (
    <aside className="mk-side-nav">
      <Logo
        href="/panel"
        size="sm"
        mark="brand"
        markOnly
        onClick={(event) => {
          if (onSelect?.('/panel')) {
            event.preventDefault();
            return;
          }
          if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
            onNavigateStart?.('/panel');
          }
        }}
      />
      <nav aria-label="Navegación principal">
        {links.map((link) => {
          const active = isMemberNavActive(currentPath, link.href);
          const pending = Boolean(pendingPath && isMemberNavActive(pendingPath, link.href) && !active);
          return (
            <Link
              key={link.href}
              href={link.href}
              className={cn(shellStyles.sideNavLink, active && 'is-active', pending && shellStyles.sideNavPending)}
              aria-current={active ? 'page' : undefined}
              aria-busy={pending || undefined}
              aria-label={link.externalNote ? `${link.label}. ${link.externalNote}` : undefined}
              onClick={(event) => {
                if (onSelect?.(link.href)) {
                  event.preventDefault();
                  return;
                }
                if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) {
                  onNavigateStart?.(link.href);
                }
              }}
            >
              {active || pending ? <span className={shellStyles.sideNavIndicator} aria-hidden="true" /> : null}
              <AppIcon name={link.icon} size={16} />
              <span>
                {link.label}
                {link.externalNote ? <small>{link.externalNote}</small> : null}
              </span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
