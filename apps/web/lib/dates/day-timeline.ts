import type { AgendaDay, TimedFragment, UntimedFragment } from '@/lib/life/week-agenda';
import type { WeekPlanPayload } from '@/lib/week-plan-api';
import { parseClockToMinutes, type TemporalPhase } from '@/lib/dates/calendar-clock';
import { civilDayLengthMinutes, partitionMinutes } from '@/lib/dates/temporal-range';

export type TimelineCategory =
  | 'commitment'
  | 'rest'
  | 'space_personal'
  | 'space_relational'
  | 'action'
  | 'review';

export type PlanActionContext = {
  id: string;
  planId?: string | null;
  title: string;
  doneWhen: string;
  cue?: string | null;
  minimumVersion?: string | null;
  planTitle?: string | null;
  planTerritory?: string | null;
  status: string | null;
  note: string | null;
  resultNote?: string | null;
  busy: boolean;
  error: string | null;
  readOnly: boolean;
  disabledReason?: string;
};

export type TimelineBlock = {
  id: string;
  sourceId: string;
  label: string;
  category: TimelineCategory;
  rawKind: string;
  /** 'HH:MM' or null for flexible/untimed blocks */
  start: string | null;
  /** 'HH:MM' (may be '24:00') or null */
  end: string | null;
  startMin: number | null;
  endMin: number | null;
  durationMin: number | null;
  continuesNextDay?: boolean;
  fromPreviousDay?: boolean;
  overlapWith?: string[];
  marks?: string[];
  moment?: 'MORNING' | 'AFTERNOON' | 'EVENING';
  varies?: boolean;
  phase: TemporalPhase | null;
  /** Present when this block is a registrable plan action (never duplicated!) */
  planAction?: PlanActionContext;
};

export type DayTimeline = {
  timed: TimelineBlock[];
  flexible: TimelineBlock[];
  /** Index inside `timed` before which the "Ahora" line should appear (or null if not today / no clock). */
  nowInsertIndex: number | null;
  /** ID of the block currently happening right now (if any). */
  currentBlockId: string | null;
  /** ID of the next upcoming block after `nowMin` (if any). */
  nextBlockId: string | null;
};

export function categoryForKind(kind: string, label: string, marks?: string[]): TimelineCategory {
  const u = kind.toUpperCase();
  if (u === 'REST' || u === 'DESCANSO') return 'rest';
  if (u === 'REVIEW') return 'review';
  if (u === 'SPACE_RELATIONAL') return 'space_relational';
  if (u === 'SPACE_PERSONAL') return 'space_personal';
  if (u === 'SPACE' || marks?.some((m) => /espacio/i.test(m))) {
    if (/familia|pareja|amigos|cena|vínculo|relaci/i.test(label)) return 'space_relational';
    return 'space_personal';
  }
  if (u === 'ACTION') return 'action';
  return 'commitment';
}

export function categoryLabel(category: TimelineCategory): string {
  switch (category) {
    case 'rest':
      return 'Descanso';
    case 'space_personal':
      return 'Espacio personal';
    case 'space_relational':
      return 'Relaciones';
    case 'action':
      return 'Acción';
    case 'review':
      return 'Revisión';
    default:
      return 'Compromiso';
  }
}

function isoWeekday(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return w === 0 ? 7 : w;
}

/**
 * Finds exact scheduled start+end time for a plan action on a given day
 * from `weekPlanPayload.references` + catalog duration, if the user placed it at a specific hour.
 */
