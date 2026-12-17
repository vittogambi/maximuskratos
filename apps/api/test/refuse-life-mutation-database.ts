import { execFileSync } from 'node:child_process';
import { parseDatabaseTarget } from '../src/journey/life/life-slice-gate';

/**
 * Databases that tests must not migrate, seed, or write.
 * The life gate still authorizes the phase databases for the running product.
 * That authorization is not permission for a suite to use them.
 */
const PROTECTED_DATABASES = new Set([
  'mk_life_phase1',
  'mk_life_phase2c',
  'mk_life_phase3',
  'mk_life_phase1_rollback',
  'mk_life_phase2c_rollback',
  'mk_life_phase2c_prelife',
  'mk_life_phase3_rollback',
  'maximuskratos',
  'postgres',
]);

/**
 * Existing suite databases with other contracts. They are not reused for life writes.
 * mk_journey_it is created and dropped by scripts/test-acceptance.sh.
 * mk_browser_audit belongs to npm run dev:audit.
 */
const OTHER_SUITE_DATABASES = new Set(['mk_journey_it', 'mk_browser_audit', 'mk_modernizacion', 'mk_m12', 'mk_m13']);

/**
 * Empty on purpose. The life gate only authorizes phase1, phase2c and phase3,
 * and those names are protected. A disposable life database needs an explicit
 * addition here and in the life gate before any suite may write.
 */
export const AUTHORIZED_LIFE_SUITES = new Set<string>();

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);

export type DatabaseProbe = (url: string) => string;

export function databaseName(url: string | undefined): string | null {
  const name = parseDatabaseTarget(url).name;
  return name ? name.toLowerCase() : null;
}

export function isProtectedDatabaseName(name: string | null | undefined): boolean {
  if (!name) return false;
  const normalized = name.toLowerCase();
  if (PROTECTED_DATABASES.has(normalized)) return true;
  return /staging|production|railway/.test(normalized);
}

/** Reason to refuse a URL before opening a connection. Null when the name is not protected. */
export function protectedDatabaseReason(url: string | undefined): string | null {
  if (!url?.trim()) return null;
  const target = parseDatabaseTarget(url);
  const name = target.name?.toLowerCase() ?? null;
  if (!target.host || !LOCAL_HOSTS.has(target.host.toLowerCase())) {
    return 'Refusing a non-local database. Staging, production and remote hosts are not test targets.';
  }
  if (isProtectedDatabaseName(name)) {
    return `Refusing protected database ${name}. Tests must not write to the daily database, maximuskratos, a life phase database, staging or production.`;
  }
  return null;
}

export function refuseProtectedDatabase(url: string | undefined): void {
  const reason = protectedDatabaseReason(url);
  if (reason) throw new Error(reason);
}

/**
 * Blocks life suites that create activities, foundations or SQL updates.
 * Reads MK_LIFE_SUITE_URL only. It does not fall back to DATABASE_URL.
 * A protected name is refused before any connection. Any other local name is
 * checked with SELECT current_database() and then refused until it is authorized.
 */
export function refuseLifeMutationDatabase(
  url: string | undefined,
  probe: DatabaseProbe = probeCurrentDatabase,
): void {
  if (!url?.trim()) {
    throw new Error(
      'Life mutation suite is blocked. MK_LIFE_SUITE_URL is unset, so this suite will not fall back to mk_life_phase3 or DATABASE_URL. No life suite database is authorized. Ask before creating one.',
    );
  }
  const target = parseDatabaseTarget(url);
  const host = target.host?.toLowerCase() ?? '';
  const name = target.name?.toLowerCase() ?? '';
  if (!host || !LOCAL_HOSTS.has(host) || target.port !== '5433') {
    throw new Error(
      'Life mutation suite is blocked. The suite URL must be a local Postgres on port 5433. Remote, staging and production hosts are refused.',
    );
  }
  if (!name || isProtectedDatabaseName(name)) {
    throw new Error(
      `Life mutation suite is blocked. Refusing protected database ${name || 'unknown'} before opening a connection.`,
    );
  }
  if (OTHER_SUITE_DATABASES.has(name)) {
    throw new Error(
      `Life mutation suite is blocked. ${name} is not a life suite. mk_journey_it stays with the HTTP acceptance script. mk_browser_audit stays with dev:audit. Their fixtures were not reused.`,
    );
  }
  let reported: string;
  try {
    reported = probe(url).trim().toLowerCase();
  } catch {
    throw new Error(
      `Life mutation suite is blocked. Could not read current_database() for ${name}. No database was created.`,
    );
  }
  if (!reported || reported !== name || isProtectedDatabaseName(reported)) {
    throw new Error(
      `Life mutation suite is blocked. The server reported ${reported || 'nothing'}, which does not match an unprotected suite database.`,
    );
  }
  if (!AUTHORIZED_LIFE_SUITES.has(reported)) {
    throw new Error(
      `Life mutation suite is blocked. ${reported} is not an authorized life suite database. The life gate only authorizes mk_life_phase1, mk_life_phase2c and mk_life_phase3, and those are protected from test writes. Ask before creating another database and before adding it to the gate.`,
    );
  }
}

/** Exact name used by scripts/test-acceptance.sh. Does not open a connection. */
export function assertJourneyHttpDatabaseUrl(url: string | undefined): void {
  const target = parseDatabaseTarget(url);
  const host = target.host?.toLowerCase() ?? '';
  if (!LOCAL_HOSTS.has(host) || target.port !== '5433' || target.name?.toLowerCase() !== 'mk_journey_it') {
    throw new Error(
      'Refusing HTTP journeys. DATABASE_URL must name the local disposable database mk_journey_it on port 5433. mk_life_phase3 and maximuskratos are refused.',
    );
  }
}

export function probeCurrentDatabase(url: string): string {
  return execFileSync(
    'psql',
    [url, '-v', 'ON_ERROR_STOP=1', '-tAc', 'SELECT current_database()'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
}
