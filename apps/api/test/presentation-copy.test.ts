import { describe, expect, it } from 'vitest';
import { PACK as MENTALIDAD, TEMPLATES as MEN_TEMPLATES } from '../src/journey/intervention/mentalidad';
import { PACK as FINANZAS } from '../src/journey/intervention/finanzas';
import { PACK as RELACIONES } from '../src/journey/intervention/relaciones';
import { PACK as SALUD } from '../src/journey/intervention/salud';
import {
  PRESENTATION_TEMPLATE_IDS,
  briefActionTitle,
  presentReadingView,
  presentStoredIndicator,
  presentStoredTemplate,
  presentTemplate,
} from '../src/journey/intervention/presentation-copy';

describe('copy de presentación V12.1', () => {
  it('cubre las 22 plantillas sin cambiar horario, horizonte ni indicadores', () => {
    const templates = [MENTALIDAD, FINANZAS, RELACIONES, SALUD].flatMap((pack) => pack.templates);
    expect(templates.map((row) => row.id).sort()).toEqual([...PRESENTATION_TEMPLATE_IDS].sort());
    for (const template of templates) {
      const shown = presentTemplate(template);
      expect(shown.id).toBe(template.id);
      expect(shown.version).toBe(template.version);
      expect(shown.schedule).toEqual(template.schedule);
      expect(shown.horizonWeeks).toBe(template.horizonWeeks);
      expect(shown.minimum.occasionsPerWeek).toBe(template.minimum.occasionsPerWeek);
      expect(shown.minimum.minutesPerOccasion).toBe(template.minimum.minutesPerOccasion);
      expect(shown.indicators.map((row) => row.ref)).toEqual(template.indicators.map((row) => row.ref));
      expect(shown.indicators.map((row) => ({ kind: row.kind, min: row.min, max: row.max, better: row.better }))).toEqual(
        template.indicators.map((row) => ({ kind: row.kind, min: row.min, max: row.max, better: row.better })),
      );
      expect(shown.contentTags).toEqual(template.contentTags);
      expect(briefActionTitle(shown.action)).toBe(shown.shortActionTitle);
      expect(briefActionTitle('Título que escribió la persona')).toBe('Título que escribió la persona');
    }
    const priorities = templates.find((row) => row.id === 'MEN-A1')!;
    expect(priorities.title).toBe('Dale dirección a tu semana');
    expect(presentTemplate(priorities).title).toBe('Organizar tus prioridades');
  });

  it('no reescribe una pregunta congelada ni los valores de opción', () => {
    const decision = MEN_TEMPLATES.find((row) => row.id === 'MEN-B2')!.indicators[0]!;
    const frozen = presentStoredIndicator({ ...decision, question: 'Pregunta congelada en snapshot' });
    expect(frozen.question).toBe('Pregunta congelada en snapshot');
    expect(frozen.options?.map((row) => row.value)).toEqual(['RESUELTA', 'FALTA_INFORMACION', 'PENDIENTE']);
    const shown = presentStoredIndicator(decision);
    expect(shown.options?.map((row) => row.value)).toEqual(['RESUELTA', 'FALTA_INFORMACION', 'PENDIENTE']);
    expect(shown.options?.find((row) => row.value === 'RESUELTA')?.label).toBe('Ya tomé una decisión');
  });

  it('mantiene la pregunta canónica en el catálogo y el disparador de MEN-C2', () => {
    expect(MENTALIDAD.scales.R26.question).toBe('¿Planifico mi semana o, en su mayoría, solo reacciono a ella?');
    expect(FINANZAS.scales['flujo-cubre'].question).toContain('costos');
    expect(RELACIONES.scales['pareja-solidez'].question).toContain('relación de pareja');
    expect(SALUD.scales.entrenamiento.question).toContain('entrenamiento físico');
    expect(SALUD.choices.restriccion.statement).toContain('indicaciones médicas');
    const menC2 = presentTemplate(MEN_TEMPLATES.find((row) => row.id === 'MEN-C2')!);
    expect(menC2.schedule).toEqual({ kind: 'TRIGGER', trigger: 'Cuando se interrumpe tu rutina', minutesPerOccasion: 10 });
    const stored = presentStoredTemplate({
      ...MEN_TEMPLATES.find((row) => row.id === 'MEN-A1')!,
      title: 'Título ya guardado por la persona',
    });
    expect(stored.title).toBe('Título ya guardado por la persona');
  });

  it('cambia la lectura visible y usa la pregunta de confirmación unificada', () => {
    const shown = presentReadingView({
      id: 'coherencia',
      interpretation: 'Puede que tus decisiones de hoy no siempre vayan en la dirección de tu visión.',
      question: '¿Esa visión sigue vigente para ti?',
      asksFocus: null,
      plans: ['MEN-F1'],
    });
    expect(shown.question).toBe('¿Sigue siendo esa la dirección que quieres darle a tu vida?');
    expect(shown.plans).toEqual(['MEN-F1']);
    const pending = presentReadingView({
      id: 'postergacion',
      status: 'TO_CONFIRM',
      interpretation: 'Puede que haya una decisión o un proyecto que estás esperando empezar.',
      question: '¿Esto ocurre actualmente?',
      asksFocus: '¿Cuál es esa decisión o ese proyecto?',
    });
    expect(pending.question).toBe('¿Te reconoces en esta lectura?');
    expect(pending.interpretation).toContain('llevar a la práctica');
  });

  it('conserva el título breve cuando la acción guardada ya no coincide con el catálogo', () => {
    const base = MEN_TEMPLATES.find((row) => row.id === 'MEN-A1')!;
    const stored = presentStoredTemplate({
      ...base,
      title: 'Mi prioridad de la semana',
      action: 'Cada lunes elijo una sola prioridad y reservo tiempo.',
    });
    expect(stored.title).toBe('Mi prioridad de la semana');
    expect(stored.shortActionTitle).toBe('Mi prioridad de la semana');
  });

  it('conserva las notas de cuidado y no declara segura la versión mínima de salud', () => {
    const training = presentTemplate(SALUD.templates.find((row) => row.id === 'SAL-A1')!);
    expect(training.contentTags).toEqual(['PHYSICAL_EXERTION']);
    expect(training.notes.join(' ')).toMatch(/no reemplaza orientación médica/);
    expect(training.notes.join(' ')).not.toMatch(/segura|intensidad recomendada|dieta/);
    const talk = presentTemplate(RELACIONES.templates.find((row) => row.id === 'REL-A1')!);
    expect(talk.notes.join(' ')).toMatch(/no determina cómo debe responder/);
    expect(talk.doneWhen).toMatch(/fecha concreta/);
    expect(presentTemplate(SALUD.templates.find((row) => row.id === 'SAL-C1')!).doneWhen).toMatch(/impidió/);
  });
});
