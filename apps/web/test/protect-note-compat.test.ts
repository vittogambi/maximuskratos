import { describe, expect, it } from 'vitest';
import {
  LEGACY_NOTHING_TO_PROTECT,
  NOTHING_TO_PROTECT,
  displayProtectNote,
  isNothingToProtect,
  protectNoteForEditor,
} from '@/lib/plan-design';

describe('NOTHING_TO_PROTECT compatibility', () => {
  it('reconoce el texto canónico y el legado', () => {
    expect(isNothingToProtect(NOTHING_TO_PROTECT)).toBe(true);
    expect(isNothingToProtect(LEGACY_NOTHING_TO_PROTECT)).toBe(true);
    expect(isNothingToProtect('Cuidar el sueño los viernes')).toBe(false);
    expect(isNothingToProtect(null)).toBe(false);
    expect(isNothingToProtect('')).toBe(false);
  });

  it('muestra copy canónico sin perder notas personalizadas', () => {
    expect(displayProtectNote(LEGACY_NOTHING_TO_PROTECT)).toBe(NOTHING_TO_PROTECT);
    expect(displayProtectNote(NOTHING_TO_PROTECT)).toBe(NOTHING_TO_PROTECT);
    expect(displayProtectNote('  Límite con el médico.  ')).toBe('Límite con el médico.');
  });

  it('hidrata el editor con el valor canónico cuando el borrador es legado', () => {
    expect(protectNoteForEditor(LEGACY_NOTHING_TO_PROTECT)).toBe(NOTHING_TO_PROTECT);
    expect(protectNoteForEditor(undefined)).toBe('');
    expect(protectNoteForEditor('Nota libre')).toBe('Nota libre');
  });
});