import { describe, expect, it } from 'vitest';
import { suggestionMatchesQuery } from '../app/prototipos/vida/v4/catalog';

describe('catalog search', () => {
  it('treats Trabajo and Trabajar as the same activity and keeps Entrenamiento apart from Gimnasio', () => {
    expect(suggestionMatchesQuery({ key: 'work', name: 'Trabajar' }, 'Trabajo')).toBe(true);
    expect(suggestionMatchesQuery({ key: 'work', name: 'Trabajar' }, 'trabajar')).toBe(true);
    expect(suggestionMatchesQuery({ key: 'gym', name: 'Gimnasio' }, 'Entrenamiento')).toBe(false);
    expect(suggestionMatchesQuery({ key: 'train', name: 'Entrenamiento' }, 'Entrenamiento')).toBe(true);
  });
});
