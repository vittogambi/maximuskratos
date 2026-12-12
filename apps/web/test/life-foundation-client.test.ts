import { describe, expect, it } from 'vitest';
import {
  foundationUserMessage,
  looksTechnical,
  saveStatusLabel,
} from '../app/prototipos/vida/life-foundation-client';

describe('foundation save messages', () => {
  it('never surfaces Invalid access token in the agenda', () => {
    expect(looksTechnical('Invalid access token')).toBe(true);
    expect(foundationUserMessage(401, 'Invalid access token')).toEqual({
      kind: 'session',
      text: 'Tu sesión ha expirado. Inicia sesión nuevamente para seguir guardando tu semana.',
    });
    expect(saveStatusLabel('session')).toBe('Sesión expirada');
  });

  it('distinguishes pending, saving and saved', () => {
    expect(saveStatusLabel('pending')).toBe('Cambios pendientes de guardar');
    expect(saveStatusLabel('saving')).toBe('Guardando');
    expect(saveStatusLabel('saved')).toBe('Guardado');
    expect(saveStatusLabel('saved', true)).toBe('Cambios pendientes de guardar');
    expect(saveStatusLabel('offline')).toBe('Sin conexión');
    expect(saveStatusLabel('conflict')).toBe('Conflicto de edición');
  });

  it('maps network, conflict and server failures without leaking tokens', () => {
    expect(foundationUserMessage(0)).toMatchObject({ kind: 'offline' });
    expect(foundationUserMessage(409)).toMatchObject({
      kind: 'conflict',
      text: 'El borrador cambió en otra sesión. Revisa las diferencias antes de continuar.',
    });
    expect(foundationUserMessage(500, 'ECONNREFUSED jwt').kind).toBe('error');
    expect(foundationUserMessage(500, 'ECONNREFUSED jwt').text).not.toMatch(/jwt|token|ECONNREFUSED/i);
  });
});
