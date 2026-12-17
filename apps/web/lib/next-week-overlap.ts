/**
 * Pure prospective overlap detector for NextWeekAdjustCard.
 * Uses half-open [start, end) intervals in absolute minutes relative to `weekStart` (day 0 = Monday 00:00),
 * so midnight-crossing blocks (e.g. Trabajo 19:00→02:00 vs Descanso nocturno 23:00→07:00)
 * and previous-day overnight tails are detected accurately without false positives on contiguous ranges.
 */

import { areActivitiesCompatible } from '@/lib/life/life-compatibility';

export type OverlapCandidate = {
  key: string;
  activityId?: string;
  exclusive?: boolean;
  compatibleWith?: readonly string[];
  activityTitle: string;
  tramoLabel?: string | null;
  plannedDay: string | null;
  plannedStart: string | null;
  plannedEnd: string | null;
  spansNextDay?: boolean;
  nominalMinutes: number;
};

export type ProspectiveOverlap = {
  title: string;
  overlapStartIso: string;
  overlapStartClock: string;
  overlapEndIso: string;
  overlapEndClock: string;
  overlapMinutes: number;
  spansNextDay: boolean;
};

function clockToMin(hhmm: string | null): number | null {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

function minToClock(min: number): string {
  const norm = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(norm / 60)).padStart(2, '0')}:${String(norm % 60).padStart(2, '0')}`;
}

function isoDayDiff(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

function addIsoDays(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function toAbsoluteInterval(
  anchorIso: string,
  dayIso: string,
  startClock: string | null,
  endClock: string | null,
  nominalMinutes: number,
  spansNextDay?: boolean,
): { start: number; end: number } | null {
  const sMin = clockToMin(startClock);
  if (sMin == null) return null;
  const dayOffset = isoDayDiff(anchorIso, dayIso);
  const start = dayOffset * 1440 + sMin;
  const eMin = clockToMin(endClock);
  if (eMin != null) {
    const crosses = Boolean(spansNextDay) || eMin <= sMin;
    const duration = crosses ? 1440 - sMin + eMin : eMin - sMin;
    if (duration <= 0) return null;
    return { start, end: start + duration };
  }
  if (nominalMinutes <= 0) return null;
  return { start, end: start + nominalMinutes };
}

export function detectProspectiveOverlap(
  selected: OverlapCandidate,
  targetDay: string,
  targetStart: string,
  sessions: OverlapCandidate[],
): ProspectiveOverlap | null {
  const proposed = toAbsoluteInterval(targetDay, targetDay, targetStart, null, selected.nominalMinutes, false);
  if (!proposed) return null;

  for (const other of sessions) {
    if (other.key === selected.key) continue;
    if (!other.plannedDay || !other.plannedStart) continue;
    if (
      selected.activityId &&
      other.activityId &&
      areActivitiesCompatible(
        { id: selected.activityId, exclusive: selected.exclusive, compatibleWith: selected.compatibleWith },
        { id: other.activityId, exclusive: other.exclusive, compatibleWith: other.compatibleWith },
      )
    ) {
      continue;
    }
    // Only consider sessions within ±1 civil day of targetDay (covers prev-day overnight tails and next-day mornings)
    const dayDiff = isoDayDiff(targetDay, other.plannedDay);
    if (Math.abs(dayDiff) > 1) continue;

    const otherInterval = toAbsoluteInterval(
      targetDay,
      other.plannedDay,
      other.plannedStart,
      other.plannedEnd,
      other.nominalMinutes,
      other.spansNextDay,
    );
    if (!otherInterval) continue;

    // Half-open [start, end): contiguous intervals (e.g. 10:00-17:00 and 17:00-18:00) have overlap = 0
    const ovStart = Math.max(proposed.start, otherInterval.start);
    const ovEnd = Math.min(proposed.end, otherInterval.end);
    if (ovEnd <= ovStart) continue;

    const startDayOffset = Math.floor(ovStart / 1440);
    const endDayOffset = Math.floor((ovEnd - 1) / 1440);
    const overlapStartIso = addIsoDays(targetDay, startDayOffset);
    const overlapEndIso = addIsoDays(targetDay, Math.floor(ovEnd / 1440));
    return {
      title: other.tramoLabel?.trim() || other.activityTitle,
      overlapStartIso,
      overlapStartClock: minToClock(ovStart),
      overlapEndIso,
      overlapEndClock: minToClock(ovEnd),
      overlapMinutes: ovEnd - ovStart,
      spansNextDay: endDayOffset > startDayOffset || (ovEnd % 1440 === 0 && ovEnd > ovStart && overlapEndIso !== overlapStartIso),
    };
  }
  return null;
}

export function proposedEndInfo(targetDay: string, targetStart: string, nominalMinutes: number): {
  endClock: string;
  endIso: string;
  spansNextDay: boolean;
} | null {
  const sMin = clockToMin(targetStart);
  if (sMin == null || nominalMinutes <= 0) return null;
  const endTotal = sMin + nominalMinutes;
  const dayShift = Math.floor(endTotal / 1440);
  const crosses = endTotal > 1440;
  return {
    endClock: minToClock(endTotal),
    endIso: addIsoDays(targetDay, crosses ? dayShift : 0),
    spansNextDay: crosses,
  };
}
