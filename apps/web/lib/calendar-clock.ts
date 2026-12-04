'use client';

import { useEffect, useState } from 'react';

const DEFAULT_TIMEZONE = 'America/Santiago';

export type TemporalPhase = 'past' | 'current' | 'next' | 'upcoming';

/** Returns YYYY-MM-DD in the given IANA timezone for a Date instant. */
export function civilDayInTimezone(date: Date, timezone = DEFAULT_TIMEZONE): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback to local date if invalid timezone string
  }
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Returns minutes since 00:00 (0..1439) in the given IANA timezone. */
export function minutesInTimezone(date: Date, timezone = DEFAULT_TIMEZONE): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date);
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    if (Number.isFinite(h) && Number.isFinite(m)) return (h % 24) * 60 + m;
  } catch {
    // Fallback to local time
  }
  return date.getHours() * 60 + date.getMinutes();
}

export function parseClockToMinutes(clock: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(clock.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h === 24 && m === 0) return 1440;
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function formatMinutesAsClock(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatDurationLabel(minutes: number): string {
  if (minutes <= 0) return '';
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

/**
 * Simulated ?hora=HH:MM is ONLY allowed in controlled local/demo/test environments,
 * never on public production hosts. It is strictly visual and never mutates business rules.
 */
export function isDemoClockAllowed(): boolean {
  if (process.env.NEXT_PUBLIC_MK_ALLOW_DEMO_CLOCK === 'true') return true;
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === '127.0.0.1' || host === 'localhost';
}

/**
 * Resolves the current time in minutes for `apiToday` without ever mixing
 * a fixture date with the real wall clock of a different civil day.
 *
 * Rules:
 * 1. If an explicit override (`overrideClock` like "16:42") is provided AND allowed
 *    in local/demo/test mode, use it strictly for visual timeline positioning.
 * 2. Otherwise, if `apiToday === civilDayInTimezone(now, timezone)`, use real minutes in `timezone`.
 * 3. Otherwise (fixture date different from today's real date), return `null` so we never
 *    falsely draw "Ahora" on a simulated day with an unrelated wall clock.
 */
export function resolveCurrentMinutesForToday(opts: {
  apiToday: string | null | undefined;
  timezone?: string | null;
  now?: Date;
  overrideClock?: string | null;
  allowOverride?: boolean;
}): number | null {
  if (!opts.apiToday) return null;
  const canOverride = opts.allowOverride ?? isDemoClockAllowed();
  if (opts.overrideClock && canOverride) {
    const parsed = parseClockToMinutes(opts.overrideClock);
    if (parsed !== null && parsed < 1440) return parsed;
  }
  const tz = opts.timezone || DEFAULT_TIMEZONE;
  const now = opts.now ?? new Date();
  const realDay = civilDayInTimezone(now, tz);
  if (realDay !== opts.apiToday) return null;
  return minutesInTimezone(now, tz);
}

/**
 * React hook that tracks the current minute of `apiToday` at 60-second cadence
 * (never every second) and respects fixture dates + optional `?hora=HH:MM` override.
 */
export function useDayClock(
  apiToday: string | null | undefined,
  timezone?: string | null,
  overrideClock?: string | null,
): number | null {
  const [nowMin, setNowMin] = useState<number | null>(() =>
    resolveCurrentMinutesForToday({ apiToday, timezone, overrideClock }),
  );

  useEffect(() => {
    const update = () => {
      setNowMin(resolveCurrentMinutesForToday({ apiToday, timezone, overrideClock }));
    };
    update();
    if (overrideClock) return undefined;
    const msUntilNextMinute = 60_000 - (Date.now() % 60_000) + 50;
    let intervalId: number | null = null;
    const timeoutId = window.setTimeout(() => {
      update();
      intervalId = window.setInterval(update, 60_000);
    }, msUntilNextMinute);
    return () => {
      window.clearTimeout(timeoutId);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [apiToday, timezone, overrideClock]);

  return nowMin;
}
