/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SlotActionSheet, type SlotTarget } from '@/features/week/editor/SlotActionSheet';
import type { WeekSession } from '@/lib/life/life-overlay';

afterEach(() => cleanup());

const target: SlotTarget = { day: 6, minute: 21 * 60, start: '21:00', durationMinutes: 75 };

function session(partial: Partial<WeekSession> & Pick<WeekSession, 'id' | 'name'>): WeekSession {
  return {
    activityId: partial.activityId ?? partial.id,
    type: 'sport',
    minutes: 60,
    day: null,
    iso: null,
    start: null,
    end: null,
    spansNextDay: false,
    revision: 0,
    shield: null,
    status: 'PLANNED',
    ...partial,
  };
}

function renderSheet(overrides: Partial<Parameters<typeof SlotActionSheet>[0]> = {}) {
  const onConfirmFreeSession = vi.fn();
  const onSaveQuickLog = vi.fn();
  render(
    <div data-mk-surface="member">
      <SlotActionSheet
        slotTarget={target}
        canRecord
        canScheduleWeek
        freeSessions={[
          session({ id: 'g1', activityId: 'gym', name: 'Gimnasio' }),
          session({ id: 'g2', activityId: 'gym', name: 'Gimnasio' }),
          session({ id: 'g3', activityId: 'gym', name: 'Gimnasio' }),
        ]}
        schedulablePlanActions={[]}
        missingDurationPlanCount={0}
        weekStart="2026-12-21"
        todayIso="2026-12-26"
        weekLogs={[]}
        selectedPlanAction={null}
        selectedPlanPick={null}
        planBusy={false}
        planError={null}
        logBusy={false}
        logError={null}
        onClose={() => undefined}
        onConfirmFreeSession={onConfirmFreeSession}
        onPickPlanAction={() => undefined}
        onPlanPickChange={() => undefined}
        onConfirmPlanAction={() => undefined}
        onBackFromPlanAction={() => undefined}
        onSaveQuickLog={onSaveQuickLog}
        onAddToRoutine={() => undefined}
        {...overrides}
      />
    </div>,
  );
  return { onConfirmFreeSession, onSaveQuickLog };
}

describe('SlotActionSheet', () => {
  it('uses the civil date and hides the mode label when both modes exist', () => {
    renderSheet();
    expect(screen.getByRole('heading', { name: 'Sábado 26 de diciembre' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Agendar' })).toBeTruthy();
    expect(screen.getByText('Qué hacer').className).toContain('mk-mx-sr-only');
  });

  it('schedules one equivalent occurrence without asking among identical sessions', async () => {
    const user = userEvent.setup();
    const { onConfirmFreeSession } = renderSheet();
    expect(screen.getByText('1 h · 3 sesiones')).toBeTruthy();
    expect(screen.queryByText('Sesión 1')).toBeNull();
    await user.click(screen.getByRole('button', { name: /Gimnasio/ }));
    expect(screen.getByRole('button', { name: 'Agendar sesión' })).toBeTruthy();
    expect(screen.queryByText('Realizada')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Agendar sesión' }));
    expect(onConfirmFreeSession).toHaveBeenCalledTimes(1);
    expect(onConfirmFreeSession.mock.calls[0][0].id).toBe('g1');
    expect(onConfirmFreeSession.mock.calls[0][2].record).toBeUndefined();
  });

  it('keeps Guardar registro on the custom form even when sessions exist', async () => {
    const user = userEvent.setup();
    const { onSaveQuickLog } = renderSheet();
    await user.click(screen.getByRole('radio', { name: 'Registrar' }));
    expect(screen.queryByRole('button', { name: 'Guardar registro' })).toBeNull();
    expect(screen.queryByLabelText('Actividad')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Registrar otra actividad' }));
    expect(screen.getByRole('button', { name: 'Guardar registro' })).toBeTruthy();
    await user.type(screen.getByLabelText('Actividad'), 'Caminar');
    await user.keyboard('{Enter}');
    expect(onSaveQuickLog).toHaveBeenCalledWith({ title: 'Caminar', status: 'DONE', actualMinutes: 75, target });
  });

  it('records an unscheduled session for today with Agendar y registrar', async () => {
    const user = userEvent.setup();
    renderSheet();
    await user.click(screen.getByRole('radio', { name: 'Registrar' }));
    await user.click(screen.getByRole('button', { name: /Gimnasio/ }));
    expect(screen.getByRole('button', { name: 'Agendar y registrar' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Realizada' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Parcial' })).toBeTruthy();
    expect(screen.getByLabelText('Duración real')).toBeTruthy();
  });

  it('records a shorter routine session as partial', async () => {
    const user = userEvent.setup();
    const { onConfirmFreeSession } = renderSheet({ preferRecord: true });
    await user.click(screen.getByRole('button', { name: /Gimnasio/ }));
    const minutes = screen.getByLabelText('Duración real');
    await user.clear(minutes);
    await user.type(minutes, '40');
    await user.click(screen.getByRole('button', { name: 'Parcial' }));
    await user.click(screen.getByRole('button', { name: 'Agendar y registrar' }));
    expect(onConfirmFreeSession).toHaveBeenCalledTimes(1);
    expect(onConfirmFreeSession.mock.calls[0][2]).toMatchObject({ record: 'PARTIAL', actualMinutes: 40 });
  });

  it('records the next weekly session on another day instead of reusing the first', async () => {
    const user = userEvent.setup();
    const { onConfirmFreeSession } = renderSheet({
      slotTarget: { day: 4, minute: 18 * 60, start: '18:00', durationMinutes: 60 },
      preferRecord: true,
      weekLogs: [{ occurrenceId: 'g1', day: '2026-12-23' }],
    });
    expect(screen.getByText('1 h · 2 sesiones')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /Gimnasio/ }));
    await user.click(screen.getByRole('button', { name: 'Guardar registro' }));
    expect(onConfirmFreeSession).toHaveBeenCalledTimes(1);
    expect(onConfirmFreeSession.mock.calls[0][0].id).toBe('g2');
  });

  it('lets a past day change its recorded time', async () => {
    const user = userEvent.setup();
    renderSheet({
      slotTarget: { day: 1, minute: 20 * 60, start: '20:00', durationMinutes: 60 },
      canRecord: true,
      preferRecord: true,
    });
    await user.click(screen.getByRole('button', { name: /Gimnasio/ }));
    expect(screen.getByRole('button', { name: 'Guardar registro' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Cambiar horario' }));
    expect(screen.getByRole('heading', { name: 'Cambiar horario' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Lunes 21 de diciembre' })).toHaveProperty('disabled', false);
    expect(screen.queryByText('09:15 PM')).toBeNull();
    expect(screen.queryByText('Elegir otra hora')).toBeNull();
  });
});
