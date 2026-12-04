/** @vitest-environment jsdom */
import { useState } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { QuestionCard, buildInitialSelection, emptySelection, isSelectionValid } from '@/components/diagnostico/QuestionCard';
import type { QuestionDto } from '@/lib/api';

afterEach(() => cleanup());

function base(partial: Partial<QuestionDto>): QuestionDto {
  return {
    id: 'q',
    type: 'FREE_TEXT',
    textEs: 'Pregunta de prueba',
    sourceRef: 'fixture:inactive',
    contextEs: null,
    maxSelections: null,
    scaleType: null,
    reasonPromptEs: null,
    reasonThreshold: null,
    options: [],
    allowedExceptions: ['UNKNOWN', 'NOT_APPLICABLE', 'DECLINED'],
    answerRevision: 0,
    ...partial,
  } as QuestionDto;
}

function Harness({ question }: { question: QuestionDto }) {
  const [selection, setSelection] = useState(buildInitialSelection(question));
  return <QuestionCard question={question} selection={selection} onChange={setSelection} />;
}

describe('variantes que el catálogo activo no muestra', () => {
  it('measures pide cada campo y no acepta un número fuera de rango', async () => {
    const user = userEvent.setup();
    const question = base({
      capture: {
        kind: 'measures',
        fields: [
          { key: 'edad', label: 'Edad', unit: 'años', min: 14, max: 100 },
          { key: 'peso', label: 'Peso', unit: 'kg', min: 35, max: 250 },
        ],
      },
    });
    render(<Harness question={question} />);
    expect(screen.getByLabelText('Edad')).toBeTruthy();
    expect(screen.getByLabelText('Peso')).toBeTruthy();
    await user.type(screen.getByLabelText('Edad'), '30');
    await user.type(screen.getByLabelText('Peso'), '70');
    expect(isSelectionValid(question, { type: 'text', value: JSON.stringify({ edad: '30', peso: '70' }) })).toBe(true);
    expect(isSelectionValid(question, { type: 'text', value: JSON.stringify({ edad: '2', peso: '70' }) })).toBe(false);
  });

  it('lines exige cada casilla', async () => {
    const user = userEvent.setup();
    const question = base({
      capture: { kind: 'lines', fields: [{ key: 'a', label: 'Primer valor' }, { key: 'b', label: 'Segundo valor' }] },
    });
    render(<Harness question={question} />);
    await user.type(screen.getByLabelText('Primer valor'), 'uno');
    expect(isSelectionValid(question, { type: 'text', value: JSON.stringify({ a: 'uno', b: '' }) })).toBe(false);
    expect(isSelectionValid(question, { type: 'text', value: JSON.stringify({ a: 'uno', b: 'dos' }) })).toBe(true);
  });

  it('ikigai pide la actividad y un campo de la lista', async () => {
    const user = userEvent.setup();
    const question = base({
      capture: { kind: 'ikigai', lens: 'Pasión', others: ['Vocación', 'Misión'] },
    });
    render(<Harness question={question} />);
    await user.type(screen.getByLabelText('Actividad'), 'enseñar');
    await user.click(screen.getByRole('checkbox', { name: 'Vocación' }));
    expect(isSelectionValid(question, { type: 'text', value: JSON.stringify({ activity: 'enseñar', also: ['Vocación'] }) })).toBe(true);
    expect(isSelectionValid(question, { type: 'text', value: JSON.stringify({ activity: '', also: [] }) })).toBe(false);
  });

  it('reasonThreshold abre el seguimiento solo bajo el umbral', async () => {
    const user = userEvent.setup();
    const question = base({
      type: 'SCALE_1_5',
      scaleType: 'BEHAVIORAL',
      reasonPromptEs: '¿Qué lo hace difícil?',
      reasonThreshold: 2,
      options: [1, 2, 3, 4, 5].map((order) => ({ id: `o${order}`, order, textEs: String(order), value: String(order) })),
    });
    render(<Harness question={question} />);
    await user.click(screen.getByRole('radio', { name: '2' }));
    expect(screen.getByLabelText('¿Qué lo hace difícil?')).toBeTruthy();
  });

  it('ArchetypeChoices muestra los cuatro arquetipos', () => {
    const question = base({
      type: 'SINGLE_CHOICE',
      options: ['El Rey', 'El Guerrero', 'El Mago', 'El Amante'].map((text, index) => ({
        id: `a${index}`,
        order: index + 1,
        textEs: text,
        value: text,
      })),
    });
    render(<Harness question={question} />);
    expect(screen.getByRole('radio', { name: /El Rey/ })).toBeTruthy();
    expect(screen.getByRole('radio', { name: /El Amante/ })).toBeTruthy();
  });

  it('una excepción guardada vuelve a una respuesta concreta y puede volver a la excepción', async () => {
    const user = userEvent.setup();
    const question = base({
      type: 'SCALE_1_5',
      scaleType: 'BEHAVIORAL',
      sourceRef: 'formulario-v1:E-AUD-001!R6',
      textEs: 'Pregunta corta.',
      options: [1, 2, 3, 4, 5].map((order) => ({ id: `o${order}`, order, textEs: String(order), value: String(order) })),
      savedAnswer: { selectedOptionIds: [], freeText: null, exceptionKind: 'DECLINED', rankingOrder: [] },
    });
    function Local() {
      const [selection, setSelection] = useState(buildInitialSelection(question));
      return <QuestionCard question={question} selection={selection} onChange={setSelection} />;
    }
    render(<Local />);
    expect(screen.getByRole('status').textContent).toContain('Prefiero no responder');
    await user.click(screen.getByRole('button', { name: 'Responder con un dato' }));
    expect(emptySelection(question).type).toBe('scale');
    await user.click(screen.getByRole('radio', { name: '4' }));
    await user.click(screen.getByText('No puedo responder ahora'));
    await user.click(screen.getByRole('button', { name: /^No aplica$/ }));
    expect(screen.getByRole('status').textContent).toContain('No aplica');
    expect(screen.getByRole('status').textContent).not.toContain('No lo sé');
  });
});
