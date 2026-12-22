/** Active state for member shell nav (sidebar, tabs, Más). */
export function isMemberNavActive(pathname: string, href: string): boolean {
  if (pathname === href) return true;
  switch (href) {
    case '/perfil':
      return pathname.startsWith('/perfil');
    case '/memoria':
      return pathname.startsWith('/memoria');
    case '/explorar':
      return pathname.startsWith('/explorar') || pathname.startsWith('/ambito/');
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
