import { addIsoDays } from '../civil-date';
import { LifeError } from './errors';
import type { Allocate, OccurrenceRow, ReconcileResult } from './model';
import { policyCovers, policyOnDay, type PolicyRow } from './policy';
import { countAllowedDays, type CountLine, type ScheduleLine } from './schedule';
import { datesInWeek, isoWeekday, nominalClockMinutes, parseClock } from './time';

export function isLive(occ: OccurrenceRow): boolean {
  return occ.status !== 'CANCELLED';
}

/** A cancelled WEEK exception still occupies its habitual slot so reconcile does not recreate it. */
export function occupiesHabitualSlot(occ: OccurrenceRow): boolean {
  if (occ.status !== 'CANCELLED') return true;
  return occ.origin === 'WEEK';
}

export function isImmutable(occ: OccurrenceRow, changeFrom: string): boolean {
  if (occ.shield != null) return true;
  if (occ.origin === 'WEEK') return true;
  if (occ.plannedDay && occ.plannedDay < changeFrom) return true;
  return false;
}

function nextSlot(rows: OccurrenceRow[]): number {
  return rows.reduce((max, row) => Math.max(max, row.slot), -1) + 1;
}

function nextOrdinal(rows: OccurrenceRow[], key: string): number {
  return rows.filter((row) => row.habitualKey === key).reduce((max, row) => Math.max(max, row.lineOrdinal), -1) + 1;
}

function clockMinutes(line: Extract<ScheduleLine, { kind: 'CLOCK' }>): {
  start: string;
  end: string;
  spansNextDay: boolean;
  minutes: number;
} {
  const start = parseClock(line.start)!;
  const end = parseClock(line.end)!;
  return {
    start: line.start,
    end: line.end,
    spansNextDay: line.spansNextDay,
    minutes: nominalClockMinutes(start, end, line.spansNextDay),
  };
}

function lineOnPolicy(policy: PolicyRow | null, key: string): ScheduleLine | undefined {
  return policy?.schedule.lines.find((line) => line.key === key);
}

function makeOcc(
  allocate: Allocate,
  base: Omit<OccurrenceRow, 'id' | 'slot' | 'revision'> & { slot?: number; revision?: number },
  existing: OccurrenceRow[],
): OccurrenceRow {
  return {
    ...base,
    id: allocate.id(),
    slot: base.slot ?? nextSlot(existing),
    revision: base.revision ?? 0,
  };
}

function cancel(occ: OccurrenceRow): OccurrenceRow {
  return { ...occ, status: 'CANCELLED', revision: occ.revision + 1 };
}

