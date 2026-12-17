import { describe, expect, it } from 'vitest';
import { GUIDE_TAGS } from '../src/journey/plan-gate';

describe('guide ids', () => {
  it('keeps the eleven draft guides the plan gate still recognizes', () => {
    expect(Object.keys(GUIDE_TAGS).sort()).toEqual([
      'aprender',
      'conversacion',
      'cuidado',
      'dinero',
      'estandar',
      'friccion',
      'hipotesis',
      'prioridades',
      'resultado',
      'revisar',
      'semana',
    ]);
  });
});
