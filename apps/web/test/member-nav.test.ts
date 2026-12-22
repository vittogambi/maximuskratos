import { describe, expect, it } from 'vitest';
import { isMemberNavActive } from '@/lib/member-nav';

describe('isMemberNavActive', () => {
  it('marks proposito subroutes', () => {
    expect(isMemberNavActive('/proposito/respuestas', '/proposito')).toBe(true);
  });

  it('marks cuenta and its subroutes, not a longer prefix', () => {
    expect(isMemberNavActive('/cuenta', '/cuenta')).toBe(true);
    expect(isMemberNavActive('/cuenta/membresia', '/cuenta')).toBe(true);
    expect(isMemberNavActive('/cuenta/notificaciones', '/cuenta')).toBe(true);
    expect(isMemberNavActive('/cuenta/foo', '/cuenta')).toBe(true);
    expect(isMemberNavActive('/cuentax', '/cuenta')).toBe(false);
  });

  it('marks ambito under mi vida, not inicio', () => {
    expect(isMemberNavActive('/ambito/MENTALIDAD', '/explorar')).toBe(true);
    expect(isMemberNavActive('/ambito/MENTALIDAD', '/panel')).toBe(false);
  });

  it('marks planes detail', () => {
    expect(isMemberNavActive('/planes/abc', '/planes')).toBe(true);
  });
});
