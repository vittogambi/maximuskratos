/** @vitest-environment jsdom */
import type { ReactNode } from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { executionSummary, IndicatorCheckin } from '@/features/week/review/IndicatorCheckin';
import { InterventionWeekApplyPanel } from '@/features/week/review/InterventionWeekApplyPanel';
import { LegacyCalendarWeekReview } from '@/features/week/review/LegacyCalendarWeekReview';
import { WeekReviewScreen } from '@/features/week/review/WeekReviewScreen';
import { JourneyApiError } from '@/lib/journey-api';
import type { InterventionPlanView } from '@/lib/intervention-api';

const calendarMock = vi.hoisted(() => vi.fn());
const weeksMock = vi.hoisted(() => vi.fn());
const fetchPlanMock = vi.hoisted(() => vi.fn());
const fetchPendingMock = vi.hoisted(() => vi.fn());

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn() }),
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
    journeyCalendar: calendarMock,
    journeyWeeks: weeksMock,
    previewWeek: vi.fn(),
    closeWeek: vi.fn(async () => ({ id: 'week-1' })),
  };
});

vi.mock('@/lib/intervention-api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/intervention-api')>('@/lib/intervention-api');
  return {
    ...actual,
    fetchInterventionPlan: fetchPlanMock,
    fetchPendingInterventionWeek: fetchPendingMock,
    recordIndicator: vi.fn(),
    savePlanOutcome: vi.fn(),
    confirmInterventionReview: vi.fn(),
    applyInterventionWeekReview: vi.fn(),
  };
});

const baseExecution = {
  level: 'OK',
  levelForReview: 'OK',
  scheduled: 4,
} as const;

const planView = (title: string, execution: Partial<InterventionPlanView['execution']>): InterventionPlanView => ({
  template: { id: 'MENT-BLOCK', title, action: 'Actuar', doneWhen: 'Listo' },
  horizonReached: true,
  reviewAt: '2026-10-12',
  observableOutcome: 'Algo',
  changeTitle: title,
  execution: { ...baseExecution, coverage: 'COMPLETE', ratioOfResolved: 100, resolved: 0, done: 0, notDone: 0, noInformation: 0, ...execution },
  actions: [],
  endedActions: [],
  indicators: [],
  toolIndicatorLinked: false,
  review: {
    outcomeText: '',
    text: 'Mantener',
    choices: ['KEEP'],
    lastChoice: null,
    pendingThisWeek: null,
  },
  reviewWeek: { weekStart: '2026-10-12' },
} as unknown as InterventionPlanView);

const interventionCalendar = () => ({
  timezone: 'America/Santiago',
  weekStart: '2026-10-12',
  today: '2026-10-12',
  plans: [
    {
      id: 'plan-a',
      title: 'Plan A',
      outcome: 'A',
      priorityNote: null,
      linkKind: 'DIRECT',
      valueRef: null,
      purposeRevisionId: 'r1',
      status: 'ACTIVE' as const,
      territory: 'MENTALIDAD',
      actions: [],
    },
    {
      id: 'plan-b',
      title: 'Plan B',
      outcome: 'B',
      priorityNote: null,
      linkKind: 'DIRECT',
      valueRef: null,
      purposeRevisionId: 'r2',
      status: 'ACTIVE' as const,
      territory: 'MENTALIDAD',
      actions: [],
    },
  ],
  records: [],
});

function emptyPending(weekStart: string) {
  return {
    weekStart,
    appliesFrom: '2026-10-19',
    laterCloseWeek: null,
    pending: [],
    weekClosed: false,
  };
}

beforeEach(() => {
  calendarMock.mockResolvedValue(interventionCalendar());
  weeksMock.mockResolvedValue([]);
  fetchPlanMock.mockImplementation(async (_t: string, _ter: string, planId: string) => planView(planId, {
    coverage: 'COMPLETE',
    ratioOfResolved: 100,
    resolved: 2,
    done: 2,
    notDone: 0,
    noInformation: 0,
  }));
  fetchPendingMock.mockImplementation(async (_t: string, weekStart: string) => emptyPending(weekStart));
});

afterEach(() => cleanup());

