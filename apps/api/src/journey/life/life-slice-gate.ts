/**
 * Life Slice Release Gate — API (Fail-Closed).
 *
 * Profiles:
 *  - `isolated` (or omitted for backwards-compatible local dev): allows only authorized
 *    local isolated DBs on 127.0.0.1/localhost:5433. Only profile where MK_LIFE_LAB may open.
 *  - `staging`: requires explicit operator authorization (`MK_LIFE_SLICE=1`,
 *    `MK_LIFE_PROFILE=staging`, `MK_APP_ENV=staging`, `MK_LIFE_STAGING_ACK=1`),
 *    exact approved DB host/port/name (no wildcards, no localhost), exact match against
 *    `DATABASE_URL`, and `MK_LIFE_LAB` strictly disabled.
 *  - `production` / unknown / malformed / contradictory: ALWAYS fail-closed (`false`).
 */
const ALLOWED_LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost']);
const AUTHORIZED_LOCAL_DATABASES = new Set(['mk_life_phase1', 'mk_life_phase2c', 'mk_life_phase3']);
/** Disposable persistence suite. Opens only when the test process sets MK_LIFE_SUITE=1. */
export const LIFE_SUITE_DATABASE = 'mk_life_test';
/** Local browser-audit database. Authorized only when the URL and MK_LIFE_DATABASE name the same database. */
export const AUDIT_DATABASE = 'mk_browser_audit';
const ROLLBACK_DATABASES = new Set([
  'mk_life_phase1_rollback',
  'mk_life_phase2c_rollback',
  'mk_life_phase2c_prelife',
  'mk_life_phase3_rollback',
]);

export type LifeGateProfile = 'isolated' | 'staging' | 'production' | 'unknown';

export type ParsedDatabaseTarget = {
  host: string | null;
  port: string | null;
  name: string | null;
};

export type LifeGateDecision = {
  enabled: boolean;
  labEnabled: boolean;
  profile: LifeGateProfile;
  reason: string;
};

