import { describe, expect, it } from 'vitest';
import { reasonFacts, reasonsExcept, repeatedReasons, sharedGlance, strategyWhy } from '@/lib/strategy-reasons';

const planning = 'Parte de una lectura que reconociste: Puede que planificar tu semana te cueste más de lo que quisieras.';
const goal = 'Coincide con «Organizar mejor mi semana», el tipo de cambio que elegiste.';
const postponing = 'Parte de una lectura que reconociste: Puede que haya una decisión o un proyecto que estás esperando empezar.';

describe('strategy reasons for the choice step', () => {
  it('lifts a reason that two suggestions share and leaves the one that is specific', () => {
    const repeated = repeatedReasons([
      { reasons: [planning, goal] },
      { reasons: [planning, goal] },
      { reasons: [postponing] },
    ]);
    expect(repeated).toEqual([planning, goal]);
    expect(reasonsExcept([planning, goal], repeated)).toEqual([]);
    expect(reasonsExcept([postponing], repeated)).toEqual([postponing]);
  });

  it('does not treat a single suggestion as repeated', () => {
    expect(repeatedReasons([{ reasons: [planning, goal] }])).toEqual([]);
  });

  it('shortens a reading to the fact, without the hedge', () => {
    expect(strategyWhy([planning, goal])).toBe('Relacionada con planificar tu semana.');
    expect(strategyWhy([postponing])).toBe('Relacionada con una decisión o un proyecto que estás esperando empezar.');
  });

  it('shortens the goal to the chosen change', () => {
    expect(strategyWhy([goal])).toBe('Coincide con «Organizar mejor mi semana».');
  });

  it('turns engine sentences into short facts', () => {
    expect(reasonFacts([planning, goal])).toEqual({
      readings: ['Planificar tu semana'],
      changes: ['Organizar mejor mi semana'],
      other: [],
    });
  });

  it('joins shared motives into one paragraph', () => {
    expect(sharedGlance([
      { reasons: [planning, goal] },
      { reasons: [planning, goal] },
      { reasons: [postponing] },
    ])).toBe('Relacionada con planificar tu semana. Coincide con «Organizar mejor mi semana».');
  });
});
