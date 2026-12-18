/** @vitest-environment jsdom */
import type { ReactNode } from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlanWeekStrip } from '@/features/week/PlanWeekStrip';
import { fetchPlanPlacements, type PlanPlacementsWeekDto } from '@/lib/plan-placements-api';

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

vi.mock('@/lib/plan-placements-api', () => ({
  fetchPlanPlacements: vi.fn(),
  savePlanPlacements: vi.fn(),
}));

vi.mock('@/lib/journey-api', () => ({
  journeyCalendar: vi.fn(async () => null),
  saveRecord: vi.fn(),
}));

afterEach(cleanup);

const WEEK = '2026-12-14';
const TODAY = '2026-12-18';

function week(records: Array<{ status: string }>, placements = 0, occasions = 1): PlanPlacementsWeekDto {
  return {
    weekStart: WEEK,
    weekEnd: '2026-12-20',
    today: TODAY,
    revision: 1,
    planNotFound: false,
    plans: [{ id: 'plan-1', title: 'Claridad', stage: 'ACTIVE', territory: 'MENTALIDAD' }],
    actions: [{
      actionId: 'act-1',
      planId: 'plan-1',
      planTitle: 'Claridad',
      title: 'Escribir una frase',
      doneWhen: 'Quedó escrita.',
      occasionsPerWeek: occasions,
      minutesPerOccasion: 15,
      cue: null,
      contractDigest: 'digest',
    }],
    placementsByActionId: {
      'act-1': Array.from({ length: placements }, (_, index) => ({
        id: `pl-${index}`,
        day: index + 1,
        time: { kind: 'AT' as const, start: '18:30' },
      })),
    },
    records: records.map((row, index) => ({
      id: `rec-${index}`,
      actionId: 'act-1',
      day: TODAY,
      occasionKey: `occ-${index}`,
      status: row.status,
      note: null,
    })),
  };
}

function renderStrip() {
  render(
    <PlanWeekStrip
      token="token"
      weekStart={WEEK}
      todayIso={TODAY}
      planFilterId="plan-1"
      onSelectPlan={() => {}}
      onClearPlan={() => {}}
    />,
  );
}

describe('cumplimiento de la franja del plan', () => {
  it('no trata un registro no realizado como sesión cumplida y deja programar', async () => {
    vi.mocked(fetchPlanPlacements).mockResolvedValue(week([{ status: 'SKIPPED' }]));
    renderStrip();
    expect(await screen.findByText('0/1')).toBeTruthy();
    expect(screen.getByText(/1 no realizada/)).toBeTruthy();
    expect(screen.queryByText('Realizada esta semana')).toBeNull();
    expect(screen.getByRole('button', { name: 'Programar una sesión' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Marcar como realizada hoy' })).toBeTruthy();
  });

  it('cuenta la parcial aparte y no cierra la semana', async () => {
    vi.mocked(fetchPlanPlacements).mockResolvedValue(week([{ status: 'PARTIAL' }]));
    renderStrip();
    expect(await screen.findByText('0/1')).toBeTruthy();
    expect(screen.getAllByText(/1 parcial/).length).toBeGreaterThan(0);
    expect(screen.queryByText('Realizada esta semana')).toBeNull();
    expect(screen.getByRole('button', { name: 'Programar una sesión' })).toBeTruthy();
  });

  it('marca la semana realizada solo con DONE y sigue permitiendo ubicar una hora si falta', async () => {
    vi.mocked(fetchPlanPlacements).mockResolvedValue(week([{ status: 'DONE' }]));
    renderStrip();
    expect(await screen.findByText('1/1')).toBeTruthy();
    expect(screen.getByText('Realizada esta semana')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Marcar como realizada hoy' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Programar una sesión' })).toBeTruthy();
  });

  it('oculta programar cuando las sesiones previstas ya tienen hora, aunque no estén realizadas', async () => {
    vi.mocked(fetchPlanPlacements).mockResolvedValue(week([{ status: 'SKIPPED' }], 1));
    renderStrip();
    await waitFor(() => expect(screen.getByText('0/1')).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Programar una sesión' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Añadir horario' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Marcar como realizada hoy' })).toBeTruthy();
  });
});
