import type { WeekSession } from '@/lib/life/life-overlay';

const collator = new Intl.Collator('es');

/** Sessions that share identity conditions the person can tell apart. */
export function equivalentSessionKey(session: WeekSession): string {
  return `${session.activityId}|${session.name}|${session.minutes}|${session.shield ?? ''}|${session.status}`;
}

export function groupEquivalentSessions(sessions: WeekSession[]): WeekSession[][] {
  const groups = new Map<string, WeekSession[]>();
  for (const session of sessions) {
    const key = equivalentSessionKey(session);
    const list = groups.get(key) ?? [];
    list.push(session);
    groups.set(key, list);
  }
  return [...groups.values()]
    .map((group) => [...group].sort((a, b) => a.id.localeCompare(b.id)))
    .sort((a, b) => collator.compare(a[0]?.name ?? '', b[0]?.name ?? ''));
}

export type OccurrenceLogRef = {
  occurrenceId: string | null;
  day: string;
};

function logForOccurrence(logs: OccurrenceLogRef[], occurrenceId: string): OccurrenceLogRef | null {
  return logs.find((row) => row.occurrenceId === occurrenceId) ?? null;
}

/** An unplaced session stays available if it has no log, or if its log is already on this day. */
export function sessionOpenForSlot(session: WeekSession, slotIso: string, logs: OccurrenceLogRef[]): boolean {
  const log = logForOccurrence(logs, session.id);
  if (!log) return true;
  return Boolean(slotIso) && log.day === slotIso;
}

/** Deterministic pick among equivalent occurrences. Keeps the real occurrence id. */
export function pickEligibleOccurrence(group: WeekSession[]): WeekSession | null {
  if (group.length === 0) return null;
  return [...group].sort((a, b) => a.id.localeCompare(b.id))[0] ?? null;
}

/** Prefer the session already recorded on this day. Otherwise take the next unused weekly session. */
export function pickOccurrenceForSlot(
  group: WeekSession[],
  slotIso: string,
  logs: OccurrenceLogRef[],
): WeekSession | null {
  const sameDay = group.filter((session) => logForOccurrence(logs, session.id)?.day === slotIso);
  if (sameDay.length > 0) return pickEligibleOccurrence(sameDay);
  return pickEligibleOccurrence(group.filter((session) => !logForOccurrence(logs, session.id)));
}

export function sessionsDifferForChoice(group: WeekSession[]): boolean {
  if (group.length < 2) return false;
  const first = equivalentSessionKey(group[0]);
  return group.some((session) => equivalentSessionKey(session) !== first);
}

export function sortBySpanishName<T extends { name?: string; title?: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => collator.compare(a.name ?? a.title ?? '', b.name ?? b.title ?? ''));
}

export function matchesQuery(text: string, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase('es');
  if (!needle) return true;
  return text.toLocaleLowerCase('es').includes(needle);
}
