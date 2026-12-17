/** @vitest-environment jsdom */
import type { ReactNode } from 'react';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LeaveGuardProvider } from '@/components/app-shell/LeaveGuard';
import { DirectionScreen } from '@/features/direction/DirectionScreen';

const pushMock = vi.hoisted(() => vi.fn());
const fetchDirectionMock = vi.hoisted(() => vi.fn());
const fetchOverviewMock = vi.hoisted(() => vi.fn());
const fetchExplorationMock = vi.hoisted(() => vi.fn());

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

vi.mock('@/lib/auth/auth-storage', () => ({ getAccessToken: () => 'token-test' }));

vi.mock('@/lib/journey-api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/journey-api')>('@/lib/journey-api');
  return {
    ...actual,
    fetchDirection: fetchDirectionMock,
    fetchDirectionOverview: fetchOverviewMock,
    fetchDirectionExploration: fetchExplorationMock,
    saveDirection: vi.fn(),
  };
});

function wrap(ui: ReactNode) {
  return <LeaveGuardProvider>{ui}</LeaveGuardProvider>;
}

describe('DirectionScreen continuity', () => {
  beforeEach(() => {
    pushMock.mockReset();
    fetchOverviewMock.mockResolvedValue({
      history: [],
      linkedPlans: [],
      evidence: [],
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('shows overview exploration row when direction and draft exist', async () => {
    fetchDirectionMock.mockResolvedValue({
      mode: 'UNKNOWN',
      statement: 'Ser un padre presente',
      desiredChange: null,
      revision: 3,
      purposeRevisionId: 'p1',
      updatedAt: '2026-01-01T00:00:00.000Z',
      sources: { vision: null, values: [], ikigaiPurpose: null },
      sourcesUsed: [],
      plansOnOlderRevision: 0,
    });
    fetchExplorationMock.mockResolvedValue({
      draft: {
        version: 1,
        updatedAt: '2026-01-01T00:00:00.000Z',
        step: 'done',
        trialChoice: 'accepted',
        questionAccepted: '¿Puedo estar más presente?',
        trialAccepted: 'Cenar sin pantallas tres veces',
      },
      sources: [],
      synthesis: { shared: [], pair: null, ownConnection: null, insufficient: false, reason: null },
      learning: { recognized: null, lines: [], question: null, contextual: null, trial: null, observe: null },
    });

    render(wrap(<DirectionScreen />));

    expect(await screen.findByRole('heading', { name: 'Tu exploración' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Revisar exploración' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Llevar a Diseñar' })).toBeTruthy();
  });

  it('does not reopen wizard after explicit exit from exploration', async () => {
    fetchDirectionMock.mockResolvedValue({
      mode: 'UNKNOWN',
      statement: '',
      desiredChange: null,
      revision: 1,
      purposeRevisionId: 'p1',
      updatedAt: '2026-01-01T00:00:00.000Z',
      sources: { vision: null, values: [], ikigaiPurpose: null },
      sourcesUsed: [],
      plansOnOlderRevision: 0,
    });
    fetchExplorationMock.mockResolvedValue({
      draft: {
        version: 1,
        updatedAt: '2026-01-01T00:00:00.000Z',
        step: 'experience',
        experience: 'Ayudé a un compañero',
      },
      sources: [],
      synthesis: { shared: [], pair: null, ownConnection: null, insufficient: false, reason: null },
      learning: { recognized: null, lines: [], question: null, contextual: null, trial: null, observe: null },
    });

    render(wrap(<DirectionScreen />));
    await screen.findByText('Exploración guiada');

    await userEvent.click(screen.getByRole('button', { name: 'Cambiar forma de empezar' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cambiar forma de empezar' }));

    await waitFor(() => {
      expect(screen.queryByText('Exploración guiada')).toBeNull();
    });
    expect(screen.getByRole('heading', { name: '¿Desde dónde quieres empezar?' })).toBeTruthy();
  });

  it('surfaces partial overview failure while direction loads', async () => {
    fetchOverviewMock.mockRejectedValue(new Error('network'));
    fetchExplorationMock.mockResolvedValue({
      draft: { version: 1, updatedAt: '2026-01-01T00:00:00.000Z', step: 'intro' },
      sources: [],
      synthesis: { shared: [], pair: null, ownConnection: null, insufficient: false, reason: null },
      learning: { recognized: null, lines: [], question: null, contextual: null, trial: null, observe: null },
    });
    fetchDirectionMock.mockResolvedValue({
      mode: 'CLEAR',
      statement: 'Enseñar con calma',
      desiredChange: null,
      revision: 1,
      purposeRevisionId: 'p1',
      updatedAt: '2026-01-01T00:00:00.000Z',
      sources: { vision: null, values: [], ikigaiPurpose: null },
      sourcesUsed: [],
      plansOnOlderRevision: 0,
    });
    render(wrap(<DirectionScreen />));
    expect(await screen.findByText(/Enseñar con calma/)).toBeTruthy();
    expect(screen.getByText(/No pudimos cargar el resumen/)).toBeTruthy();
  });
});
