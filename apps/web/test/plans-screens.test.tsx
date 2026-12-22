/** @vitest-environment jsdom */
import type { ReactNode } from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlanDetailScreen } from '@/features/plans/PlanDetailScreen';
import { PlansIndex } from '@/features/plans/PlansIndex';
import { invalidatePlansListCache } from '@/lib/plans-cache';

const replaceMock = vi.hoisted(() => vi.fn());
const fetchSummaryMock = vi.hoisted(() => vi.fn());
const journeyPlansMock = vi.hoisted(() => vi.fn());
const authStatusRef = vi.hoisted(() => ({ status: 'loading' as 'loading' | 'authenticated' | 'guest', userId: undefined as string | undefined }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: replaceMock }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

vi.mock('@/lib/auth/auth-storage', () => ({ getAccessToken: () => 'token-test' }));

vi.mock('@/features/auth/auth-session-provider', () => ({
  useAuthSession: () => ({
    status: authStatusRef.status,
    user: authStatusRef.userId ? { id: authStatusRef.userId, email: 'a@fixtures.mk.invalid' } : null,
  }),
}));

vi.mock('@/lib/journey-api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/journey-api')>('@/lib/journey-api');
  return {
    ...actual,
    fetchPlanSummary: fetchSummaryMock,
    journeyPlans: journeyPlansMock,
    transitionPlanStage: vi.fn(),
  };
});

vi.mock('@/lib/intervention-api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/intervention-api')>('@/lib/intervention-api');
  return {
    ...actual,
    patchOutcomeContract: vi.fn(),
  };
});

const finanzasSummary = {
  id: 'plan-fin',
  title: 'Declaración',
  outcome: 'Declaración enviada',
  whyItMatters: null,
  linkKind: null,
  stage: 'ACTIVE',
  territory: 'FINANZAS',
  reviewAt: null,
  directionAtCreation: null,
  strategyTitle: 'Por pasos',
  actionTitle: 'Juntar boletas',
  doneWhen: 'Listo',
  outcomeCriterion: 'Comprobante',
  outcomeContract: { soughtOutcome: 'Declaración enviada', criterion: 'Comprobante', checkAt: null, evidenceHint: null, criterionStatus: 'CONFIRMED', mode: 'RESULT' as const },
  outcomeContractMeta: { complete: true, pendingFields: [], recoveredFromLegacy: false },
  outcomeContractComplete: true,
  evidenceHint: null,
  resultMode: 'RESULT' as const,
  actions: [],
  load: { weeklyMinutes: 30, occasionsPerWeek: 1, minutesPerOccasion: 30, confirmed: true },
  protectNote: 'Nada especial',
  hasInterventionProposal: true,
};

const maintenanceSummary = { ...finanzasSummary, stage: 'MAINTENANCE' };

const planRow = (id: string, stage: string, title: string) => ({
  id,
  title,
  outcome: 'Algo',
  priorityNote: null,
  linkKind: null,
  valueRef: null,
  purposeRevisionId: null,
  status: 'ACTIVE' as const,
  stage,
  territory: 'MENTALIDAD',
  actions: [],
});

beforeEach(() => {
  replaceMock.mockReset();
  fetchSummaryMock.mockReset();
  journeyPlansMock.mockReset();
  invalidatePlansListCache();
  authStatusRef.status = 'loading';
  authStatusRef.userId = undefined;
});

afterEach(() => cleanup());

describe('PlanDetailScreen', () => {
  it('loads only summary and shows outcome editor for non-mentalidad plans', async () => {
    fetchSummaryMock.mockResolvedValue(finanzasSummary);
    render(<PlanDetailScreen planId="plan-fin" />);
    await screen.findByRole('heading', { name: 'Declaración' });
    expect(screen.getByText(/30 min por semana/)).toBeTruthy();
    expect(fetchSummaryMock.mock.calls.length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('button', { name: 'Editar resultado' })).toBeTruthy();
  });

  it('hides maintenance link when stage is MAINTENANCE', async () => {
    fetchSummaryMock.mockResolvedValue(maintenanceSummary);
    render(<PlanDetailScreen planId="plan-fin" />);
    await screen.findByText('Declaración');
    expect(screen.queryByRole('link', { name: 'Pasar a mantenimiento' })).toBeNull();
  });

  it('clears error on successful retry', async () => {
    const user = userEvent.setup();
    fetchSummaryMock.mockRejectedValueOnce(new Error('offline'));
    fetchSummaryMock.mockResolvedValueOnce(finanzasSummary);
    render(<PlanDetailScreen planId="plan-fin" />);
    await screen.findByText(/No pudimos cargar/);
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    await screen.findByText('Declaración');
    expect(screen.queryByText(/No pudimos cargar/)).toBeNull();
  });
});

describe('PlansIndex', () => {
  it('loads once when auth becomes ready', async () => {
    journeyPlansMock.mockResolvedValue([planRow('p1', 'ACTIVE', 'Uno')]);
    const { rerender } = render(<PlansIndex />);
    expect(journeyPlansMock).not.toHaveBeenCalled();
    authStatusRef.status = 'authenticated';
    authStatusRef.userId = 'user-1';
    rerender(<PlansIndex />);
    await waitFor(() => expect(journeyPlansMock).toHaveBeenCalledTimes(1));
  });

  it('syncs stage filter to the URL', async () => {
    const user = userEvent.setup();
    authStatusRef.status = 'authenticated';
    authStatusRef.userId = 'user-1';
    journeyPlansMock.mockResolvedValue([
      planRow('p1', 'ACTIVE', 'Uno'),
      planRow('p2', 'PAUSED', 'Dos'),
      planRow('p3', 'PREPARING', 'Tres'),
      planRow('p4', 'MAINTENANCE', 'Cuatro'),
    ]);
    render(<PlansIndex />);
    await screen.findByText('Uno');
    await user.click(screen.getByRole('button', { name: /En pausa/ }));
    expect(replaceMock).toHaveBeenCalledWith('/planes?estado=PAUSED', { scroll: false });
  });

  it('shows next step copy and a Cerrados heading when mixed', async () => {
    authStatusRef.status = 'authenticated';
    authStatusRef.userId = 'user-1';
    journeyPlansMock.mockResolvedValue([
      planRow('p1', 'ACTIVE', 'Activo'),
      planRow('p2', 'CLOSED', 'Cerrado'),
    ]);
    render(<PlansIndex />);
    await screen.findByRole('link', { name: /Ir a mi semana/i });
    expect(screen.queryByText('Registrar en mi semana')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Cerrados' })).toBeTruthy();
    expect(screen.getByText('Consulta lo que quedó guardado')).toBeTruthy();
  });
});