function findScheduledTimeForPlanAction(
  actionId: string,
  actionTitle: string,
  dayIso: string,
  payload: WeekPlanPayload | null | undefined,
  minutesPerOccasionByActionId: Map<string, number | null>,
): { start: string; end: string; startMin: number; endMin: number; durationMin: number } | null {
  if (!payload) return null;
  const wd = isoWeekday(dayIso);
  const ref = payload.references.find((r) => r.actionId === actionId);
  const newAct = !ref ? payload.newActions.find((a) => a.title.trim().toLowerCase() === actionTitle.trim().toLowerCase()) : null;
  const placements = ref?.placements ?? newAct?.placements ?? [];
  const placement = placements.find((p) => p.day === wd && p.time.kind === 'AT');
  if (!placement || placement.time.kind !== 'AT') return null;
  const startMin = parseClockToMinutes(placement.time.start);
  if (startMin === null) return null;
  const duration = minutesPerOccasionByActionId.get(actionId) ?? newAct?.minutesPerOccasion ?? 30;
  const endMin = Math.min(1440, startMin + duration);
  const h = Math.floor(endMin / 60);
  const m = endMin % 60;
  const end = endMin === 1440 ? '24:00' : `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  return { start: placement.time.start, end, startMin, endMin, durationMin: endMin - startMin };
}

/**
 * Builds the single unified chronological timeline for a day.
 * - Combines organized timed/untimed blocks with registrable plan actions.
 * - Guarantees zero duplication of linked plan actions.
 * - Computes temporal phase ('past' | 'current' | 'next' | 'upcoming') when viewing today with a valid clock.
 */
export function buildDayTimeline(opts: {
  dayIso: string;
  isToday: boolean;
  nowMin: number | null;
  agendaDay: AgendaDay | null;
  planActions: PlanActionContext[];
  weekPayload?: WeekPlanPayload | null;
  minutesPerOccasionByActionId?: Map<string, number | null>;
}): DayTimeline {
  const {
    dayIso,
    isToday,
    nowMin,
    agendaDay,
    planActions,
    weekPayload,
    minutesPerOccasionByActionId = new Map<string, number | null>(),
  } = opts;

  const timed: TimelineBlock[] = [];
  const flexible: TimelineBlock[] = [];
  const placedActionIds = new Set<string>();

  if (agendaDay) {
    agendaDay.timed.forEach((frag: TimedFragment, index: number) => {
      const startMin = parseClockToMinutes(frag.start);
      const endMin = parseClockToMinutes(frag.end);
      const durationMin = startMin !== null && endMin !== null ? Math.max(0, endMin - startMin) : null;
      const category = categoryForKind(frag.kind, frag.label, frag.marks);
      timed.push({
        id: `org-${frag.sourceId}-${frag.start}-${index}`,
        sourceId: frag.sourceId,
        label: frag.label,
        category,
        rawKind: frag.kind,
        start: frag.start,
        end: frag.end,
        startMin,
        endMin,
        durationMin,
        continuesNextDay: frag.continuesMonday,
        fromPreviousDay: frag.fromSunday,
        overlapWith: frag.overlapWith,
        marks: frag.marks,
        phase: null,
      });
    });

    agendaDay.untimed.forEach((frag: UntimedFragment, index: number) => {
      const category = categoryForKind(frag.kind, frag.label, frag.marks);
      flexible.push({
        id: `org-flex-${frag.label}-${index}`,
        sourceId: `flex-${index}`,
        label: frag.label,
        category,
        rawKind: frag.kind,
        start: null,
        end: null,
        startMin: null,
        endMin: null,
        durationMin: null,
        marks: frag.marks,
        moment: frag.moment,
        varies: frag.varies,
        phase: null,
      });
    });
  }

  for (const action of planActions) {
    if (placedActionIds.has(action.id)) continue;
    placedActionIds.add(action.id);
    const scheduled = findScheduledTimeForPlanAction(
      action.id,
      action.title,
      dayIso,
      weekPayload,
      minutesPerOccasionByActionId,
    );
    if (scheduled) {
      timed.push({
        id: `plan-action-${action.id}`,
        sourceId: action.id,
        label: action.title,
        category: 'action',
        rawKind: 'ACTION',
        start: scheduled.start,
        end: scheduled.end,
        startMin: scheduled.startMin,
        endMin: scheduled.endMin,
        durationMin: scheduled.durationMin,
        phase: null,
        planAction: action,
      });
    } else {
      flexible.push({
        id: `plan-action-${action.id}`,
        sourceId: action.id,
        label: action.title,
        category: 'action',
        rawKind: 'ACTION',
        start: null,
        end: null,
        startMin: null,
        endMin: null,
        durationMin: null,
        phase: null,
        planAction: action,
      });
    }
  }

  timed.sort((a, b) => (a.startMin ?? 0) - (b.startMin ?? 0) || (a.endMin ?? 0) - (b.endMin ?? 0));

  let nowInsertIndex: number | null = null;
  let currentBlockId: string | null = null;
  let nextBlockId: string | null = null;

  if (isToday && nowMin !== null) {
    let foundInsert = false;
    for (let i = 0; i < timed.length; i += 1) {
      const b = timed[i];
      const s = b.startMin ?? 0;
      const e = b.endMin ?? s;
      if (e <= nowMin) {
        b.phase = 'past';
      } else if (s <= nowMin && nowMin < e) {
        b.phase = 'current';
        if (!currentBlockId) currentBlockId = b.id;
      } else {
        if (!foundInsert) {
          nowInsertIndex = i;
          foundInsert = true;
        }
        if (!nextBlockId) {
          nextBlockId = b.id;
          b.phase = 'next';
        } else {
          b.phase = 'upcoming';
        }
      }
    }
    if (!foundInsert) {
      nowInsertIndex = timed.length;
    }
  }

  return { timed, flexible, nowInsertIndex, currentBlockId, nextBlockId };
}

export type TimeDistributionSegment = {
  category: TimelineCategory;
  label: string;
  /** Raw duration sum for this category (note: may overlap with other categories). */
  minutes: number;
};

export type DayTimeDistribution = {
  /** Unioned occupied minutes (overlaps are NEVER double-counted). */
  occupiedMinutes: number;
  /** Minutes that belong to more than one category. Not added again inside segments. */
  overlapMinutes: number;
  /** Sum of individual durations before removing overlaps. */
  grossMinutes: number;
  /** Civil length of the day in the account timezone. 1440 except on a clock change. */
  dayLengthMinutes: number;
  /** dayLength - occupiedMinutes when complete, or null if incomplete. */
  unassignedMinutes: number | null;
  hasOverlaps: boolean;
  incomplete: boolean;
  incompleteReason: string | null;
  segments: TimeDistributionSegment[];
};

/**
 * Computes honest time distribution for a day from real blocks only.
 * - Overlaps are never double-counted in `occupiedMinutes`.
 * - Each category's minutes are unioned within that category.
 * - Unassigned time is never labeled "free time" or turned into a score.
 * - Incomplete data (missing rest, untimed blocks, DST change) is explicitly flagged.
 */
export function computeTimeDistribution(agendaDay: AgendaDay | null): DayTimeDistribution | null {
  if (!agendaDay) return null;
  const tagged: { start: number; end: number; key: string }[] = [];
  let grossMinutes = 0;

  for (const frag of agendaDay.timed) {
    const s = parseClockToMinutes(frag.start);
    const e = parseClockToMinutes(frag.end);
    if (s === null || e === null || e <= s) continue;
    grossMinutes += e - s;
    const cat = categoryForKind(frag.kind, frag.label, frag.marks);
    tagged.push({ start: s, end: e, key: cat });
  }

  const parts = partitionMinutes(tagged);
  const order: TimelineCategory[] = ['rest', 'commitment', 'space_personal', 'space_relational', 'action', 'review'];
  const segments: TimeDistributionSegment[] = [];
  for (const cat of order) {
    const mins = parts.exclusive.get(cat) ?? 0;
    if (mins > 0) segments.push({ category: cat, label: categoryLabel(cat), minutes: mins });
  }

  const dayLengthMinutes = civilDayLengthMinutes(agendaDay.day);
  const incomplete = agendaDay.unassigned.kind !== 'MINUTES' || dayLengthMinutes !== 1440;
  const incompleteReason = agendaDay.unassigned.kind !== 'MINUTES'
    ? agendaDay.unassigned.text
    : dayLengthMinutes !== 1440
      ? 'Este día civil no dura 24 horas. No mostramos el tiempo sin bloques como si lo hiciera.'
      : null;
  const unassignedMinutes = !incomplete && agendaDay.unassigned.kind === 'MINUTES'
    ? dayLengthMinutes - parts.occupied
    : null;

  return {
    occupiedMinutes: parts.occupied,
    overlapMinutes: parts.overlap,
    grossMinutes,
    dayLengthMinutes,
    unassignedMinutes,
    hasOverlaps: agendaDay.overlaps.length > 0 || parts.overlap > 0,
    incomplete,
    incompleteReason,
    segments,
  };
}

/** Finds the current or next scheduled block for Inicio's compact summary strip. */
export function findCurrentOrNextBlock(
  agendaDay: AgendaDay | null,
  nowMin: number | null,
): { mode: 'current' | 'next'; label: string; start: string; end: string; category: TimelineCategory } | null {
  if (!agendaDay || agendaDay.timed.length === 0) return null;
  const items = agendaDay.timed
    .map((frag) => ({
      frag,
      s: parseClockToMinutes(frag.start) ?? 0,
      e: parseClockToMinutes(frag.end) ?? 0,
      cat: categoryForKind(frag.kind, frag.label, frag.marks),
    }))
    .filter((item) => item.e > item.s)
    .sort((a, b) => a.s - b.s);

  if (!items.length) return null;

  if (nowMin === null) {
    // Without wall-clock time on a fixture day, surface the first non-rest daytime block if any
    const first = items.find((item) => item.cat !== 'rest' && item.s >= 360) ?? items[0];
    return {
      mode: 'next',
      label: first.frag.label,
      start: first.frag.start,
      end: first.frag.end,
      category: first.cat,
    };
  }

  const current = items.find((item) => item.s <= nowMin && nowMin < item.e);
  if (current) {
    return {
      mode: 'current',
      label: current.frag.label,
      start: current.frag.start,
      end: current.frag.end,
      category: current.cat,
    };
  }

  const next = items.find((item) => item.s > nowMin);
  if (next) {
    return {
      mode: 'next',
      label: next.frag.label,
      start: next.frag.start,
      end: next.frag.end,
      category: next.cat,
    };
  }

  return null;
}

export type EmptyDayGap = {
  startMin: number;
  endMin: number;
  start: string;
  end: string;
  durationMin: number;
  afterBlockIndex: number;
};

function minToClockStr(m: number): string {
  const capped = Math.max(0, Math.min(1440, m));
  if (capped === 1440) return '24:00';
  const h = Math.floor(capped / 60);
  const mm = capped % 60;
  return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/**
 * Finds unscheduled gaps (>= 60 min) between consecutive timed blocks in a day.
 * Never labels these gaps as "free time" — they are strictly spaces without annotated blocks.
 */
export function computeTimelineGaps(timed: TimelineBlock[], minGapMin = 60): Map<number, EmptyDayGap> {
  const map = new Map<number, EmptyDayGap>();
  let runningEnd = -1;
  for (let i = 0; i < timed.length - 1; i += 1) {
    const cur = timed[i];
    const next = timed[i + 1];
    if (cur.endMin === null || next.startMin === null) continue;
    runningEnd = Math.max(runningEnd, cur.endMin);
    const gap = next.startMin - runningEnd;
    if (gap >= minGapMin && runningEnd >= 6 * 60 && next.startMin <= 23 * 60) {
      map.set(i, {
        startMin: runningEnd,
        endMin: next.startMin,
        start: minToClockStr(runningEnd),
        end: minToClockStr(next.startMin),
        durationMin: gap,
        afterBlockIndex: i,
      });
    }
  }
  return map;
}

export type WeekTimeDistribution = {
  occupiedMinutes: number;
  hasOverlaps: boolean;
  overlapDaysCount: number;
  untimedBlocksCount: number;
  daysWithBlocks: number;
  segments: TimeDistributionSegment[];
};

/**
 * Honest 7-day time distribution using union of intervals per day so overlaps
 * are never double-counted in the weekly total.
 */
export function computeWeekTimeDistribution(days: AgendaDay[]): WeekTimeDistribution | null {
  if (!days.length) return null;
  let occupiedMinutes = 0;
  let overlapDaysCount = 0;
  let untimedBlocksCount = 0;
  let daysWithBlocks = 0;
  const catTotals = new Map<TimelineCategory, number>();

  for (const day of days) {
    untimedBlocksCount += day.untimed.length;
    if (day.timed.length > 0 || day.untimed.length > 0) daysWithBlocks += 1;
    if (day.overlaps.length > 0) overlapDaysCount += 1;
    const dist = computeTimeDistribution(day);
    if (!dist) continue;
    occupiedMinutes += dist.occupiedMinutes;
    for (const seg of dist.segments) {
      catTotals.set(seg.category, (catTotals.get(seg.category) ?? 0) + seg.minutes);
    }
  }

  const order: TimelineCategory[] = ['rest', 'commitment', 'space_personal', 'space_relational', 'action', 'review'];
  const segments: TimeDistributionSegment[] = [];
  for (const cat of order) {
    const mins = catTotals.get(cat) ?? 0;
    if (mins > 0) {
      segments.push({ category: cat, label: categoryLabel(cat), minutes: mins });
    }
  }

  return {
    occupiedMinutes,
    hasOverlaps: overlapDaysCount > 0,
    overlapDaysCount,
    untimedBlocksCount,
    daysWithBlocks,
    segments,
  };
}
