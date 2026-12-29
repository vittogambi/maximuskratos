import type { MouseEvent } from 'react';

const MEMBER_SHELL_PREFIXES = [
  '/panel',
  '/semana',
  '/planes',
  '/disenar',
  '/explorar',
  '/proposito',
  '/memoria',
  '/reevaluar',
  '/cuenta',
  '/ambito',
] as const;

export function isMemberShellPath(pathname: string): boolean {
  return MEMBER_SHELL_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/** Explorar uses the Mi vida chrome. Reevaluation is a nested task outside that shell. */
export function isMiVidaTabPath(pathname: string): boolean {
  const path = pathname.split('?')[0] ?? pathname;
  return path === '/explorar';
}

/** Active state for member shell nav (sidebar, tabs, Más). */
export function isMemberNavActive(pathname: string, href: string): boolean {
  if (pathname === href) return true;
  switch (href) {
    case '/memoria':
      return pathname.startsWith('/memoria');
    case '/explorar':
      return (
        pathname.startsWith('/explorar') ||
        pathname.startsWith('/ambito/') ||
        pathname.startsWith('/reevaluar')
      );
    case '/panel':
      return false;
    case '/planes':
      return pathname.startsWith('/planes') || pathname.startsWith('/disenar');
    case '/semana':
      return pathname.startsWith('/semana');
    case '/disenar':
      return pathname.startsWith('/disenar');
    case '/proposito':
      return pathname.startsWith('/proposito') || pathname.startsWith('/ikigai');
    case '/cuenta':
      return pathname === '/cuenta' || pathname.startsWith('/cuenta/');
    default:
      return pathname.startsWith(`${href}/`);
  }
}

/** Shell nav links: instant chrome feedback, then transition navigation (keeps prior screen until the route is ready). */
export function handleMemberNavClick(
  event: MouseEvent<HTMLAnchorElement>,
  href: string,
  opts: {
    onNavigate?: (href: string) => void;
    onSelect?: (href: string) => boolean;
    beforeNavigate?: () => void;
  },
): void {
  if (event.defaultPrevented) return;
  if (opts.onSelect?.(href)) {
    event.preventDefault();
    return;
  }
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
  if (!opts.onNavigate) return;
  event.preventDefault();
  opts.beforeNavigate?.();
  opts.onNavigate(href);
}
