/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PlayerStage } from '@/features/diagnostic/PlayerStage';
import { presentProgress, ProgressRail, questionnaireStageLabel } from '@/features/diagnostic/ProgressRail';

afterEach(() => cleanup());

describe('progreso total', () => {
  it.each([
    [0, 0, 'Progreso total: 0 %', '0 %'],
    [0.42, 0.42, 'Progreso total: 0,4 %', '0,4 %'],
    [0.04, 0.04, 'Progreso total: 0,1 %', '0,1 %'],
    [37.26, 37.26, 'Progreso total: 37,3 %', '37,3 %'],
    [99.96, 99.96, 'Progreso total: 99,9 %', '99,9 %'],
    [100, 100, 'Progreso total: 100 %', '100 %'],
    [Number.NaN, 0, 'Progreso total: 0 %', '0 %'],
    [-4, 0, 'Progreso total: 0 %', '0 %'],
  ])('formatea %s', (pct, width, text, amount) => {
    expect(presentProgress(pct)).toEqual({ width, text, amount });
  });

  it('deja la salida fuera del indicador y mide el recorrido, no el módulo', () => {
    render(
      <ProgressRail
        pct={0.42}
        questionIndex={2}
        questionTotal={5}
        passIndex={8}
        passTotal={17}
        moduleTitle="Mentalidad e identidad"
        contextLabel="Auditoría inicial"
        exitLabel="Guardar y salir"
        onExit={() => undefined}
      />,
    );
    const bar = screen.getByRole('progressbar');
    expect(bar.getAttribute('aria-label')).toBe('Avance del recorrido: 8 de 17');
    expect(bar.getAttribute('aria-valuenow')).toBe(String((8 / 17) * 100));
    expect(bar.contains(screen.getByRole('button', { name: 'Guardar y salir' }))).toBe(false);
    expect(screen.getByText('Pregunta 2 de 5')).toBeTruthy();
    expect(screen.queryByText('Exploración total: 0,4 %')).toBeNull();
  });

  it('en la intro conserva el mismo denominador del recorrido', () => {
    render(
      <ProgressRail
        pct={12}
        moduleOrder={4}
        moduleTotal={6}
        passIndex={8}
        passTotal={17}
        moduleTitle="Familia"
        contextLabel="Relaciones"
        aside="Módulo 4 de 6"
      />,
    );
    const bar = screen.getByRole('progressbar');
    expect(bar.getAttribute('aria-label')).toBe('Avance del recorrido: 8 de 17');
    expect(bar.getAttribute('aria-valuenow')).toBe(String((8 / 17) * 100));
    expect(screen.getByText('Módulo 4 de 6')).toBeTruthy();
  });

  it('en la última pregunta del módulo la barra no finge el cierre del recorrido', () => {
    render(
      <ProgressRail
        pct={12}
        questionIndex={3}
        questionTotal={3}
        passIndex={10}
        passTotal={17}
        moduleTitle="Familia"
        contextLabel="Relaciones"
      />,
    );
    const bar = screen.getByRole('progressbar');
    expect(bar.getAttribute('aria-label')).toBe('Avance del recorrido: 10 de 17');
    expect(bar.getAttribute('aria-valuenow')).toBe(String((10 / 17) * 100));
    expect(screen.getByText('Pregunta 3 de 3')).toBeTruthy();
  });

  it('no llama auditoría a una radiografía ni al perfil', () => {
    expect(questionnaireStageLabel('e-aud-s3')).toBe('Auditoría inicial');
    expect(questionnaireStageLabel('f-rad-002-s1')).toBe('Radiografía');
    expect(questionnaireStageLabel('e-per-ikigai')).toBe('Exploración personal');
    expect(questionnaireStageLabel(null, { personalDepth: true })).toBe('Exploración personal');
    expect(questionnaireStageLabel(null)).toBe('Cuestionario');
  });
});

describe('barra de navegación', () => {
  it('deja Continuar a todo el ancho y pone Anterior en la cabecera', () => {
    render(
      <PlayerStage header={null} primary={{ label: 'Continuar', onClick: () => undefined }} note="Tu respuesta se guarda al continuar.">
        <p>Pregunta</p>
      </PlayerStage>,
    );
    const primary = screen.getByRole('button', { name: 'Continuar' });
    expect(primary.closest('.dk-stage__nav')).toBeTruthy();
    expect(primary.parentElement?.querySelectorAll('button')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Anterior' })).toBeNull();
    expect(screen.getByText('Tu respuesta se guarda al continuar.')).toBeTruthy();
    cleanup();
    render(
      <ProgressRail
        pct={0}
        contextLabel="Auditoría inicial"
        back={{ onClick: () => undefined }}
        exitLabel="Guardar y salir"
        onExit={() => undefined}
      />,
    );
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Guardar y salir' }).textContent).toContain('Salir');
  });
});