describe('WeekReviewScreen', () => {
  it('loads calendar once and checks the prior week for pending decisions', async () => {
    render(<WeekReviewScreen />);
    await screen.findByText('Plan A');
    expect(calendarMock).toHaveBeenCalledTimes(1);
    expect(weeksMock).toHaveBeenCalledTimes(1);
    expect(fetchPlanMock).toHaveBeenCalledTimes(2);
    expect(fetchPendingMock).toHaveBeenCalledTimes(2);
    expect(fetchPendingMock).toHaveBeenCalledWith('token-test', '2026-10-12');
    expect(fetchPendingMock).toHaveBeenCalledWith('token-test', '2026-10-05');
  });

  it('shows a retry note when a plan fails to load', async () => {
    fetchPlanMock.mockImplementation(async (_t: string, _ter: string, planId: string) => {
      if (planId === 'plan-a') throw new JourneyApiError('falló', 500, null, null, []);
      return planView('Plan B', {
        coverage: 'COMPLETE',
        ratioOfResolved: 100,
        resolved: 1,
        done: 1,
        notDone: 0,
        noInformation: 0,
      });
    });
    render(<WeekReviewScreen />);
    expect(await screen.findByText(/No pudimos cargar la revisión de «Plan A»/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
    expect(await screen.findAllByText('Plan B')).toHaveLength(2);
  });

  it('warns when the previous week has pending decisions', async () => {
    fetchPendingMock.mockImplementation(async (_t: string, weekStart: string) => {
      if (weekStart === '2026-10-05') {
        return {
          weekStart,
          appliesFrom: '2026-10-12',
          laterCloseWeek: null,
          pending: [{ planId: 'plan-a', planTitle: 'Plan A', territory: 'MENTALIDAD', choice: 'KEEP', previewSummary: null }],
          weekClosed: false,
        };
      }
      return emptyPending(weekStart);
    });
    render(<WeekReviewScreen />);
    expect(await screen.findByText(/decisiones guardadas sin aplicar/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ir a esa semana' })).toBeTruthy();
  });

  it('omits the prior-week note when there is nothing pending', async () => {
    render(<WeekReviewScreen />);
    await screen.findByText('Plan A');
    expect(screen.queryByText(/decisiones guardadas sin aplicar/)).toBeNull();
  });
});

describe('executionSummary', () => {
  it('uses counts and period without a percentage', () => {
    const view = planView('X', {
      coverage: 'COMPLETE',
      ratioOfResolved: 75,
      resolved: 4,
      done: 3,
      notDone: 1,
      noInformation: 0,
    });
    const text = executionSummary(view, '2026-10-26');
    expect(text).toContain('Semana del');
    expect(text).toContain('3 hechas');
    expect(text).toContain('1 no hecha');
    expect(text).not.toContain('%');
  });
});

describe('InterventionWeekApplyPanel later close', () => {
  it('offers a link to the current review without apply', async () => {
    fetchPendingMock.mockResolvedValue({
      weekStart: '2026-10-12',
      appliesFrom: null,
      laterCloseWeek: '2026-10-19',
      pending: [{ planId: 'a', planTitle: 'Plan', territory: 'MENTALIDAD', choice: 'KEEP', previewSummary: 'Sigue.' }],
      weekClosed: false,
    });
    render(<InterventionWeekApplyPanel weekStart="2026-10-12" />);
    expect(await screen.findByText(/posterior a esta/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Revisar la semana actual' }).getAttribute('href')).toBe('/semana/revision');
    expect(screen.queryByRole('button', { name: /Aplicar/ })).toBeNull();
  });
});

describe('LegacyCalendarWeekReview', () => {
  it('shows a closed confirmation with a link to the week', async () => {
    const user = userEvent.setup();
    const previewWeek = vi.mocked((await import('@/lib/journey-api')).previewWeek);
    previewWeek.mockResolvedValue({ effects: [{ actionId: 'a1', decision: 'KEEP', summary: 'Ok' }], plans: [] });
    render(
      <LegacyCalendarWeekReview
        plans={[{
          id: 'p1',
          title: 'Legado',
          outcome: 'o',
          priorityNote: null,
          linkKind: 'DIRECT',
          valueRef: null,
          purposeRevisionId: 'r',
          status: 'ACTIVE',
          actions: [{
            id: 'a1',
            title: 'Actuar',
            doneWhen: 'Hecho',
            weekday: 1,
            intervalDays: 7,
            domain: null,
            active: true,
          }],
        }]}
        viewedWeek="2026-10-12"
        weekClosed={false}
        liveActions={[{
          id: 'a1',
          title: 'Actuar',
          doneWhen: 'Hecho',
          weekday: 1,
          intervalDays: 7,
          domain: null,
          active: true,
        }]}
        pausedActions={[]}
        onClosed={() => undefined}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Ver efecto' }));
    await waitFor(() => expect(screen.getByText('Ok')).toBeTruthy());
    await user.click(screen.getByRole('button', { name: 'Aplicar' }));
    expect(await screen.findByText(/Semana cerrada/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ir a la semana' }).getAttribute('href')).toBe('/semana');
  });
});

describe('IndicatorCheckin load error', () => {
  it('retries after a failed plan load', async () => {
    const user = userEvent.setup();
    fetchPlanMock.mockRejectedValueOnce(new JourneyApiError('err', 500, null, null, []));
    fetchPlanMock.mockResolvedValueOnce(planView('Plan', {
      coverage: 'COMPLETE',
      ratioOfResolved: 100,
      resolved: 0,
      done: 0,
      notDone: 0,
      noInformation: 1,
    }));
    render(<IndicatorCheckin territory="mentalidad" planId="p1" weekStart="2026-10-12" planTitle="Plan" />);
    await screen.findByText(/No pudimos cargar/);
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    await screen.findByText(/Todavía no anotaste lo suficiente/);
  });
});
