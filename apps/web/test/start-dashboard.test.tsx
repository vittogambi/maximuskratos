/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MemberDashboard, MatrixRow } from '@/lib/journey-api';

class ResizeObserverMock {
  observe() {}
  disconnect() {}
}

const fetchDashboardMock = vi.hoisted(() => vi.fn());
const fetchReturnMock = vi.hoisted(() => vi.fn());
const fetchWeekEntryMock = vi.hoisted(() => vi.fn());
const journeyCalendarMock = vi.hoisted(() => vi.fn());
const occasionSummaryMock = vi.hoisted(() => vi.fn());

vi.stubGlobal('ResizeObserver', ResizeObserverMock);

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode; className?: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock('@/features/auth/auth-session-provider', () => ({
  useAuthSession: () => ({ status: 'member', user: { id: 'user-1', email: 'a@fixtures.mk.invalid' } }),
}));

vi.mock('@/lib/auth/auth-storage', () => ({ getAccessToken: () => 'token-test' }));

vi.mock('@/lib/foundation-access', () => ({
  readFoundationAccess: vi.fn(async () => ({ status: 'off', allowed: true, confirmed: false })),
}));

vi.mock('@/lib/journey-api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/journey-api')>('@/lib/journey-api');
  return {
    ...actual,
    fetchDashboard: fetchDashboardMock,
    fetchReturnReading: fetchReturnMock,
    journeyCalendar: journeyCalendarMock,
    fetchOccasionSummary: occasionSummaryMock,
    transitionPlanStage: vi.fn(),
  };
});

vi.mock('@/lib/week-plan-api', () => ({
  fetchWeekPlanEntry: fetchWeekEntryMock,
}));

import { StartDashboard } from '@/components/member/StartDashboard';

function matrixRow(partial: Partial<MatrixRow> & Pick<MatrixRow, 'territory' | 'label'>): MatrixRow {
  return {
    discover: { state: 'NOT_STARTED', settled: 0, required: 10, exceptionCount: 0 },
    planCount: 0,
    plan: null,
    ...partial,
  };
}

const fourTerritories = ['MENTALIDAD', 'FINANZAS', 'RELACIONES', 'SALUD_FISICA'].map((territory) =>
  matrixRow({ territory, label: territory }),
);

function dashboard(partial: Partial<MemberDashboard> & { matrix: MatrixRow[] }): MemberDashboard {
  return {
    territories: [],
    focusPlan: null,
    chooseStart: false,
    otherActivePlans: 0,
    weekStart: '2026-10-26',
    cycle: { directionStatement: null, directionDesiredChange: null, focusChange: null, focusOutcome: null, reviewAt: null },
    ...partial,
  };
}

