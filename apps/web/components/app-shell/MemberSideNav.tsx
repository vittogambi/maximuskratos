'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AppIcon } from '@/components/app-icon';
import { Logo } from '@/components/logo';
import { MkIcon, type MkIconConcept } from '@/components/ui/MkIcon';
import { isMemberNavActive } from '@/lib/member-nav';
import { cn } from '@/lib/utils/cn';
import shellStyles from './AppShell.module.css';

const LINKS: readonly { href: string; label: string; concept: MkIconConcept }[] = [
  { href: '/panel', label: 'Inicio', concept: 'nav.inicio' },
  { href: '/semana', label: 'Semana', concept: 'tool.semana' },
  { href: '/planes', label: 'Planes', concept: 'nav.planes' },
  { href: '/explorar', label: 'Mi vida', concept: 'nav.mi_vida' },
  { href: '/proposito', label: 'Mi dirección', concept: 'tool.direccion' },
  { href: '/memoria', label: 'Mi recorrido', concept: 'nav.recorrido' },
  { href: '/perfil', label: 'Perfil Maestro', concept: 'tool.perfil' },
  { href: '/cuenta', label: 'Cuenta', concept: 'nav.cuenta' },
];

type SideLink = { href: string; label: string; concept?: MkIconConcept; icon?: string; externalNote?: string };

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
              {link.concept ? (
                <MkIcon concept={link.concept} size={17} />
              ) : link.icon ? (
                <AppIcon name={link.icon} size={17} />
              ) : null}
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
