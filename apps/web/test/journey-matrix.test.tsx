/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class ResizeObserverMock {
  observe() {}
  disconnect() {}
}
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', ResizeObserverMock);
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/panel');
});

afterEach(() => {
  cleanup();
});

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode; className?: string; 'aria-label'?: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { JourneyMatrix } from '@/components/member/JourneyMatrix';
import type { MatrixRow } from '@/lib/journey-api';

function row(partial: Partial<MatrixRow> & Pick<MatrixRow, 'territory' | 'label'>): MatrixRow {
  return {
    discover: { state: 'NOT_STARTED', settled: 0, required: 11, exceptionCount: 0 },
    planCount: 0,
    plan: null,
    ...partial,
  };
}

const rows: MatrixRow[] = [
  row({ territory: 'MENTALIDAD', label: 'Mentalidad' }),
  row({ territory: 'FINANZAS', label: 'Finanzas' }),
  row({ territory: 'RELACIONES', label: 'Relaciones' }),
  row({ territory: 'SALUD_FISICA', label: 'Salud física' }),
];

describe('JourneyMatrix', () => {
  it('renders a semantic 4×3 table with phase headers', () => {
    render(<JourneyMatrix rows={rows} weekStart="2026-10-26" />);
    expect(screen.getByRole('heading', { name: 'Tus ámbitos' })).toBeTruthy();
    const table = screen.getByRole('table', { name: 'Tus ámbitos por fase' });
    expect(table.querySelectorAll('tbody tr').length).toBe(4);
    expect(screen.getByRole('columnheader', { name: 'Descubre' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Diseña' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Actúa' })).toBeTruthy();
    expect(screen.getByRole('rowheader', { name: /Mentalidad/ })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /Explorar Descubre en/ }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /Crear plan de/ }).length).toBeGreaterThan(0);
  });

  it('shows discover progress, exceptions and focus chip copy', () => {
    const focused = rows.map((item, index) =>
      index === 0
        ? {
            ...item,
            discover: { state: 'PARTIAL' as const, settled: 3, required: 11, exceptionCount: 2 },
            planCount: 1,
            plan: {
              id: 'p1',
              title: 'Plan',
              stage: 'PREPARING' as const,
              isFocus: true,
              nextOccasion: null,
              week: null,
            },
          }
        : item,
    );
    render(<JourneyMatrix rows={focused} weekStart="2026-10-26" />);
    expect(screen.getAllByText('3 de 11 respondidas').length).toBeGreaterThan(0);
    expect(screen.getAllByText('2 respuestas sin respuesta directa').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: '2 respuestas sin respuesta directa' })[0]?.getAttribute('href')).toBe(
      '/ambito/MENTALIDAD?fase=descubre&excepciones=1',
    );
    expect(screen.getAllByText('Plan principal').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /Continuar diseño de Mentalidad/ })).toBeTruthy();
    expect(screen.queryByText('En preparación')).toBeNull();
    expect(screen.getAllByLabelText('Sin acciones disponibles').length).toBeGreaterThan(0);
  });

  it('keeps Actúa as the week action without status lines', () => {
    const active = rows.map((item, index) =>
      index === 0
        ? {
            ...item,
            planCount: 1,
            plan: {
              id: 'p1',
              title: 'Plan',
              stage: 'ACTIVE' as const,
              isFocus: false,
              nextOccasion: { title: 'Escribir', day: '2026-11-12' },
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
        : item,
    );
    render(<JourneyMatrix rows={active} weekStart="2026-11-09" />);
    expect(screen.getByRole('link', { name: /Ver progreso en Mentalidad/ })).toBeTruthy();
    expect(screen.getByText('12 nov')).toBeTruthy();
    expect(screen.queryByText('En curso')).toBeNull();
    expect(screen.queryByText('1 ocasión hecha')).toBeNull();
  });

  it('keeps the three phases visible as a selector and restores the chosen one', async () => {
    const first = render(<JourneyMatrix rows={rows} weekStart="2026-10-26" />);
    const actua = screen.getAllByRole('tab', { name: 'Actúa' })[0];
    expect(screen.getAllByRole('tab', { name: 'Descubre' })[0].getAttribute('aria-selected')).toBe('true');
    expect(document.getElementById('mk-mx-tab-disena')).toBeTruthy();
    await userEvent.click(actua);
    expect(actua.getAttribute('aria-selected')).toBe('true');
    expect(screen.getAllByLabelText('Sin acciones disponibles').length).toBeGreaterThanOrEqual(4);
    first.unmount();
    render(<JourneyMatrix rows={rows} weekStart="2026-10-26" />);
    expect(screen.getAllByRole('tab', { name: 'Actúa' })[0].getAttribute('aria-selected')).toBe('true');
  });
});
