import { ForbiddenException, Injectable } from '@nestjs/common';
import { parseDatabaseTarget } from './life/life-slice-gate';

/** Product databases used by daily development. A deterministic clock must not write to them. */
const DAILY_DEVELOPMENT_DATABASES = new Set(['mk_life_phase3', 'maximuskratos']);

const RELEASE_APP_ENVS = new Set(['staging', 'production']);
const RELEASE_LIFE_PROFILES = new Set(['staging', 'production']);

/**
 * True when the process runs in a hosted or declared release environment
 * (Railway, staging, or production). No test-clock override may bypass this.
 */
export function isReleaseRuntime(env: Record<string, string | undefined> = process.env): boolean {
  if (env.RAILWAY_ENVIRONMENT || env.RAILWAY_PROJECT_ID) return true;
  if (env.MK_APP_ENV && RELEASE_APP_ENVS.has(env.MK_APP_ENV.trim().toLowerCase())) return true;
  if (env.MK_LIFE_PROFILE && RELEASE_LIFE_PROFILES.has(env.MK_LIFE_PROFILE.trim().toLowerCase())) return true;
  return false;
}

/**
 * Test clocks and race hooks are strictly restricted to non-release local isolated runs.
 * No override flag (`MK_ISOLATED_TEST_CLOCK`) can re-enable them in release runtimes.
 */
export function isTestClockAllowed(env: Record<string, string | undefined> = process.env): boolean {
  if (isReleaseRuntime(env)) return false;
  if (env.NODE_ENV === 'production') return false;
  return true;
}

/**
 * A long-running API must not apply MK_CLOCK_DAY or MK_WEEK_HOOK to the daily
 * development databases. Vitest journeys that need a fixed day use their own
 * database (for example mk_journey_it or mk_browser_audit).
 */
export function dailyDatabaseClockConflict(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const clocked = Boolean(env.MK_CLOCK_DAY?.trim() || env.MK_WEEK_HOOK?.trim());
  if (!clocked) return null;
  const name = parseDatabaseTarget(env.DATABASE_URL).name;
  if (!name || !DAILY_DEVELOPMENT_DATABASES.has(name)) return null;
  return `Refusing to boot: ${name} is a daily development database and a deterministic clock is set (MK_CLOCK_DAY or MK_WEEK_HOOK).`;
}

/** Forbidden test/debug environment variables detected for a release boot. */
export function detectForbiddenReleaseEnvVars(env: Record<string, string | undefined> = process.env): string[] {
  const isStrict = isReleaseRuntime(env) || env.NODE_ENV === 'production';
  if (!isStrict) return [];
  const forbidden: string[] = [];
  if (env.MK_CLOCK_DAY?.trim()) forbidden.push('MK_CLOCK_DAY');
  if (env.MK_WEEK_HOOK?.trim()) forbidden.push('MK_WEEK_HOOK');
  if (env.MK_ISOLATED_TEST_CLOCK?.trim()) forbidden.push('MK_ISOLATED_TEST_CLOCK');
  if (env.MK_LIFE_LAB?.trim() === '1') forbidden.push('MK_LIFE_LAB');
  if (env.MK_TRACE_HTTP?.trim() === '1') forbidden.push('MK_TRACE_HTTP');
  if (env.MK_TRACE_FILE?.trim()) forbidden.push('MK_TRACE_FILE');
  return forbidden;
}

/** Civil YYYY-MM-DD in America/Santiago for any UTC instant (DST-aware). */
export function civilDateInSantiago(instant: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant);
}

/** Civil date in America/Santiago. Tests replace this provider. JWT and sessions keep the system clock. */
@Injectable()
export class JourneyClock {
  today(): string {
    // Unset in release. Local isolated suites may set MK_CLOCK_DAY when NODE_ENV !== 'production'.
    if (process.env.MK_CLOCK_DAY && isTestClockAllowed()) return process.env.MK_CLOCK_DAY;
    return civilDateInSantiago(new Date());
  }

  /** Instant for journey timestamps such as activation. Follows MK_CLOCK_DAY so simulated weeks stay coherent. */
  now(): Date {
    if (process.env.MK_CLOCK_DAY && isTestClockAllowed()) return new Date(`${process.env.MK_CLOCK_DAY}T12:00:00.000Z`);
    return new Date();
  }
}

/** Test doubles may only provide today(). Their instant is noon UTC of that civil day. */
export function journeyNow(clock: { today(): string; now?: () => Date }): Date {
  return typeof clock.now === 'function' ? clock.now() : new Date(`${clock.today()}T12:00:00.000Z`);
}

let raceEntered = 0;
let raceRelease: (() => void) | undefined;

/** Test-only. Release leaves MK_WEEK_HOOK unset. */
export function resetWeekHookForTests(): void {
  raceEntered = 0;
  raceRelease = undefined;
}

/** No-op unless MK_WEEK_HOOK is set in a local non-release environment. */
@Injectable()
export class WeekApplyHook {
  async beforeActionWrite(): Promise<void> {
    if (!isTestClockAllowed() || process.env.MK_WEEK_HOOK !== 'race') return;
    raceEntered += 1;
    if (raceEntered === 1) {
      await new Promise<void>((resolve) => { raceRelease = resolve; });
      return;
    }
    raceRelease?.();
  }

  async afterActionWrite(): Promise<void> {
    if (isTestClockAllowed() && process.env.MK_WEEK_HOOK === 'throw') throw new ForbiddenException('corte');
  }
}
