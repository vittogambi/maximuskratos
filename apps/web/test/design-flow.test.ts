import { describe, expect, it } from 'vitest';
import type { DesignAction, Template } from '@/lib/intervention-api';
import {
  actionsForSave,
  changeFieldPlaceholder,
  changePhraseExamples,
  emptyAction,
  exploreTerritoryAction,
  loadLine,
  moveItem,
  scheduleLabel,
  weeklyLoad,
  withTemplateMinimum,
} from '@/lib/plan-design';

const template = {
  id: 'MEN-A2',
  schedule: { kind: 'WEEKLY', occasionsPerWeek: 2, minutesPerOccasion: 45 },
  minimum: { text: 'Un bloque de 25 minutos.', occasionsPerWeek: 1, minutesPerOccasion: 25 },
} as unknown as Template;

const seeded: DesignAction = {
  key: 'a1',
  title: 'Reserva un bloque',
  doneWhen: 'El bloque ocurrió',
  cue: null,
  minimum: 'Un bloque de 25 minutos.',
  schedule: { kind: 'WEEKLY', occasionsPerWeek: 2, minutesPerOccasion: 45 },
  contentTags: [],
  source: { kind: 'TEMPLATE', templateId: 'MEN-A2', usesMinimum: false },
  basis: 1,
};

describe('ejemplos del paso 1', () => {
  it('filtra por ámbito y objetivo sin mezclar otros enfoques', () => {
    const pareja = changePhraseExamples('RELACIONES', 'pareja');
    expect(pareja).toHaveLength(1);
    expect(pareja[0]?.phrase).toMatch(/pareja/);
    expect(changeFieldPlaceholder('RELACIONES', 'pareja')).toBe('Me gustaría que mi pareja y yo...');
    expect(exploreTerritoryAction('SALUD_FISICA')).toBe('Explorar mi salud física');
  });
});

describe('editor de acciones', () => {
  it('describe la frecuencia en palabras', () => {
    expect(scheduleLabel({ kind: 'WEEKLY', occasionsPerWeek: 1, minutesPerOccasion: 20 })).toBe('1 vez por semana · 20 min');
    expect(scheduleLabel({ kind: 'ONCE', week: 2, minutesPerOccasion: 30 })).toBe('Semana 2 · Una vez · 30 min');
  });

  it('reordena sin perder elementos y no sale de los límites', () => {
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(moveItem(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
  });

  it('la carga mínima de la plantilla cambia los números, no el texto', () => {
    const reduced = withTemplateMinimum(seeded, template, true);
    expect(reduced.title).toBe('Reserva un bloque');
    expect(reduced.schedule).toEqual({ kind: 'WEEKLY', occasionsPerWeek: 1, minutesPerOccasion: 25 });
    expect(withTemplateMinimum(reduced, template, false).schedule).toEqual(seeded.schedule);
  });

  it('suma la carga por semana y la cuenta en palabras', () => {
    const once: DesignAction = { ...emptyAction(3), title: 'Llamar', schedule: { kind: 'ONCE', week: 2, minutesPerOccasion: 30 } };
    const byWeek = weeklyLoad([seeded, once], 3);
    expect(byWeek).toEqual([90, 120, 90]);
    expect(loadLine(byWeek, { substantiveActionCount: 2 })).toBe('Semana 1: 90 min · Semana 2: 120 min · Semana 3: 90 min');
    expect(loadLine([60, 60], { substantiveActionCount: 1 })).toBe('60 min por semana');
    expect(loadLine([0], { substantiveActionCount: 0 })).toBe('Aún no has añadido acciones.');
    expect(loadLine([0], { substantiveActionCount: 2 })).toBe(
      'Revisa los minutos de cada acción para estimar la dedicación.',
    );
  });

  it('una acción nueva no inventa una clave ni un origen', () => {
    const body = actionsForSave([{ ...emptyAction(1), title: 'Nueva', cue: '  ' }, seeded]);
    expect(body[0]).toMatchObject({ key: undefined, cue: null, usesMinimum: undefined });
    expect(body[1]).toMatchObject({ key: 'a1', usesMinimum: false });
  });
});
