/**
 * Experimental life slice. Closed unless the isolated local database is named
 * explicitly. Production and ordinary member access stay closed.
 */
const ALLOWED_HOSTS = new Set(['127.0.0.1', 'localhost']);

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
  if (env.MK_LIFE_DATABASE !== 'mk_life_phase1') return false;
  const target = parseDatabaseTarget(env.DATABASE_URL);
  if (!target.host || !ALLOWED_HOSTS.has(target.host)) return false;
  if (target.port !== '5433') return false;
  if (target.name !== 'mk_life_phase1') return false;
  return true;
}

export function assertAuthorizedLifeDatabase(url: string | undefined): { host: string; port: string; name: string } {
  const target = parseDatabaseTarget(url);
  if (target.host && ALLOWED_HOSTS.has(target.host) && target.port === '5433' && target.name === 'mk_life_phase1') {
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
      target.name === 'mk_life_phase1_rollback',
  );
}
