/**
 * Experimental life candidate. Closed unless the isolated local database is named
 * explicitly. Production and ordinary member access stay closed.
 */
const ALLOWED_HOSTS = new Set(['127.0.0.1', 'localhost']);
const AUTHORIZED_DATABASES = new Set(['mk_life_phase1', 'mk_life_phase2c', 'mk_life_phase3']);
const ROLLBACK_DATABASES = new Set(['mk_life_phase1_rollback', 'mk_life_phase2c_rollback', 'mk_life_phase2c_prelife', 'mk_life_phase3_rollback']);

export type ParsedDatabaseTarget = {
  host: string | null;
  port: string | null;
  name: string | null;
};

/** Parse host, port and database name. Never returns the userinfo. */
export function parseDatabaseTarget(url: string | undefined): ParsedDatabaseTarget {
  if (!url) return { host: null, port: null, name: null };
  try {
    const parsed = new URL(url);
    const name = decodeURIComponent(parsed.pathname.replace(/^\//, '')).split('/')[0] || null;
    return {
      host: parsed.hostname || null,
      port: parsed.port || null,
      name,
    };
  } catch {
    return { host: null, port: null, name: null };
  }
}

export function lifeSliceEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (env.MK_LIFE_SLICE !== '1') return false;
  const named = env.MK_LIFE_DATABASE;
  if (!named || !AUTHORIZED_DATABASES.has(named)) return false;
  const target = parseDatabaseTarget(env.DATABASE_URL);
  if (!target.host || !ALLOWED_HOSTS.has(target.host)) return false;
  if (target.port !== '5433') return false;
  if (target.name !== named) return false;
  return true;
}

export function lifeLabEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.MK_LIFE_LAB === '1' && lifeSliceEnabled(env);
}

export function assertAuthorizedLifeDatabase(url: string | undefined): { host: string; port: string; name: string } {
  const target = parseDatabaseTarget(url);
  if (
    target.host &&
    ALLOWED_HOSTS.has(target.host) &&
    target.port === '5433' &&
    target.name &&
    AUTHORIZED_DATABASES.has(target.name)
  ) {
    return { host: target.host, port: target.port, name: target.name };
  }
  throw new Error('Life slice database is not the authorized local target.');
}

export function isDisposableRollbackDatabase(url: string | undefined): boolean {
  const target = parseDatabaseTarget(url);
  return Boolean(
    target.host &&
      ALLOWED_HOSTS.has(target.host) &&
      target.port === '5433' &&
      target.name &&
      ROLLBACK_DATABASES.has(target.name),
  );
}
