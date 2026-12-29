/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SessionGlanceSheet } from '@/features/week/editor/SessionGlanceSheet';

afterEach(() => cleanup());

function renderLogGlance(overrides: Partial<Parameters<typeof SessionGlanceSheet>[0]> = {}) {
  const onSaveMove = vi.fn();
  const onSaveTitle = vi.fn();
  const onDelete = vi.fn();
  render(
    <div data-mk-surface="member">
      <SessionGlanceSheet
        open
        title="Gimnasio"
        when="Miércoles 23 de diciembre · 18:30–19:30"
        status="Realizada"
        canRecord
        canEdit={false}
        canDelete
        deleteNote="Este registro se quitará del calendario."
        busy={false}
        logMove={{
          weekStart: '2026-12-21',
          todayIso: '2026-12-26',
          day: 3,
          start: '18:30',
          durationMinutes: 60,
          allowFutureDays: true,
          onSave: onSaveMove,
        }}
        onDone={() => undefined}
        onPartial={() => undefined}
        onSkip={() => undefined}
        onEdit={() => undefined}
        onDelete={onDelete}
        onClose={() => undefined}
        {...overrides}
      />
    </div>,
  );
  return { onSaveMove, onSaveTitle, onDelete };
}

describe('SessionGlanceSheet', () => {
  it('moves a recorded activity to another day in the same week', async () => {
    const user = userEvent.setup();
    const { onSaveMove } = renderLogGlance();
    await user.click(screen.getByRole('button', { name: 'Cambiar horario' }));
    expect(screen.getByRole('heading', { name: 'Cambiar horario' })).toBeTruthy();
    expect(screen.getByText('Gimnasio · 1 h')).toBeTruthy();
    expect(screen.getByText('21–27 de diciembre')).toBeTruthy();
    expect(screen.getByText('Inicio')).toBeTruthy();
    expect(screen.getByText('Fin')).toBeTruthy();
    expect(document.querySelector('[aria-hidden="true"] svg')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Domingo 27 de diciembre' })).toHaveProperty('disabled', false);
    expect(screen.getByRole('button', { name: 'Guardar horario' })).toHaveProperty('disabled', true);
    await user.click(screen.getByRole('radio', { name: 'Jueves 24 de diciembre' }));
    await user.click(screen.getByRole('button', { name: 'Guardar horario' }));
    expect(onSaveMove).toHaveBeenCalledWith({ day: 4, start: '18:30' });
  });

  it('schedules a routine record moved to a future day of the same week', async () => {
    const user = userEvent.setup();
    const { onSaveMove } = renderLogGlance();
    await user.click(screen.getByRole('button', { name: 'Cambiar horario' }));
    await user.click(screen.getByRole('radio', { name: 'Domingo 27 de diciembre' }));
    expect(screen.getByText('La sesión pasará de “Realizada” a “Programada”.')).toBeTruthy();
    expect(screen.queryByText(/todavía no ocurre/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Agendar sesión' }));
    expect(onSaveMove).toHaveBeenCalledWith({ day: 7, start: '18:30' });
  });

  it('warns with the current execution state when scheduling a future day', async () => {
    const user = userEvent.setup();
    renderLogGlance({ status: 'No realizada' });
    await user.click(screen.getByRole('button', { name: 'Cambiar horario' }));
    await user.click(screen.getByRole('radio', { name: 'Domingo 27 de diciembre' }));
    expect(screen.getByText('La sesión pasará de “No realizada” a “Programada”.')).toBeTruthy();
  });

  it('does not warn when a future move loses no execution state', async () => {
    const user = userEvent.setup();
    renderLogGlance({ status: 'Sin registro' });
    await user.click(screen.getByRole('button', { name: 'Cambiar horario' }));
    await user.click(screen.getByRole('radio', { name: 'Domingo 27 de diciembre' }));
    expect(screen.queryByText(/pasará de/)).toBeNull();
  });

  it('keeps a free record on today or a past day', async () => {
    const user = userEvent.setup();
    renderLogGlance({
      title: 'Caminar',
      logMove: {
        weekStart: '2026-12-21',
        todayIso: '2026-12-26',
        day: 3,
        start: '18:30',
        durationMinutes: 60,
        allowFutureDays: false,
        onSave: () => undefined,
      },
    });
    await user.click(screen.getByRole('button', { name: 'Cambiar horario' }));
    expect(screen.getByRole('radio', { name: 'Domingo 27 de diciembre' })).toHaveProperty('disabled', true);
  });

  it('lets a future scheduled session be deleted', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    renderLogGlance({
      status: 'Programada',
      canRecord: false,
      canEdit: true,
      canDelete: true,
      logMove: null,
      deleteLabel: 'Eliminar sesión',
      deleteKeepLabel: 'Conservar sesión',
      deleteNote: 'Esta sesión se quitará del calendario y quedará pendiente de horario.',
      onDelete,
    });
    expect(screen.queryByRole('button', { name: 'Realizada' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Parcial' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Eliminar sesión' }));
    expect(screen.getByText('Esta sesión se quitará del calendario y quedará pendiente de horario.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Eliminar sesión' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('asks before deleting a record', async () => {
    const user = userEvent.setup();
    const { onDelete } = renderLogGlance();
    await user.click(screen.getByRole('button', { name: 'Eliminar registro' }));
    expect(screen.getByText('Este registro se quitará del calendario.')).toBeTruthy();
    expect(onDelete).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Eliminar registro' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('records a shorter session as partial without changing the planned duration', async () => {
    const user = userEvent.setup();
    const onPartial = vi.fn();
    renderLogGlance({
      status: 'Sin registro',
      canDelete: false,
      logMove: null,
      recordMinutes: { plannedMinutes: 60, actualMinutes: null },
      onPartial,
    });
    expect(screen.getByText('Tiempo programado: 1 h')).toBeTruthy();
    const minutes = screen.getByLabelText('Duración real');
    await user.clear(minutes);
    await user.type(minutes, '40');
    await user.click(screen.getByRole('button', { name: 'Parcial' }));
    expect(onPartial).toHaveBeenCalledWith(40);
  });

  it('lets a free record change its name', async () => {
    const user = userEvent.setup();
    const onSaveTitle = vi.fn();
    renderLogGlance({
      title: 'Caminar',
      titleEdit: { value: 'Caminar', onSave: onSaveTitle },
    });
    await user.click(screen.getByRole('button', { name: 'Cambiar nombre' }));
    const field = screen.getByLabelText('Actividad');
    await user.clear(field);
    await user.type(field, 'Caminar por el barrio');
    await user.click(screen.getByRole('button', { name: 'Guardar nombre' }));
    expect(onSaveTitle).toHaveBeenCalledWith('Caminar por el barrio');
  });
});
