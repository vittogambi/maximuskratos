/** @vitest-environment jsdom */
import type { ReactNode } from 'react';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LeaveGuardProvider } from '@/components/app-shell/LeaveGuard';
import { DesignStudio, DesignTerritoryPicker } from '@/components/member/DesignStudio';
import { availableDesignTerritoryOptions } from '@/lib/design-flow';
import { PlanDesignFlow } from '@/components/member/design/PlanDesignFlow';
import { JourneyApiError, type PlanRow, type PlanSummary } from '@/lib/journey-api';
import type { DesignContext, DesignView } from '@/lib/intervention-api';

const replaceMock = vi.hoisted(() => vi.fn());
const pushMock = vi.hoisted(() => vi.fn());
const searchParamsRef = vi.hoisted(() => ({ current: new URLSearchParams() }));
const fetchDesignMock = vi.hoisted(() => vi.fn());
const fetchDesignContextMock = vi.hoisted(() => vi.fn());
const fetchSummaryMock = vi.hoisted(() => vi.fn());
const fetchPlansListMock = vi.hoisted(() => vi.fn());
const transitionPlanStageMock = vi.hoisted(() => vi.fn());
const authUserRef = vi.hoisted(() => ({ id: 'user-1' as string | undefined }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: replaceMock, push: pushMock }),
  usePathname: () => '/disenar/plan-a',
  useSearchParams: () => searchParamsRef.current,
}));

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    className,
    'aria-label': ariaLabel,
  }: {
    href: string;
    children: ReactNode;
    className?: string;
    'aria-label'?: string;
  }) => (
    <a href={href} className={className} aria-label={ariaLabel}>
      {children}
    </a>
  ),
}));

vi.mock('@/lib/auth/auth-storage', () => ({ getAccessToken: () => 'token-test' }));

vi.mock('@/features/auth/auth-session-provider', () => ({
  useAuthSession: () => ({
    status: authUserRef.id ? 'authenticated' : 'guest',
    user: authUserRef.id ? { id: authUserRef.id, email: 'a@fixtures.mk.invalid' } : null,
  }),
}));

vi.mock('@/lib/journey-api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/journey-api')>('@/lib/journey-api');
  return {
    ...actual,
    fetchPlanSummary: fetchSummaryMock,
    fetchDashboard: vi.fn().mockResolvedValue({ matrix: [] }),
    journeyPlans: vi.fn(),
    transitionPlanStage: transitionPlanStageMock,
  };
});

vi.mock('@/lib/plans-cache', () => ({
  fetchPlansList: fetchPlansListMock,
}));

vi.mock('@/lib/intervention-api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/intervention-api')>('@/lib/intervention-api');
  return {
    ...actual,
    fetchDesign: fetchDesignMock,
    fetchDesignContext: fetchDesignContextMock,
  };
});

const baseContext = (): DesignContext => ({
  territory: 'MENTALIDAD',
  version: '1',
  goals: [],
  readings: [],
  setAside: 0,
  hasAnswers: true,
  modifiers: { suggestMinimum: null, environmentAlternative: null },
  direction: null,
  priorPlans: [],
  otherActiveMinutes: 0,
  marks: [],
  patterns: [],
  catalog: [],
});

const baseDesign = (resumeStep: 1 | 2 | 3 | 4 | 5 = 2): DesignView => ({
  planId: 'plan-a',
  territory: 'MENTALIDAD',
  stage: 'PREPARING',
  version: 1,
  adopted: false,
  minimum: false,
  change: { text: 'Cambio de prueba', why: 'Porque', goal: null, contextReadingIds: [], purposeRevisionId: null, linkKind: null },
  directionAtDraft: null,
  result: { saved: true, mode: 'RESULT', soughtOutcome: null, criterion: null, evidenceHint: null, horizonWeeks: 4 },
  strategy: null,
  template: null,
  actions: [],
  obstacles: [],
  resources: null,
  protectNote: null,
  loadConfirmed: false,
  environmentAccepted: false,
  load: { byWeek: [0, 0, 0, 0], maxWeekly: 0, occasionsFirstWeek: 0, demanding: false },
  stale: false,
  readiness: { ready: false, missing: [] },
  resumeStep,
  recommendations: { basis: 'NONE', note: null, items: [] },
  safety: { health: false, conversation: false, restricted: [] },
  context: baseContext(),
});

