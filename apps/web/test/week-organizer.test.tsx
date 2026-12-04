/** @vitest-environment jsdom */
import type { ReactNode } from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WeekOrganizer } from '@/components/journey/week-plan/WeekOrganizer';
import { JourneyApiError, WeekPlanStaleError } from '@/lib/week-plan-api';

const fetchMock = vi.fn();
const saveMock = vi.fn();
const pushMock = vi.fn();

const replaceMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

vi.mock('@/lib/auth-storage', () => ({ getAccessToken: () => 'token-test' }));

vi.mock('@/lib/week-plan-api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/week-plan-api')>('@/lib/week-plan-api');
  return {
    ...actual,
    fetchWeekPlanDraft: (...args: unknown[]) => fetchMock(...args),
    saveWeekPlanDraft: (...args: unknown[]) => saveMock(...args),
  };
});

const ps2Empty = {
  focus: null,
  result: null,
  newActions: [] as const,
  references: [] as const,
  spaces: null,
  obstacles: [] as const,
};

const view = {
  today: '2026-11-11',
  timezone: 'America/Santiago',
  currentWeekStart: '2026-11-09',
  nextWeekStart: '2026-11-16',
  suggestedWeekStart: '2026-11-09',
  allowedWeekStarts: ['2026-11-09', '2026-11-16'],
  availableActions: {},
  draftReferences: [],
  draft: null,
};

beforeEach(() => {
  fetchMock.mockResolvedValue(view);
  saveMock.mockResolvedValue({
    ...view,
    draft: {
      id: 'd1',
      weekStart: '2026-11-09',
      revision: 1,
      payload: { commitments: [], rest: null, ...ps2Empty },
      updatedAt: '2026-11-11T12:00:00.000Z',
      stale: false,
    },
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('WeekOrganizer', () => {
  it('adds a commitment and saves with expectedRevision', async () => {
    render(<WeekOrganizer />);
    await screen.findByText('Dale estructura a tu semana');
    await userEvent.click(screen.getByRole('button', { name: 'Añadir compromiso' }));
    await userEvent.click(screen.getByRole('button', { name: 'Listo' }));
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    await waitFor(() => expect(saveMock).toHaveBeenCalled());
    expect(saveMock.mock.calls[0][1]).toMatchObject({
      expectedRevision: 0,
      weekStart: '2026-11-09',
      actions: { newActions: [], references: [] },
    });
  });

  it('surfaces stale conflict', async () => {
    saveMock.mockRejectedValueOnce(
      new WeekPlanStaleError({
        message: 'Esta semana cambió en otra pestaña.',
        code: 'STALE_WEEK_PLAN',
        currentRevision: 2,
        draft: {
          id: 'd1',
          weekStart: '2026-11-09',
          revision: 2,
          payload: { commitments: [], rest: null, ...ps2Empty },
          updatedAt: '2026-11-11T12:00:00.000Z',
          stale: false,
        },
      }),
    );
    render(<WeekOrganizer />);
    await screen.findByText('Dale estructura a tu semana');
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    await screen.findByText('Esta semana cambió en otra pestaña.');
  });

  it('keeps the editor open when a commitment has no day', async () => {
    render(<WeekOrganizer />);
    await screen.findByText('Dale estructura a tu semana');
    await userEvent.click(screen.getByRole('button', { name: 'Añadir compromiso' }));
    for (const day of ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes']) {
      await userEvent.click(screen.getByRole('button', { name: day }));
    }
    await userEvent.click(screen.getByRole('button', { name: 'Listo' }));
    expect(screen.getByText('Elige al menos un día.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Listo' })).toBeTruthy();
  });

  it('saves a rest window that crosses midnight and can remove it', async () => {
    render(<WeekOrganizer />);
    await screen.findByText('Dale estructura a tu semana');
    await userEvent.click(screen.getByRole('button', { name: 'Añadir descanso' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sábado' }));
    await userEvent.click(screen.getByRole('button', { name: /Hora de acostarme/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Hora 22' }));
    await userEvent.click(screen.getByRole('button', { name: 'Minuto 00' }));
    await userEvent.click(screen.getByRole('button', { name: 'Usar esta hora' }));
    await userEvent.click(screen.getByRole('button', { name: /Hora de levantarme/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Hora 06' }));
    await userEvent.click(screen.getByRole('button', { name: 'Minuto 00' }));
    await userEvent.click(screen.getByRole('button', { name: 'Usar esta hora' }));
    await userEvent.click(screen.getByRole('button', { name: 'Listo' }));
    expect(screen.getByText('22:00 a 06:00, hasta el día siguiente')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Editar descanso de sábado' }));
    await userEvent.click(screen.getByRole('button', { name: 'Quitar esta ventana' }));
    expect(screen.queryByText('22:00 a 06:00, hasta el día siguiente')).toBeNull();
  });

  it('keeps local data on network error', async () => {
    saveMock.mockRejectedValueOnce(new JourneyApiError('falló', 500, null, null));
    render(<WeekOrganizer />);
    await screen.findByText('Dale estructura a tu semana');
    await userEvent.click(screen.getByRole('button', { name: 'Añadir compromiso' }));
    await userEvent.click(screen.getByRole('button', { name: 'Listo' }));
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    await screen.findByText(/No se guardó/);
    expect(screen.getByText('Trabajo, Lunes a viernes')).toBeTruthy();
  });
});
