import { createHash } from 'node:crypto';
import { addIsoDays, isIsoDate, isMonday } from '../civil-date';
import { LifeError } from './errors';
import { renderCalendar, type IcalEvent } from './icalendar';
import { policyOnDay, type PolicyRow } from './policy';
import { classifyWallClock, parseClock, zonedCivilToUtc } from './time';

export type ExportOccurrence = {
  id: string;
  plannedDay: string | null;
  plannedStart: string | null;
  plannedEnd: string | null;
  spansNextDay: boolean;
  status: string;
};

export type ExportActivity = {
  id: string;
  archivedAt?: string | null;
  policies?: PolicyRow[];
  occurrences?: ExportOccurrence[];
};

export type ExportWeek = {
  mode: 'REALIZED' | 'VIRTUAL' | 'FORECAST' | 'ABSENT';
  weekStart: string;
  activities: ExportActivity[];
};

export type ExportPlacement = {
  id: string;
  day: number;
  time: { kind: string; start?: string };
};

export type ExportPlanAction = {
  actionId: string;
  title: string;
  minutesPerOccasion: number | null;
};

export type ExportPlanWeek = {
  weekStart: string;
  actions: ExportPlanAction[];
  placementsByActionId: Record<string, ExportPlacement[]>;
};

export type ExportLink = {
  planActionId: string;
  lifeActivityId: string;
};

export type ExportFlags = {
  life: boolean;
  plans: boolean;
  generic: boolean;
};

export type CalendarEventDraft = {
  uid: string;
  source: 'life' | 'plan';
  plannedDay: string;
  startUtc: number;
  endUtc: number;
  title: string;
  activityId?: string;
  actionId?: string;
};

export type ExportPreview = {
  weekStart: string;
  weekMode: ExportWeek['mode'];
  lifeCount: number;
  planCount: number;
  omittedLifeClock: number;
  omittedPlanClock: number;
  previewOnly: boolean;
  emptyReason: 'preview' | 'none' | null;
};

export type CollectedEvents = {
  events: CalendarEventDraft[];
  omittedClock: number;
};

const GENERIC_LIFE = 'Actividad';
const GENERIC_PLAN = 'Sesión de plan';

export function parseExportWeekStart(raw: string | undefined): string {
  const weekStart = raw?.trim() ?? '';
  if (!isIsoDate(weekStart)) throw new LifeError('VALIDATION', 'Indica una fecha de semana válida.');
  if (!isMonday(weekStart)) throw new LifeError('WEEK_NOT_MONDAY', 'La semana empieza un lunes.');
  return weekStart;
}

export function parseExportFlag(raw: string | undefined, fallback: boolean): boolean {
  if (raw == null || raw === '') return fallback;
  if (raw === '1') return true;
  if (raw === '0') return false;
  throw new LifeError('VALIDATION', 'Ese parámetro no es válido.');
}

export function parseExportFlags(query: { life?: string; plans?: string; generic?: string }): ExportFlags {
  const life = parseExportFlag(query.life, true);
  const plans = parseExportFlag(query.plans, true);
  const generic = parseExportFlag(query.generic, false);
  if (!life && !plans) throw new LifeError('VALIDATION', 'Elige al menos una categoría para exportar.');
  return { life, plans, generic };
}

export function planPlacementUid(weekStart: string, actionId: string, placementId: string): string {
  const digest = createHash('sha256').update(`plan|${weekStart}|${actionId}|${placementId}`).digest('hex');
  return `mk-plan-${digest}@maximuskratos`;
}

export function lifeOccurrenceUid(occurrenceId: string): string {
  return `mk-life-${occurrenceId}@maximuskratos`;
}

function wallInstant(day: string, clock: string): number | null {
  const minutes = parseClock(clock);
  if (minutes == null) return null;
  if (classifyWallClock(day, minutes) !== 'ok') return null;
  return zonedCivilToUtc(day, minutes, undefined, 'reject');
}

function positiveSpan(startUtc: number, endUtc: number): boolean {
  return Number.isFinite(startUtc) && Number.isFinite(endUtc) && endUtc > startUtc;
}

function clockUnresolved(day: string, clock: string): boolean {
  const minutes = parseClock(clock);
  if (minutes == null) return false;
  return classifyWallClock(day, minutes) !== 'ok';
}

export function collectLifeEventsDetailed(week: ExportWeek): CollectedEvents {
  if (week.mode !== 'REALIZED') return { events: [], omittedClock: 0 };
  const events: CalendarEventDraft[] = [];
  let omittedClock = 0;
  for (const activity of week.activities) {
    for (const occ of activity.occurrences ?? []) {
      if (occ.status === 'CANCELLED') continue;
      if (!occ.id || !occ.plannedDay || !occ.plannedStart || !occ.plannedEnd) continue;
      const policy = policyOnDay(activity.policies ?? [], occ.plannedDay);
      if (!policy || policy.incorporation !== 'INCORPORATED') continue;
      const endDay = occ.spansNextDay ? addIsoDays(occ.plannedDay, 1) : occ.plannedDay;
      if (clockUnresolved(occ.plannedDay, occ.plannedStart) || clockUnresolved(endDay, occ.plannedEnd)) {
        omittedClock += 1;
        continue;
      }
      const startUtc = wallInstant(occ.plannedDay, occ.plannedStart);
      const endUtc = wallInstant(endDay, occ.plannedEnd);
      if (startUtc == null || endUtc == null || !positiveSpan(startUtc, endUtc)) continue;
      events.push({
        uid: lifeOccurrenceUid(occ.id),
        source: 'life',
        plannedDay: occ.plannedDay,
        startUtc,
        endUtc,
        title: policy.title,
        activityId: activity.id,
      });
    }
  }
  return { events, omittedClock };
}

