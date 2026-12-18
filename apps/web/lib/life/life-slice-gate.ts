/**
 * Life Slice Release Gate — Web (Fail-Closed, Server-Only).
 *
 * - `isolated` (default when `MK_LIFE_PROFILE` is omitted or `isolated`): preserves
 *   the exact local isolated contract (127.0.0.1/localhost:5433 + authorized local DB).
 * - `staging`: does NOT require `DATABASE_URL` or PostgreSQL credentials on Web!
 *   Requires explicit server-only operator config (`MK_LIFE_SLICE=1`,
 *   `MK_LIFE_PROFILE=staging`, `MK_APP_ENV=staging`, `MK_LIFE_STAGING_ACK=1`,
 *   `MK_LIFE_LAB !== '1'`, and exact HTTPS non-local `MK_LIFE_API_ORIGIN` matching
 *   `NEXT_PUBLIC_API_URL` origin).
 * - `production` / unknown / malformed / contradictory: ALWAYS fail-closed (`false`).
 */
const ALLOWED_LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost']);
const AUTHORIZED_LOCAL_DATABASES = new Set(['mk_life_phase1', 'mk_life_phase2c', 'mk_life_phase3']);
const AUDIT_DATABASE = 'mk_browser_audit';

export type WebLifeGateProfile = 'isolated' | 'staging' | 'production' | 'unknown';

export type WebLifeGateDecision = {
  enabled: boolean;
  labEnabled: boolean;
  profile: WebLifeGateProfile;
  reason: string;
};

export function parseDatabaseTarget(url: string | undefined): { host: string | null; port: string | null; name: string | null } {
  if (!url) return { host: null, port: null, name: null };
  try {
    const parsed = new URL(url);
    return {
      host: parsed.hostname || null,
      port: parsed.port || null,
      name: decodeURIComponent(parsed.pathname.replace(/^\//, '')).split('/')[0] || null,
    };
  } catch {
    return { host: null, port: null, name: null };
  }
}

function parseExactHttpsOrigin(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('*') || trimmed.includes(' ')) return null;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:') return null;
    const host = u.hostname.toLowerCase();
    if (!host || ALLOWED_LOCAL_HOSTS.has(host) || host === '::1') return null;
    return u.origin.toLowerCase();
  } catch {
    return null;
  }
}

function readEnv(env?: Record<string, string | undefined>) {
  const source = env ?? process.env;
  return {
    MK_LIFE_SLICE: source['MK_LIFE_SLICE'],
    MK_LIFE_PROFILE: source['MK_LIFE_PROFILE'],
    MK_APP_ENV: source['MK_APP_ENV'],
    MK_LIFE_STAGING_ACK: source['MK_LIFE_STAGING_ACK'],
    MK_LIFE_LAB: source['MK_LIFE_LAB'],
    MK_LIFE_DATABASE: source['MK_LIFE_DATABASE'],
    MK_LIFE_API_ORIGIN: source['MK_LIFE_API_ORIGIN'],
    NEXT_PUBLIC_API_URL: source['NEXT_PUBLIC_API_URL'],
    DATABASE_URL: source['DATABASE_URL'],
    NODE_ENV: source['NODE_ENV'],
    RAILWAY_ENVIRONMENT: source['RAILWAY_ENVIRONMENT'],
    RAILWAY_PROJECT_ID: source['RAILWAY_PROJECT_ID'],
  };
}

export function evaluateWebLifeGate(env?: Record<string, string | undefined>): WebLifeGateDecision {
  const resolved = readEnv(env);
  const rawProfile = resolved.MK_LIFE_PROFILE?.trim();
  const profile: WebLifeGateProfile =
    !rawProfile || rawProfile === 'isolated'
      ? 'isolated'
      : rawProfile === 'staging'
        ? 'staging'
        : rawProfile === 'production'
          ? 'production'
          : 'unknown';

  if (resolved.MK_LIFE_SLICE !== '1') {
    return { enabled: false, labEnabled: false, profile, reason: 'SLICE_DISABLED' };
  }

  if (profile === 'production') {
    return { enabled: false, labEnabled: false, profile, reason: 'PRODUCTION_NOT_AUTHORIZED' };
  }

  if (profile === 'unknown') {
    return { enabled: false, labEnabled: false, profile, reason: 'UNKNOWN_PROFILE' };
  }

  if (profile === 'isolated') {
    if (resolved.MK_APP_ENV === 'staging' || resolved.MK_APP_ENV === 'production') {
      return { enabled: false, labEnabled: false, profile, reason: 'ISOLATED_PROFILE_IN_RELEASE_ENV' };
    }
    const named = resolved.MK_LIFE_DATABASE?.trim();
    const auditNamed = named === AUDIT_DATABASE;
    if (
      auditNamed &&
      (resolved.NODE_ENV === 'production' || resolved.RAILWAY_ENVIRONMENT || resolved.RAILWAY_PROJECT_ID)
    ) {
      return { enabled: false, labEnabled: false, profile, reason: 'AUDIT_DB_IN_RELEASE' };
    }
    if (!named || (!AUTHORIZED_LOCAL_DATABASES.has(named) && !auditNamed)) {
      return { enabled: false, labEnabled: false, profile, reason: 'UNAUTHORIZED_LOCAL_DB' };
    }
    const target = parseDatabaseTarget(resolved.DATABASE_URL);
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
      labEnabled: resolved.MK_LIFE_LAB === '1',
      profile,
      reason: 'ISOLATED_AUTHORIZED',
    };
  }

  // profile === 'staging' — zero DB credentials required on Web
  if (resolved.MK_LIFE_LAB === '1') {
    return { enabled: false, labEnabled: false, profile, reason: 'LAB_FORBIDDEN_IN_STAGING' };
  }
  if (resolved.MK_APP_ENV !== 'staging') {
    return { enabled: false, labEnabled: false, profile, reason: 'APP_ENV_NOT_STAGING' };
  }
  if (resolved.MK_LIFE_STAGING_ACK !== '1') {
    return { enabled: false, labEnabled: false, profile, reason: 'STAGING_ACK_MISSING' };
  }
  const allowedOrigin = parseExactHttpsOrigin(resolved.MK_LIFE_API_ORIGIN);
  if (!allowedOrigin) {
    return { enabled: false, labEnabled: false, profile, reason: 'INVALID_STAGING_API_ORIGIN' };
  }
  const publicApiOrigin = parseExactHttpsOrigin(resolved.NEXT_PUBLIC_API_URL);
  if (!publicApiOrigin || publicApiOrigin !== allowedOrigin) {
    return { enabled: false, labEnabled: false, profile, reason: 'STAGING_API_ORIGIN_MISMATCH' };
  }
  return {
    enabled: true,
    labEnabled: false,
    profile,
    reason: 'STAGING_AUTHORIZED',
  };
}

export function lifeSliceEnabled(env?: Record<string, string | undefined>): boolean {
  return evaluateWebLifeGate(env).enabled;
}

export function lifeLabEnabled(env?: Record<string, string | undefined>): boolean {
  return evaluateWebLifeGate(env).labEnabled;
}