export function reconcileActivityWeek(input: {
  today: string;
  weekStart: string;
  changeFrom: string;
  policies: PolicyRow[];
  occurrences: OccurrenceRow[];
  activityId: string;
  allocate: Allocate;
  archivedAt?: string | null;
}): ReconcileResult {
  const { today, weekStart, changeFrom, policies, activityId, allocate } = input;
  const archivedAt = input.archivedAt ?? null;
  let occurrences = input.occurrences.map((row) => ({ ...row }));
  const createdIds: string[] = [];
  const cancelledIds: string[] = [];
  const updatedIds: string[] = [];
  const days = datesInWeek(weekStart);
  const todayPolicy = policyOnDay(policies, today);
  const keys = new Set<string>();
  for (const policy of policies) {
    if (policy.activityId !== activityId) continue;
    for (const line of policy.schedule.lines) keys.add(line.key);
  }

  const touch = (next: OccurrenceRow, previous: OccurrenceRow | undefined) => {
    const idx = occurrences.findIndex((row) => row.id === next.id);
    if (idx >= 0) occurrences[idx] = next;
    else occurrences = [...occurrences, next];
    if (!previous) createdIds.push(next.id);
    else if (previous.status !== 'CANCELLED' && next.status === 'CANCELLED') cancelledIds.push(next.id);
    else if (JSON.stringify(previous) !== JSON.stringify(next)) updatedIds.push(next.id);
  };

  if (archivedAt) {
    for (const row of occurrences) {
      if (row.weekStart !== weekStart || !isLive(row)) continue;
      if (isImmutable(row, changeFrom)) continue;
      if (!row.plannedDay || row.plannedDay >= archivedAt) {
        touch(cancel(row), row);
      }
    }
    return { occurrences, createdIds, cancelledIds, updatedIds };
  }

  for (const key of keys) {
    const sample = [...policies]
      .reverse()
      .map((policy) => lineOnPolicy(policy, key))
      .find(Boolean);
    if (!sample) continue;

    if (sample.kind === 'WEEKLY_HOURS') continue;
    if (sample.kind === 'UNQUANTIFIED' && (!sample.days || sample.days.length === 0)) continue;

    if (sample.kind === 'CLOCK' || sample.kind === 'DAY' || sample.kind === 'WINDOW' || sample.kind === 'UNQUANTIFIED') {
      for (const day of days) {
        const weekday = isoWeekday(day);
        const covering = policyOnDay(policies, day);
        const line = lineOnPolicy(covering, key);
        const applies = Boolean(line && line.kind === sample.kind && 'days' in line && Array.isArray(line.days) && line.days.includes(weekday));
        const existing = occurrences.find(
          (row) =>
            row.habitualKey === key &&
            row.lineOrdinal === weekday &&
            row.weekStart === weekStart &&
            occupiesHabitualSlot(row),
        );
        if (existing && isImmutable(existing, changeFrom)) continue;
        if (!applies) {
          if (existing && !isImmutable(existing, changeFrom)) touch(cancel(existing), existing);
          continue;
        }
        if (!covering || covering.incorporation !== 'INCORPORATED') {
          if (existing && !isImmutable(existing, changeFrom)) touch(cancel(existing), existing);
          continue;
        }
        if (sample.kind === 'CLOCK' && line && line.kind === 'CLOCK') {
          const clock = clockMinutes(line);
          if (existing) {
            if (
              existing.plannedStart === clock.start &&
              existing.plannedEnd === clock.end &&
              existing.spansNextDay === clock.spansNextDay &&
              existing.policyId === covering.id &&
              existing.plannedDay === day
            ) {
              continue;
            }
            touch(
              {
                ...existing,
                policyId: covering.id,
                plannedDay: day,
                plannedStart: clock.start,
                plannedEnd: clock.end,
                spansNextDay: clock.spansNextDay,
                nominalMinutes: existing.shield ? existing.nominalMinutes : clock.minutes,
                revision: existing.revision + 1,
              },
              existing,
            );
            continue;
          }
          const created = makeOcc(
            allocate,
            {
              activityId,
              policyId: covering.id,
              weekStart,
              habitualKey: key,
              lineOrdinal: weekday,
              origin: 'PROJECTED',
              shield: null,
              nominalMinutes: clock.minutes,
              plannedDay: day,
              plannedStart: clock.start,
              plannedEnd: clock.end,
              spansNextDay: clock.spansNextDay,
              status: 'EXPECTED',
            },
            occurrences,
          );
          touch(created, undefined);
          continue;
        }
        if (
          (sample.kind === 'DAY' || sample.kind === 'WINDOW' || sample.kind === 'UNQUANTIFIED') &&
          line &&
          (line.kind === 'DAY' || line.kind === 'WINDOW' || line.kind === 'UNQUANTIFIED')
        ) {
          const minutes = line.kind === 'UNQUANTIFIED' ? null : line.minutes;
          if (existing) {
            if (existing.policyId === covering.id && existing.plannedDay === day && existing.nominalMinutes === minutes) continue;
            touch(
              {
                ...existing,
                policyId: covering.id,
                plannedDay: day,
                nominalMinutes: existing.shield ? existing.nominalMinutes : minutes,
                revision: existing.revision + 1,
              },
              existing,
            );
            continue;
          }
          const created = makeOcc(
            allocate,
            {
              activityId,
              policyId: covering.id,
              weekStart,
              habitualKey: key,
              lineOrdinal: weekday,
              origin: 'PROJECTED',
              shield: null,
              nominalMinutes: minutes,
              plannedDay: day,
              plannedStart: null,
              plannedEnd: null,
              spansNextDay: false,
              status: 'EXPECTED',
            },
            occurrences,
          );
          touch(created, undefined);
        }
      }
      continue;
    }

    if (sample.kind !== 'COUNT') continue;
    const wantedLine = todayPolicy ? lineOnPolicy(todayPolicy, key) : null;
    const wanted = wantedLine && wantedLine.kind === 'COUNT' ? wantedLine.count : 0;
    const minutesEach = wantedLine && wantedLine.kind === 'COUNT' ? wantedLine.minutesEach : sample.minutesEach;
    const occupying = occurrences
      .filter((row) => row.habitualKey === key && row.weekStart === weekStart && occupiesHabitualSlot(row))
      .sort((a, b) => a.lineOrdinal - b.lineOrdinal);
    const live = occupying.filter(isLive);
    const mutable = live.filter((row) => !isImmutable(row, changeFrom));
    const immutable = occupying.filter((row) => isImmutable(row, changeFrom));
    if (occupying.length > wanted) {
      const overflow = occupying.length - wanted;
      const cancellable = [...mutable].sort((a, b) => {
        const aOpen = a.plannedDay ? 1 : 0;
        const bOpen = b.plannedDay ? 1 : 0;
        if (aOpen !== bOpen) return aOpen - bOpen;
        return b.lineOrdinal - a.lineOrdinal;
      });
      let remaining = overflow;
      for (const row of cancellable) {
        if (remaining <= 0) break;
        touch(cancel(row), row);
        remaining -= 1;
      }
    } else if (occupying.length < wanted && wantedLine && wantedLine.kind === 'COUNT' && todayPolicy?.incorporation === 'INCORPORATED') {
      const deficit = wanted - occupying.length;
      let current = occurrences;
      for (let i = 0; i < deficit; i += 1) {
        const created = makeOcc(
          allocate,
          {
            activityId,
            policyId: todayPolicy.id,
            weekStart,
            habitualKey: key,
            lineOrdinal: nextOrdinal(current, key),
            origin: 'PROJECTED',
            shield: null,
            nominalMinutes: minutesEach,
            plannedDay: null,
            plannedStart: null,
            plannedEnd: null,
            spansNextDay: false,
            status: 'EXPECTED',
          },
          current,
        );
        current = [...current, created];
        touch(created, undefined);
      }
    } else if (wantedLine && wantedLine.kind === 'COUNT') {
      for (const row of mutable) {
        if (row.shield) continue;
        if (row.nominalMinutes === minutesEach && row.policyId === todayPolicy?.id) continue;
        if (isImmutable(row, changeFrom)) continue;
        touch(
          {
            ...row,
            policyId: todayPolicy?.id ?? row.policyId,
            nominalMinutes: minutesEach,
            revision: row.revision + 1,
          },
          row,
        );
      }
    }
    void immutable;
  }

  return { occurrences, createdIds, cancelledIds, updatedIds };
}

