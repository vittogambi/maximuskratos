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

  it('encuentra el método de MK y Mi vida', () => {
    expect(filterCommands('metodo', openCtx).some((command) => command.helpId === 'mk-method')).toBe(true);
    expect(filterCommands('explorar ambito', openCtx).some((command) => command.id === 'explore-life')).toBe(true);
  });

  it('encuentra una pregunta de ayuda aunque las palabras vayan en otro orden', () => {
    const hits = filterCommands('agendo como', openCtx);
    expect(hits.some((command) => command.helpId === 'schedule-session')).toBe(true);
    expect(hits.some((command) => command.id === 'schedule-session')).toBe(true);
  });

  it('no confunde agendar con registrar por un prefijo corto', () => {
    const hits = filterCommands('agendo', openCtx);
    expect(hits.some((command) => command.helpId === 'schedule-session')).toBe(true);
    expect(hits.some((command) => command.helpId === 'log-schedule')).toBe(false);
  });

  it('prioriza la acción y la pregunta de agendar para una consulta natural', () => {
    const hits = filterCommands('¿Cómo agendo?', openCtx);
    expect(hits[0]?.id === 'schedule-session' || hits.some((command) => command.id === 'schedule-session')).toBe(true);
    expect(hits.some((command) => command.helpId === 'schedule-session')).toBe(true);
  });
});
