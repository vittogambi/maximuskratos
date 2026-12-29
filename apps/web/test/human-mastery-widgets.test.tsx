/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { MetricValue } from '@/components/ui/MetricValue';
import { Toast } from '@/components/ui/Toast';
import {
  ActivePlanWidget,
  DiagnosticCoverageWidget,
  PersonalReadingWidget,
  ReviewSummaryWidget,
  TodayCommitmentWidget,
  WeeklyPulseWidget,
  buildCalendarWeekCadence,
} from '@/components/widgets';
import type { CalendarPayload } from '@/lib/journey-api';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode; className?: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

afterEach(() => cleanup());

describe('Human Mastery primitives & widgets', () => {
  it('ProgressRing refuses to render when denominator is 0 or invalid', () => {
    const { container } = render(<ProgressRing value={0} max={0} label="Sin denominador" />);
    expect(container.firstChild).toBeNull();
  });

  it('ProgressRing renders honest percentage when denominator is valid', () => {
    render(<ProgressRing value={2} max={5} label="2 de 5 acciones realizadas" />);
    expect(screen.getByRole('img', { name: '2 de 5 acciones realizadas' })).toBeTruthy();
    expect(screen.getByText('40%')).toBeTruthy();
  });

  it('MetricValue renders figure, denominator, unit, and context', () => {
    render(<MetricValue label="Ejecución" value={3} denominator={5} unit="hechas" context="2 por delante" />);
    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.getByText('/ 5')).toBeTruthy();
    expect(screen.getByText('2 por delante')).toBeTruthy();
  });

  it('WeeklyPulseWidget hides ring when totalCounted is 0 and exposes empty-week copy', () => {
    render(<WeeklyPulseWidget period="Semana del 23 a 29 nov" done={0} totalCounted={0} />);
    expect(screen.getByText('Sin acciones programadas en esta semana')).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('WeeklyPulseWidget renders error state with retry callback', () => {
    const onRetry = vi.fn();
    render(<WeeklyPulseWidget status="error" onRetry={onRetry} />);
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('TodayCommitmentWidget exposes one primary action, criterion, and error alert', () => {
    const onDone = vi.fn();
    render(
      <TodayCommitmentWidget
        occasion={{
          actionId: 'a-1',
          day: '2026-11-25',
          title: 'Cumplir el bloque matutino',
          doneWhen: 'Antes de las 10:00 sin mensajes.',
          planId: 'p-1',
          planTitle: 'Una promesa pequeña',
          territory: 'MENTALIDAD',
          flexible: false,
        }}
        others={1}
        saving={false}
        error="No se pudo registrar."
        onDone={onDone}
      />,
    );
    expect(screen.queryByText('Antes de las 10:00 sin mensajes.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cómo darla por hecha' }));
    expect(screen.getByText('Antes de las 10:00 sin mensajes.')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe('No se pudo registrar.');
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como hecha' }));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('link', { name: 'Ver la otra de hoy' })).toBeTruthy();
  });

  it('Toast renders live message and invokes Undo action', () => {
    const onAction = vi.fn();
    render(<Toast message="Quedó registrada" actionLabel="Deshacer" onAction={onAction} />);
    expect(screen.getByRole('status').textContent).toContain('Quedó registrada');
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('buildCalendarWeekCadence derives 7 civil days from CalendarPayload and returns undefined without active plans', () => {
    expect(buildCalendarWeekCadence(null)).toBeUndefined();
    const cal = {
      today: '2026-11-25',
      weekStart: '2026-11-23',
      plans: [
        {
          id: 'p-1',
          title: 'Plan',
          status: 'ACTIVE',
          stage: 'ACTIVE',
          actions: [
            { id: 'a-1', title: 'A', doneWhen: 'D', weekday: 1, active: true, pausedAt: null },
            { id: 'a-2', title: 'B', doneWhen: 'D', weekday: 3, active: true, pausedAt: null },
          ],
        },
      ],
      records: [{ id: 'r-1', actionId: 'a-1', day: '2026-11-23', status: 'DONE' }],
    } as unknown as CalendarPayload;
    const cadence = buildCalendarWeekCadence(cal);
    expect(cadence).toHaveLength(7);
    expect(cadence?.[0]).toEqual({ day: '2026-11-23', short: 'Lu', state: 'done', isToday: false, label: 'Lunes 23: hecha' });
    expect(cadence?.[2]).toEqual({ day: '2026-11-25', short: 'Mi', state: 'today', isToday: true, label: 'Miércoles 25: hoy' });
    expect(cadence?.[5]).toEqual({ day: '2026-11-28', short: 'Sá', state: 'rest', isToday: false, label: 'Sábado 28: sin acciones programadas' });
  });

  it('DiagnosticCoverageWidget renders honest coverage and suppresses bar/ring without a denominator', () => {
    const { rerender } = render(
      <DiagnosticCoverageWidget
        settled={0}
        required={0}
        percent={0}
        state="NOT_STARTED"
        stateLabel="Sin empezar"
      />,
    );
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryByRole('img')).toBeNull();

    const onContinue = vi.fn();
    rerender(
      <DiagnosticCoverageWidget
        settled={6}
        required={16}
        percent={38}
        state="PARTIAL"
        stateLabel="En curso"
        onContinue={onContinue}
        exceptionsCount={2}
        exceptionsHref="/ambito/FINANZAS?excepciones=1"
      />,
    );
    expect(screen.getByRole('progressbar')).toBeTruthy();
    expect(screen.getByText('6')).toBeTruthy();
    expect(screen.getByText('/ 16')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Seguir respondiendo' }));
    expect(onContinue).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('link', { name: 'Ver 2 excepciones' })).toBeTruthy();
  });

  it('PersonalReadingWidget renders 3-level disclosure: interpretation, recognition, and declared evidence', () => {
    render(
      <PersonalReadingWidget
        interpretation="Sueles postergar cierres cuando la tarea se vuelve ambigua."
        recognition="Dijiste que te representa."
        evidence={[
          { raw: 'raw-1', question: '¿Con qué frecuencia postergas?', answer: 'Marcaste 4 de 5.' },
        ]}
      />,
    );
    expect(screen.getByText('Sueles postergar cierres cuando la tarea se vuelve ambigua.')).toBeTruthy();
    expect(screen.getByText('Dijiste que te representa.')).toBeTruthy();
    expect(screen.getByText('«¿Con qué frecuencia postergas?»')).toBeTruthy();
    expect(screen.getByText('Marcaste 4 de 5.')).toBeTruthy();
  });

  it('WeeklyPulseWidget explains open flexible occasion honestly and renders compact quiet-day links', () => {
    render(
      <WeeklyPulseWidget
        period="Semana del 23 nov a 29 nov"
        done={1}
        totalCounted={1}
        hasOpenFlexible
        compactWidth
        quietDay={{
          summary: 'Sin acciones programadas hoy.',
          primaryHref: '/semana',
          primaryLabel: 'Ver semana',
          secondaryHref: '/planes/p-1',
          secondaryLabel: 'Ver plan',
        }}
      />,
    );
    expect(screen.getByText('1 de 1 programadas realizadas; queda una acción flexible disponible esta semana.')).toBeTruthy();
    expect(screen.getByText('Sin acciones programadas hoy.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver semana' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver plan' })).toBeTruthy();
  });

  it('ActivePlanWidget differentiates active, draft, and closed plans without fake percentages', () => {
    const basePlan = {
      id: 'p-1',
      title: 'Cerrar pendientes matutinos',
      territory: 'MENTALIDAD',
      status: 'ACTIVE',
      stage: 'ACTIVE',
    } as unknown as Parameters<typeof ActivePlanWidget>[0]['plan'];

    const { rerender } = render(<ActivePlanWidget plan={basePlan} stage="ACTIVE" />);
    expect(screen.getByRole('link', { name: 'Ir a mi semana' })).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();

    rerender(<ActivePlanWidget plan={{ ...basePlan, stage: 'PREPARING' }} stage="PREPARING" />);
    expect(screen.getByRole('link', { name: 'Continuar diseño' })).toBeTruthy();

    rerender(<ActivePlanWidget plan={{ ...basePlan, stage: 'CLOSED' }} stage="CLOSED" />);
    expect(screen.getByText('Consulta lo que quedó guardado')).toBeTruthy();
  });

  it('ReviewSummaryWidget separates structured decisions from personal reflections and invokes edit', () => {
    const onEdit = vi.fn();
    render(
      <ReviewSummaryWidget
        decisions={[
          { label: 'Resultado', value: 'Todavía no lo sé' },
          { label: 'Próxima semana', value: 'Mantener como está' },
        ]}
        reflections={[
          { label: 'Qué pudiste hacer', value: 'Cumplí tres mañanas seguidas antes de abrir mensajes.' },
        ]}
        onEdit={onEdit}
      />,
    );
    expect(screen.getByText('Todavía no lo sé')).toBeTruthy();
    expect(screen.getByText('Cumplí tres mañanas seguidas antes de abrir mensajes.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Editar revisión' }));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });
});