export function collectLifeEvents(week: ExportWeek): CalendarEventDraft[] {
  return collectLifeEventsDetailed(week).events;
}

function endClockFromDuration(startClock: string, minutes: number): { end: string; spansNextDay: boolean } | null {
  const start = parseClock(startClock);
  if (start == null || !Number.isInteger(minutes) || minutes < 1) return null;
  const total = start + minutes;
  const endMin = total % 1440;
  const hour = Math.floor(endMin / 60);
  const minute = endMin % 60;
  return {
    end: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    spansNextDay: total >= 1440,
  };
}

export function collectPlanEventsDetailed(weekStart: string, plans: ExportPlanWeek): CollectedEvents {
  const events: CalendarEventDraft[] = [];
  let omittedClock = 0;
  const actions = new Map(plans.actions.map((action) => [action.actionId, action]));
  for (const [actionId, placements] of Object.entries(plans.placementsByActionId)) {
    const action = actions.get(actionId);
    if (!action) continue;
    const duration = action.minutesPerOccasion;
    if (duration == null || !Number.isInteger(duration) || duration < 1) continue;
    for (const placement of placements) {
      if (placement.time.kind !== 'AT' || !placement.time.start) continue;
      if (!Number.isInteger(placement.day) || placement.day < 1 || placement.day > 7) continue;
      const plannedDay = addIsoDays(weekStart, placement.day - 1);
      const span = endClockFromDuration(placement.time.start, duration);
      if (!span) continue;
      const endDay = span.spansNextDay ? addIsoDays(plannedDay, 1) : plannedDay;
      if (clockUnresolved(plannedDay, placement.time.start) || clockUnresolved(endDay, span.end)) {
        omittedClock += 1;
        continue;
      }
      const startUtc = wallInstant(plannedDay, placement.time.start);
      const endUtc = wallInstant(endDay, span.end);
      if (startUtc == null || endUtc == null || !positiveSpan(startUtc, endUtc)) continue;
      events.push({
        uid: planPlacementUid(weekStart, actionId, placement.id),
        source: 'plan',
        plannedDay,
        startUtc,
        endUtc,
        title: action.title,
        actionId,
      });
    }
  }
  return { events, omittedClock };
}

export function collectPlanEvents(weekStart: string, plans: ExportPlanWeek): CalendarEventDraft[] {
  return collectPlanEventsDetailed(weekStart, plans).events;
}

/**
 * PlanActionActivityLink joins an action to an activity. It does not identify
 * which occurrence and which placement are the same session, so both stay.
 */
export function selectExportEvents(
  week: ExportWeek,
  plans: ExportPlanWeek,
  _links: ExportLink[],
  flags: ExportFlags,
): CalendarEventDraft[] {
  const lifeEvents = flags.life ? collectLifeEvents(week) : [];
  const planEvents = flags.plans ? collectPlanEvents(week.weekStart, plans) : [];
  return [...lifeEvents, ...planEvents].sort((a, b) => a.startUtc - b.startUtc || a.uid.localeCompare(b.uid));
}

export function buildExportPreview(week: ExportWeek, plans: ExportPlanWeek, _links: ExportLink[]): ExportPreview {
  const life = collectLifeEventsDetailed(week);
  const plan = collectPlanEventsDetailed(week.weekStart, plans);
  const previewOnly = week.mode !== 'REALIZED';
  let emptyReason: ExportPreview['emptyReason'] = null;
  if (life.events.length === 0 && plan.events.length === 0) emptyReason = previewOnly ? 'preview' : 'none';
  return {
    weekStart: week.weekStart,
    weekMode: week.mode,
    lifeCount: life.events.length,
    planCount: plan.events.length,
    omittedLifeClock: life.omittedClock,
    omittedPlanClock: plan.omittedClock,
    previewOnly,
    emptyReason,
  };
}

export function renderExportCalendar(events: CalendarEventDraft[], generic: boolean, stampUtc = Date.now()): string {
  const ical: IcalEvent[] = events.map((event) => ({
    uid: event.uid,
    stampUtc,
    startUtc: event.startUtc,
    endUtc: event.endUtc,
    summary: generic ? (event.source === 'life' ? GENERIC_LIFE : GENERIC_PLAN) : event.title,
  }));
  return renderCalendar(ical);
}

export function exportFileName(weekStart: string): string {
  return `mk-semana-${weekStart}.ics`;
}
