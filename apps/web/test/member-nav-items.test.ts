import { describe, expect, it } from 'vitest';
import { MEMBER_NAV_DESKTOP, MEMBER_NAV_MORE, MEMBER_NAV_PRIMARY } from '@/components/app-shell/member-nav-items';
import { MK_ICON_REGISTRY } from '@/components/ui/MkIcon';

describe('iconos del shell de miembros', () => {
  it('usa el mismo concepto en móvil y escritorio para cada destino compartido', () => {
    const desktop = new Map(MEMBER_NAV_DESKTOP.map((item) => [item.href, item.concept]));
    for (const item of [...MEMBER_NAV_PRIMARY, ...MEMBER_NAV_MORE.filter((entry) => entry.href !== '/disenar')]) {
      expect(desktop.get(item.href)).toBe(item.concept);
    }
  });

  it('asigna a Planes y Mi recorrido el icono de su acción', () => {
    expect(MK_ICON_REGISTRY['nav.planes'].Icon).toBe(MK_ICON_REGISTRY['tool.planes'].Icon);
    expect(MK_ICON_REGISTRY['nav.recorrido'].Icon).toBe(MK_ICON_REGISTRY['tool.recorrido'].Icon);
  });

  it('expone Mi vida como destino sin ruta de perfil maestro', () => {
    expect(MEMBER_NAV_DESKTOP.some((item) => item.href === '/perfil')).toBe(false);
    expect(MEMBER_NAV_MORE.some((item) => item.href === '/perfil')).toBe(false);
    expect(MEMBER_NAV_DESKTOP.some((item) => item.href === '/explorar')).toBe(true);
  });
});
