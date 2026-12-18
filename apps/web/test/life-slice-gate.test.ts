import { describe, expect, it } from 'vitest';
import {
  evaluateWebLifeGate,
  lifeLabEnabled,
  lifeSliceEnabled,
  parseDatabaseTarget,
} from '../lib/life/life-slice-gate';

describe('web life slice release gate (V11.4 A2)', () => {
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
    MK_LIFE_API_ORIGIN: 'https://api-staging.maximuskratos.com',
    NEXT_PUBLIC_API_URL: 'https://api-staging.maximuskratos.com',
  };

  it('preserves authorized local isolated database contract', () => {
    expect(parseDatabaseTarget('postgresql://mk:secret@127.0.0.1:5433/mk_life_phase1')).toEqual({
      host: '127.0.0.1',
      port: '5433',
      name: 'mk_life_phase1',
    });
    expect(lifeSliceEnabled(validIsolated)).toBe(true);
    expect(lifeLabEnabled({ ...validIsolated, MK_LIFE_LAB: '1' })).toBe(true);
    expect(lifeLabEnabled(validIsolated)).toBe(false);
    expect(
      lifeSliceEnabled({
        MK_LIFE_SLICE: '1',
        MK_LIFE_DATABASE: 'mk_life_phase1',
        DATABASE_URL: 'postgresql://mk:secret@127.0.0.1:5433/maximuskratos',
      }),
    ).toBe(false);
    expect(lifeSliceEnabled({})).toBe(false);
  });

  it('opens staging WITHOUT requiring DATABASE_URL on Web when exact HTTPS API origin matches', () => {
    expect(evaluateWebLifeGate(validStaging)).toEqual({
      enabled: true,
      labEnabled: false,
      profile: 'staging',
      reason: 'STAGING_AUTHORIZED',
    });
  });

  it('denies staging on mismatched origin, http/localhost origin, wildcard, missing ACK, or MK_LIFE_LAB=1', () => {
    expect(lifeSliceEnabled({ ...validStaging, MK_LIFE_STAGING_ACK: '0' })).toBe(false);
    expect(lifeSliceEnabled({ ...validStaging, MK_APP_ENV: 'development' })).toBe(false);
    expect(lifeSliceEnabled({ ...validStaging, MK_LIFE_API_ORIGIN: 'http://api-staging.maximuskratos.com' })).toBe(false);
    expect(lifeSliceEnabled({ ...validStaging, MK_LIFE_API_ORIGIN: 'https://127.0.0.1:4072' })).toBe(false);
    expect(lifeSliceEnabled({ ...validStaging, MK_LIFE_API_ORIGIN: 'https://*.maximuskratos.com' })).toBe(false);
    expect(
      lifeSliceEnabled({
        ...validStaging,
        NEXT_PUBLIC_API_URL: 'https://other-api.maximuskratos.com',
      }),
    ).toBe(false);
    expect(evaluateWebLifeGate({ ...validStaging, MK_LIFE_LAB: '1' })).toMatchObject({
      enabled: false,
      labEnabled: false,
      reason: 'LAB_FORBIDDEN_IN_STAGING',
    });
  });

  it('opens the local audit database only when the name and the URL match', () => {
    const audit = {
      MK_LIFE_SLICE: '1',
      MK_LIFE_PROFILE: 'isolated',
      MK_LIFE_DATABASE: 'mk_browser_audit',
      DATABASE_URL: 'postgresql://mk:secret@127.0.0.1:5433/mk_browser_audit',
    };
    expect(lifeSliceEnabled(audit)).toBe(true);
    expect(lifeSliceEnabled({ ...audit, DATABASE_URL: 'postgresql://mk:secret@127.0.0.1:5433/mk_life_phase3' })).toBe(false);
    expect(lifeSliceEnabled({ ...audit, MK_LIFE_DATABASE: 'mk_life_phase3' })).toBe(false);
    expect(lifeSliceEnabled({ ...audit, NODE_ENV: 'production' })).toBe(false);
    expect(lifeSliceEnabled({ ...audit, RAILWAY_ENVIRONMENT: 'staging' })).toBe(false);
    expect(lifeSliceEnabled({ MK_LIFE_SLICE: '1', MK_LIFE_DATABASE: 'mk_browser_audit' })).toBe(false);
  });

  it('denies unknown profile and always denies production by default', () => {
    expect(lifeSliceEnabled({ ...validStaging, MK_LIFE_PROFILE: 'beta' })).toBe(false);
    expect(
      evaluateWebLifeGate({
        ...validStaging,
        MK_LIFE_PROFILE: 'production',
        MK_APP_ENV: 'production',
      }),
    ).toMatchObject({ enabled: false, labEnabled: false, reason: 'PRODUCTION_NOT_AUTHORIZED' });
  });
});
