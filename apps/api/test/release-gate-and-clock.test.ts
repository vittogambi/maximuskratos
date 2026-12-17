import { describe, expect, it } from 'vitest';
import { evaluateLifeGate, lifeLabEnabled, lifeSliceEnabled } from '../src/journey/life/life-slice-gate';
import {
  civilDateInSantiago,
  dailyDatabaseClockConflict,
  detectForbiddenReleaseEnvVars,
  isReleaseRuntime,
  isTestClockAllowed,
} from '../src/journey/journey-clock';

describe('API Life Release Gate — fail-closed matrix (V11.4 A2)', () => {
  const validIsolated = {
    MK_LIFE_SLICE: '1',
    MK_LIFE_DATABASE: 'mk_life_phase3',
    DATABASE_URL: 'postgresql://mk:secret@127.0.0.1:5433/mk_life_phase3',
  };

  const validStaging = {
    MK_LIFE_SLICE: '1',
    MK_LIFE_PROFILE: 'staging',
    MK_APP_ENV: 'staging',
    MK_LIFE_STAGING_ACK: '1',
    MK_LIFE_ALLOWED_DB_HOST: 'pg-staging.internal.mk',
    MK_LIFE_ALLOWED_DB_PORT: '5432',
    MK_LIFE_DATABASE: 'mk_staging_db',
    DATABASE_URL: 'postgresql://mk:secret@pg-staging.internal.mk:5432/mk_staging_db',
  };

  it('allows authorized isolated local profile and optional lab', () => {
    expect(evaluateLifeGate(validIsolated)).toMatchObject({
      enabled: true,
      labEnabled: false,
      profile: 'isolated',
      reason: 'ISOLATED_AUTHORIZED',
    });
    expect(lifeLabEnabled({ ...validIsolated, MK_LIFE_LAB: '1' })).toBe(true);
  });

  it('denies when MK_LIFE_SLICE is absent or 0', () => {
    expect(lifeSliceEnabled({})).toBe(false);
    expect(lifeSliceEnabled({ ...validIsolated, MK_LIFE_SLICE: '0' })).toBe(false);
    expect(lifeSliceEnabled({ ...validStaging, MK_LIFE_SLICE: '0' })).toBe(false);
  });

  it('allows explicitly authorized staging profile with exact DB match and lab disabled', () => {
    expect(evaluateLifeGate(validStaging)).toEqual({
      enabled: true,
      labEnabled: false,
      profile: 'staging',
      reason: 'STAGING_AUTHORIZED',
    });
  });

  it('denies staging when host, port, DB, ACK, or MK_APP_ENV is missing/mismatched/wildcard', () => {
    expect(lifeSliceEnabled({ ...validStaging, MK_LIFE_STAGING_ACK: '0' })).toBe(false);
    expect(lifeSliceEnabled({ ...validStaging, MK_APP_ENV: 'development' })).toBe(false);
    expect(lifeSliceEnabled({ ...validStaging, RAILWAY_ENVIRONMENT: 'staging', MK_APP_ENV: undefined })).toBe(false);
    expect(lifeSliceEnabled({ ...validStaging, MK_LIFE_ALLOWED_DB_HOST: '*.internal.mk' })).toBe(false);
    expect(lifeSliceEnabled({ ...validStaging, MK_LIFE_ALLOWED_DB_HOST: '127.0.0.1' })).toBe(false);
    expect(
      lifeSliceEnabled({
        ...validStaging,
        DATABASE_URL: 'postgresql://mk:secret@other-host.internal.mk:5432/mk_staging_db',
      }),
    ).toBe(false);
    expect(
      lifeSliceEnabled({
        ...validStaging,
        DATABASE_URL: 'postgresql://mk:secret@pg-staging.internal.mk:5432/other_db',
      }),
    ).toBe(false);
  });

  it('denies staging if MK_LIFE_LAB=1 is requested', () => {
    const decision = evaluateLifeGate({ ...validStaging, MK_LIFE_LAB: '1' });
    expect(decision.enabled).toBe(false);
    expect(decision.labEnabled).toBe(false);
    expect(decision.reason).toBe('LAB_FORBIDDEN_IN_STAGING');
  });

  it('denies unknown profile and always denies production by default', () => {
    expect(evaluateLifeGate({ ...validStaging, MK_LIFE_PROFILE: 'canary' }).enabled).toBe(false);
    expect(
      evaluateLifeGate({
        ...validStaging,
        MK_LIFE_PROFILE: 'production',
        MK_APP_ENV: 'production',
      }),
    ).toMatchObject({ enabled: false, labEnabled: false, reason: 'PRODUCTION_NOT_AUTHORIZED' });
  });
});

