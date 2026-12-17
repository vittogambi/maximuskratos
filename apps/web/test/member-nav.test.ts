import { describe, expect, it } from 'vitest';
import { isMemberNavActive } from '@/lib/member-nav';

describe('isMemberNavActive', () => {
  it('marks proposito subroutes', () => {
    expect(isMemberNavActive('/proposito/respuestas', '/proposito')).toBe(true);
  });

  it('does not mark cuenta on subpaths', () => {
    expect(isMemberNavActive('/cuenta/foo', '/cuenta')).toBe(false);
  });

  it('marks ambito under mi vida, not inicio', () => {
    expect(isMemberNavActive('/ambito/MENTALIDAD', '/explorar')).toBe(true);
    expect(isMemberNavActive('/ambito/MENTALIDAD', '/panel')).toBe(false);
  });

  it('marks planes detail', () => {
    expect(isMemberNavActive('/planes/abc', '/planes')).toBe(true);
  });
});