function wrap(ui: ReactNode) {
  return render(<LeaveGuardProvider>{ui}</LeaveGuardProvider>);
}

beforeEach(() => {
  replaceMock.mockReset();
  pushMock.mockReset();
  fetchDesignMock.mockReset();
  fetchDesignContextMock.mockReset();
  fetchSummaryMock.mockReset();
  fetchPlansListMock.mockReset();
  transitionPlanStageMock.mockReset();
  transitionPlanStageMock.mockResolvedValue({});
  vi.stubGlobal('confirm', vi.fn(() => true));
  authUserRef.id = 'user-1';
  searchParamsRef.current = new URLSearchParams();
  fetchDesignMock.mockImplementation(async () => baseDesign(2));
  fetchPlansListMock.mockResolvedValue([]);
});

afterEach(() => cleanup());

describe('DesignStudio', () => {
  it('opens plan with territorio in the URL without summary or plans list', async () => {
    searchParamsRef.current = new URLSearchParams('territorio=MENTALIDAD&paso=2');
    wrap(<DesignStudio planId="plan-a" />);
    await screen.findByText(/Paso 2 de/);
    expect(fetchSummaryMock).not.toHaveBeenCalled();
    expect(fetchPlansListMock).not.toHaveBeenCalled();
    expect(fetchDesignMock).toHaveBeenCalledTimes(1);
  });

  it('resolves territory via summary when the URL has no territorio', async () => {
    searchParamsRef.current = new URLSearchParams();
    fetchSummaryMock.mockResolvedValue({ id: 'plan-a', territory: 'MENTALIDAD' } as PlanSummary);
    wrap(<DesignStudio planId="plan-a" />);
    await waitFor(() => expect(fetchSummaryMock).toHaveBeenCalledTimes(1));
    await screen.findByText(/Paso 1 de|Paso 2 de/);
    expect(fetchPlansListMock).not.toHaveBeenCalled();
    expect(fetchDesignMock).toHaveBeenCalledTimes(1);
  });

  it('shows not found when summary returns 404', async () => {
    searchParamsRef.current = new URLSearchParams();
    fetchSummaryMock.mockRejectedValue(new JourneyApiError('missing', 404, null, null, []));
    wrap(<DesignStudio planId="plan-missing" />);
    await screen.findByText('No encontramos ese borrador en esta cuenta.');
    expect(screen.getByRole('link', { name: 'Diseñar otro plan' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });

  it('uses force on the draft list when starting without planId', async () => {
    searchParamsRef.current = new URLSearchParams('territorio=MENTALIDAD');
    fetchDesignContextMock.mockResolvedValue(baseContext());
    wrap(<DesignStudio />);
    await waitFor(() => expect(fetchPlansListMock).toHaveBeenCalledWith('token-test', { userId: 'user-1', force: true }));
  });

  it('shows entry picker with draft row and disabled Continuar until a territory is chosen', async () => {
    searchParamsRef.current = new URLSearchParams();
    fetchPlansListMock.mockResolvedValue([
      {
        id: 'plan-draft',
        title: 'Apartar antes de gastar',
        territory: 'FINANZAS',
        status: 'DRAFT',
        stage: 'PREPARING',
      },
    ]);
    wrap(<DesignStudio />);
    await screen.findByRole('heading', { name: 'Diseña tu plan' });
    expect(screen.getByRole('heading', { name: 'Tu borrador' })).toBeTruthy();
    const resume = screen.getByRole('link', { name: /Continuar diseño, Apartar antes de gastar/ });
    expect(resume.getAttribute('href')).toBe('/disenar/plan-draft?territorio=FINANZAS');
    expect(screen.getByRole('button', { name: 'Opciones del borrador Apartar antes de gastar' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Crea otro plan' })).toBeTruthy();
    const continueBtn = screen.getByRole('button', { name: 'Continuar' });
    expect((continueBtn as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('¿Qué ámbito quieres desarrollar?')).toBeTruthy();
    expect(screen.getByText(/hábitos, creencias/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Empezar' })).toBeNull();
  });

  it('stays on the picker when the URL territory already has a draft', async () => {
    searchParamsRef.current = new URLSearchParams('territorio=FINANZAS');
    fetchPlansListMock.mockResolvedValue([
      {
        id: 'plan-draft',
        title: 'Apartar antes de gastar',
        territory: 'FINANZAS',
        status: 'DRAFT',
        stage: 'PREPARING',
      },
    ]);
    wrap(<DesignStudio />);
    await screen.findByRole('heading', { name: 'Diseña tu plan' });
    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/disenar?elegir=1', { scroll: false }));
    expect(screen.getByText(/Ya tienes un borrador en Finanzas/)).toBeTruthy();
    expect(screen.getByText(/Puedes continuarlo arriba, eliminarlo o elegir otro ámbito/)).toBeTruthy();
    expect(fetchDesignContextMock).not.toHaveBeenCalled();
  });

  it('deriva ámbitos disponibles por código de territorio', () => {
    const codes = availableDesignTerritoryOptions([
      { territory: 'MENTALIDAD' },
      { territory: 'FINANZAS' },
    ]).map((row) => row[0]);
    expect(codes).toEqual(['RELACIONES', 'SALUD_FISICA']);
  });

  it('elimina el borrador solo tras confirmar en la hoja, y cancelar no lo toca', async () => {
    const user = userEvent.setup();
    const onDiscardDraft = vi.fn().mockResolvedValue(undefined);
    render(
      <DesignTerritoryPicker
        drafts={[
          {
            id: 'plan-draft',
            title: 'Apartar antes de gastar',
            territory: 'FINANZAS',
            status: 'DRAFT',
            stage: 'PREPARING',
          } as PlanRow,
        ]}
        onDiscardDraft={onDiscardDraft}
        onPick={vi.fn()}
      />,
    );
    const trigger = screen.getByRole('button', { name: 'Opciones del borrador Apartar antes de gastar' });

    await user.click(trigger);
    await user.click(await screen.findByRole('menuitem', { name: 'Eliminar borrador' }));
    const sheet = await screen.findByRole('dialog', { name: '¿Eliminar el borrador «Apartar antes de gastar»?' });
    await user.click(within(sheet).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(onDiscardDraft).not.toHaveBeenCalled();

    await user.click(trigger);
    await user.click(await screen.findByRole('menuitem', { name: 'Eliminar borrador' }));
    const again = await screen.findByRole('dialog');
    await user.click(within(again).getByRole('button', { name: 'Eliminar borrador' }));
    await waitFor(() => expect(onDiscardDraft).toHaveBeenCalledWith('plan-draft'));
  });

  it('usa título plural con varios borradores', async () => {
    searchParamsRef.current = new URLSearchParams();
    fetchPlansListMock.mockResolvedValue([
      { id: 'a', title: 'Uno', territory: 'MENTALIDAD', status: 'DRAFT', stage: 'PREPARING' },
      { id: 'b', title: 'Dos', territory: 'FINANZAS', status: 'DRAFT', stage: 'PREPARING' },
    ]);
    wrap(<DesignStudio />);
    expect(await screen.findByRole('heading', { name: 'Tus borradores' })).toBeTruthy();
  });

  it('oculta en el selector los ámbitos que ya tienen borrador', async () => {
    searchParamsRef.current = new URLSearchParams();
    fetchPlansListMock.mockResolvedValue([
      { id: 'a', title: 'Uno', territory: 'MENTALIDAD', status: 'DRAFT', stage: 'PREPARING' },
      { id: 'b', title: 'Dos', territory: 'FINANZAS', status: 'DRAFT', stage: 'PREPARING' },
    ]);
    wrap(<DesignStudio />);
    await screen.findByRole('heading', { name: 'Tus borradores' });
    const fieldset = screen.getByLabelText('Ámbito del plan');
    const scope = within(fieldset);
    expect(scope.getByText('Relaciones')).toBeTruthy();
    expect(scope.getByText('Salud física')).toBeTruthy();
    expect(scope.queryByRole('radio', { name: /Mentalidad/ })).toBeNull();
    expect(scope.queryByRole('radio', { name: /Finanzas/ })).toBeNull();
  });

  it('con un borrador en Mentalidad ofrece Finanzas y no Mentalidad en el selector', () => {
    render(
      <DesignTerritoryPicker
        drafts={[{ id: 'a', title: 'Uno', territory: 'MENTALIDAD', status: 'DRAFT', stage: 'PREPARING' } as PlanRow]}
        onDiscardDraft={vi.fn()}
        onPick={vi.fn()}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Tu borrador' })).toBeTruthy();
    const fieldset = screen.getByLabelText('Ámbito del plan');
    expect(within(fieldset).getByText('Finanzas')).toBeTruthy();
    expect(within(fieldset).queryByText(/^Mentalidad$/)).toBeNull();
  });

  it('muestra aviso cuando todos los ámbitos tienen borrador', async () => {
    searchParamsRef.current = new URLSearchParams();
    fetchPlansListMock.mockResolvedValue([
      { id: 'a', title: 'Uno', territory: 'MENTALIDAD', status: 'DRAFT', stage: 'PREPARING' },
      { id: 'b', title: 'Dos', territory: 'FINANZAS', status: 'DRAFT', stage: 'PREPARING' },
      { id: 'c', title: 'Tres', territory: 'RELACIONES', status: 'DRAFT', stage: 'PREPARING' },
      { id: 'd', title: 'Cuatro', territory: 'SALUD_FISICA', status: 'DRAFT', stage: 'PREPARING' },
    ]);
    wrap(<DesignStudio />);
    await screen.findByText('Ya tienes un borrador en cada ámbito disponible.');
    expect(screen.queryByRole('button', { name: 'Continuar' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Ámbito del plan' })).toBeNull();
  });

  it('muestra error si falla la carga de planes y no asume cero borradores', async () => {
    searchParamsRef.current = new URLSearchParams();
    fetchPlansListMock.mockRejectedValueOnce(new Error('network'));
    wrap(<DesignStudio />);
    await screen.findByRole('heading', { name: 'No pudimos cargar tus planes' });
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: '¿Qué ámbito quieres desarrollar?' })).toBeNull();
  });
});

describe('PlanDesignFlow', () => {
  it('shows not found when design returns 404', async () => {
    fetchDesignMock.mockRejectedValue(new JourneyApiError('missing', 404, null, null, []));
    searchParamsRef.current = new URLSearchParams('paso=2&territorio=MENTALIDAD');
    wrap(<PlanDesignFlow territory="MENTALIDAD" planId="plan-a" />);
    await screen.findByText('No encontramos ese borrador en esta cuenta.');
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });

  it('caps the step to reachable when paso in the URL is ahead', async () => {
    fetchDesignMock.mockResolvedValue(baseDesign(2));
    searchParamsRef.current = new URLSearchParams('paso=5&territorio=MENTALIDAD');
    wrap(<PlanDesignFlow territory="MENTALIDAD" planId="plan-a" />);
    await screen.findByText('Paso 2 de 5 · Tu objetivo');
    expect(screen.getByRole('heading', { name: '¿Qué quieres que sea distinto?' })).toBeTruthy();
  });

  it('shows leave dialog when going back from step 2 with unsaved edits', async () => {
    const user = userEvent.setup();
    fetchDesignMock.mockResolvedValue(baseDesign(2));
    searchParamsRef.current = new URLSearchParams('paso=2&territorio=MENTALIDAD');
    wrap(<PlanDesignFlow territory="MENTALIDAD" planId="plan-a" />);
    await screen.findByRole('button', { name: 'Volver' });
    const field = screen.getByLabelText('¿Qué sería distinto al terminar?');
    await user.type(field, 'Algo nuevo');
    await user.click(screen.getByRole('button', { name: 'Volver' }));
    await screen.findByRole('heading', { name: 'Tienes cambios sin guardar' });
    await user.click(screen.getByRole('button', { name: 'Seguir editando' }));
    expect(replaceMock).not.toHaveBeenCalled();
    expect((field as HTMLTextAreaElement).value).toContain('Algo nuevo');
    await user.click(screen.getByRole('button', { name: 'Volver' }));
    await user.click(screen.getByRole('button', { name: 'Salir sin guardar' }));
    expect(replaceMock).toHaveBeenCalledWith('/disenar/plan-a?paso=1&territorio=MENTALIDAD', { scroll: false });
  });
});