describe('Release Clock Guards & America/Santiago Civil Boundaries (V11.4 A3)', () => {
  it('blocks test clock and all test/debug env vars in release even with MK_ISOLATED_TEST_CLOCK=1', () => {
    const railwayWithOverride = {
      RAILWAY_ENVIRONMENT: 'staging',
      MK_CLOCK_DAY: '2026-12-07',
      MK_WEEK_HOOK: 'race',
      MK_ISOLATED_TEST_CLOCK: '1',
      MK_LIFE_LAB: '1',
      MK_TRACE_HTTP: '1',
      MK_TRACE_FILE: '/tmp/trace.log',
    };
    expect(isReleaseRuntime(railwayWithOverride)).toBe(true);
    expect(isTestClockAllowed(railwayWithOverride)).toBe(false);
    expect(detectForbiddenReleaseEnvVars(railwayWithOverride)).toEqual([
      'MK_CLOCK_DAY',
      'MK_WEEK_HOOK',
      'MK_ISOLATED_TEST_CLOCK',
      'MK_LIFE_LAB',
      'MK_TRACE_HTTP',
      'MK_TRACE_FILE',
    ]);
  });

  it('refuses a deterministic clock against the daily development databases', () => {
    expect(dailyDatabaseClockConflict({
      DATABASE_URL: 'postgresql://mk:secret@127.0.0.1:5433/mk_life_phase3',
      MK_CLOCK_DAY: '2026-12-07',
    })).toMatch(/mk_life_phase3/);
    expect(dailyDatabaseClockConflict({
      DATABASE_URL: 'postgresql://mk:secret@127.0.0.1:5433/maximuskratos',
      MK_WEEK_HOOK: 'race',
    })).toMatch(/maximuskratos/);
    expect(dailyDatabaseClockConflict({
      DATABASE_URL: 'postgresql://mk:secret@127.0.0.1:5433/mk_journey_it',
      MK_CLOCK_DAY: '2026-10-12',
    })).toBeNull();
    expect(dailyDatabaseClockConflict({
      DATABASE_URL: 'postgresql://mk:secret@127.0.0.1:5433/mk_life_phase3',
    })).toBeNull();
  });

  it('allows deterministic clock in local isolated non-production runs', () => {
    const localIsolated = { NODE_ENV: 'development', MK_CLOCK_DAY: '2026-12-07' };
    expect(isReleaseRuntime(localIsolated)).toBe(false);
    expect(isTestClockAllowed(localIsolated)).toBe(true);
    expect(detectForbiddenReleaseEnvVars(localIsolated)).toEqual([]);
  });

  it('resolves America/Santiago civil date across midnight in summer (UTC-3), winter (UTC-4), and DST shifts', () => {
    // Summer time (UTC-3): 02:59:59Z is still 23:59:59 previous civil day; 03:00:00Z flips day
    expect(civilDateInSantiago(new Date('2026-12-08T02:59:59.000Z'))).toBe('2026-12-07');
    expect(civilDateInSantiago(new Date('2026-12-08T03:00:00.000Z'))).toBe('2026-12-08');

    // Winter time (UTC-4): 03:59:59Z is still 23:59:59 previous civil day; 04:00:00Z flips day
    expect(civilDateInSantiago(new Date('2026-06-10T03:59:59.000Z'))).toBe('2026-06-09');
    expect(civilDateInSantiago(new Date('2026-06-10T04:00:00.000Z'))).toBe('2026-06-10');

    // April DST fallback (UTC-3 -> UTC-4) and September DST spring-forward (UTC-4 -> UTC-3)
    expect(civilDateInSantiago(new Date('2026-04-06T03:30:00.000Z'))).toBe('2026-04-05');
    expect(civilDateInSantiago(new Date('2026-09-07T03:30:00.000Z'))).toBe('2026-09-07');
  });
});
