'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { Button } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import type { PlanPlacementsActionDto } from '@/lib/plan-placements-api';
import { briefActionTitle } from '@/lib/catalog-presentation';
import { WeekHeader, shiftSelectedIso } from '@/features/week/calendar/WeekHeader';
import {
  fetchCalendarSummary,
  weekBoundsFor,
  type DayActivitySummaryDto,
} from '@/lib/calendar-summary-api';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { type AgendaProjection, type AgendaRow } from '@/lib/life/agenda';
import { blocksOnDay, mondayCarryBlocks } from '@/lib/life/blocks';
import { TYPE_LABEL } from '@/lib/life/catalog';
import { DAY_LABEL, DAY_SHORT, WEEKDAYS, type Activity, type ActivityType } from '@/lib/life/model';
import { formatMinutes } from '@/lib/life/time';
import { MkIcon, territoryIdentity } from '@/components/ui/MkIcon';
import { TypeMark, typeColor } from '@/components/time/TypeMark';
import { STATUS_COLOR, categoryColor, markAccent } from '@/components/time/calendar-colors';
import { CalendarMarkersLegend } from '@/features/week/calendar/CalendarMarkersLegend';
import { addIsoDays, civilRangeLabel, compactCivilDay, isoFromWeekday, longCivilDay, weekdayFromIso } from '@/lib/life/life-week';
import type { PlanCalendarBlock } from '@/features/week/plan-calendar';
import type { LogCalendarBlock } from '@/features/week/log-calendar';
import type { LifeActivityLogDto } from '@/lib/life/life-records-api';
import styles from './WeekLive.module.css';


export function clockBlockMark(
  marks: Record<string, 'DONE' | 'SKIPPED' | 'PARTIAL'>,
  input: {
    sourceId?: string;
    activityId: string;
    iso: string;
    piece?: 'whole' | 'until' | 'from';
  },
): 'DONE' | 'SKIPPED' | 'PARTIAL' | undefined {
  if (input.sourceId && marks[input.sourceId]) return marks[input.sourceId];
  if (!input.iso) return undefined;
  if (input.piece === 'until') return marks[`${input.activityId}:${addIsoDays(input.iso, -1)}`];
  return marks[`${input.activityId}:${input.iso}`];
}

function buildGridDayAria(iso: string, todayIso: string, summary?: DayActivitySummaryDto): string {
  const base = longCivilDay(iso);
  const rel = iso === todayIso ? 'Hoy' : iso > todayIso ? 'Fecha futura' : 'Fecha pasada';
  if (!summary) return `${base}, ${rel}`;
  const parts: string[] = [base, rel];
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  if (summary.plannedCount > 0) parts.push(count(summary.plannedCount, 'programada', 'programadas'));
  if (summary.canRecord) {
    if (summary.completedCount > 0) parts.push(count(summary.completedCount, 'realizada', 'realizadas'));
    if (summary.partialCount > 0) parts.push(count(summary.partialCount, 'parcial', 'parciales'));
    if (summary.skippedCount > 0) parts.push(count(summary.skippedCount, 'no realizada', 'no realizadas'));
    if (summary.notApplicableCount > 0) parts.push(count(summary.notApplicableCount, 'no correspondía', 'no correspondían'));
    if (summary.unrecordedCount > 0) parts.push(`${summary.unrecordedCount} sin registro`);
  }
  return parts.join(', ');
}

export type Period = 'day' | 'span' | 'week';
export type Presentation = 'list' | 'grid' | 'summary';

const WEEK_MINUTES = 7 * 24 * 60;
const PRESENT_NAME: Record<string, string> = {
  Dormir: 'Descanso',
  Trabajar: 'Trabajo',
  Estudiar: 'Estudios',
  Alimentarme: 'Comidas',
  Trasladarme: 'Traslados',
  'Mantener mi hogar': 'Hogar',
  'Tiempo en familia': 'Familia',
  Ocio: 'Tiempo personal',
};