/** Parse host, port and database name. Never returns userinfo or credentials. */
export function parseDatabaseTarget(url: string | undefined): ParsedDatabaseTarget {
  if (!url) return { host: null, port: null, name: null };
  try {
    const parsed = new URL(url);
    const name = decodeURIComponent(parsed.pathname.replace(/^\//, '')).split('/')[0] || null;
    const defaultPort = parsed.protocol === 'postgres:' || parsed.protocol === 'postgresql:' ? '5432' : null;
    return {
      host: parsed.hostname || null,
      port: parsed.port || defaultPort,
      name,
    };
  } catch {
    return { host: null, port: null, name: null };
  }
}

function isExactNonLocalHost(host: string | undefined): host is string {
  if (!host) return false;
  const trimmed = host.trim().toLowerCase();
  if (!trimmed || trimmed.includes('*') || trimmed.includes('?') || trimmed.includes(' ') || trimmed.includes(',')) {
    return false;
  }
  if (ALLOWED_LOCAL_HOSTS.has(trimmed) || trimmed === '::1') return false;
  return /^[a-z0-9.-]+$/.test(trimmed);
}

function isExactPort(port: string | undefined): port is string {
  if (!port) return false;
  const trimmed = port.trim();
  if (!/^\d{2,5}$/.test(trimmed)) return false;
  const num = Number(trimmed);
  return num >= 1 && num <= 65535;
}

export function evaluateLifeGate(
  env: Record<string, string | undefined> = process.env,
): LifeGateDecision {
  const rawProfile = env.MK_LIFE_PROFILE?.trim();
  const profile: LifeGateProfile =
    !rawProfile || rawProfile === 'isolated'
      ? 'isolated'
      : rawProfile === 'staging'
        ? 'staging'
        : rawProfile === 'production'
          ? 'production'
          : 'unknown';

  if (env.MK_LIFE_SLICE !== '1') {
    return { enabled: false, labEnabled: false, profile, reason: 'SLICE_DISABLED' };
  }

  if (profile === 'production') {
    return { enabled: false, labEnabled: false, profile, reason: 'PRODUCTION_NOT_AUTHORIZED' };
  }

  if (profile === 'unknown') {
    return { enabled: false, labEnabled: false, profile, reason: 'UNKNOWN_PROFILE' };
  }

  const target = parseDatabaseTarget(env.DATABASE_URL);

  if (profile === 'isolated') {
    if (env.MK_APP_ENV === 'staging' || env.MK_APP_ENV === 'production') {
      return { enabled: false, labEnabled: false, profile, reason: 'ISOLATED_PROFILE_IN_RELEASE_ENV' };
    }
    const named = env.MK_LIFE_DATABASE?.trim();
    const suiteAllowed = named === LIFE_SUITE_DATABASE && env.MK_LIFE_SUITE === '1';
    const auditNamed = named === AUDIT_DATABASE;
    if (
      auditNamed &&
      (env.RAILWAY_ENVIRONMENT || env.RAILWAY_PROJECT_ID || env.NODE_ENV === 'production')
    ) {
      return { enabled: false, labEnabled: false, profile, reason: 'AUDIT_DB_IN_RELEASE' };
    }
    if (!named || (!AUTHORIZED_LOCAL_DATABASES.has(named) && !suiteAllowed && !auditNamed)) {
      return { enabled: false, labEnabled: false, profile, reason: 'UNAUTHORIZED_LOCAL_DB' };
    }
    if (!target.host || !ALLOWED_LOCAL_HOSTS.has(target.host)) {
      return { enabled: false, labEnabled: false, profile, reason: 'NON_LOCAL_HOST' };
    }
    if (target.port !== '5433') {
      return { enabled: false, labEnabled: false, profile, reason: 'INVALID_LOCAL_PORT' };
    }
    if (target.name !== named) {
      return { enabled: false, labEnabled: false, profile, reason: 'DB_NAME_MISMATCH' };
    }
    return {
      enabled: true,
      labEnabled: env.MK_LIFE_LAB === '1',
      profile,
      reason: 'ISOLATED_AUTHORIZED',
    };
  }

  // profile === 'staging'
  if (env.MK_LIFE_LAB === '1') {
    return { enabled: false, labEnabled: false, profile, reason: 'LAB_FORBIDDEN_IN_STAGING' };
  }
  if (env.MK_APP_ENV !== 'staging') {
    return { enabled: false, labEnabled: false, profile, reason: 'APP_ENV_NOT_STAGING' };
  }
  if (env.MK_LIFE_STAGING_ACK !== '1') {
    return { enabled: false, labEnabled: false, profile, reason: 'STAGING_ACK_MISSING' };
  }
  const allowedHost = env.MK_LIFE_ALLOWED_DB_HOST?.trim().toLowerCase();
  const allowedPort = env.MK_LIFE_ALLOWED_DB_PORT?.trim();
  const allowedDb = env.MK_LIFE_DATABASE?.trim();
  if (!isExactNonLocalHost(allowedHost)) {
    return { enabled: false, labEnabled: false, profile, reason: 'INVALID_ALLOWED_DB_HOST' };
  }
  if (!isExactPort(allowedPort)) {
    return { enabled: false, labEnabled: false, profile, reason: 'INVALID_ALLOWED_DB_PORT' };
  }
  if (!allowedDb || allowedDb.includes('*')) {
    return { enabled: false, labEnabled: false, profile, reason: 'INVALID_ALLOWED_DB_NAME' };
  }
  if (
    !target.host ||
    target.host.toLowerCase() !== allowedHost ||
    target.port !== allowedPort ||
    target.name !== allowedDb
  ) {
    return { enabled: false, labEnabled: false, profile, reason: 'STAGING_DB_TARGET_MISMATCH' };
  }
  return {
    enabled: true,
    labEnabled: false,
    profile,
    reason: 'STAGING_AUTHORIZED',
  };
}

/**
 * Declared identity of the local audit stack.
 * True only when the existing isolated gate is open and both MK_LIFE_DATABASE
 * and the database name inside DATABASE_URL are exactly the audit database
 * on the local Postgres port. One variable by itself is not enough.
 * The live database name is checked separately before any write.
 */
export function isDeclaredAuditDatabase(
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (env.RAILWAY_ENVIRONMENT || env.RAILWAY_PROJECT_ID || env.NODE_ENV === 'production') return false;
  if (env.MK_APP_ENV === 'staging' || env.MK_APP_ENV === 'production') return false;
  const gate = evaluateLifeGate(env);
  if (!gate.enabled || gate.profile !== 'isolated') return false;
  const named = env.MK_LIFE_DATABASE?.trim();
  const target = parseDatabaseTarget(env.DATABASE_URL);
  return (
    named === AUDIT_DATABASE &&
    target.name === AUDIT_DATABASE &&
    target.port === '5433' &&
    Boolean(target.host && ALLOWED_LOCAL_HOSTS.has(target.host))
  );
}

export function lifeSliceEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return evaluateLifeGate(env).enabled;
}

export function lifeLabEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return evaluateLifeGate(env).labEnabled;
}

export function assertAuthorizedLifeDatabase(url: string | undefined): { host: string; port: string; name: string } {
  const target = parseDatabaseTarget(url);
  if (
    target.host &&
    ALLOWED_LOCAL_HOSTS.has(target.host) &&
    target.port === '5433' &&
    target.name &&
    (AUTHORIZED_LOCAL_DATABASES.has(target.name) ||
      (target.name === LIFE_SUITE_DATABASE && process.env.MK_LIFE_SUITE === '1'))
  ) {
    return { host: target.host, port: target.port, name: target.name };
  }
  throw new Error('Life slice database is not the authorized local target.');
}

export function isDisposableRollbackDatabase(url: string | undefined): boolean {
  const target = parseDatabaseTarget(url);
  return Boolean(
    target.host &&
      ALLOWED_LOCAL_HOSTS.has(target.host) &&
      target.port === '5433' &&
      target.name &&
      ROLLBACK_DATABASES.has(target.name),
  );
}
