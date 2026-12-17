import { describe, expect, it } from 'vitest';
import {
  assertJourneyHttpDatabaseUrl,
  refuseLifeMutationDatabase,
  refuseProtectedDatabase,
} from './refuse-life-mutation-database';

const phase3 = 'postgresql://mk:secret@127.0.0.1:5433/mk_life_phase3';
const dailyAlias = 'postgresql://mk:secret@127.0.0.1:5433/maximuskratos';
const remote = 'postgresql://mk:secret@pg-staging.internal.mk:5432/mk_staging_db';
const journey = 'postgresql://mk:secret@127.0.0.1:5433/mk_journey_it';
const unseen = 'postgresql://mk:secret@127.0.0.1:5433/mk_life_suite';

describe('life mutation database guard', () => {
  it('refuses the daily database before opening a connection', () => {
    const probe = () => {
      throw new Error('probe must not run');
    };
    expect(() => refuseLifeMutationDatabase(undefined, probe)).toThrow(/MK_LIFE_SUITE_URL is unset/);
    expect(() => refuseLifeMutationDatabase(phase3, probe)).toThrow(/mk_life_phase3/);
    expect(() => refuseLifeMutationDatabase(dailyAlias, probe)).toThrow(/maximuskratos/);
    expect(() => refuseLifeMutationDatabase('postgresql://mk:secret@127.0.0.1:5433/mk_life_phase1', probe)).toThrow(
      /mk_life_phase1/,
    );
    expect(() => refuseLifeMutationDatabase('postgresql://mk:secret@127.0.0.1:5433/mk_life_phase2c', probe)).toThrow(
      /mk_life_phase2c/,
    );
    expect(() => refuseLifeMutationDatabase(remote, probe)).toThrow(/local Postgres/);
    expect(() => refuseLifeMutationDatabase(journey, probe)).toThrow(/mk_journey_it/);
  });

  it('checks the effective database name and still refuses an unauthorized suite', () => {
    expect(() =>
      refuseLifeMutationDatabase(unseen, () => 'mk_life_phase3'),
    ).toThrow(/server reported mk_life_phase3/);
    expect(() => refuseLifeMutationDatabase(unseen, () => 'mk_life_suite')).toThrow(/not mk_life_test/);
    expect(() =>
      refuseLifeMutationDatabase('postgresql://mk:secret@127.0.0.1:5433/mk_life_test', () => 'mk_life_test'),
    ).not.toThrow();
  });

  it('refuses a protected name passed to a general writer', () => {
    expect(() => refuseProtectedDatabase(phase3)).toThrow(/mk_life_phase3/);
    expect(() => refuseProtectedDatabase(remote)).toThrow(/non-local/);
    expect(() => refuseProtectedDatabase(undefined)).not.toThrow();
    expect(() => refuseProtectedDatabase(journey)).not.toThrow();
  });

  it('accepts only the local HTTP acceptance database by exact name', () => {
    expect(() => assertJourneyHttpDatabaseUrl(journey)).not.toThrow();
    expect(() => assertJourneyHttpDatabaseUrl(phase3)).toThrow(/mk_journey_it/);
    expect(() => assertJourneyHttpDatabaseUrl(`${phase3}?x=/mk_journey_it`)).toThrow(/mk_journey_it/);
    expect(() => assertJourneyHttpDatabaseUrl('postgresql://mk:secret@127.0.0.1:5432/mk_journey_it')).toThrow(
      /mk_journey_it/,
    );
  });
});
