import { briefActionTitle } from '@/lib/catalog-presentation';
import { resolveClockRange } from '@/lib/dates/temporal-range';
import type {
  AvailableAction,
  DraftReferenceView,
  Placement,
  WeekPlanPayload,
} from '@/lib/week-plan-api';

const TIMEZONE = 'America/Santiago';
const WEEKDAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

export function addIsoDays(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

function isoWeekday(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return w === 0 ? 7 : w;
}

function dayInWeek(weekStart: string, day: number): string {
  return addIsoDays(weekStart, day - 1);
}

function clockMinutes(clock: string): number {
  const [h, m] = clock.split(':').map(Number);
  return h * 60 + m;
}

function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function minutesToClock(total: number): string {
  const capped = Math.min(total, 24 * 60);
  return formatMinutes(capped);
}

export function formatClockRange(start: string, end: string): string {
  return `${start} a ${end}`;
}

export function daysSummary(days: number[]): string {
  const sorted = [...days].sort((a, b) => a - b);
  if (sorted.length === 7) return 'Todos los días';
  if (sorted.join(',') === '1,2,3,4,5') return 'Lunes a viernes';
  return sorted.map((d) => WEEKDAYS[d % 7]).join(', ');
}

export type WeekAgendaCatalog = {
  available: AvailableAction[];
  references: DraftReferenceView[];
};

type RawInterval = {
  startDay: string;
  startMin: number;
  endDay: string;
  endMin: number;
  label: string;
  kind: string;
  sourceId: string;
  source: 'commitment' | 'rest' | 'action' | 'space';
  marks?: string[];
};

function referenceStatus(catalog: WeekAgendaCatalog, actionId: string): DraftReferenceView['status'] | 'AVAILABLE' {
  const row = catalog.references.find((r) => r.actionId === actionId);
  return row?.status ?? 'AVAILABLE';
}

function actionById(catalog: WeekAgendaCatalog, actionId: string): AvailableAction | undefined {
  return catalog.available.find((a) => a.actionId === actionId);
}

function addIntervalAt(
  out: RawInterval[],
  isoDay: string,
  start: string,
  durationMin: number | null,
  label: string,
  sourceId: string,
  source: RawInterval['source'],
  marks?: string[],
): void {
  if (durationMin === null || durationMin <= 0) return;
  const startMin = clockMinutes(start);
  let endMin = startMin + durationMin;
  let endDay = isoDay;
  if (endMin >= 1440) {
    endMin -= 1440;
    endDay = addIsoDays(isoDay, 1);
  }
  out.push({
    startDay: isoDay,
    startMin,
    endDay,
    endMin,
    label,
    kind: 'ACTION',
    sourceId,
    source,
    marks,
  });
}

function collectUnavailableNotes(payload: WeekPlanPayload, catalog: WeekAgendaCatalog): string[] {
  const notes: string[] = [];
  for (const ref of payload.references) {
    const status = referenceStatus(catalog, ref.actionId);
    if (status === 'AVAILABLE' || status === 'CHANGED') continue;
    const title = catalog.references.find((r) => r.actionId === ref.actionId)?.title ?? 'Una acción';
    if (status === 'PAUSED') notes.push(`Revisa: ${title} ya no está disponible porque su plan está en pausa.`);
    else if (status === 'ENDED') notes.push(`Revisa: ${title} ya no está disponible porque terminó.`);
    else if (status === 'NOT_IN_WEEK') notes.push(`Revisa: ${title} no está programada esta semana.`);
    else notes.push(`Revisa: ${title} ya no está disponible.`);
  }
  return notes;
}

export function expandIntervals(
  payload: WeekPlanPayload,
  from: string,
  to: string,
  catalog: WeekAgendaCatalog = { available: [], references: [] },
): RawInterval[] {
  const out: RawInterval[] = [];
  const inRange = (day: string) => day >= from && day <= to;

  const commitments = payload.commitments ?? [];
  for (const row of commitments) {
    for (let day = from; day <= to; day = addIsoDays(day, 1)) {
      const wd = isoWeekday(day);
      const ex = row.exceptions?.find((item) => item.day === wd);
      if (ex?.kind === 'SKIP') continue;
      const applies = ex?.kind === 'OVERRIDE' || row.days.includes(wd);
      if (!applies) continue;
      const effectiveTime = ex?.kind === 'OVERRIDE' && ex.time ? ex.time : row.time;
      const effectiveLabel = ex?.kind === 'OVERRIDE' && ex.label ? ex.label : row.label;
      if (effectiveTime.kind !== 'AT') continue;
      const range = resolveClockRange(effectiveTime.start, effectiveTime.end, effectiveTime.spansNextDay);
      if (!range) continue;
      const marks = ex?.kind === 'OVERRIDE' ? ['Ajuste puntual de este día'] : undefined;
      if (!range.overnight) {
        if (inRange(day)) {
          out.push({
            startDay: day,
            startMin: range.startMin,
            endDay: day,
            endMin: range.endMin,
            label: effectiveLabel,
            kind: row.kind,
            sourceId: row.id,
            source: 'commitment',
            marks,
          });
        }
      } else {
        out.push({
          startDay: day,
          startMin: range.startMin,
          endDay: addIsoDays(day, 1),
          endMin: range.endMin,
          label: effectiveLabel,
          kind: row.kind,
          sourceId: row.id,
          source: 'commitment',
          marks,
        });
      }
    }
  }

  if (payload.rest?.status === 'ANSWERED') {
    for (const window of payload.rest.windows) {
      for (let day = from; day <= to; day = addIsoDays(day, 1)) {
        if (!window.days.includes(isoWeekday(day))) continue;
        const range = resolveClockRange(window.sleep, window.wake, window.spansNextDay);
        if (!range) continue;
        if (!range.overnight) {
          if (inRange(day)) {
            out.push({
              startDay: day,
              startMin: range.startMin,
              endDay: day,
              endMin: range.endMin,
              label: 'Descanso',
              kind: 'REST',
              sourceId: window.id,
              source: 'rest',
            });
          }
        } else {
          out.push({
            startDay: day,
            startMin: range.startMin,
            endDay: addIsoDays(day, 1),
            endMin: range.endMin,
            label: 'Descanso',
            kind: 'REST',
            sourceId: window.id,
            source: 'rest',
          });
        }
      }
    }
  }

  const weekStart = addIsoDays(from, 1);

  for (const action of payload.newActions) {
    const duration = action.minutesPerOccasion;
    for (const placement of action.placements) {
      const isoDay = dayInWeek(weekStart, placement.day);
      if (placement.time.kind === 'AT') {
        if (duration) addIntervalAt(out, isoDay, placement.time.start, duration, briefActionTitle(action.title), action.key, 'action');
      }
    }
  }

  for (const ref of payload.references) {
    const status = referenceStatus(catalog, ref.actionId);
    if (status !== 'AVAILABLE' && status !== 'CHANGED') continue;
    const meta = actionById(catalog, ref.actionId);
    const title = briefActionTitle(meta?.title ?? catalog.references.find((r) => r.actionId === ref.actionId)?.title ?? 'Acción del plan');
    const duration = meta?.minutesPerOccasion ?? null;
    for (const placement of ref.placements) {
      const isoDay = dayInWeek(weekStart, placement.day);
      if (placement.time.kind === 'AT' && duration) {
        addIntervalAt(out, isoDay, placement.time.start, duration, title, ref.actionId, 'action');
      }
    }
  }

  const spaces = payload.spaces;
  if (spaces?.relationship?.kind === 'RESERVED') {
    pushSpaceReserved(out, weekStart, spaces.relationship, 'Relación');
  }
  if (spaces?.personal?.kind === 'RESERVED') {
    pushSpaceReserved(out, weekStart, spaces.personal, 'Para ti');
  }

  return out;
}

function pushSpaceReserved(
  out: RawInterval[],
  weekStart: string,
  row: { id: string; label: string; days: number[]; time: { kind: 'AT'; start: string; end: string; spansNextDay?: boolean } | { kind: 'MOMENT'; moment: 'MORNING' | 'AFTERNOON' | 'EVENING' } },
  fallbackLabel: string,
): void {
  if (row.time.kind !== 'AT') return;
  const range = resolveClockRange(row.time.start, row.time.end, row.time.spansNextDay);
  if (!range) return;
  const label = row.label.trim() || fallbackLabel;
  const spaceKind = fallbackLabel.toLowerCase().includes('vínculo') || fallbackLabel.toLowerCase().includes('relaci')
    ? 'SPACE_RELATIONAL'
    : 'SPACE_PERSONAL';
  for (const d of row.days) {
    const isoDay = dayInWeek(weekStart, d);
    out.push({
      startDay: isoDay,
      startMin: range.startMin,
      endDay: range.overnight ? addIsoDays(isoDay, 1) : isoDay,
      endMin: range.endMin,
      label,
      kind: spaceKind,
      sourceId: row.id,
      source: 'space',
      marks: ['Espacio reservado'],
    });
  }
}

export type TimedFragment = {
  start: string;
  end: string;
  label: string;
  kind: string;
  sourceId: string;
  continuesMonday?: boolean;
  fromSunday?: boolean;
  overlapWith?: string[];
  marks?: string[];
};

export type UntimedFragment = {
  label: string;
  kind: string;
  moment?: 'MORNING' | 'AFTERNOON' | 'EVENING';
  varies?: boolean;
  marks?: string[];
};

export type Unassigned =
  | { kind: 'MINUTES'; minutes: number; text: string }
  | { kind: 'NONE_REST'; text: string }
  | { kind: 'NONE_UNTIMED'; text: string };

export type AgendaDay = {
  day: string;
  past: boolean;
  isToday: boolean;
  timed: TimedFragment[];
  untimed: UntimedFragment[];
  overlaps: { a: string; b: string; kind: 'exact' | 'contained' | 'partial' }[];
  unassigned: Unassigned;
  offsetChange: boolean;
  summary: string;
  reviewNotes: string[];
};

function clipToDay(interval: RawInterval, day: string): { startMin: number; endMin: number; continuesMonday?: boolean; fromSunday?: boolean } | null {
  if (day < interval.startDay || day > interval.endDay) return null;
  const dayStart = day === interval.startDay ? interval.startMin : 0;
  const dayEnd = day === interval.endDay ? interval.endMin : 1440;
  if (dayStart >= dayEnd) return null;
  const continuesMonday = interval.endDay > day && dayEnd === 1440;
  const fromSunday = interval.startDay < day && dayStart === 0;
  return { startMin: dayStart, endMin: dayEnd, continuesMonday, fromSunday };
}

function unionMinutes(ranges: { start: number; end: number }[]): number {
  if (ranges.length === 0) return 0;
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  let total = 0;
  let cur = { ...sorted[0] };
  for (let i = 1; i < sorted.length; i += 1) {
    const next = sorted[i];
    if (next.start <= cur.end) {
      cur.end = Math.max(cur.end, next.end);
    } else {
      total += cur.end - cur.start;
      cur = { ...next };
    }
  }
  total += cur.end - cur.start;
  return total;
}

function roundDown30(minutes: number): number {
  return Math.floor(minutes / 30) * 30;
}

function formatUnassignedMinutes(minutes: number): string {
  const rounded = roundDown30(minutes);
  if (rounded < 60) return 'Casi no quedan horas sin bloques anotados.';
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  const tail = m ? ` ${m} min` : '';
  return `Sin bloques anotados: unas ${h} h${tail}.`;
}

function offsetChangesOnDay(day: string): boolean {
  try {
    const prev = addIsoDays(day, -1);
    const next = addIsoDays(day, 1);
    const fmt = (d: string) =>
      new Intl.DateTimeFormat('en-US', { timeZone: TIMEZONE, timeZoneName: 'longOffset' }).formatToParts(new Date(`${d}T12:00:00.000Z`));
    const off = (parts: Intl.DateTimeFormatPart[]) => parts.find((p) => p.type === 'timeZoneName')?.value ?? '';
    const noon = fmt(day);
    return off(fmt(prev)) !== off(noon) || off(noon) !== off(fmt(next));
  } catch {
    return false;
  }
}

function endMinutes(end: string): number {
  return end === '24:00' ? 1440 : clockMinutes(end);
}

function overlapKind(a0: number, a1: number, b0: number, b1: number): 'exact' | 'contained' | 'partial' {
  if (a0 === b0 && a1 === b1) return 'exact';
  if ((a0 <= b0 && a1 >= b1) || (b0 <= a0 && b1 >= a1)) return 'contained';
  return 'partial';
}

function findOverlaps(fragments: TimedFragment[]): { a: string; b: string; kind: 'exact' | 'contained' | 'partial' }[] {
  const pairs: { a: string; b: string; kind: 'exact' | 'contained' | 'partial' }[] = [];
  for (let i = 0; i < fragments.length; i += 1) {
    for (let j = i + 1; j < fragments.length; j += 1) {
      const a = fragments[i];
      const b = fragments[j];
      const aStart = clockMinutes(a.start);
      const aEnd = endMinutes(a.end);
      const bStart = clockMinutes(b.start);
      const bEnd = endMinutes(b.end);
      if (aStart < bEnd && bStart < aEnd) {
        const kind = overlapKind(aStart, aEnd, bStart, bEnd);
        pairs.push({ a: a.label, b: b.label, kind });
        const mark = kind === 'exact' ? `Igual que ${b.label}` : `Se cruza con ${b.label}`;
        const back = kind === 'exact' ? `Igual que ${a.label}` : `Se cruza con ${a.label}`;
        a.overlapWith = [...(a.overlapWith ?? []), mark];
        b.overlapWith = [...(b.overlapWith ?? []), back];
      }
    }
  }
  return pairs;
}

const MOMENT_LABEL: Record<'MORNING' | 'AFTERNOON' | 'EVENING', string> = {
  MORNING: 'mañana',
  AFTERNOON: 'tarde',
  EVENING: 'noche',
};

function pushUntimedFromPlacement(
  untimed: UntimedFragment[],
  label: string,
  placement: Placement,
  marks?: string[],
): void {
  if (placement.time.kind === 'MOMENT') {
    untimed.push({ label, kind: 'ACTION', moment: placement.time.moment, marks });
  } else if (placement.time.kind === 'ANY') {
    untimed.push({ label, kind: 'ACTION', varies: true, marks });
  } else {
    untimed.push({ label, kind: 'ACTION', marks });
  }
}

function applyCoveredMarks(
  payload: WeekPlanPayload,
  catalog: WeekAgendaCatalog,
  timed: TimedFragment[],
  untimed: UntimedFragment[],
  isoWeekdayNum: number,
): void {
  const spaces = payload.spaces;
  if (!spaces) return;
  const markFor = (which: 'personal' | 'relationship') => {
    const row = spaces[which];
    if (!row || row.kind !== 'COVERED') return;
    const text =
      which === 'personal'
        ? 'También es tu momento para ti'
        : 'También es tu momento con alguien importante';
    const ref = row.by;
    if (ref.kind === 'NEW') {
      const action = payload.newActions.find((a) => a.key === ref.key);
      if (!action) return;
      const hasDay = action.placements.some((p) => p.day === isoWeekdayNum);
      if (!hasDay) return;
      for (const frag of timed) {
        if (frag.sourceId === ref.key) frag.marks = [...(frag.marks ?? []), text];
      }
      for (const frag of untimed) {
        if (frag.label === briefActionTitle(action.title)) frag.marks = [...(frag.marks ?? []), text];
      }
    } else {
      for (const frag of timed) {
        if (frag.sourceId === ref.actionId) frag.marks = [...(frag.marks ?? []), text];
      }
      const title = titleForReference(catalog, ref.actionId);
      for (const frag of untimed) {
        if (frag.label === title) frag.marks = [...(frag.marks ?? []), text];
      }
    }
  };
  markFor('personal');
  markFor('relationship');
}

function titleForReference(catalog: WeekAgendaCatalog, actionId: string): string {
  return (
    actionById(catalog, actionId)?.title ??
    catalog.references.find((r) => r.actionId === actionId)?.title ??
    'Acción del plan'
  );
}

function mergeCarryoverPayload(payload: WeekPlanPayload, previous: WeekPlanPayload | null): WeekPlanPayload {
  if (!previous) return payload;
  const commitments = [...(previous.commitments ?? []), ...(payload.commitments ?? [])];
  return {
    ...payload,
    commitments: commitments.length ? commitments : payload.commitments,
    rest: payload.rest ?? previous.rest,
  };
}

export function buildWeekAgenda(
  payload: WeekPlanPayload,
  weekStart: string,
  today: string,
  catalog: WeekAgendaCatalog = { available: [], references: [] },
  previousWeekPayload: WeekPlanPayload | null = null,
  options?: { hideRegistrableActionIds?: Set<string> },
): AgendaDay[] {
  const merged = mergeCarryoverPayload(payload, previousWeekPayload);
  const from = addIsoDays(weekStart, -1);
  const to = addIsoDays(weekStart, 6);
  const intervals = expandIntervals(merged, from, to, catalog);
  if (merged.reviewAt && merged.reviewTime && /^\d{2}:\d{2}$/.test(merged.reviewTime)) {
    const revDur =
      typeof merged.reviewDurationMin === 'number' && merged.reviewDurationMin >= 5
        ? merged.reviewDurationMin
        : 15;
    const revStart = clockMinutes(merged.reviewTime);
    let revEnd = revStart + revDur;
    let revEndDay = merged.reviewAt;
    if (revEnd >= 1440) {
      revEnd -= 1440;
      revEndDay = addIsoDays(merged.reviewAt, 1);
    }
    intervals.push({
      startDay: merged.reviewAt,
      startMin: revStart,
      endDay: revEndDay,
      endMin: revEnd,
      label: 'Revisión semanal',
      kind: 'REVIEW',
      sourceId: `review-${merged.reviewAt}`,
      source: 'space',
      marks: ['Revisión programada'],
    });
  }
  const globalReview = collectUnavailableNotes(merged, catalog);
  const hideIds = options?.hideRegistrableActionIds;
  const days: AgendaDay[] = [];

  for (let offset = 0; offset < 7; offset += 1) {
    const day = addIsoDays(weekStart, offset);
    const isoNum = isoWeekday(day);
    const timed: TimedFragment[] = [];
    const untimed: UntimedFragment[] = [];

    for (const c of merged.commitments ?? []) {
      const ex = c.exceptions?.find((item) => item.day === isoNum);
      if (ex?.kind === 'SKIP') continue;
      const applies = ex?.kind === 'OVERRIDE' || c.days.includes(isoNum);
      if (!applies) continue;
      const effectiveTime = ex?.kind === 'OVERRIDE' && ex.time ? ex.time : c.time;
      const effectiveLabel = ex?.kind === 'OVERRIDE' && ex.label ? ex.label : c.label;
      const marks = ex?.kind === 'OVERRIDE' ? ['Ajuste puntual de este día'] : undefined;
      if (effectiveTime.kind !== 'AT') {
        if (effectiveTime.kind === 'MOMENT') {
          untimed.push({ label: effectiveLabel, kind: c.kind, moment: effectiveTime.moment, marks });
        } else if (effectiveTime.kind === 'VARIES') {
          untimed.push({ label: effectiveLabel, kind: c.kind, varies: true, marks });
        }
      }
    }

    for (const action of merged.newActions) {
      for (const placement of action.placements) {
        if (placement.day !== isoNum) continue;
        if (placement.time.kind === 'AT' && !action.minutesPerOccasion) {
          if (!hideIds?.has(action.key)) untimed.push({ label: briefActionTitle(action.title), kind: 'ACTION' });
        } else if (placement.time.kind !== 'AT') {
          if (!hideIds?.has(action.key)) pushUntimedFromPlacement(untimed, briefActionTitle(action.title), placement);
        }
      }
    }

    for (const ref of merged.references) {
      const status = referenceStatus(catalog, ref.actionId);
      if (status !== 'AVAILABLE' && status !== 'CHANGED') continue;
      const meta = actionById(catalog, ref.actionId);
      const title = briefActionTitle(meta?.title ?? catalog.references.find((r) => r.actionId === ref.actionId)?.title ?? 'Acción del plan');
      for (const placement of ref.placements) {
        if (placement.day !== isoNum) continue;
        if (hideIds?.has(ref.actionId)) continue;
        if (placement.time.kind === 'AT' && !meta?.minutesPerOccasion) {
          untimed.push({ label: title, kind: 'ACTION' });
        } else if (placement.time.kind !== 'AT') {
          pushUntimedFromPlacement(untimed, title, placement);
        }
      }
    }

    const spaces = merged.spaces;
    for (const [slotKind, slot] of [
      ['SPACE_RELATIONAL', spaces?.relationship],
      ['SPACE_PERSONAL', spaces?.personal],
    ] as const) {
      if (slot?.kind === 'RESERVED' && slot.days.includes(isoNum)) {
        if (slot.time.kind === 'MOMENT') {
          untimed.push({
            label: slot.label,
            kind: slotKind,
            moment: slot.time.moment,
            marks: ['Espacio reservado'],
          });
        }
      }
    }

    for (const interval of intervals) {
      const clip = clipToDay(interval, day);
      if (!clip) continue;
      if (interval.source === 'action' && hideIds?.has(interval.sourceId)) continue;
      timed.push({
        start: formatMinutes(clip.startMin),
        end: clip.endMin === 1440 ? '24:00' : formatMinutes(clip.endMin),
        label: interval.label,
        kind: interval.kind,
        sourceId: interval.sourceId,
        continuesMonday: clip.continuesMonday,
        fromSunday: clip.fromSunday,
        marks: interval.marks,
      });
    }

    timed.sort((a, b) => clockMinutes(a.start) - clockMinutes(b.start));

    const momentOrder = { MORNING: 0, AFTERNOON: 1, EVENING: 2 } as const;
    untimed.sort((a, b) => {
      const av = a.moment ? momentOrder[a.moment] : 3;
      const bv = b.moment ? momentOrder[b.moment] : 3;
      return av - bv;
    });

    applyCoveredMarks(merged, catalog, timed, untimed, isoNum);

    const busyRanges = timed
      .filter((f) => f.end !== '24:00' || f.start !== '24:00')
      .map((f) => ({
        start: clockMinutes(f.start),
        end: f.end === '24:00' ? 1440 : clockMinutes(f.end),
      }));

    const offsetChange = offsetChangesOnDay(day);
    const rest = merged.rest;
    const hasUntimedActions = untimed.some((u) => u.kind === 'ACTION' || u.kind === 'SPACE');
    let unassigned: Unassigned;
    if (rest === null || rest?.status === 'SKIPPED') {
      unassigned = { kind: 'NONE_REST', text: 'Anota tu descanso para ver el tiempo sin bloques.' };
    } else if (untimed.length > 0 || offsetChange || hasUntimedActions) {
      unassigned = { kind: 'NONE_UNTIMED', text: 'Hay horarios sin hora exacta. No calculamos el tiempo sin bloques de este día.' };
    } else {
      const busy = unionMinutes(busyRanges);
      const free = 1440 - busy;
      unassigned = { kind: 'MINUTES', minutes: free, text: formatUnassignedMinutes(free) };
    }

    const overlaps = findOverlaps(timed);
    const summaryParts: string[] = [];
    const timedActions = timed.filter((t) => t.kind === 'ACTION').length;
    const uniqueActions = new Set<string>();
    for (const t of timed) {
      if (t.kind === 'ACTION') uniqueActions.add(t.sourceId);
    }
    const actionCount = uniqueActions.size;
    if (timed.length > 0) summaryParts.push(`${timed.length} con hora`);
    if (untimed.length > 0) summaryParts.push(`${untimed.length} sin hora exacta`);
    if (actionCount > 0 && timedActions > 0) {
      summaryParts.push(`${actionCount} ${actionCount === 1 ? 'acción' : 'acciones'}`);
    }

    days.push({
      day,
      past: day < today,
      isToday: day === today,
      timed,
      untimed,
      overlaps,
      unassigned,
      offsetChange,
      summary: summaryParts.join(', ') || 'Sin bloques anotados',
      reviewNotes: globalReview,
    });
  }

  return days;
}

/** First civil day in year with DST offset change in America/Santiago, if any. */
export function firstDstChangeDayInYear(year: number): string | null {
  for (let month = 1; month <= 12; month += 1) {
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    for (let day = 1; day <= daysInMonth; day += 1) {
      const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (offsetChangesOnDay(iso)) return iso;
    }
  }
  return null;
}

export { MOMENT_LABEL, minutesToClock };