describe('StartDashboard compositions', () => {
  beforeEach(() => {
    fetchDashboardMock.mockReset();
    fetchReturnMock.mockReset();
    fetchWeekEntryMock.mockReset();
    fetchReturnMock.mockResolvedValue(null);
    fetchWeekEntryMock.mockResolvedValue({ entry: null });
    journeyCalendarMock.mockResolvedValue(null);
    occasionSummaryMock.mockResolvedValue(null);
  });

  afterEach(() => {
    cleanup();
  });

  it('holds the empty home until the week entry is known, then offers one start', async () => {
    let releaseSecondary = () => {};
    const secondary = new Promise<void>((resolve) => {
      releaseSecondary = resolve;
    });
    fetchDashboardMock.mockResolvedValue(
      dashboard({
        matrix: fourTerritories,
      }),
    );
    fetchReturnMock.mockImplementation(() => secondary.then(() => null));
    fetchWeekEntryMock.mockImplementation(() => secondary.then(() => ({ entry: null })));

    render(<StartDashboard />);

    expect(screen.queryByRole('heading', { name: 'Tus ámbitos' })).toBeNull();
    releaseSecondary();
    expect(await screen.findByRole('heading', { level: 2, name: 'Dale estructura a tu semana.' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Tus ámbitos' })).toBeNull();
  });

  it('empty account: una acción y alternativas, sin matriz', async () => {
    fetchDashboardMock.mockResolvedValue(dashboard({ matrix: fourTerritories }));
    render(<StartDashboard />);
    expect(await screen.findByRole('link', { name: /Organizar mi semana/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Conoce Maximus Kratos' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Tus ámbitos' })).toBeNull();
    expect(screen.queryByRole('link', { name: /Crear plan de/ })).toBeNull();
    expect(screen.queryByText(/Semana del/)).toBeNull();
  });

  it('draft plan: continuar, sin franja', async () => {
    const rows = fourTerritories.map((row, index) =>
      index === 0
        ? {
            ...row,
            planCount: 1,
            plan: {
              id: 'draft-1',
              title: 'Borrador',
              stage: 'PREPARING' as const,
              isFocus: true,
              nextOccasion: null,
              week: null,
            },
          }
        : row,
    );
    fetchDashboardMock.mockResolvedValue(dashboard({ matrix: rows }));
    render(<StartDashboard />);
    expect(await screen.findByRole('heading', { level: 2, name: 'Borrador' })).toBeTruthy();
    expect(screen.getByText('Mentalidad · Borrador')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Continuar mi plan' })).toBeTruthy();
    expect(screen.queryByText(/Semana del/)).toBeNull();
  });

  it('active plan: franja semanal y acción principal', async () => {
    const rows = fourTerritories.map((row, index) =>
      index === 0
        ? {
            ...row,
            planCount: 1,
            plan: {
              id: 'p-active',
              title: 'Plan activo',
              stage: 'ACTIVE' as const,
              isFocus: true,
              nextOccasion: { day: '2026-10-28', title: 'Escribir' },
              week: {
                done: 2,
                notDone: 1,
                noInformation: 0,
                excepted: 0,
                dueUnmarked: 0,
                upcoming: 3,
                percent: null,
                percentReason: 'OPEN_WEEK' as const,
              },
            },
          }
        : row,
    );
    fetchDashboardMock.mockResolvedValue(dashboard({ matrix: rows }));
    render(<StartDashboard />);
    expect(await screen.findByText('Semana del 26 oct a 1 nov')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ir a mi semana' })).toBeTruthy();
  });

  it('records focus: franja y revisar', async () => {
    const rows = fourTerritories.map((row, index) =>
      index === 0
        ? {
            ...row,
            planCount: 1,
            plan: {
              id: 'p-records',
              title: 'Plan con registros',
              stage: 'ACTIVE' as const,
              isFocus: true,
              nextOccasion: null,
              week: {
                done: 0,
                notDone: 0,
                noInformation: 2,
                excepted: 0,
                dueUnmarked: 0,
                upcoming: 0,
                percent: null,
                percentReason: 'NO_INFORMATION' as const,
              },
            },
          }
        : row,
    );
    fetchDashboardMock.mockResolvedValue(dashboard({ matrix: rows }));
    render(<StartDashboard />);
    expect(await screen.findByRole('link', { name: 'Revisar mi semana' })).toBeTruthy();
    expect(screen.getByText('Semana del 26 oct a 1 nov')).toBeTruthy();
  });

  it('week review kind without plan strip', async () => {
    fetchDashboardMock.mockResolvedValue(dashboard({ matrix: fourTerritories }));
    fetchWeekEntryMock.mockResolvedValue({
      entry: {
        draftOpen: false,
        currentWeekOrganized: true,
        reviewDueWeekStarts: ['2026-10-19'],
        primaryEntry: 'review_organization',
      },
    });
    render(<StartDashboard />);
    expect(await screen.findByRole('heading', { level: 2, name: 'Revisa la organización de tu semana' })).toBeTruthy();
    expect(screen.queryByText(/Semana del/)).toBeNull();
  });

  it('paused plan: retomar sin franja', async () => {
    const rows = fourTerritories.map((row, index) =>
      index === 0
        ? {
            ...row,
            planCount: 1,
            plan: {
              id: 'p-pause',
              title: 'En pausa',
              stage: 'PAUSED' as const,
              isFocus: true,
              nextOccasion: null,
              week: null,
            },
          }
        : row,
    );
    fetchDashboardMock.mockResolvedValue(dashboard({ matrix: rows }));
    render(<StartDashboard />);
    expect(await screen.findByRole('button', { name: 'Retomar el plan' })).toBeTruthy();
    expect(screen.queryByText(/Semana del/)).toBeNull();
  });

  it('several plans: enlace a índice', async () => {
    const rows = fourTerritories.map((row, index) =>
      index === 0
        ? {
            ...row,
            planCount: 2,
            plan: {
              id: 'focus',
              title: 'Foco',
              stage: 'ACTIVE' as const,
              isFocus: true,
              nextOccasion: { day: '2026-10-28', title: 'Acción' },
              week: {
                done: 1,
                notDone: 0,
                noInformation: 0,
                excepted: 0,
                dueUnmarked: 0,
                upcoming: 0,
                percent: null,
                percentReason: 'OPEN_WEEK' as const,
              },
            },
          }
        : row,
    );
    fetchDashboardMock.mockResolvedValue(dashboard({ matrix: rows, otherActivePlans: 1 }));
    render(<StartDashboard />);
    const plansLink = await screen.findByRole('link', { name: 'Ver tus 2 planes' });
    expect(plansLink.getAttribute('href')).toBe('/planes');
  });
});
