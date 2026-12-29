import { describe, expect, it } from 'vitest';
import { presentQuestionText } from '@/lib/declared-response-present';

describe('presentQuestionText', () => {
  it('separa anclas con igual, dos puntos o punto', () => {
    expect(
      presentQuestionText(
        '¿Mis decisiones diarias reflejan al hombre que digo que quiero llegar a ser?  1 = Casi nunca. 5 = Casi siempre.',
        true,
        'formulario-v1:E-AUD-001!R6',
      ),
    ).toEqual({
      question: '¿Mis decisiones diarias reflejan al hombre que digo que quiero llegar a ser?',
      inlineAnchors: '1 = Casi nunca. 5 = Casi siempre.',
    });

    expect(
      presentQuestionText(
        '¿Confío en mí mismo para terminar lo que empiezo?  1. No confío; suelo abandonar lo que inicio. 5: Confío plenamente; soy consistente y confiable conmigo mismo.',
        true,
        'formulario-v1:E-AUD-001!R9',
      ).question,
    ).toBe('¿Confío en mí mismo para terminar lo que empiezo?');

    expect(
      presentQuestionText(
        'Cuando siento presión o una emoción intensa, ¿puedo reconocer lo que siento y elegir una respuesta coherente con mis principios?  1: La emoción suele gobernar mis decisiones. 5: Reconozco la emoción, comprendo su mensaje y respondo deliberadamente.',
        true,
      ).question,
    ).toBe('Cuando siento presión o una emoción intensa, ¿puedo reconocer lo que siento y elegir una respuesta coherente con mis principios?');
  });

  it('conserva el enunciado completo si no hay anclas fiables', () => {
    const prompt = '¿En qué medida tus deudas actuales están bajo control?';
    expect(presentQuestionText(prompt, true, 'formulario-v1:E-AUD-001!R37')).toEqual({
      question: prompt,
      inlineAnchors: null,
    });
  });
});