function labelOf(name: string): string {
  return PRESENT_NAME[name] ?? name;
}
function clockText(minutes: number): string {
  const hour = Math.floor(minutes / 60) % 24;
  const minute = minutes % 60;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function weekRangeHeadline(weekStart: string, todayIso: string): string {
  if (!weekStart) return 'Esta semana';
  return civilRangeLabel(weekStart, isoFromWeekday(weekStart, 7), todayIso || weekStart);
}

export type DragMoveProposal = {
  sourceId: string;
  fromDay: number;
  fromStart: string;
  toDay: number;
  toStart: string;
};

export function WeekSurface({
  scope,
  viewingCurrent = true,
  absent,
  readOnly,
  weekStart,
  today,
  nowMinutes,
  focusDay,
  period,
  presentation,
  activities,
  projection,
  pendingControl,
  weekError,
  weekLoading = false,
  summaryBump = 0,
  onPeriod,
  onPresentation,
  onFocusDay,
  onScope,
  onPrepare,
  onRetryWeek,
  onRow,
  onProposeMove,
  onAdd,
  onPickEmptySlot,
  onShiftWeek,
  onExport,
  onHelp,
  freeSessions,
  suppressScopeChrome = false,
  scopeBar,
  calendarModeHint = null,
  planBlocks = [],
  planTerritoriesByPlanId = {},
  planPendingActions = [],
  onPlanPendingAction,
  planWeekHost,
  onPlanBlock,
  logBlocks = [],
  untimedLogs = [],
  onLogBlock,
  sessionMarks = {},
  carryInIds,
  carrySessions,
}: {
  scope: 'habitual' | 'dated';
  suppressScopeChrome?: boolean;
  scopeBar?: ReactNode;
  calendarModeHint?: 'FORECAST' | 'VIRTUAL' | null;
  viewingCurrent?: boolean;
  absent: boolean;
  readOnly: boolean;
  weekStart: string;
  today: string;
  nowMinutes?: number;
  focusDay: number;
  period: Period;
  presentation: Presentation;
  activities: Activity[];
  projection: AgendaProjection;
  pendingControl: string | null;
  weekError: string | null;
  weekLoading?: boolean;
  summaryBump?: number;
  onPeriod: (period: Period) => void;
  onPresentation: (presentation: Presentation) => void;
  onFocusDay: (day: number) => void;
  onScope: (scope: 'habitual' | 'dated') => void;
  onPrepare?: () => void;
  onRetryWeek?: () => void;
  onRow: (row: AgendaRow) => void;
  onProposeMove?: (proposal: DragMoveProposal) => void;
  onAdd: () => void;
  onPickEmptySlot?: (day: number, minute: number, durationMinutes?: number) => void;
  onShiftWeek?: (delta: number) => void;
  onExport?: () => void;
  onHelp?: () => void;
  freeSessions: { id: string; name: string; minutes: number; type: ActivityType }[];
  planTerritoriesByPlanId?: Record<string, string | null>;
  planPendingActions?: PlanPlacementsActionDto[];
  onPlanPendingAction?: (actionId: string) => void;
  planWeekHost?: ReactNode;
  planBlocks?: PlanCalendarBlock[];
  onPlanBlock?: (block: PlanCalendarBlock) => void;
  logBlocks?: LogCalendarBlock[];
  untimedLogs?: LifeActivityLogDto[];
  onLogBlock?: (block: LogCalendarBlock) => void;
  sessionMarks?: Record<string, 'DONE' | 'SKIPPED' | 'PARTIAL'>;
  carryInIds?: ReadonlySet<string>;
  carrySessions?: Array<{ id: string; activityId: string; end: string | null }>;
}) {
  const [now, setNow] = useState<number | null>(typeof nowMinutes === 'number' ? nowMinutes : null);

  useEffect(() => {
    if (period === 'day' && presentation === 'list') onPresentation('grid');
  }, [period, presentation, onPresentation]);
  const [dayPager, setDayPager] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 959px)');
    const apply = () => setDayPager(media.matches);
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, []);
  const days = useMemo(
    () => (period === 'day' && !dayPager ? [focusDay] : [...WEEKDAYS]),
    [period, dayPager, focusDay],
  );
  const focusIso = weekStart ? isoFromWeekday(weekStart, focusDay) : '';
  const visibleUntimedLogs =
    period === 'day' && focusIso ? untimedLogs.filter((log) => log.day === focusIso) : untimedLogs;
  const todayInView = scope === 'dated' && days.some((day) => weekStart && isoFromWeekday(weekStart, day) === today);
  const showNow = todayInView && typeof nowMinutes === 'number';

  useLayoutEffect(() => {
    setNow(showNow ? nowMinutes ?? null : null);
  }, [showNow, nowMinutes]);

  const selectedIso = weekStart ? isoFromWeekday(weekStart, focusDay) : today;
  const title =
    period === 'day' && selectedIso ? longCivilDay(selectedIso) : weekRangeHeadline(weekStart, today);
  const [calSummaries, setCalSummaries] = useState<Record<string, DayActivitySummaryDto>>({});
  const [keepHourScroll, setKeepHourScroll] = useState(false);
  const [visibleDays, setVisibleDays] = useState<number[]>([]);
  const [showMinimap, setShowMinimap] = useState(false);
  const [revealDay, setRevealDay] = useState<number | null>(null);
  const [revealNonce, setRevealNonce] = useState(0);
  const savedScrollYRef = useRef(0);
  const agendaScrollRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!keepHourScroll) return;
    const local = agendaScrollRef.current;
    if (local && window.matchMedia('(max-width: 959px)').matches) {
      local.scrollTop = savedScrollYRef.current;
    } else {
      window.scrollTo(0, savedScrollYRef.current);
    }
    setKeepHourScroll(false);
  }, [keepHourScroll, focusDay]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token || !selectedIso) return;
    let cancelled = false;
    const bounds = weekBoundsFor(selectedIso);
    void fetchCalendarSummary(token, { from: bounds.from, to: bounds.to }).then((res) => {
      if (cancelled || !res) return;
      setCalSummaries((prev) => {
        const next = { ...prev };
        for (const row of res.days) next[row.date] = row;
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [selectedIso, weekStart, summaryBump]);

  const rememberHourScroll = () => {
    const local = agendaScrollRef.current;
    savedScrollYRef.current =
      local && window.matchMedia('(max-width: 959px)').matches ? local.scrollTop : window.scrollY;
    setKeepHourScroll(true);
  };

  const handleSelectCalendarIso = (iso: string) => {
    rememberHourScroll();
    const [y, m, d] = iso.split('-').map(Number);
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay() || 7;
    if (weekStart && onShiftWeek) {
      const targetMon = weekBoundsFor(iso).weekStart;
      if (targetMon !== weekStart) {
        const [wy, wm, wd] = weekStart.split('-').map(Number);
        const [ty, tm, td] = targetMon.split('-').map(Number);
        const deltaWeeks = Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(wy, wm - 1, wd)) / (7 * 86_400_000));
        if (deltaWeeks !== 0) onShiftWeek(deltaWeeks);
      }
    }
    onFocusDay(dow);
  };

  const shiftVisibleDay = (delta: -1 | 1) => {
    if (!selectedIso) return;
    handleSelectCalendarIso(shiftSelectedIso(selectedIso, period === 'day' ? 'day' : 'week', delta));
  };

  const handleVisibleDaysChange = (daysVisible: number[], allVisible: boolean) => {
    setVisibleDays((prev) => (prev.join(',') === daysVisible.join(',') ? prev : daysVisible));
    setShowMinimap((prev) => (prev === !allVisible ? prev : !allVisible));
  };

  const goToday = () => {
    handleSelectCalendarIso(today);
    if (period !== 'day') {
      setRevealDay(weekdayFromIso(today));
      setRevealNonce((n) => n + 1);
    }
  };

  const unifiedGridMode = scope === 'dated';
  return (
    <div className={`${styles.frame} ${unifiedGridMode ? styles.frameWide : ''} ${styles.framePanelClosed}`}>
      <h1 className={styles.srOnly}>{title}</h1>
      <WeekHeader
        scopeBar={scopeBar}
        selectedIso={selectedIso}
        todayIso={today}
        weekStart={weekStart}
        period={period === 'day' ? 'day' : 'week'}
        summaries={calSummaries}
        summaryBump={summaryBump}
        visibleDays={visibleDays}
        showMinimap={showMinimap}
        onPrevious={() => shiftVisibleDay(-1)}
        onNext={() => shiftVisibleDay(1)}
        onToday={goToday}
        onSelectDate={handleSelectCalendarIso}
        onPeriodChange={(next) => {
          onPeriod(next);
          onPresentation('grid');
          if (next !== 'day') {
            setRevealDay(focusDay);
            setRevealNonce((n) => n + 1);
          }
        }}
        onRevealDay={(day) => {
          setRevealDay(day);
          setRevealNonce((n) => n + 1);
        }}
        onAdd={onAdd}
        onExport={onExport}
        onHelp={onHelp}
        calendarModeHint={calendarModeHint}
      />

      <div
        ref={agendaScrollRef}
        className={styles.agenda}
        data-semana-hour-scroll=""
        data-testid="semana-hour-scroll"
      >
        {weekError ? (
          <div className={styles.banner} role="alert">
            <p>{weekError}</p>
            {onRetryWeek ? (
              <Button variant="secondary" onClick={onRetryWeek}>
                Reintentar esta semana
              </Button>
            ) : null}
          </div>
        ) : null}

        <div className={styles.weekStage} data-loading={weekLoading ? '1' : '0'} aria-busy={weekLoading || undefined}>
          <div className={styles.weekLoadBar} data-on={weekLoading ? '1' : '0'} aria-hidden="true" />
          <TimeGrid
            days={days}
            weekStart={weekStart}
            todayIso={today}
            focusDay={focusDay}
            period={period === 'day' ? 'day' : 'week'}
            activities={activities}
            includeCarried={scope !== 'dated'}
            carryInIds={scope === 'dated' ? carryInIds : undefined}
            carrySessions={scope === 'dated' ? carrySessions : undefined}
            projection={projection}
            summaries={scope === 'dated' ? calSummaries : undefined}
            planBlocks={planBlocks}
            onPlanBlock={onPlanBlock}
            logBlocks={logBlocks}
            onLogBlock={onLogBlock}
            sessionMarks={sessionMarks}
            now={showNow ? now : null}
            canDrag={Boolean(scope === 'dated' && !readOnly && !absent && onProposeMove && !weekLoading)}
            keepHourScroll={keepHourScroll}
            hourScrollRef={agendaScrollRef}
            onShiftDay={period === 'day' ? shiftVisibleDay : undefined}
            dayPager={period === 'day' && dayPager}
            revealDay={period === 'day' && dayPager ? focusDay : revealDay}
            revealNonce={period === 'day' && dayPager ? focusDay : revealNonce}
            onVisibleDaysChange={handleVisibleDaysChange}
            onFocus={(day) => {
              rememberHourScroll();
              onFocusDay(day);
            }}
            onDrillToDay={
              period !== 'day' && days.length > 1
                ? (day) => {
                    onFocusDay(day);
                    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 959px)').matches) {
                      onPeriod('day');
                      onPresentation('grid');
                    }
                  }
                : undefined
            }
            onRow={onRow}
            onProposeMove={onProposeMove}
            onPickEmptySlot={scope === 'dated' && !readOnly && !weekLoading ? onPickEmptySlot : undefined}
          />
        </div>

        <PendingList
          projection={projection}
          freeSessions={freeSessions}
          planTerritoriesByPlanId={planTerritoriesByPlanId}
          planPendingActions={planPendingActions}
          onPlanPendingAction={onPlanPendingAction}
          dated={scope === 'dated' && !absent && !readOnly}
          onRow={onRow}
        />

        {!weekLoading && visibleUntimedLogs.length > 0 ? (
          <ul className={styles.logUntimed} aria-label="Registrado sin hora">
            {visibleUntimedLogs.map((log) => (
              <li key={log.id}>
                <button
                  type="button"
                  onClick={() =>
                    onLogBlock?.({
                      id: log.id,
                      title: log.title,
                      day: weekdayFromIso(log.day),
                      startMin: 0,
                      minutes: log.actualMinutes && log.actualMinutes > 0 ? log.actualMinutes : 60,
                      status: log.status,
                    })
                  }
                >
                  <span>
                    {`${log.status === 'DONE' ? '✓ ' : log.status === 'SKIPPED' ? '− ' : ''}${log.title}`}
                  </span>
                  {period !== 'day' ? <small>{compactCivilDay(log.day)}</small> : null}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {planWeekHost}
    </div>
  );
}

function activityOwner(activities: Activity[], id: string): Activity | undefined {
  return activities.find((row) => row.id === id);
}


function TimeGrid({
  days,
  weekStart,
  todayIso,
  focusDay,
  period,
  activities,
  includeCarried = true,
  carryInIds,
  carrySessions,
  projection,
  summaries,
  planBlocks = [],
  onPlanBlock,
  logBlocks = [],
  onLogBlock,
  sessionMarks = {},
  now,
  canDrag = false,
  keepHourScroll = false,
  hourScrollRef,
  onShiftDay,
  dayPager = false,
  revealDay = null,
  revealNonce = 0,
  onVisibleDaysChange,
  onFocus,
  onDrillToDay,
  onRow,
  onProposeMove,
  onPickEmptySlot,
}: {
  days: number[];
  weekStart: string;
  todayIso: string;
  focusDay: number;
  period: Period;
  activities: Activity[];
  includeCarried?: boolean;
  carryInIds?: ReadonlySet<string>;
  carrySessions?: Array<{ id: string; activityId: string; end: string | null }>;
  projection: AgendaProjection;
  summaries?: Record<string, DayActivitySummaryDto>;
  planBlocks?: PlanCalendarBlock[];
  onPlanBlock?: (block: PlanCalendarBlock) => void;
  logBlocks?: LogCalendarBlock[];
  onLogBlock?: (block: LogCalendarBlock) => void;
  sessionMarks?: Record<string, 'DONE' | 'SKIPPED' | 'PARTIAL'>;
  now: number | null;
  canDrag?: boolean;
  keepHourScroll?: boolean;
  hourScrollRef?: { current: HTMLDivElement | null };
  onShiftDay?: (delta: -1 | 1) => void;
  dayPager?: boolean;
  revealDay?: number | null;
  revealNonce?: number;
  onVisibleDaysChange?: (days: number[], allVisible: boolean) => void;
  onFocus: (day: number) => void;
  onDrillToDay?: (day: number) => void;
  onRow: (row: AgendaRow) => void;
  onProposeMove?: (proposal: DragMoveProposal) => void;
  onPickEmptySlot?: (day: number, minute: number, durationMinutes?: number) => void;
}) {
  const reduced = useReducedMotion();
  const scrollRef = useRef<HTMLDivElement>(null);
  const horizontalRef = useRef<HTMLDivElement>(null);
  const headerTrackRef = useRef<HTMLDivElement>(null);
  const autoScrolledXRef = useRef<string | null>(null);
  const initialHourScrollDoneRef = useRef(false);
  const autoScrolledWeekRef = useRef<string | null>(null);
  const trackRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const suppressNextClickRef = useRef(false);
  const autoscrollRafRef = useRef<number | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const slotPointerRef = useRef<{ x: number; y: number; day: number } | null>(null);
  const [hoverSlot, setHoverSlot] = useState<{ day: number; minute: number } | null>(null);
  const createDragRef = useRef<{ day: number; anchorMin: number; currentMin: number; hasMoved: boolean } | null>(null);
  const [createDrag, setCreateDrag] = useState<{ day: number; anchorMin: number; currentMin: number; hasMoved: boolean } | null>(null);
  const [dragState, setDragState] = useState<{
    sourceId: string;
    label: string;
    fromDay: number;
    fromStart: number;
    minutes: number;
    toDay: number;
    toStart: number;
  } | null>(null);

  const daySwipeRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    axis: 'undecided' | 'x' | 'y';
  } | null>(null);
  const pagerFromScrollRef = useRef(false);
  const pagerSettleRef = useRef<number | null>(null);
  const onFocusRef = useRef(onFocus);
  onFocusRef.current = onFocus;
  const focusDayRef = useRef(focusDay);
  focusDayRef.current = focusDay;

  const pendingDragRef = useRef<{
    pointerId: number;
    pointerType: string;
    el: HTMLButtonElement;
    startX: number;
    startY: number;
    sourceId: string;
    label: string;
    fromDay: number;
    fromStart: number;
    minutes: number;
    active: boolean;
    timer: number | null;
    suppressClick: boolean;
  } | null>(null);

  const stopAutoscroll = () => {
    if (autoscrollRafRef.current !== null) {
      cancelAnimationFrame(autoscrollRafRef.current);
      autoscrollRafRef.current = null;
    }
  };

  const cancelDrag = () => {
    stopAutoscroll();
    lastPointerRef.current = null;
    const cur = pendingDragRef.current;
    if (cur?.timer) window.clearTimeout(cur.timer);
    if (cur?.active) {
      try {
        cur.el.releasePointerCapture(cur.pointerId);
      } catch {
        /* ignore */
      }
    }
    pendingDragRef.current = null;
    setDragState(null);
  };

  // Smart one-shot initial scroll near first relevant daytime activity or current hour (all 24h remain consultable)
  useLayoutEffect(() => {
    if (keepHourScroll || initialHourScrollDoneRef.current) return;
    const key = `initial:${days.join(',')}`;
    if (autoScrolledWeekRef.current === key) return;
    const scroller = scrollRef.current;
    const grid = scroller?.querySelector(`.${styles.grid24}`) as HTMLElement | null;
    if (!scroller || !grid) return;
    let cancelled = false;
    const stop = () => {
      cancelled = true;
      autoScrolledWeekRef.current = key;
    };
    window.addEventListener('wheel', stop, { passive: true });
    window.addEventListener('touchstart', stop, { passive: true });
    const place = () => {
      if (cancelled || autoScrolledWeekRef.current === key) return;
      if (grid.clientHeight <= 0) return;
      const todayInView = days.some((day) => weekStart && isoFromWeekday(weekStart, day) === todayIso);
      if (todayInView && now === null) return;
      let firstDaytimeMin = Infinity;
      for (const day of days) {
        for (const block of blocksOnDay(activities, day)) {
          const kind = block.activity.type as string;
          if (kind === 'sleep' || kind === 'rest') continue;
          if (block.span.start >= 300 && block.span.start < firstDaytimeMin) firstDaytimeMin = block.span.start;
        }
      }
      const rawAnchor = todayInView && now !== null
        ? Math.max(0, now - 30)
        : Number.isFinite(firstDaytimeMin)
          ? firstDaytimeMin
          : 7 * 60;
      const anchorMin = Math.floor(rawAnchor / 60) * 60;
      const rect = grid.getBoundingClientRect();
      const local = hourScrollRef?.current
        ?? scroller.closest('[data-semana-hour-scroll]');
      if (window.matchMedia('(max-width: 959px)').matches) {
        if (!(local instanceof HTMLElement)) return;
        autoScrolledWeekRef.current = key;
        initialHourScrollDoneRef.current = true;
        const hourTop = local.scrollTop + (rect.top - local.getBoundingClientRect().top) + (anchorMin / 1440) * rect.height;
        local.scrollTop = Math.max(0, Math.round(hourTop - 12));
        return;
      }
      autoScrolledWeekRef.current = key;
      initialHourScrollDoneRef.current = true;
      const hourTop = window.scrollY + rect.top + (anchorMin / 1440) * rect.height;
      const topbar = document.querySelector('.mk-top-bar');
      const topbarH = topbar instanceof HTMLElement ? Math.round(topbar.getBoundingClientRect().height) : 0;
      window.scrollTo(0, Math.max(0, Math.round(hourTop - topbarH - 12)));
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(grid);
    return () => {
      observer.disconnect();
      window.removeEventListener('wheel', stop);
      window.removeEventListener('touchstart', stop);
    };
  }, [days, activities, now, todayIso, keepHourScroll, hourScrollRef, weekStart]);

  useLayoutEffect(() => {
    if (days.length < 2) return;
    const key = `${weekStart}:${days.join(',')}`;
    if (autoScrolledXRef.current === key) return;
    const viewport = horizontalRef.current;
    if (!viewport) return;
    if (!window.matchMedia('(max-width: 959px)').matches) {
      autoScrolledXRef.current = key;
      return;
    }
    const targetDay = days.includes(focusDay) ? focusDay : days[0];
    const col = viewport.querySelector(`[data-day-col="${targetDay}"]`);
    if (!(col instanceof HTMLElement)) return;
    const gutter = viewport.querySelector('[data-hour-gutter]');
    const gutterW = gutter instanceof HTMLElement ? gutter.offsetWidth : 52;
    autoScrolledXRef.current = key;
    viewport.scrollLeft = Math.max(0, col.offsetLeft - gutterW);
  }, [weekStart, days, focusDay]);

  useLayoutEffect(() => {
    const viewport = horizontalRef.current;
    const header = headerTrackRef.current;
    if (!viewport) return;
    const pageWidth = () => {
      const first = viewport.querySelector('[data-day-col="1"]');
      const second = viewport.querySelector('[data-day-col="2"]');
      if (first instanceof HTMLElement && second instanceof HTMLElement) {
        return Math.max(1, second.offsetLeft - first.offsetLeft);
      }
      const gutter = viewport.querySelector('[data-hour-gutter]');
      const gutterW = gutter instanceof HTMLElement ? gutter.offsetWidth : 52;
      return Math.max(1, viewport.clientWidth - gutterW);
    };
    const applyPageWidth = () => {
      if (!dayPager) return;
      viewport.style.setProperty('--day-page-w', `${pageWidth()}px`);
    };
    const settlePager = () => {
      if (!dayPager) return;
      const width = pageWidth();
      const nearest = Math.round(viewport.scrollLeft / width) * width;
      if (Math.abs(viewport.scrollLeft - nearest) > 6) return;
      const index = Math.round(viewport.scrollLeft / width);
      const day = days[Math.max(0, Math.min(days.length - 1, index))];
      if (!day || day === focusDayRef.current) return;
      pagerFromScrollRef.current = true;
      onFocusRef.current(day);
    };
    const sync = () => {
      if (header) header.style.transform = `translateX(${-viewport.scrollLeft}px)`;
      if (dayPager) {
        if (pagerSettleRef.current) window.clearTimeout(pagerSettleRef.current);
        pagerSettleRef.current = window.setTimeout(settlePager, 120);
      }
      if (!onVisibleDaysChange || dayPager) return;
      const view = viewport.getBoundingClientRect();
      const gutter = viewport.querySelector('[data-hour-gutter]');
      const gutterW = gutter instanceof HTMLElement ? gutter.getBoundingClientRect().width : 52;
      const visible = days.filter((day) => {
        const col = viewport.querySelector(`[data-day-col="${day}"]`);
        if (!(col instanceof HTMLElement)) return false;
        const rect = col.getBoundingClientRect();
        return rect.right > view.left + gutterW + 4 && rect.left < view.right - 8;
      });
      onVisibleDaysChange(visible, viewport.scrollWidth <= viewport.clientWidth + 2);
    };
    applyPageWidth();
    sync();
    viewport.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', applyPageWidth);
    window.addEventListener('resize', sync);
    return () => {
      viewport.removeEventListener('scroll', sync);
      window.removeEventListener('resize', applyPageWidth);
      window.removeEventListener('resize', sync);
      if (pagerSettleRef.current) window.clearTimeout(pagerSettleRef.current);
    };
  }, [weekStart, days, dayPager]);

  useLayoutEffect(() => {
    if (revealDay == null || days.length < 2) return;
    if (pagerFromScrollRef.current) {
      pagerFromScrollRef.current = false;
      return;
    }
    const viewport = horizontalRef.current;
    if (!viewport) return;
    const col = viewport.querySelector(`[data-day-col="${revealDay}"]`);
    if (!(col instanceof HTMLElement)) return;
    const gutter = viewport.querySelector('[data-hour-gutter]');
    const gutterW = gutter instanceof HTMLElement ? gutter.offsetWidth : 52;
    viewport.scrollLeft = Math.max(0, col.offsetLeft - gutterW);
  }, [revealDay, revealNonce, days]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && (pendingDragRef.current || dragState)) {
        cancelDrag();
      }
    };
    const onBlur = () => {
      if (pendingDragRef.current || dragState) cancelDrag();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('blur', onBlur);
    return () => {
      stopAutoscroll();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', onBlur);
    };
  }, [dragState]);

  useEffect(() => {
    if (!createDrag) return;
    const snapMinute = (el: HTMLElement, clientY: number) => {
      const rect = el.getBoundingClientRect();
      if (rect.height <= 0) return 0;
      const ratio = Math.min(0.999, Math.max(0, (clientY - rect.top) / rect.height));
      return Math.min(23 * 60 + 45, Math.floor((ratio * 1440) / 15) * 15);
    };
    const onMove = (e: PointerEvent) => {
      const cur = createDragRef.current;
      if (!cur) return;
      const el = trackRefs.current.get(cur.day);
      if (!el) return;
      const min = snapMinute(el, e.clientY);
      if (min === cur.currentMin) return;
      const next = {
        ...cur,
        currentMin: min,
        hasMoved: cur.hasMoved || Math.abs(min - cur.anchorMin) >= 15,
      };
      createDragRef.current = next;
      setCreateDrag(next);
    };
    const onUp = () => {
      const cur = createDragRef.current;
      createDragRef.current = null;
      setCreateDrag(null);
      if (!cur || !onPickEmptySlot) return;
      if (!cur.hasMoved) {
        onPickEmptySlot(cur.day, Math.min(23 * 60, Math.floor(cur.anchorMin / 30) * 30), 60);
        return;
      }
      const startMin = Math.min(cur.anchorMin, cur.currentMin);
      const endMin = Math.min(1440, Math.max(cur.anchorMin, cur.currentMin) + 15);
      onPickEmptySlot(cur.day, startMin, Math.max(15, endMin - startMin));
    };
    const onCancel = () => {
      createDragRef.current = null;
      setCreateDrag(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('blur', onCancel);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('blur', onCancel);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [createDrag, onPickEmptySlot]);

  const computeTarget = (clientX: number, clientY: number, minutes: number, fallbackDay: number) => {
    let bestDay = fallbackDay;
    let bestDist = Infinity;
    let targetRect: DOMRect | null = null;
    for (const day of days) {
      const el = trackRefs.current.get(day);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (clientX >= rect.left && clientX <= rect.right) {
        bestDay = day;
        targetRect = rect;
        break;
      }
      const center = (rect.left + rect.right) / 2;
      const dist = Math.abs(clientX - center);
      if (dist < bestDist) {
        bestDist = dist;
        bestDay = day;
        targetRect = rect;
      }
    }
    if (!targetRect) return { toDay: fallbackDay, toStart: 0 };
    const ratio = Math.max(0, Math.min(1, (clientY - targetRect.top) / Math.max(1, targetRect.height)));
    const rawMin = ratio * 1440;
    const snapped = Math.round(rawMin / 15) * 15;
    const clamped = Math.max(0, Math.min(Math.max(0, 1440 - minutes), snapped));
    return { toDay: bestDay, toStart: clamped };
  };

  const ensureAutoscroll = () => {
    if (autoscrollRafRef.current !== null) return;
    const step = () => {
      const info = pendingDragRef.current;
      const ptr = lastPointerRef.current;
      const scroller = scrollRef.current;
      if (!info || !info.active || !ptr || !scroller) {
        autoscrollRafRef.current = null;
        return;
      }
      const zone = 54;
      const local = hourScrollRef?.current;
      const useLocal = Boolean(local && window.matchMedia('(max-width: 959px)').matches);
      const viewTop = useLocal && local ? local.getBoundingClientRect().top : 0;
      const viewH = useLocal && local
        ? local.getBoundingClientRect().bottom
        : (window.visualViewport?.height ?? window.innerHeight);
      let delta = 0;
      if (ptr.y < viewTop + zone + 52) {
        delta = -Math.max(3, Math.round(((viewTop + zone + 52 - ptr.y) / zone) * 10));
      } else if (ptr.y > viewH - zone) {
        delta = Math.max(3, Math.round(((ptr.y - (viewH - zone)) / zone) * 10));
      }
      let moved = false;
      if (delta !== 0) {
        if (useLocal && local) {
          const before = local.scrollTop;
          local.scrollTop += delta;
          if (local.scrollTop !== before) moved = true;
        } else {
          const before = window.scrollY;
          window.scrollBy(0, delta);
          if (window.scrollY !== before) moved = true;
        }
      }
      const horizontal = horizontalRef.current;
      if (horizontal) {
        const href = horizontal.getBoundingClientRect();
        let dx = 0;
        if (ptr.x < href.left + zone) {
          dx = -Math.max(3, Math.round(((href.left + zone - ptr.x) / zone) * 10));
        } else if (ptr.x > href.right - zone) {
          dx = Math.max(3, Math.round(((ptr.x - (href.right - zone)) / zone) * 10));
        }
        if (dx !== 0) {
          const beforeX = horizontal.scrollLeft;
          horizontal.scrollLeft += dx;
          if (horizontal.scrollLeft !== beforeX) moved = true;
        }
      }
      if (moved) {
        const target = computeTarget(ptr.x, ptr.y, info.minutes, info.fromDay);
        setDragState({
          sourceId: info.sourceId,
          label: info.label,
          fromDay: info.fromDay,
          fromStart: info.fromStart,
          minutes: info.minutes,
          toDay: target.toDay,
          toStart: target.toStart,
        });
      }
      autoscrollRafRef.current = requestAnimationFrame(step);
    };
    autoscrollRafRef.current = requestAnimationFrame(step);
  };

  const legendTypes = new Map<ActivityType, string>();
  for (const day of days) {
    for (const block of blocksOnDay(activities, day)) {
      if (!legendTypes.has(block.activity.type)) {
        legendTypes.set(block.activity.type, TYPE_LABEL[block.activity.type] ?? block.activity.name);
      }
    }
  }

  const hours24 = Array.from({ length: 24 }, (_, h) => h);

  return (
    <div
      className={styles.gridCard}
      data-cols={days.length}
      data-period={period}
      data-day-pager={dayPager ? '1' : '0'}
      style={{ ['--days' as string]: String(days.length) }}
      onPointerDown={
        onShiftDay
          ? (e) => {
              if (e.pointerType === 'mouse') return;
              if (!window.matchMedia('(max-width: 959px)').matches) return;
              if (pendingDragRef.current?.active || dragState || createDragRef.current) return;
              const target = e.target as HTMLElement;
              if (target.closest('[data-semana-chrome], a, input, textarea, select')) return;
              daySwipeRef.current = {
                pointerId: e.pointerId,
                startX: e.clientX,
                startY: e.clientY,
                axis: 'undecided',
              };
            }
          : undefined
      }
      onPointerMove={
        onShiftDay
          ? (e) => {
              const swipe = daySwipeRef.current;
              if (!swipe || swipe.pointerId !== e.pointerId) return;
              if (pendingDragRef.current?.active || dragState) {
                daySwipeRef.current = null;
                return;
              }
              const dx = e.clientX - swipe.startX;
              const dy = e.clientY - swipe.startY;
              if (swipe.axis === 'undecided' && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) {
                swipe.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
              }
            }
          : undefined
      }
      onPointerUp={
        onShiftDay
          ? (e) => {
              const swipe = daySwipeRef.current;
              daySwipeRef.current = null;
              if (!swipe || swipe.pointerId !== e.pointerId) return;
              if (pendingDragRef.current?.active || dragState) return;
              const dx = e.clientX - swipe.startX;
              const dy = e.clientY - swipe.startY;
              if (swipe.axis !== 'x' && !(Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 10)) return;
              if (Math.abs(dx) < 48) return;
              if (dayPager) {
                const viewport = horizontalRef.current;
                if (!viewport) return;
                const atStart = viewport.scrollLeft <= 2;
                const atEnd = viewport.scrollLeft + viewport.clientWidth >= viewport.scrollWidth - 2;
                if (dx > 0 && atStart) onShiftDay(-1);
                else if (dx < 0 && atEnd) onShiftDay(1);
                return;
              }
              suppressNextClickRef.current = true;
              window.setTimeout(() => {
                suppressNextClickRef.current = false;
              }, 80);
              onShiftDay(dx < 0 ? 1 : -1);
            }
          : undefined
      }
      onPointerCancel={() => {
        daySwipeRef.current = null;
      }}
    >
      <div className={styles.gridHeaderSticky}>
        <div className={styles.gridHeaderCorner} aria-hidden="true" />
        <div className={styles.gridHeaderClip}>
      <div ref={headerTrackRef} className={styles.gridHeaderTrack}>
        {days.map((day) => {
          const iso = weekStart ? isoFromWeekday(weekStart, day) : '';
          const isToday = Boolean(iso && iso === todayIso);
          const isSelected = day === focusDay;
          const isFuture = Boolean(iso && iso > todayIso);
          const summary = iso && summaries ? summaries[iso] : undefined;
          const plannedDots = summary ? summary.plannedCategories.slice(0, 3) : [];
          const extraDots = summary ? Math.max(0, summary.plannedCategories.length - 3) : 0;
          const hasExecution =
            Boolean(summary && summary.canRecord && !isFuture) &&
            (summary!.completedCount > 0 ||
              summary!.partialCount > 0 ||
              summary!.skippedCount > 0 ||
              summary!.notApplicableCount > 0 ||
              summary!.unrecordedCount > 0 ||
              summary!.reflectionCount > 0);
          return (
            <button
              key={`hdr-${day}`}
              type="button"
              className={`${styles.gridDayHeaderBtn} ${isSelected ? styles.gridDayHeaderSelected : ''} ${isToday ? styles.gridDayHeaderToday : ''}`}
              aria-pressed={isSelected}
              aria-current={isToday ? 'date' : undefined}
              aria-label={iso ? buildGridDayAria(iso, todayIso, summary) : DAY_LABEL[day]}
              onClick={() => {
                if (period === 'week' && days.length > 1 && onDrillToDay) onDrillToDay(day);
                else onFocus(day);
              }}
            >
              <span className={styles.gridDayDow}>{DAY_SHORT[day]}</span>
              <strong className={styles.gridDayNum}>{iso ? Number(iso.slice(8)) : day}</strong>
              <span className={styles.gridDayMarks} aria-hidden="true">
                {plannedDots.map((cat, idx) => (
                  <i key={`${cat}-${idx}`} className={styles.hdrDot} style={{ background: categoryColor(cat) }} />
                ))}
                {extraDots > 0 ? <span className={styles.hdrExtra}>{`+${extraDots}`}</span> : null}
                {hasExecution && summary ? (
                  <>
                    {summary.completedCount > 0 ? <span className={styles.hdrDone}>✓</span> : null}
                    {summary.partialCount > 0 ? <span className={styles.hdrPartial}>◐</span> : null}
                    {summary.skippedCount > 0 ? <span className={styles.hdrSkipped}>−</span> : null}
                    {summary.unrecordedCount > 0 ? <span className={styles.hdrMuted}>◌</span> : null}
                  </>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>
        </div>
      </div>

      <div
        ref={horizontalRef}
        className={styles.gridHorizontalViewport}
        data-testid="week-horizontal-viewport"
      >
      <div className={styles.gridCanvas}>
      {/* Scrollable 24-hour proportional canvas */}
      <div className={styles.gridScroll} ref={scrollRef} data-testid="week-time-grid">
        <div className={styles.grid24}>
          <div className={styles.gutter24} data-hour-gutter="" aria-hidden="true">
            {hours24.map((hour) => (
              <span
                key={hour}
                className={styles.hour24}
                data-hour={hour}
                style={{ top: `${(hour / 24) * 100}%` }}
              >
                {String(hour).padStart(2, '0')}:00
              </span>
            ))}
          </div>

          {days.map((day) => {
            const iso = weekStart ? isoFromWeekday(weekStart, day) : '';
            const dayBlocks = [
              ...blocksOnDay(activities, day, { includeCarried, carryInIds }),
              ...(day === 1 && carrySessions ? mondayCarryBlocks(activities, carrySessions) : []),
            ].sort((a, b) => a.span.start - b.span.start);
            const laidOut: { block: (typeof dayBlocks)[number]; lane: number; lanes: number }[] = [];
            for (const block of dayBlocks) {
              const overlapping = laidOut.filter(
                (item) => item.block.span.start < block.span.end && item.block.span.end > block.span.start,
              );
              const used = new Set(overlapping.map((item) => item.lane));
              let lane = 0;
              while (used.has(lane)) lane += 1;
              laidOut.push({ block, lane, lanes: 1 });
            }
            for (const entry of laidOut) {
              const group = laidOut.filter(
                (item) =>
                  item.block.span.start < entry.block.span.end && item.block.span.end > entry.block.span.start,
              );
              entry.lanes = Math.max(...group.map((item) => item.lane), 0) + 1;
            }

            return (
              <div
                key={day}
                className={`${styles.track24} ${iso === todayIso ? styles.track24Today : ''} ${onPickEmptySlot ? styles.track24Interactive : ''}`}
                data-day-col={day}
                ref={(el) => {
                  if (el) trackRefs.current.set(day, el);
                  else trackRefs.current.delete(day);
                }}
                onPointerMove={
                  onPickEmptySlot
                    ? (e) => {
                        if (e.pointerType !== 'mouse' || dragState || createDragRef.current) return;
                        if ((e.target as HTMLElement).closest('button')) {
                          setHoverSlot((prev) => (prev ? null : prev));
                          return;
                        }
                        const rect = e.currentTarget.getBoundingClientRect();
                        if (rect.height <= 0) return;
                        const ratio = Math.min(0.999, Math.max(0, (e.clientY - rect.top) / rect.height));
                        const minute = Math.min(23 * 60 + 30, Math.floor((ratio * 1440) / 30) * 30);
                        setHoverSlot((prev) =>
                          prev && prev.day === day && prev.minute === minute ? prev : { day, minute },
                        );
                      }
                    : undefined
                }
                onPointerLeave={
                  onPickEmptySlot
                    ? () => setHoverSlot((prev) => (prev?.day === day ? null : prev))
                    : undefined
                }
                onPointerDown={
                  onPickEmptySlot
                    ? (e) => {
                        if ((e.target as HTMLElement).closest('button')) return;
                        if (e.pointerType === 'mouse') {
                          if (e.button !== 0) return;
                          e.preventDefault();
                          const rect = e.currentTarget.getBoundingClientRect();
                          if (rect.height <= 0) return;
                          const ratio = Math.min(0.999, Math.max(0, (e.clientY - rect.top) / rect.height));
                          const anchorMin = Math.min(23 * 60 + 45, Math.floor((ratio * 1440) / 15) * 15);
                          const next = { day, anchorMin, currentMin: anchorMin, hasMoved: false };
                          createDragRef.current = next;
                          setCreateDrag(next);
                          setHoverSlot(null);
                          return;
                        }
                        slotPointerRef.current = { x: e.clientX, y: e.clientY, day };
                      }
                    : undefined
                }
                onPointerUp={
                  onPickEmptySlot
                    ? (e) => {
                        if (e.pointerType === 'mouse') return;
                        const start = slotPointerRef.current;
                        slotPointerRef.current = null;
                        if (!start || start.day !== day) return;
                        if ((e.target as HTMLElement).closest('button')) return;
                        if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 12) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        if (rect.height <= 0) return;
                        const ratio = Math.min(0.999, Math.max(0, (e.clientY - rect.top) / rect.height));
                        const minute = Math.min(23 * 60 + 30, Math.floor((ratio * 1440) / 30) * 30);
                        onPickEmptySlot(day, minute, 60);
                      }
                    : undefined
                }
              >
                {onPickEmptySlot && hoverSlot && hoverSlot.day === day && !dragState && !createDrag ? (
                  <div
                    className={styles.emptySlotHover}
                    style={{
                      top: `${(hoverSlot.minute / 1440) * 100}%`,
                      height: `${(30 / 1440) * 100}%`,
                    }}
                    aria-hidden="true"
                  >
                    <span className={styles.emptySlotHoverLabel}>{`${clockText(hoverSlot.minute)}, agendar`}</span>
                  </div>
                ) : null}

                {createDrag && createDrag.day === day ? (() => {
                  const startMin = createDrag.hasMoved
                    ? Math.min(createDrag.anchorMin, createDrag.currentMin)
                    : Math.min(23 * 60, Math.floor(createDrag.anchorMin / 30) * 30);
                  const endMin = createDrag.hasMoved
                    ? Math.min(1440, Math.max(createDrag.anchorMin, createDrag.currentMin) + 15)
                    : Math.min(1440, startMin + 60);
                  const duration = Math.max(15, endMin - startMin);
                  return (
                    <div
                      className={styles.createRangeSelection}
                      style={{
                        top: `${(startMin / 1440) * 100}%`,
                        height: `${(duration / 1440) * 100}%`,
                      }}
                      aria-hidden="true"
                    >
                      <span className={styles.createRangeLabel}>
                        {`${clockText(startMin)}–${endMin >= 1440 ? '24:00' : clockText(endMin)} · ${formatMinutes(duration)}`}
                      </span>
                    </div>
                  );
                })() : null}

                {now !== null && iso === todayIso && (!dayPager || day === focusDay) ? (
                  <div
                    className={styles.nowBar24}
                    style={{ top: `${(now / 1440) * 100}%` }}
                    aria-hidden="true"
                  >
                    {period === 'day' ? <span className={styles.nowPill24}>{clockText(now)}</span> : null}
                  </div>
                ) : null}

                {dragState && dragState.toDay === day ? (
                  <div
                    className={`${styles.dragGhost} ${reduced ? styles.dragGhostReduced : ''}`}
                    style={{
                      top: `${(dragState.toStart / 1440) * 100}%`,
                      height: `${Math.max(2.6, (dragState.minutes / 1440) * 100)}%`,
                    }}
                    aria-live="polite"
                  >
                    <span className={styles.dragGhostLabel}>
                      {`${DAY_SHORT[day]} ${iso ? Number(iso.slice(8)) : ''} · ${clockText(dragState.toStart)}`}
                    </span>
                  </div>
                ) : null}

                {planBlocks
                  .filter((block) => block.day === day)
                  .map((block) => {
                    const endMin = Math.min(1440, block.startMin + block.minutes);
                    return (
                      <button
                        key={`plan-${block.id}`}
                        type="button"
                        className={`${styles.block24} ${styles.block24Plan}`}
                        data-mark={sessionMarks[block.id] ?? undefined}
                        style={{
                          top: `${(block.startMin / 1440) * 100}%`,
                          height: `${Math.max(2.6, ((endMin - block.startMin) / 1440) * 100)}%`,
                          left: '3px',
                          width: 'calc(100% - 6px)',
                          ['--block-accent' as string]: markAccent(
                            sessionMarks[block.id],
                            territoryIdentity(block.territory).color,
                          ),
                        }}
                        aria-label={`${block.title}, plan, ${clockText(block.startMin)}`}
                        onClick={() => onPlanBlock?.(block)}
                      >
                        <span className={styles.block24Label} data-block-label="">
                          <span className={styles.block24Name}>
                            {sessionMarks[block.id] === 'DONE' ? '✓ ' : sessionMarks[block.id] === 'SKIPPED' ? '− ' : ''}
                            {block.title}
                          </span>
                          <span className={styles.block24Time}>
                            {`${clockText(block.startMin)}–${clockText(endMin)}`}
                          </span>
                        </span>
                      </button>
                    );
                  })}

                {logBlocks
                  .filter((block) => block.day === day)
                  .map((block) => {
                    const endMin = Math.min(1440, block.startMin + block.minutes);
                    return (
                      <button
                        key={`log-${block.id}`}
                        type="button"
                        className={`${styles.block24} ${styles.block24Log}`}
                        style={{
                          top: `${(block.startMin / 1440) * 100}%`,
                          height: `${Math.max(2.6, ((endMin - block.startMin) / 1440) * 100)}%`,
                          left: '3px',
                          width: 'calc(100% - 6px)',
                          ['--block-accent' as string]:
                            block.status === 'DONE'
                              ? 'var(--color-success, #80c5a5)'
                              : block.status === 'SKIPPED'
                                ? 'var(--mk-status-skipped, #d46565)'
                                : 'var(--color-text-secondary, #b8bac0)',
                        }}
                        aria-label={`${block.title}, registrado, ${clockText(block.startMin)}`}
                        onClick={() => onLogBlock?.(block)}
                      >
                        <span className={styles.block24Label} data-block-label="">
                          <span className={styles.block24Name}>
                            {block.status === 'DONE' ? '✓ ' : block.status === 'SKIPPED' ? '− ' : ''}
                            {block.title}
                          </span>
                          <span className={styles.block24Time}>
                            {`${clockText(block.startMin)}–${clockText(endMin)}`}
                          </span>
                        </span>
                      </button>
                    );
                  })}

                {laidOut.map(({ block, lane, lanes }) => {
                  const width = 100 / lanes;
                  const left = lane * width;
                  const color = typeColor(block.activity.type);
                  const match =
                    projection.days[day - 1]?.clock.find(
                      (row) => block.span.sourceId && row.sourceId === block.span.sourceId && row.order === block.span.start,
                    ) ??
                    projection.days[day - 1]?.clock.find(
                      (row) => row.activityId === block.activity.id && row.order === block.span.start,
                    );
                  const mark = clockBlockMark(sessionMarks, {
                    sourceId: match?.sourceId,
                    activityId: block.activity.id,
                    iso,
                    piece: match?.piece,
                  });
                  const draggable = Boolean(canDrag && match && match.sourceId && match.piece === 'whole');
                  const isBeingDragged = Boolean(dragState && match && dragState.sourceId === match.sourceId);

                  return (
                    <button
                      key={`${day}-${block.activity.id}-${block.span.sourceId ?? 'none'}-${block.span.start}-${block.span.end}`}
                      type="button"
                      className={`${styles.block24} ${draggable ? styles.blockDraggable : ''} ${isBeingDragged ? styles.blockDragging : ''}`}
                      data-on={day === focusDay ? 'true' : 'false'}
                      data-session-id={match?.sourceId ?? undefined}
                      data-mark={mark ?? undefined}
                      style={{
                        top: `${block.top}%`,
                        height: `${block.height}%`,
                        left: `calc(${left}% + 3px)`,
                        width: `calc(${width}% - 6px)`,
                        ['--block-accent' as string]: markAccent(mark, color),
                      }}
                      title={`${labelOf(block.activity.name)}, ${clockText(block.span.start)} a ${clockText(block.span.end)}${draggable ? ' · Arrastra o pulsa para mover' : ''}`}
                      onPointerDown={(e) => {
                        if (!draggable || !match || e.button !== 0) return;
                        const el = e.currentTarget;
                        const info = {
                          pointerId: e.pointerId,
                          pointerType: e.pointerType,
                          el,
                          startX: e.clientX,
                          startY: e.clientY,
                          sourceId: match.sourceId,
                          label: labelOf(block.activity.name),
                          fromDay: day,
                          fromStart: block.span.start,
                          minutes: match.minutes,
                          active: false,
                          timer: null as number | null,
                          suppressClick: false,
                        };
                        if (e.pointerType === 'touch') {
                          info.timer = window.setTimeout(() => {
                            if (pendingDragRef.current !== info) return;
                            info.active = true;
                            info.suppressClick = true;
                            try {
                              el.setPointerCapture(info.pointerId);
                            } catch {
                              /* ignore */
                            }
                            lastPointerRef.current = { x: info.startX, y: info.startY };
                            ensureAutoscroll();
                            setDragState({
                              sourceId: info.sourceId,
                              label: info.label,
                              fromDay: info.fromDay,
                              fromStart: info.fromStart,
                              minutes: info.minutes,
                              toDay: info.fromDay,
                              toStart: info.fromStart,
                            });
                          }, 300);
                        }
                        pendingDragRef.current = info;
                      }}
                      onPointerMove={(e) => {
                        const info = pendingDragRef.current;
                        if (!info || info.pointerId !== e.pointerId) return;
                        const dx = e.clientX - info.startX;
                        const dy = e.clientY - info.startY;
                        const dist = Math.hypot(dx, dy);
                        if (!info.active) {
                          if (info.pointerType === 'touch') {
                            if (dist > 9) cancelDrag();
                            return;
                          }
                          if (dist < 6) return;
                          info.active = true;
                          info.suppressClick = true;
                          try {
                            info.el.setPointerCapture(info.pointerId);
                          } catch {
                            /* ignore */
                          }
                        }
                        lastPointerRef.current = { x: e.clientX, y: e.clientY };
                        ensureAutoscroll();
                        const target = computeTarget(e.clientX, e.clientY, info.minutes, info.fromDay);
                        setDragState({
                          sourceId: info.sourceId,
                          label: info.label,
                          fromDay: info.fromDay,
                          fromStart: info.fromStart,
                          minutes: info.minutes,
                          toDay: target.toDay,
                          toStart: target.toStart,
                        });
                      }}
                      onPointerUp={(e) => {
                        const info = pendingDragRef.current;
                        if (!info || info.pointerId !== e.pointerId) return;
                        stopAutoscroll();
                        lastPointerRef.current = null;
                        if (info.timer) window.clearTimeout(info.timer);
                        const wasActive = info.active;
                        if (wasActive) {
                          suppressNextClickRef.current = true;
                          window.setTimeout(() => {
                            suppressNextClickRef.current = false;
                          }, 80);
                          try {
                            info.el.releasePointerCapture(info.pointerId);
                          } catch {
                            /* ignore */
                          }
                          const target = computeTarget(e.clientX, e.clientY, info.minutes, info.fromDay);
                          setDragState(null);
                          pendingDragRef.current = null;
                          if (
                            onProposeMove &&
                            (target.toDay !== info.fromDay || target.toStart !== info.fromStart)
                          ) {
                            onProposeMove({
                              sourceId: info.sourceId,
                              fromDay: info.fromDay,
                              fromStart: clockText(info.fromStart),
                              toDay: target.toDay,
                              toStart: clockText(target.toStart),
                            });
                          }
                          return;
                        }
                        pendingDragRef.current = null;
                      }}
                      onPointerCancel={() => cancelDrag()}
                      onClick={(e) => {
                        if (suppressNextClickRef.current) {
                          suppressNextClickRef.current = false;
                          e.preventDefault();
                          return;
                        }
                        if (match) onRow(match);
                      }}
                    >
                      <span className={styles.block24Label} data-block-label="">
                        <span className={styles.block24Name}>
                          {mark === 'DONE' ? '✓ ' : mark === 'SKIPPED' ? '− ' : ''}
                          {labelOf(match?.name ?? block.activity.name)}
                        </span>
                        <span className={styles.block24Time}>
                          {block.span.end - block.span.start >= 120 ? (
                            <>
                              {clockText(block.span.start)}
                              <br />
                              {block.span.end >= 1440 ? '24:00' : clockText(block.span.end)}
                            </>
                          ) : (
                            `${clockText(block.span.start)}–${block.span.end >= 1440 ? '24:00' : clockText(block.span.end)}`
                          )}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {days.some((day) => (projection.days[day - 1]?.open.length ?? 0) > 0) ? (
        <div className={styles.gridOpenStrip}>
          <span className={styles.gridOpenLabel}>Sin hora</span>
          {days.map((day) => {
            const openRows = projection.days[day - 1]?.open ?? [];
            return (
              <div key={`open-${day}`} className={styles.gridOpenCell}>
                {openRows.map((row) => (
                  <button
                    key={row.key}
                    type="button"
                    className={styles.gridOpenPill}
                    title={`${labelOf(row.name)}, ${formatMinutes(row.minutes)} sin hora fija`}
                    onClick={() => onRow(row)}
                  >
                    {labelOf(row.name)} ({formatMinutes(row.minutes)})
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      ) : null}
      </div>
      </div>

      <div className={styles.gridFooter}>
        <CalendarMarkersLegend
          typeItems={[...legendTypes.entries()].map(([type, label]) => ({
            id: type,
            label,
            color: typeColor(type),
          }))}
        />
      </div>
    </div>
  );
}


export function WeekFigures({ projection }: { projection: AgendaProjection }) {
  const clocked = projection.clockedMinutes;
  const open = projection.unscheduledMinutes;
  const quiet = projection.undescribedMinutes;
  const described = projection.describedMinutes;
  const base = Math.max(described, WEEK_MINUTES, 1);
  const r = 62;
  const circ = 2 * Math.PI * r;
  const clockedLen = (Math.min(clocked, base) / base) * circ;
  const openLen = (Math.min(open, Math.max(0, base - clocked)) / base) * circ;

  return (
    <section className={styles.widget} aria-label="Distribución de la semana">
      <h2 className={styles.widgetHead}>Esta semana</h2>
      <div className={styles.donutRow}>
        <div className={styles.donutSmall}>
          <svg viewBox="0 0 156 156" role="img" aria-label={`${formatMinutes(clocked)} con horario fijo. ${formatMinutes(open)} sin hora fija. ${formatMinutes(quiet)} sin información.`}>
            <circle cx="78" cy="78" r={r} fill="none" stroke="#2c313b" strokeWidth="14" />
            {clockedLen > 0 ? (
              <circle
                cx="78"
                cy="78"
                r={r}
                fill="none"
                stroke="#ebe6dc"
                strokeWidth="14"
                strokeDasharray={`${clockedLen} ${circ - clockedLen}`}
                transform="rotate(-90 78 78)"
              />
            ) : null}
            {openLen > 0 ? (
              <circle
                cx="78"
                cy="78"
                r={r}
                fill="none"
                stroke="#ddb878"
                strokeWidth="14"
                strokeDasharray={`${openLen} ${circ - openLen}`}
                strokeDashoffset={-clockedLen}
                transform="rotate(-90 78 78)"
              />
            ) : null}
          </svg>
          <div className={styles.donutSmallCenter}>
            <strong data-compact={formatMinutes(clocked).length > 6 ? '1' : undefined}>{formatMinutes(clocked)}</strong>
            <span>con horario fijo</span>
          </div>
        </div>
      </div>

      <div className={styles.legend}>
        <div>
          <span><i className={styles.dot} style={{ background: '#ebe6dc' }} />Con horario fijo</span>
          <b data-minutes={clocked}>{formatMinutes(clocked)}</b>
        </div>
        <div>
          <span><i className={styles.dot} style={{ background: '#ddb878' }} />Sin hora fija</span>
          <b data-minutes={open}>{formatMinutes(open)}</b>
        </div>
        <div>
          <span><i className={styles.dot} style={{ background: '#3a404d' }} />Sin información</span>
          <b data-minutes={quiet}>{formatMinutes(quiet)}</b>
        </div>
      </div>
    </section>
  );
}

function HourMap({
  activities,
  projection,
  focusDay,
  onFocus,
}: {
  activities: Activity[];
  projection: AgendaProjection;
  focusDay: number;
  onFocus: (day: number) => void;
}) {
  return (
    <section className={styles.widget} aria-label="Mapa horario">
      <h2 className={styles.widgetHead}>Mapa horario</h2>
      <div className={styles.map}>
        {projection.days.map((day) => (
          <button
            key={day.day}
            type="button"
            aria-pressed={day.day === focusDay}
            aria-label={DAY_LABEL[day.day]}
            onClick={() => onFocus(day.day)}
          >
            <b>{DAY_SHORT[day.day]}</b>
            {day.clock.map((row) => {
              const owner = activityOwner(activities, row.activityId);
              return (
                <i
                  key={row.key}
                  style={{
                    top: `${18 + (row.order / 1440) * 78}%`,
                    height: `${Math.max(3, (row.minutes / 1440) * 78)}%`,
                    background: typeColor(owner?.type ?? 'other'),
                  }}
                />
              );
            })}
          </button>
        ))}
      </div>
    </section>
  );
}

function PendingList({
  projection,
  freeSessions,
  planTerritoriesByPlanId = {},
  planPendingActions = [],
  onPlanPendingAction,
  onRow,
  dated,
}: {
  projection: AgendaProjection;
  freeSessions: { id: string; name: string; minutes: number; type: ActivityType }[];
  planTerritoriesByPlanId?: Record<string, string | null>;
  planPendingActions?: PlanPlacementsActionDto[];
  onPlanPendingAction?: (actionId: string) => void;
  onRow: (row: AgendaRow) => void;
  dated: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [mobileSheet, setMobileSheet] = useState(false);
  const projectedCount = projection.pendingCounts.reduce((sum, row) => sum + (row.sessionCount ?? 0), 0);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 959px)');
    const apply = () => setMobileSheet(media.matches);
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, []);

  const groupedFree = new Map<
    string,
    { first: { id: string; name: string; minutes: number; type: ActivityType }; count: number }
  >();
  for (const session of freeSessions) {
    const key = `${session.name}:${session.minutes}:${session.type}`;
    const existing = groupedFree.get(key);
    if (existing) existing.count += 1;
    else groupedFree.set(key, { first: session, count: 1 });
  }

  const sessionCount = dated
    ? [...groupedFree.values()].reduce((sum, row) => sum + row.count, 0)
    : projectedCount;
  const planCount = planPendingActions.length;
  const totalCount = sessionCount + planCount;
  if (totalCount === 0 && projection.weeklyHours.length === 0) return null;

  const countLabel = totalCount === 1 ? '1 elemento' : `${totalCount} elementos`;

  const body = (
    <>
      {sessionCount > 0 ? (
        <>
          <p className={styles.pendingDivider}>Sesiones por ubicar</p>
          <ul className={styles.pending}>
            {(dated ? [...groupedFree.values()] : []).map(({ first, count: groupCount }) => (
              <li key={first.id}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onRow({
                      key: first.id,
                      activityId: first.id,
                      name: first.name,
                      sourceId: first.id,
                      bucket: 'week-count',
                      minutes: first.minutes,
                      label: formatMinutes(first.minutes),
                      detail: 'Sin día',
                      day: null,
                      piece: 'whole',
                      order: 0,
                      canSetClock: true,
                    });
                  }}
                >
                  <span className={styles.pendingMark} style={{ color: typeColor(first.type) }}>
                    <TypeMark type={first.type} size={16} />
                  </span>
                  <span className={styles.name}>
                    {labelOf(first.name)}
                    <small>
                      {groupCount === 1
                        ? `1 sesión de ${formatMinutes(first.minutes)}`
                        : `${groupCount} sesiones de ${formatMinutes(first.minutes)}`}
                    </small>
                  </span>
                  <span className={styles.pendingAction}>Agendar</span>
                </button>
              </li>
            ))}
            {!dated
              ? projection.pendingCounts.map((row) => (
                  <li key={row.key}>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onRow(row);
                      }}
                    >
                      <span />
                      <span className={styles.name}>{labelOf(row.name)}</span>
                      <span className={styles.meta}>{row.label}</span>
                    </button>
                  </li>
                ))
              : null}
          </ul>
        </>
      ) : null}

      {planCount > 0 ? (
        <>
          <p className={styles.pendingDivider}>Acciones de planes sin horario</p>
          <ul className={styles.pending}>
            {planPendingActions.map((action) => {
              const territory = planTerritoriesByPlanId[action.planId] ?? null;
              const identity = territoryIdentity(territory);
              return (
              <li key={action.actionId}>
                <button
                  type="button"
                  disabled={!onPlanPendingAction}
                  onClick={() => {
                    setOpen(false);
                    onPlanPendingAction?.(action.actionId);
                  }}
                >
                  <span
                    className={styles.pendingMark}
                    style={{
                      background: `color-mix(in srgb, ${identity.color} 16%, transparent)`,
                      color: identity.color,
                    }}
                  >
                    <MkIcon concept={identity.concept} size={16} />
                  </span>
                  <span className={styles.name}>
                    {briefActionTitle(action.title)}
                    <small>
                      {action.minutesPerOccasion ? `${action.minutesPerOccasion} min` : 'Sin duración'}
                      {action.planTitle ? ` · ${action.planTitle}` : ''}
                    </small>
                  </span>
                  <span className={styles.pendingAction}>Agendar</span>
                </button>
              </li>
            );
            })}
          </ul>
        </>
      ) : null}

      {projection.weeklyHours.length > 0 ? (
        <>
          {totalCount > 0 ? <p className={styles.pendingDivider}>Duración semanal</p> : null}
          <ul className={styles.pending}>
            {projection.weeklyHours.map((row) => (
              <li key={row.key}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onRow(row);
                  }}
                >
                  <span />
                  <span className={styles.name}>{labelOf(row.name)}</span>
                  <span className={styles.meta}>{formatMinutes(row.minutes)} semanales</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </>
  );

  return (
    <>
      <section className={styles.pendingStrip} aria-label="Por ubicar">
        <button
          type="button"
          className={styles.pendingStripToggle}
          aria-expanded={open}
          onClick={() => {
            if (mobileSheet) setOpen(true);
            else setOpen((value) => !value);
          }}
        >
          <span className={styles.pendingStripCopy}>
            <strong>Por ubicar</strong>
          </span>
          <span className={styles.pendingStripCount}>{countLabel}</span>
          <ChevronRight size={16} aria-hidden="true" />
        </button>

        {open && !mobileSheet ? <div className={styles.pendingStripBody}>{body}</div> : null}
      </section>

      <BottomSheet open={open && mobileSheet} onOpenChange={setOpen} title="Por ubicar">
        {body}
      </BottomSheet>
    </>
  );
}


export function WeekSkeleton() {
  return (
    <div className={styles.skeleton} aria-busy="true" aria-label="Cargando tu semana">
      <span />
      <span />
      <span />
      <span />
    </div>
  );
}
