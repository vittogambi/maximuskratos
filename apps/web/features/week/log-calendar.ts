import { weekdayFromIso } from '@/lib/life/life-week';
import { parseClock } from '@/lib/life/time';
import type { LifeActivityLogDto } from '@/lib/life/life-records-api';

export type LogCalendarBlock = {
  id: string;
  title: string;
  day: number;
  startMin: number;
  minutes: number;
  status: 'DONE' | 'SKIPPED' | 'PARTIAL';
};

export function logCalendarBlocks(
  logs: LifeActivityLogDto[],
  weekStart: string,
  placedOccurrenceIds: ReadonlySet<string> = new Set(),
): LogCalendarBlock[] {
  if (!weekStart) return [];
  const blocks: LogCalendarBlock[] = [];
  for (const log of logs) {
    if (!log.start) continue;
    if (log.occurrenceId && placedOccurrenceIds.has(log.occurrenceId)) continue;
    const startMin = parseClock(log.start);
    if (startMin == null) continue;
    const day = weekdayFromIso(log.day);
    if (day < 1 || day > 7) continue;
    blocks.push({
      id: log.id,
      title: log.title,
      day,
      startMin,
      minutes: log.actualMinutes && log.actualMinutes > 0 ? log.actualMinutes : 60,
      status: log.status,
    });
  }
  return blocks;
}

export function untimedSpontaneousLogs(logs: LifeActivityLogDto[]): LifeActivityLogDto[] {
  return logs.filter((log) => log.source === 'SPONTANEOUS' && !log.start);
}
