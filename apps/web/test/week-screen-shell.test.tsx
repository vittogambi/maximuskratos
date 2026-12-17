/** @vitest-environment jsdom */
import type { ReactNode } from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WeekScreenShell } from '@/features/week/chrome/WeekScreenShell';

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

afterEach(cleanup);

function shell(offset: number, handlers: { prev?: () => void; next?: () => void; today?: () => void } = {}) {
  const onPrevWeek = handlers.prev ?? vi.fn();
  const onNextWeek = handlers.next ?? vi.fn();
  const onToday = handlers.today ?? vi.fn();
  const viewedWeek = offset === 0 ? '2026-11-16' : '2026-11-30';
  const weekEnd = offset === 0 ? '2026-11-22' : '2026-12-06';
  return {
    onPrevWeek,
    onNextWeek,
    onToday,
    props: {
      view: 'actions' as const,
      viewedWeek,
      weekEnd,
      query: '',
      offset,
      showOrganizeLink: false,
      onPrevWeek,
      onNextWeek,
      onToday,
    },
  };
}

describe('navegación de la semana', () => {
  it('deja Hoy en su sitio y lo apaga en la semana actual', () => {
    const { props } = shell(0);
    render(<WeekScreenShell {...props}><p>contenido</p></WeekScreenShell>);
    const today = screen.getByRole('button', { name: /Hoy/ });
    const previous = screen.getByRole('button', { name: 'Semana anterior' });
    const next = screen.getByRole('button', { name: 'Semana siguiente' });
    expect((today as HTMLButtonElement).disabled).toBe(true);
    expect(today.compareDocumentPosition(previous) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(previous.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('16 a 22 nov')).toBeTruthy();
  });

  it('vuelve con Hoy y mueve la semana con las flechas del teclado', async () => {
    const user = userEvent.setup();
    const prev = vi.fn();
    const next = vi.fn();
    const today = vi.fn();
    const away = shell(2, { prev, next, today });
    const { rerender } = render(<WeekScreenShell {...away.props}><p>contenido</p></WeekScreenShell>);
    expect((screen.getByRole('button', { name: /Hoy/ }) as HTMLButtonElement).disabled).toBe(false);
    await user.click(screen.getByRole('button', { name: /Hoy/ }));
    expect(today).toHaveBeenCalledOnce();

    const previous = screen.getByRole('button', { name: 'Semana anterior' });
    previous.focus();
    await user.keyboard('{ArrowRight}');
    expect(next).toHaveBeenCalledOnce();
    await user.keyboard('{ArrowLeft}');
    expect(prev).toHaveBeenCalledOnce();
    await user.keyboard('{Home}');
    expect(today).toHaveBeenCalledTimes(2);

    const home = shell(0);
    rerender(<WeekScreenShell {...away.props}><p>contenido</p></WeekScreenShell>);
    rerender(
      <WeekScreenShell {...home.props} onPrevWeek={prev} onNextWeek={next} onToday={today}>
        <p>contenido</p>
      </WeekScreenShell>,
    );
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe('Semana del 16 a 22 nov');
    });
  });
});
