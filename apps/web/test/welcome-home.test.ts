/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import type { MatrixRow } from '@/lib/journey-api';
import {
  applyLifeWeekEntry,
  freshAlternatives,
  freshPrimary,
  homePattern,
  homeToolAlternatives,
  lifeHomeWeekAction,
  matrixAddsContext,
} from '@/lib/home-composition';
import {
  clearAllWelcomePasses,
  needsIntroduction,
  shouldHoldWelcomeOnHome,
  shouldOpenWelcome,
  writeWelcomePass,
  type WelcomeState,
} from '@/lib/welcome';

function row(partial: Partial<MatrixRow> = {}): MatrixRow {
  return {
    territory: 'MENTALIDAD',
    label: 'Mentalidad',
    discover: { state: 'NOT_STARTED', settled: 0, required: 10, exceptionCount: 0 },
    planCount: 0,
    plan: null,
    ...partial,
  };
}

const empty = [
  row({ territory: 'MENTALIDAD', label: 'Mentalidad' }),
  row({ territory: 'RELACIONES', label: 'Relaciones' }),
  row({ territory: 'FINANZAS', label: 'Finanzas' }),
  row({ territory: 'SALUD_FISICA', label: 'Salud física' }),
];

describe('composición progresiva de Inicio', () => {
  it('cuenta nueva: no abre la matriz y ofrece intención + alternativas con IKIGAI separado de Dirección', () => {
    expect(homePattern(empty, null, null)).toBe('fresh');
    expect(matrixAddsContext('fresh', empty)).toBe(false);
    expect(freshPrimary(null).label).toBe('Organizar mi semana');
    expect(freshPrimary('change').href).toBe('/disenar');
    expect(freshPrimary('know').href).toBe('/explorar');
    expect(freshPrimary('direction').href).toBe('/proposito');

    const alts = freshAlternatives('organize');
    expect(alts.some((item) => item.href === '/ikigai/empezar')).toBe(true);
    expect(alts.some((item) => item.href === '/proposito')).toBe(true);
    expect(alts.some((item) => item.href === '/semana/organizar')).toBe(false);
  });

  it('reemplaza Organizar por Ver mi semana solo con Life confirmado', () => {
    expect(lifeHomeWeekAction({ lifeEnabled: false, loading: false, foundationConfirmed: true })).toEqual({
      href: '/semana/organizar',
      label: 'Organizar mi semana',
    });
    expect(lifeHomeWeekAction({ lifeEnabled: true, loading: true, foundationConfirmed: false })).toBeNull();
    expect(lifeHomeWeekAction({ lifeEnabled: true, loading: false, foundationConfirmed: true })).toEqual({
      href: '/semana',
      label: 'Ver mi semana',
    });
    const mapped = applyLifeWeekEntry(freshPrimary('organize'), {
      href: '/semana',
      label: 'Ver mi semana',
    });
    expect(mapped?.href).toBe('/semana');
    expect(mapped?.label).toBe('Ver mi semana');
    expect(mapped?.title).toBe('Tu semana ya está organizada.');
    expect(mapped?.kicker).toBe('Tu rutina habitual');
  });

  it('semana en preparación, borrador único, diagnóstico parcial único, plan pausado o dirección única son inicio temprano sin matriz', () => {
    expect(homePattern(empty, { draftOpen: true, primaryEntry: 'resume_draft' }, null)).toBe('early');
    expect(matrixAddsContext('early', empty)).toBe(false);

    const draft = [
      row({
        planCount: 1,
        plan: { id: 'd', title: 'Borrador', stage: 'PREPARING', isFocus: true, nextOccasion: null, week: null },
      }),
      row({ territory: 'FINANZAS', label: 'Finanzas' }),
    ];
    expect(homePattern(draft, null, null)).toBe('early');
    expect(matrixAddsContext('early', draft)).toBe(false);

    const singlePartial = [
      row({ discover: { state: 'PARTIAL', settled: 3, required: 10, exceptionCount: 0 } }),
      row({ territory: 'FINANZAS', label: 'Finanzas' }),
    ];
    expect(homePattern(singlePartial, null, null)).toBe('early');
    expect(matrixAddsContext('early', singlePartial)).toBe(false);

    const paused = [
      row({
        planCount: 1,
        plan: { id: 'p', title: 'Pausado', stage: 'PAUSED', isFocus: true, nextOccasion: null, week: null },
      }),
      row({ territory: 'FINANZAS', label: 'Finanzas' }),
    ];
    expect(homePattern(paused, null, null)).toBe('early');
    expect(matrixAddsContext('early', paused)).toBe(false);

    expect(homePattern(empty, null, 'Quiero ordenar el trabajo')).toBe('early');
    expect(matrixAddsContext('early', empty)).toBe(false);
  });

  it('diagnóstico parcial en dos ámbitos o diagnóstico completo abre la matriz porque aporta vista transversal', () => {
    const twoPartials = [
      row({ discover: { state: 'PARTIAL', settled: 2, required: 10, exceptionCount: 0 } }),
      row({
        territory: 'FINANZAS',
        label: 'Finanzas',
        discover: { state: 'PARTIAL', settled: 1, required: 10, exceptionCount: 0 },
      }),
    ];
    expect(homePattern(twoPartials, null, null)).toBe('early');
    expect(matrixAddsContext('early', twoPartials)).toBe(true);

    const complete = empty.map((item) => ({
      ...item,
      discover: { state: 'EXPLORED' as const, settled: 10, required: 10, exceptionCount: 0 },
    }));
    expect(matrixAddsContext(homePattern(complete, null, null), complete)).toBe(true);
  });

  it('semana confirmada o un plan activo aislado es uso cotidiano sin matriz forzada', () => {
    expect(homePattern(empty, { currentWeekOrganized: true }, null)).toBe('daily');
    expect(matrixAddsContext('daily', empty)).toBe(false);

    const active = [
      row({
        planCount: 1,
        plan: { id: 'a', title: 'Activo', stage: 'ACTIVE', isFocus: true, nextOccasion: null, week: null },
      }),
    ];
    expect(homePattern(active, null, null)).toBe('daily');
    expect(matrixAddsContext('daily', active)).toBe(false);
  });

  it('varios planes o cruce descubrimiento + plan en un mismo ámbito abren la matriz', () => {
    const twoPlansSameTerritory = [
      row({
        planCount: 2,
        plan: { id: 'a', title: 'Activo', stage: 'ACTIVE', isFocus: true, nextOccasion: null, week: null },
      }),
    ];
    expect(matrixAddsContext('daily', twoPlansSameTerritory)).toBe(true);

    const discoveryPlusPlan = [
      row({
        discover: { state: 'PARTIAL', settled: 4, required: 10, exceptionCount: 0 },
        planCount: 1,
        plan: { id: 'a', title: 'Activo', stage: 'ACTIVE', isFocus: true, nextOccasion: null, week: null },
      }),
    ];
    expect(matrixAddsContext('daily', discoveryPlusPlan)).toBe(true);
  });

  it('un plan cerrado no cuenta como cruce ni tapa un trabajo que sigue vivo', () => {
    const closedOnly = [
      row({
        planCount: 2,
        plan: { id: 'c1', title: 'Cerrado', stage: 'CLOSED', isFocus: false, nextOccasion: null, week: null },
      }),
      row({
        territory: 'FINANZAS',
        label: 'Finanzas',
        planCount: 1,
        plan: { id: 'c2', title: 'Otro cierre', stage: 'CLOSED', isFocus: false, nextOccasion: null, week: null },
      }),
    ];
    expect(homePattern(closedOnly, null, null)).toBe('history');
    expect(matrixAddsContext('history', closedOnly)).toBe(false);

    const activeBesideClosed = [
      row({
        planCount: 1,
        plan: { id: 'a', title: 'Activo', stage: 'ACTIVE', isFocus: true, nextOccasion: null, week: null },
      }),
      row({
        territory: 'FINANZAS',
        label: 'Finanzas',
        planCount: 1,
        plan: { id: 'c', title: 'Cerrado', stage: 'CLOSED', isFocus: false, nextOccasion: null, week: null },
      }),
    ];
    expect(homePattern(activeBesideClosed, null, null)).toBe('daily');
    expect(matrixAddsContext('daily', activeBesideClosed)).toBe(false);
  });

  it('revisión pendiente o plan cerrado son historial', () => {
    expect(
      homePattern(empty, { reviewDueWeekStarts: ['2026-10-19'], primaryEntry: 'review_organization' }, null),
    ).toBe('history');

    const closed = [
      row({
        planCount: 1,
        plan: { id: 'c', title: 'Cerrado', stage: 'CLOSED', isFocus: false, nextOccasion: null, week: null },
      }),
    ];
    expect(homePattern(closed, null, null)).toBe('history');
  });

  it('homeToolAlternatives evita duplicar la ruta del paso principal temprano', () => {
    const withoutDraft = homeToolAlternatives('/disenar/plan-123');
    expect(withoutDraft.some((item) => item.href === '/disenar')).toBe(false);
    expect(withoutDraft.some((item) => item.href === '/ikigai/empezar')).toBe(true);

    const withoutDirection = homeToolAlternatives('/proposito');
    expect(withoutDirection.some((item) => item.href === '/proposito')).toBe(false);
    expect(withoutDirection.some((item) => item.href === '/ikigai/empezar')).toBe(true);
  });
});

