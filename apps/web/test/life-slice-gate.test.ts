import { describe, expect, it } from 'vitest';
import { lifeLabEnabled, lifeSliceEnabled, parseDatabaseTarget } from '../app/prototipos/vida/life-slice-gate';

describe('vida slice gate', () => {
  it('opens only on the authorized local database', () => {
    expect(parseDatabaseTarget('postgresql://mk:secret@127.0.0.1:5433/mk_life_phase1')).toEqual({
      host: '127.0.0.1',
      port: '5433',
      name: 'mk_life_phase1',
    });
    expect(
      lifeSliceEnabled({
        MK_LIFE_SLICE: '1',
        MK_LIFE_DATABASE: 'mk_life_phase1',
        DATABASE_URL: 'postgresql://mk:secret@127.0.0.1:5433/mk_life_phase1',
      }),
    ).toBe(true);
    expect(
      lifeSliceEnabled({
        MK_LIFE_SLICE: '1',
        MK_LIFE_DATABASE: 'mk_life_phase1',
        DATABASE_URL: 'postgresql://mk:secret@127.0.0.1:5433/maximuskratos',
      }),
    ).toBe(false);
    expect(lifeSliceEnabled({})).toBe(false);
    expect(
      lifeSliceEnabled({
        MK_LIFE_SLICE: '1',
        MK_LIFE_DATABASE: 'mk_life_phase2c',
        DATABASE_URL: 'postgresql://mk:secret@127.0.0.1:5433/mk_life_phase2c',
      }),
    ).toBe(true);
    expect(
      lifeSliceEnabled({
        MK_LIFE_SLICE: '1',
        MK_LIFE_DATABASE: 'mk_life_phase2c',
        DATABASE_URL: 'postgresql://mk:secret@127.0.0.1:5433/mk_life_phase1',
      }),
    ).toBe(false);
    expect(
      lifeSliceEnabled({
        MK_LIFE_SLICE: '1',
        MK_LIFE_DATABASE: 'mk_life_phase3',
        DATABASE_URL: 'postgresql://mk:secret@127.0.0.1:5433/mk_life_phase3',
      }),
    ).toBe(true);
    expect(
      lifeLabEnabled({
        MK_LIFE_SLICE: '1',
        MK_LIFE_LAB: '1',
        MK_LIFE_DATABASE: 'mk_life_phase3',
        DATABASE_URL: 'postgresql://mk:secret@127.0.0.1:5433/mk_life_phase3',
      }),
    ).toBe(true);
    expect(
      lifeLabEnabled({
        MK_LIFE_SLICE: '1',
        MK_LIFE_DATABASE: 'mk_life_phase3',
        DATABASE_URL: 'postgresql://mk:secret@127.0.0.1:5433/mk_life_phase3',
      }),
    ).toBe(false);
  });
});
