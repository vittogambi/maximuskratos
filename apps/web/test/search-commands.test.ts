import { describe, expect, it } from 'vitest';
import { filterCommands, resolveCommandHref } from '@/features/search/command-registry';

const openCtx = { foundationAllowed: true, draftPlanHref: '/disenar/plan-1' };
const blockedCtx = { foundationAllowed: false, draftPlanHref: null };

describe('registro de búsqueda', () => {
  it('encuentra registrar sin exigir acentos', () => {
    const hits = filterCommands('reflexion', openCtx);
    expect(hits.some((command) => command.id === 'write-reflection')).toBe(true);
  });

  it('oculta destinos de miembros si Fundación no está confirmada', () => {
    const hits = filterCommands('', blockedCtx);
    expect(hits.some((command) => command.id === 'nav-week')).toBe(false);
    expect(hits.some((command) => command.id === 'foundation')).toBe(true);
    expect(hits.some((command) => command.id === 'help-routine-week')).toBe(true);
  });

  it('ofrece continuar diseño solo cuando hay borrador', () => {
    expect(filterCommands('continuar', openCtx).some((command) => command.id === 'continue-design')).toBe(true);
    expect(filterCommands('continuar', { foundationAllowed: true, draftPlanHref: null }).some((command) => command.id === 'continue-design')).toBe(false);
    expect(resolveCommandHref(filterCommands('continuar', openCtx).find((command) => command.id === 'continue-design')!, openCtx)).toBe('/disenar/plan-1');
  });

  it('ofrece exportar calendario solo con Fundación confirmada', () => {
    expect(filterCommands('exportar', openCtx).some((command) => command.id === 'export-calendar')).toBe(true);
    expect(filterCommands('exportar', blockedCtx).some((command) => command.id === 'export-calendar')).toBe(false);
  });

  it('no inventa resultados', () => {
    expect(filterCommands('zzzz-no-existe', openCtx)).toEqual([]);
  });
});
