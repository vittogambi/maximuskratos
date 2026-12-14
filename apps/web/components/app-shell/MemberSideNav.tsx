'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AppIcon } from '@/components/app-icon';
import { Logo } from '@/components/logo';
import { isMemberNavActive } from '@/lib/member-nav';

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
  onSelect,
}: {
  links?: readonly SideLink[];
  activePath?: string;
  onSelect?: (href: string) => boolean;
} = {}) {
  const pathname = usePathname();
  const currentPath = activePath ?? pathname;
  return (
    <aside className="mk-side-nav">
      <Logo
        href="/panel"
        size="sm"
        mark="brand"
        markOnly
        onClick={(event) => {
          if (onSelect?.('/panel')) event.preventDefault();
        }}
      />
      <nav aria-label="Navegación principal">
        {links.map((link) => {
          const active = isMemberNavActive(currentPath, link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              className={active ? 'is-active' : undefined}
              aria-current={active ? 'page' : undefined}
              aria-label={link.externalNote ? `${link.label}. ${link.externalNote}` : undefined}
              onClick={(event) => {
                if (onSelect?.(link.href)) event.preventDefault();
              }}
            >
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
