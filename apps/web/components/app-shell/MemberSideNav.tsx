'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AppIcon } from '@/components/app-icon';
import { Logo } from '@/components/logo';
import { MkIcon, type MkIconConcept } from '@/components/ui/MkIcon';
import { handleMemberNavClick, isMemberNavActive } from '@/lib/member-nav';
import { cn } from '@/lib/utils/cn';
import { MEMBER_NAV_DESKTOP } from './member-nav-items';
import shellStyles from './AppShell.module.css';

const LINKS = MEMBER_NAV_DESKTOP;

type SideLink = { href: string; label: string; concept?: MkIconConcept; icon?: string; externalNote?: string };

export function MemberSideNav({
  links = LINKS,
  activePath,
  pendingHref,
  onMemberNavigate,
  onSelect,
}: {
  links?: readonly SideLink[];
  activePath?: string;
  pendingHref?: string | null;
  onMemberNavigate?: (href: string) => void;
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
        onClick={(event) => handleMemberNavClick(event, '/panel', { onSelect, onNavigate: onMemberNavigate })}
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
              onClick={(event) => handleMemberNavClick(event, link.href, { onSelect, onNavigate: onMemberNavigate })}
            >
              {active || pending ? <span className={shellStyles.sideNavIndicator} aria-hidden="true" /> : null}
              {link.concept ? (
                <MkIcon concept={link.concept} size={17} strokeWidth={active || pending ? 2 : 1.5} />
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