describe('puerta de bienvenida', () => {
  afterEach(() => {
    clearAllWelcomePasses();
  });

  const unseen: WelcomeState = {
    version: 'bienvenida@1',
    status: 'unseen',
    scene: 1,
    intent: null,
    updatedAt: '2026-12-03T18:00:00.000Z',
  };

  it('una cuenta anterior y una versión futura no entran solas', () => {
    expect(needsIntroduction(null)).toBe(false);
    expect(needsIntroduction({ ...unseen, version: 'bienvenida@2', status: 'unseen' })).toBe(false);
    expect(shouldOpenWelcome(unseen, 'user-1')).toBe(true);
  });

  it('un pase de omitir evita el bucle si el guardado falló', () => {
    writeWelcomePass('user-1', { status: 'skipped', scene: 2, intent: null, pending: true });
    expect(shouldOpenWelcome(unseen, 'user-1')).toBe(false);
  });

  it('no reabre Inicio cinematográfico cuando la fundación ya está confirmada', () => {
    expect(
      shouldHoldWelcomeOnHome({
        pathname: '/panel',
        welcome: unseen,
        userId: 'user-1',
        foundationConfirmed: true,
        lifeSlice: true,
      }),
    ).toBe(false);
  });

  it('sigue abriendo la bienvenida en Inicio si la fundación no está confirmada', () => {
    expect(
      shouldHoldWelcomeOnHome({
        pathname: '/panel',
        welcome: unseen,
        userId: 'user-1',
        foundationConfirmed: false,
        lifeSlice: false,
      }),
    ).toBe(true);
  });

  it('no depende del flag de entorno: una fundación confirmada basta', () => {
    expect(
      shouldHoldWelcomeOnHome({
        pathname: '/panel',
        welcome: unseen,
        userId: 'user-1',
        foundationConfirmed: true,
        lifeSlice: false,
      }),
    ).toBe(false);
  });

  it('no intercepta un repaso explícito de bienvenida', () => {
    expect(
      shouldHoldWelcomeOnHome({
        pathname: '/bienvenida',
        welcome: unseen,
        userId: 'user-1',
        foundationConfirmed: true,
        lifeSlice: true,
      }),
    ).toBe(false);
  });
});