export function virtualWeekItems(input: {
  weekStart: string;
  activityId: string;
  policies: PolicyRow[];
}): import('./model').VirtualItem[] {
  const items: import('./model').VirtualItem[] = [];
  const days = datesInWeek(input.weekStart);
  const keys = new Set<string>();
  for (const policy of input.policies) {
    for (const line of policy.schedule.lines) keys.add(line.key);
  }
  for (const key of [...keys].sort()) {
    for (const day of days) {
      const covering = policyOnDay(input.policies, day);
      if (!covering || covering.incorporation !== 'INCORPORATED') continue;
      const line = covering.schedule.lines.find((item) => item.key === key);
      if (!line) continue;
      const weekday = isoWeekday(day);
      if (line.kind === 'CLOCK' && line.days.includes(weekday)) {
        const minutes = nominalClockMinutes(parseClock(line.start)!, parseClock(line.end)!, line.spansNextDay);
        items.push({
          id: null,
          persisted: false,
          ref: `virtual:${input.activityId}:${input.weekStart}:${key}:${weekday}`,
          activityId: input.activityId,
          policyId: covering.id,
          weekStart: input.weekStart,
          habitualKey: key,
          lineOrdinal: weekday,
          plannedDay: day,
          plannedStart: line.start,
          plannedEnd: line.end,
          spansNextDay: line.spansNextDay,
          nominalMinutes: minutes,
        });
      }
      if (line.kind === 'DAY' && line.days.includes(weekday)) {
        items.push({
          id: null,
          persisted: false,
          ref: `virtual:${input.activityId}:${input.weekStart}:${key}:${weekday}`,
          activityId: input.activityId,
          policyId: covering.id,
          weekStart: input.weekStart,
          habitualKey: key,
          lineOrdinal: weekday,
          plannedDay: day,
          plannedStart: null,
          plannedEnd: null,
          spansNextDay: false,
          nominalMinutes: line.minutes,
        });
      }
    }
    const monday = policyOnDay(input.policies, input.weekStart);
    const countLine = monday?.schedule.lines.find((item) => item.key === key);
    if (monday?.incorporation === 'INCORPORATED' && countLine?.kind === 'COUNT') {
      for (let ordinal = 0; ordinal < countLine.count; ordinal += 1) {
        items.push({
          id: null,
          persisted: false,
          ref: `virtual:${input.activityId}:${input.weekStart}:${key}:c${ordinal}`,
          activityId: input.activityId,
          policyId: monday.id,
          weekStart: input.weekStart,
          habitualKey: key,
          lineOrdinal: ordinal,
          plannedDay: null,
          plannedStart: null,
          plannedEnd: null,
          spansNextDay: false,
          nominalMinutes: countLine.minutesEach,
        });
      }
    }
  }
  return items.sort((a, b) => a.ref.localeCompare(b.ref));
}

export function assertPlaceable(input: {
  today: string;
  day: string;
  weekStart: string;
  effectiveFrom: string;
  line: ScheduleLine | undefined;
  exception: boolean;
}): void {
  if (input.day < input.today) throw new LifeError('DAY_NOT_PLACEABLE', 'Ese día ya pasó.');
  if (input.day < input.effectiveFrom) throw new LifeError('DAY_NOT_PLACEABLE', 'La actividad todavía no existía ese día.');
  const weekday = isoWeekday(input.day);
  if (!input.line) return;
  if (input.line.kind === 'COUNT') {
    const allowed = countAllowedDays(input.line);
    if (!allowed.includes(weekday) && !input.exception) {
      throw new LifeError('DAY_NOT_ALLOWED', 'Ese día no está entre los permitidos.');
    }
  }
}

export function endClock(start: string, minutes: number): { end: string; spansNextDay: boolean } {
  const startMin = parseClock(start);
  if (startMin === null) throw new LifeError('CLOCK_INVALID', 'Hora inválida.');
  const endMin = startMin + minutes;
  if (endMin === 1440) return { end: '00:00', spansNextDay: true };
  if (endMin > 1440) {
    return { end: `${String(Math.floor((endMin - 1440) / 60)).padStart(2, '0')}:${String((endMin - 1440) % 60).padStart(2, '0')}`, spansNextDay: true };
  }
  return {
    end: `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`,
    spansNextDay: false,
  };
}

export { addIsoDays, policyCovers };
