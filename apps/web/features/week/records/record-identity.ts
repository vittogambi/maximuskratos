export type DayRecord = {
  actionId: string;
  day: string;
  occurrenceKey?: string | null;
  revision?: number | null;
  status: string;
};

export function occurrenceKeyOf(record: { occurrenceKey?: string | null } | null | undefined): string {
  const key = record?.occurrenceKey?.trim();
  return key ? key : 'default';
}

export function expectedRevisionOf(record: { revision?: number | null } | null | undefined): number | null {
  return typeof record?.revision === 'number' ? record.revision : null;
}

export function recordsForDay<T extends DayRecord>(records: T[], actionId: string, day: string): T[] {
  return records.filter((row) => row.actionId === actionId && row.day === day);
}

/**
 * Key for a new record on a day.
 * Uses `default` when that key is free. Never rewrites a key that already exists.
 */
export function creationOccurrenceKey(day: string, existingKeys: string[]): string {
  const keys = new Set(existingKeys.map((key) => key.trim() || 'default'));
  if (!keys.has('default')) return 'default';
  let index = 1;
  while (keys.has(`${day}:${index}`)) index += 1;
  return `${day}:${index}`;
}
