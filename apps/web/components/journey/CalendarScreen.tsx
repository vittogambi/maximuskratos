'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuthSession } from '@/components/auth-session-provider';
import {
  JourneyApiError,
  fetchOccasionSummary,
  journeyCalendar,
  journeyWeeks,
  saveRecord,
  type CalendarPayload,
  type OccasionSummaryPayload,
} from '@/lib/journey-api';
import { getAccessToken } from '@/lib/auth-storage';
import { civilDayLabel } from '@/lib/dashboard-next';
import { addDays, buildWeekQuery, formatWeekRange, weekOffsetFromStart } from '@/lib/week-screen';
import {
  WeekPlanStaleError,
  fetchWeekPlanEntry,
  fetchWeekPlanWeek,
  normalizePayload,
  saveWeekOrganization,
  type CommitmentException,
  type WeekPlanEntryView,
  type WeekPlanWeekView,
} from '@/lib/week-plan-api';
import { WeekOrganizedPanel } from '@/components/journey/week-plan/WeekOrganizedPanel';
import type { GridLaidOutBlock } from '@/components/journey/week-plan/WeekTimeGrid';
import { DayTimeline } from '@/components/journey/week-plan/DayTimeline';
import { MobileWeekOverview } from '@/components/journey/week-plan/MobileWeekOverview';
import { buildWeekAgenda } from '@/lib/week-agenda';
import { useDayClock } from '@/lib/calendar-clock';
import { buildDayTimeline, categoryForKind, type PlanActionContext, type TimelineBlock } from '@/lib/day-timeline';
import { friendlyNetworkError } from '@/lib/network-error';
import {
  CALENDAR_EMPTY_ORG_CONFIRMED_NO_PLAN,
  CALENDAR_EMPTY_ORG_READY_NO_PLAN,
  CALENDAR_EMPTY_STANDARD,
} from '@/lib/mk-product-copy';

const WeekTimeGrid = dynamic(
  () => import('@/components/journey/week-plan/WeekTimeGrid').then((m) => m.WeekTimeGrid),
  { ssr: false },
);
const BlockInspectorSheet = dynamic(
  () => import('@/components/journey/week-plan/BlockInspectorSheet').then((m) => m.BlockInspectorSheet),
  { ssr: false },
);
const QuickAddSheet = dynamic(
  () => import('@/components/journey/week-plan/QuickAddSheet').then((m) => m.QuickAddSheet),
  { ssr: false },
);
import { MemberLoading, MemberNote } from '@/components/member/MemberState';
import { MenA1PrepBar } from './MenA1PrepBar';
import { TaskRow } from './TaskRow';
import { WeekExecutionSummary } from './WeekExecutionSummary';
import { WeekReviewAccess } from './WeekReviewAccess';
import { WeekScreenShell } from './WeekScreenShell';
import { AppIcon } from '@/components/app-icon';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Toast } from '@/components/ui/Toast';
import cal from './CalendarScreen.module.css';
import weekDays from './WeekDays.module.css';

const WEEKDAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const WEEKDAY_SHORT = ['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá'];

const BUSINESS_RELOAD_CODES = new Set([
  'ACTION_ENDED',
  'ACTION_NOT_STARTED',
  'NOT_AN_OCCASION',
  'FLEX_WEEK_CAP',
  'OCCASION_DONE',
  'OCCASION_FUTURE',
  'STALE_RECORD',
]);

type RecordRow = CalendarPayload['records'][number];

function browserCivilDay(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function businessReload(err: unknown): boolean {
  if (!(err instanceof JourneyApiError)) return false;
  if (err.status === 403) return true;
  if (err.status === 409 && err.code && BUSINESS_RELOAD_CODES.has(err.code)) return true;
  return false;
}

function isRecordRow(value: unknown): value is RecordRow {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === 'string'
    && typeof row.actionId === 'string'
    && typeof row.day === 'string'
    && typeof row.status === 'string';
}

function applyRecordRow(records: RecordRow[], row: RecordRow, day: string): RecordRow[] {
  return [
    ...records.filter((item) => !(item.actionId === row.actionId && item.day === day)),
    {
      id: row.id,
      actionId: row.actionId,
      day: row.day,
      status: row.status,
      note: row.note ?? null,
      resultNote: row.resultNote ?? null,
      revision: row.revision,
    },
  ];
}

function frozenActions(snapshot: unknown): { id: string; title: string; doneWhen: string; weekday: number | null; intervalDays: number; records: { day: string; status: string; resultNote: string | null }[] }[] {
  if (!snapshot || typeof snapshot !== 'object') return [];
  const plans = (snapshot as { plans?: unknown }).plans;
  if (!Array.isArray(plans)) return [];
  return plans.flatMap((plan) => {
    const actions = (plan as { actions?: unknown }).actions;
    if (!Array.isArray(actions)) return [];
    return actions.flatMap((action) => {
      const row = action as { id?: unknown; title?: unknown; doneWhen?: unknown; weekday?: unknown; intervalDays?: unknown; records?: unknown };
      if (typeof row.id !== 'string' || typeof row.title !== 'string' || typeof row.doneWhen !== 'string') return [];
      const records = Array.isArray(row.records) ? row.records.flatMap((item) => {
        const record = item as { day?: unknown; status?: unknown; resultNote?: unknown };
        if (typeof record.day !== 'string' || typeof record.status !== 'string') return [];
        return [{ day: record.day, status: record.status, resultNote: typeof record.resultNote === 'string' ? record.resultNote : null }];
      }) : [];
      return [{
        id: row.id,
        title: row.title,
        doneWhen: row.doneWhen,
        weekday: typeof row.weekday === 'number' ? row.weekday : null,
        intervalDays: typeof row.intervalDays === 'number' ? row.intervalDays : 7,
        records,
      }];
    });
  });
}

function civil(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function formatDay(iso: string): string {
  return String(civil(iso).getUTCDate());
}

function weekdayLabel(iso: string): string {
  return WEEKDAYS[civil(iso).getUTCDay()];
}

function weekdayShort(iso: string): string {
  return WEEKDAY_SHORT[civil(iso).getUTCDay()];
}

function dayHasMark(data: CalendarPayload | null, date: string, actionIds: Set<string>): boolean {
  if (!data) return false;
  return data.records.some(
    (row) => row.day === date
      && actionIds.has(row.actionId)
      && row.status !== 'PENDING',
  );
}

function isClockToday(iso: string, today: string | undefined): boolean {
  return Boolean(today) && iso === today;
}

function isoWeekday(iso: string): number {
  const weekday = civil(iso).getUTCDay();
  return weekday === 0 ? 7 : weekday;
}

function belongsOnDay(
  action: { id: string; weekday: number | null; occasionsPerWeek?: number | null; active?: boolean; pausedAt?: string | null; effectiveFrom?: string | null; effectiveTo?: string | null; replacesActionId?: string | null },
  siblings: { id: string; effectiveFrom?: string | null; replacesActionId?: string | null }[],
  schedules: NonNullable<CalendarPayload['schedules']>,
  records: CalendarPayload['records'],
  date: string,
  today: string | undefined,
): boolean {
  const start = mondayOf(date);
  const end = addDays(start, 6);
  if (!actionVisibleInWeek(action, siblings, start, end)) return false;
  if (!scheduledInWeek(action, schedules, start, end)) return false;
  if (action.weekday != null) return isoWeekday(date) === action.weekday;
  const cap = action.occasionsPerWeek ?? 1;
  const inWeek = records.filter((row) => row.actionId === action.id && row.day >= start && row.day <= end);
  if (inWeek.some((row) => row.day === date)) return true;
  const closed = inWeek.filter((row) => row.status === 'DONE' || row.status === 'SKIPPED' || row.status === 'NOT_APPLICABLE').length;
  if (closed >= cap) return false;
  return Boolean(today) && date === today;
}

function mondayOf(iso: string): string {
  const weekday = civil(iso).getUTCDay();
  const lead = (weekday + 6) % 7;
  return addDays(iso, -lead);
}

function monthCells(anchor: string): { date: string; inMonth: boolean }[] {
  const point = civil(anchor);
  const first = new Date(Date.UTC(point.getUTCFullYear(), point.getUTCMonth(), 1)).toISOString().slice(0, 10);
  const start = mondayOf(first);
  return Array.from({ length: 42 }, (_, index) => {
    const date = addDays(start, index);
    return { date, inMonth: civil(date).getUTCMonth() === point.getUTCMonth() };
  });
}

const TERRITORY_SLUG: Record<string, string> = {
  MENTALIDAD: 'mentalidad',
  FINANZAS: 'finanzas',
  RELACIONES: 'relaciones',
  SALUD_FISICA: 'salud_fisica',
};

function dayOf(value: string | null | undefined): string {
  return (value ?? '').slice(0, 10);
}

/** Mirrors the server window: an action counts from its start until it ends or a successor replaces it. */
function actionVisibleInWeek(
  action: { id: string; active?: boolean; pausedAt?: string | null; effectiveFrom?: string | null; effectiveTo?: string | null; replacesActionId?: string | null },
  siblings: { id: string; effectiveFrom?: string | null; replacesActionId?: string | null }[],
  viewedWeek: string,
  weekEnd: string,
): boolean {
  if (!viewedWeek) return action.active !== false && !action.pausedAt;
  const from = dayOf(action.effectiveFrom);
  if (from && from > weekEnd) return false;
  const successorFrom = dayOf(siblings.find((item) => item.replacesActionId === action.id && item.effectiveFrom)?.effectiveFrom);
  const end = action.effectiveTo ? dayOf(action.effectiveTo) : successorFrom ? addDays(successorFrom, -1) : action.active === false ? undefined : null;
  if (end === undefined) return false;
  if (end && end < viewedWeek) return false;
  return !action.pausedAt;
}

/** A one-time action only has occasions inside its schedule window. Outside it there is nothing to mark. */
function scheduledInWeek(
  action: { id: string; weekday: number | null; occasionsPerWeek?: number | null },
  schedules: NonNullable<CalendarPayload['schedules']>,
  viewedWeek: string,
  weekEnd: string,
): boolean {
  if (action.weekday != null || action.occasionsPerWeek != null) return true;
  const rows = schedules.filter((row) => row.actionId === action.id);
  if (!rows.length) return true;
  return rows.some((row) => row.kind !== 'PAUSED' && row.kind !== 'NONE' && row.effectiveFrom <= weekEnd && (row.effectiveTo == null || row.effectiveTo >= viewedWeek));
}

function recordRowKey(actionId: string, day: string): string {
  return `${actionId}|${day}`;
}

function snapshotOutcomes(snapshot: unknown): { id: string; outcome: string }[] {
  if (!snapshot || typeof snapshot !== 'object') return [];
  const plans = (snapshot as { plans?: unknown }).plans;
  if (!Array.isArray(plans)) return [];
  return plans.flatMap((plan) => {
    const row = plan as { id?: unknown; outcome?: unknown };
    if (typeof row.id !== 'string' || typeof row.outcome !== 'string' || !row.outcome.trim()) return [];
    return [{ id: row.id, outcome: row.outcome }];
  });
}

export function CalendarScreen() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user } = useAuthSession();
  const planId = searchParams.get('planId');
  const semanaParam = searchParams.get('semana');
  const diaParam = searchParams.get('dia');
  const horaParam = searchParams.get('hora');

  const [data, setData] = useState<CalendarPayload | null>(null);
  const [weeks, setWeeks] = useState<{ id: string; weekStart: string; note: string | null; snapshot: unknown }[]>([]);
  const [error, setError] = useState('');
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [pendingIds, setPendingIds] = useState<Set<string>>(() => new Set());
  const pendingRef = useRef(new Set<string>());
  const mountedRef = useRef(true);
  const lastLoadAtRef = useRef(0);
  const lastBrowserDayRef = useRef(browserCivilDay());
  const [offset, setOffset] = useState(0);
  const [day, setDay] = useState<string | null>(null);
  const [zoom, setZoom] = useState<'month' | 'week' | 'day'>('day');
  const [weekLayout, setWeekLayout] = useState<'grid' | 'list'>('grid');
  const [slide, setSlide] = useState<-1 | 0 | 1>(0);
  const [slideToken, setSlideToken] = useState(0);
  const slideTimer = useRef<number | null>(null);
  const touchRef = useRef<{ x: number; y: number } | null>(null);
  const dateRef = useRef<HTMLDivElement>(null);
  const [weekEntry, setWeekEntry] = useState<WeekPlanEntryView['entry'] | null>(null);
  const [weekPlanView, setWeekPlanView] = useState<WeekPlanWeekView | null>(null);
  const [inspectedBlock, setInspectedBlock] = useState<TimelineBlock | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddPrefill, setQuickAddPrefill] = useState<{
    day?: string;
    start?: string;
    end?: string;
    mode?: 'choose' | 'commitment' | 'space';
  } | null>(null);
  const [undoToast, setUndoToast] = useState<{
    message: string;
    actionId: string;
    day: string;
    revertStatus: 'DONE' | 'SKIPPED' | 'NOT_APPLICABLE' | 'PENDING';
    confirmedRevision: number | null;
  } | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const [summary, setSummary] = useState<OccasionSummaryPayload | null>(null);
  const [summaryStatus, setSummaryStatus] = useState<'idle' | 'loading' | 'ok' | 'stale' | 'error'>('idle');
  const summaryScopeRef = useRef({ weekStart: '', planId: '', userId: '' });
  const summaryRequestRef = useRef(0);
  const prefetchedWeekRef = useRef<string | null>(null);
  const idlePreloadedRef = useRef(false);

  const syncPending = useCallback(() => {
    setPendingIds(new Set(pendingRef.current));
  }, []);

  const load = useCallback(async () => {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const token = getAccessToken();
      if (!token) {
        await new Promise((resolve) => window.setTimeout(resolve, 300));
        continue;
      }
      const controller = new AbortController();
      const killer = window.setTimeout(() => controller.abort(), 8000);
      try {
        const calendar = await journeyCalendar(token, { signal: controller.signal });
        setData(calendar);
        setError('');
        lastLoadAtRef.current = Date.now();
        lastBrowserDayRef.current = browserCivilDay();
        const [history, entry] = await Promise.all([
          journeyWeeks(token, { signal: controller.signal }).catch(() => [] as { id: string; weekStart: string; note: string | null; snapshot: unknown }[]),
          fetchWeekPlanEntry(token).catch(() => null),
        ]);
        setWeeks(history);
        setWeekEntry(entry?.entry ?? null);
        return;
      } catch (err) {
        if (attempt === 1) {
          setError(friendlyNetworkError(err, 'No pudimos cargar la semana.'));
        }
      } finally {
        window.clearTimeout(killer);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    void load().catch((err: Error) => {
      if (!cancelled) setError(err.message);
    });
    return () => {
      cancelled = true;
      mountedRef.current = false;
    };
  }, [load]);

  useEffect(() => () => {
    if (slideTimer.current !== null) window.clearTimeout(slideTimer.current);
    if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      const stale = Date.now() - lastLoadAtRef.current > 5 * 60 * 1000;
      const dayChanged = browserCivilDay() !== lastBrowserDayRef.current;
      if (stale || dayChanged) void load();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [load]);

  useEffect(() => {
    if (!data?.weekStart || !semanaParam) return;
    setOffset(weekOffsetFromStart(data.weekStart, semanaParam));
  }, [data?.weekStart, semanaParam]);

  useEffect(() => {
    if (!data?.weekStart || !diaParam) return;
    setDay(diaParam);
    setOffset(weekOffsetFromStart(data.weekStart, mondayOf(diaParam)));
    setZoom('day');
  }, [data?.weekStart, diaParam]);

  const viewedWeekForFetch = data?.weekStart ? addDays(data.weekStart, offset * 7) : '';

  useEffect(() => {
    const token = getAccessToken();
    if (!token || !viewedWeekForFetch) return;
    if (prefetchedWeekRef.current === viewedWeekForFetch) {
      prefetchedWeekRef.current = null;
      return;
    }
    const weekForRequest = viewedWeekForFetch;
    let cancelled = false;
    void fetchWeekPlanWeek(token, weekForRequest)
      .then((view) => {
        if (!cancelled && view.weekStart === weekForRequest) setWeekPlanView(view);
      })
      .catch(() => {
        if (!cancelled) setWeekPlanView(null);
      });
    return () => {
      cancelled = true;
    };
  }, [viewedWeekForFetch]);

  // Idle prefetch of editor & inspector chunks after first paint so + Añadir opens without 3G stall
  useEffect(() => {
    if (!data || idlePreloadedRef.current) return;
    idlePreloadedRef.current = true;
    const warm = () => {
      void import('@/components/journey/week-plan/QuickAddSheet');
      void import('@/components/journey/week-plan/BlockInspectorSheet');
    };
    const w = window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(warm, { timeout: 1500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warm, 900);
    return () => window.clearTimeout(timer);
  }, [data]);

  const currentWeek = data?.weekStart ?? '';
  const viewedWeek = currentWeek ? addDays(currentWeek, offset * 7) : '';
  const weekEnd = viewedWeek ? addDays(viewedWeek, 6) : '';
  const days = viewedWeek ? Array.from({ length: 7 }, (_, index) => addDays(viewedWeek, index)) : [];
  const selected = day && days.includes(day) ? day : (data?.today && days.includes(data.today) ? data.today : viewedWeek);
  const futureDay = Boolean(data?.today && selected > data.today);
  const closedWeek = weeks.find((week) => week.weekStart === viewedWeek);
  const weekClosed = Boolean(closedWeek);
  const scopedPlans = planId ? (data?.plans.filter((p) => p.id === planId) ?? []) : (data?.plans ?? []);
  const multipleActivePlans = Boolean(
    data && data.plans.filter((plan) => plan.status === 'ACTIVE' && plan.stage !== 'PAUSED').length > 1,
  );
  const scopedPlanTitle = planId && scopedPlans.length === 1 ? scopedPlans[0]!.title : null;
  const unknownPlan = Boolean(planId && data && scopedPlans.length === 0);
  const activePlans = scopedPlans.filter((plan) => plan.status === 'ACTIVE' && plan.stage !== 'PAUSED');
  const pausedPlan = scopedPlans.find((plan) => String(plan.status) === 'PAUSED' || plan.stage === 'PAUSED') ?? null;
  const draftPlan = scopedPlans.find((plan) => plan.status === 'DRAFT') ?? null;
  const hasOrganizedWeek = Boolean(weekPlanView?.organization && weekPlanView.weekStart === viewedWeek);
  const emptyWeek = Boolean(data && !unknownPlan && activePlans.length === 0 && weeks.length === 0 && !hasOrganizedWeek);
  const liveActions = activePlans.flatMap((plan) =>
    plan.actions
      .filter((action) => actionVisibleInWeek(action, plan.actions, viewedWeek, weekEnd))
      .filter((action) => scheduledInWeek(action, data?.schedules ?? [], viewedWeek, weekEnd))
      .map((action) => ({ ...action, planId: plan.id, planTitle: plan.title, planTerritory: plan.territory })),
  );
  const unfinishedOnce = activePlans.flatMap((plan) => plan.actions
    .filter((action) => action.active !== false && action.occasionsPerWeek == null && action.weekday == null)
    .flatMap((action) => {
      const window = (data?.schedules ?? []).find((row) => row.actionId === action.id && row.kind === 'FLEXIBLE' && row.effectiveTo);
      if (!window?.effectiveTo || !data?.today || window.effectiveTo >= data.today) return [];
      const inWindow = (data?.records ?? []).filter(
        (row) => row.actionId === action.id && row.day >= window.effectiveFrom && row.day <= window.effectiveTo!,
      );
      const done = inWindow.some((row) => row.status === 'DONE');
      if (done) return [];
      const markedNotDone = inWindow.some((row) => row.status === 'SKIPPED');
      return [{ planId: plan.id, title: action.title, markedNotDone }];
    }));
  const frozen = weekClosed ? frozenActions(closedWeek?.snapshot) : [];
  const actions = frozen.length
    ? frozen.map((action) => ({ ...action, domain: null as string | null, pausedAt: null, planId: null as string | null, planTitle: null, planTerritory: null, cue: null, minimumVersion: null }))
    : liveActions;

  const query = useMemo(
    () => buildWeekQuery({ planId, semana: viewedWeek || null }),
    [planId, viewedWeek],
  );

  const summaryScopeKey = useMemo(
    () => `${viewedWeek}|${planId ?? ''}|${user?.id ?? ''}`,
    [viewedWeek, planId, user?.id],
  );

  const loadSummary = useCallback(async (opts?: { afterMark?: boolean }) => {
    const token = getAccessToken();
    if (!token || !viewedWeek) return;
    const scope = { weekStart: viewedWeek, planId: planId ?? '', userId: user?.id ?? '' };
    const sameScope = summaryScopeRef.current.weekStart === scope.weekStart
      && summaryScopeRef.current.planId === scope.planId
      && summaryScopeRef.current.userId === scope.userId;
    if (!sameScope) {
      setSummary(null);
      setSummaryStatus('loading');
    } else if (opts?.afterMark) {
      setSummaryStatus((prev) => (prev === 'ok' || prev === 'stale' ? 'stale' : prev));
    } else if (!summaryScopeRef.current.weekStart) {
      setSummaryStatus('loading');
    }
    const requestId = summaryRequestRef.current + 1;
    summaryRequestRef.current = requestId;
    const scopeKeyAtCall = `${viewedWeek}|${planId ?? ''}|${user?.id ?? ''}`;
    try {
      const payload = await fetchOccasionSummary(token, viewedWeek, planId);
      if (summaryRequestRef.current !== requestId) return;
      if (scopeKeyAtCall !== `${viewedWeek}|${planId ?? ''}|${user?.id ?? ''}`) return;
      setSummary(payload);
      summaryScopeRef.current = scope;
      setSummaryStatus('ok');
    } catch {
      if (summaryRequestRef.current !== requestId) return;
      if (scopeKeyAtCall !== `${viewedWeek}|${planId ?? ''}|${user?.id ?? ''}`) return;
      setSummaryStatus((prev) => (sameScope && prev === 'ok' ? 'stale' : 'error'));
    }
  }, [viewedWeek, planId, user?.id]);

  useEffect(() => {
    if (
      summaryScopeRef.current.weekStart === viewedWeek
      && summaryScopeRef.current.planId === (planId ?? '')
      && summaryScopeRef.current.userId === (user?.id ?? '')
      && summaryStatus === 'ok'
    ) {
      return;
    }
    summaryScopeRef.current = { weekStart: '', planId: '', userId: '' };
    setSummary(null);
    setSummaryStatus('loading');
    void loadSummary();
  }, [summaryScopeKey, loadSummary]);

  const hideRegistrableIds = useMemo(
    () => new Set(weekPlanView?.registrableActionIds ?? []),
    [weekPlanView?.registrableActionIds],
  );

  const organizedAgenda = useMemo(() => {
    if (!weekPlanView?.organization || weekPlanView.weekStart !== viewedWeek) return [];
    return buildWeekAgenda(
      weekPlanView.organization.payload,
      weekPlanView.weekStart,
      weekPlanView.today,
      weekPlanView.catalog,
      weekPlanView.previousWeekPayload,
      { hideRegistrableActionIds: hideRegistrableIds },
    );
  }, [weekPlanView, viewedWeek, hideRegistrableIds]);

  const showOrganizeLink = Boolean(
    weekEntry
    && data
    && viewedWeek === weekEntry.currentWeekStart
    && (weekEntry.primaryEntry === 'organize' || weekEntry.primaryEntry === 'resume_draft'),
  );

  const weekOrganizeBanner = useMemo(() => {
    if (!weekEntry || !data || viewedWeek !== weekEntry.currentWeekStart) return null;
    if (weekEntry.primaryEntry === 'resume_draft') {
      return { body: 'Dejaste la organización de esta semana sin confirmar.', href: '/semana/organizar', label: 'Retomar' };
    }
    if (weekEntry.primaryEntry === 'organize') {
      return null;
    }
    if (weekEntry.primaryEntry === 'review_organization') {
      const due = weekEntry.reviewDueWeekStarts[0] ?? viewedWeek;
      return {
        body: 'Ya puedes mirar cómo te resultó la organización.',
        href: `/semana/organizacion?semana=${due}`,
        label: 'Revisar organización',
      };
    }
    return null;
  }, [weekEntry, data, viewedWeek]);

  const syncWeek = useCallback(
    (nextOffset: number) => {
      if (!data?.weekStart) return;
      const nextStart = addDays(data.weekStart, nextOffset * 7);
      setOffset(nextOffset);
      setDay(null);
      router.replace(`/semana${buildWeekQuery({ planId, semana: nextStart })}`, { scroll: false });
    },
    [data?.weekStart, planId, router],
  );

  function clearRowError(actionId: string, day: string) {
    const key = recordRowKey(actionId, day);
    setRowErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function setRowError(actionId: string, day: string, message: string) {
    const key = recordRowKey(actionId, day);
    setRowErrors((current) => ({ ...current, [key]: message }));
  }

  async function mark(
    actionId: string,
    status: 'DONE' | 'SKIPPED' | 'NOT_APPLICABLE' | 'PENDING',
    opts?: { expectedRevisionOverride?: number | null; suppressUndo?: boolean; targetDay?: string },
  ) {
    const token = getAccessToken();
    const day = opts?.targetDay ?? selected;
    if (!token || !day || weekClosed || !data || futureDay) return;
    if (pendingRef.current.has(actionId)) return;
    const userId = user?.id ?? null;
    const actionTitle = actions.find((row) => row.id === actionId)?.title ?? 'esta acción';
    clearRowError(actionId, day);
    pendingRef.current.add(actionId);
    syncPending();
    const prior = data.records.find((item) => item.actionId === actionId && item.day === day);
    const priorStatus = (prior?.status === 'DONE' || prior?.status === 'SKIPPED' || prior?.status === 'NOT_APPLICABLE' || prior?.status === 'PENDING')
      ? prior.status
      : 'PENDING';
    const expectedRevision = opts?.expectedRevisionOverride !== undefined
      ? opts.expectedRevisionOverride
      : (prior && typeof prior.revision === 'number' ? prior.revision : null);
    try {
      const row = await saveRecord(token, {
        actionId,
        day,
        status,
        expectedRevision,
      });
      if (!mountedRef.current || (user?.id ?? null) !== userId) return;
      if (isRecordRow(row)) {
        setData((current) => (current ? { ...current, records: applyRecordRow(current.records, row, day) } : current));
        if (!opts?.suppressUndo) {
          if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
          setUndoToast({
            message: status === 'DONE' ? `«${actionTitle}» marcada como hecha.` : `«${actionTitle}» actualizada.`,
            actionId,
            day,
            revertStatus: priorStatus,
            confirmedRevision: typeof row.revision === 'number' ? row.revision : null,
          });
          undoTimerRef.current = window.setTimeout(() => {
            if (mountedRef.current) setUndoToast(null);
          }, 6000);
        } else {
          setUndoToast(null);
        }
      }
      void loadSummary({ afterMark: true });
    } catch (err) {
      if (!mountedRef.current || (user?.id ?? null) !== userId) return;
      const message = friendlyNetworkError(err, `No pudimos guardar «${actionTitle}». Inténtalo nuevamente.`);
      if (businessReload(err)) {
        await load();
      }
      setRowError(actionId, day, message);
      setUndoToast(null);
    } finally {
      pendingRef.current.delete(actionId);
      if (mountedRef.current) syncPending();
    }
  }

  async function saveNote(actionId: string, text: string): Promise<boolean> {
    const token = getAccessToken();
    if (!token || !selected || weekClosed || !data || futureDay) return false;
    if (pendingRef.current.has(actionId)) return false;
    const day = selected;
    const userId = user?.id ?? null;
    const current = data.records.find((item) => item.actionId === actionId && item.day === day);
    const currentStatus = current?.status;
    const status = (currentStatus === 'DONE' || currentStatus === 'SKIPPED' || currentStatus === 'NOT_APPLICABLE' || currentStatus === 'PENDING')
      ? currentStatus
      : 'PENDING';
    clearRowError(actionId, day);
    pendingRef.current.add(actionId);
    syncPending();
    try {
      const row = await saveRecord(token, {
        actionId,
        day,
        status,
        note: text,
        expectedRevision: current && typeof current.revision === 'number' ? current.revision : null,
      });
      if (!mountedRef.current || (user?.id ?? null) !== userId) return false;
      if (isRecordRow(row)) {
        setData((current) => (current ? { ...current, records: applyRecordRow(current.records, row, day) } : current));
      }
      return true;
    } catch (err) {
      if (!mountedRef.current || (user?.id ?? null) !== userId) return false;
      const message = friendlyNetworkError(err, 'No pudimos guardar la nota. Inténtalo nuevamente.');
      if (businessReload(err)) {
        await load();
      }
      setRowError(actionId, day, message);
      return false;
    } finally {
      pendingRef.current.delete(actionId);
      if (mountedRef.current) syncPending();
    }
  }

  const visibleActionIds = useMemo(() => new Set(actions.map((row) => row.id)), [actions]);

  const actionOrderRef = useRef<string[]>([]);

  const displayActions = useMemo(() => {
    const list = [...actions].filter((action) => !selected || !data || belongsOnDay(
      action,
      [],
      data.schedules ?? [],
      data.records,
      selected,
      data.today,
    ));
    const freezeOrder = pendingIds.size > 0 && actionOrderRef.current.length === list.length;
    if (freezeOrder) {
      const order = actionOrderRef.current;
      return list.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    }
    const pendingRank = (actionId: string) => {
      if (weekClosed || futureDay || !selected || !data) return 1;
      const live = data.records.find((item) => item.actionId === actionId && item.day === selected);
      const status = live?.status ?? null;
      return status == null || status === 'PENDING' ? 0 : 1;
    };
    const orderIndex = new Map(actions.map((row, index) => [row.id, index]));
    const sorted = list.sort((a, b) => {
      const diff = pendingRank(a.id) - pendingRank(b.id);
      if (diff !== 0) return diff;
      return (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0);
    });
    actionOrderRef.current = sorted.map((row) => row.id);
    return sorted;
  }, [actions, data, futureDay, pendingIds.size, selected, weekClosed]);

  const primaryActionId = useMemo(() => {
    if (weekClosed || futureDay || !selected || !data) return null;
    const row = displayActions.find((action) => {
      const live = data.records.find((item) => item.actionId === action.id && item.day === selected);
      const status = live?.status ?? null;
      return status == null || status === 'PENDING';
    });
    return row?.id ?? null;
  }, [displayActions, data, futureDay, selected, weekClosed]);

  const planReviewLink = useMemo(() => {
    if (!viewedWeek || emptyWeek || (activePlans.length === 0 && weeks.length === 0)) return null;
    const href = `/semana/revision${query}`;
    if (weekClosed) return { href, status: 'Esta semana ya está cerrada.' };
    return { href, status: '' };
  }, [activePlans.length, emptyWeek, query, viewedWeek, weekClosed, weeks.length]);

  const organizationReviewLink = useMemo(() => {
    if (!weekEntry || viewedWeek !== weekEntry.currentWeekStart) return null;
    if (weekEntry.primaryEntry === 'review_organization') {
      const due = weekEntry.reviewDueWeekStarts.includes(viewedWeek)
        ? viewedWeek
        : weekEntry.reviewDueWeekStarts[0];
      if (!due) return null;
      return {
        href: `/semana/organizacion?semana=${due}`,
        status: 'Pendiente',
      };
    }
    return null;
  }, [viewedWeek, weekEntry]);

  function titlesOn(date: string): string[] {
    if (!data) return [];
    const titles: string[] = [];
    for (const plan of activePlans) {
      for (const action of plan.actions) {
        if (belongsOnDay(action, plan.actions, data.schedules ?? [], data.records, date, data.today)) {
          titles.push(action.title);
        }
      }
    }
    return titles;
  }

  function playSlide(direction: -1 | 1) {
    setSlide(direction);
    setSlideToken((value) => value + 1);
    if (slideTimer.current !== null) window.clearTimeout(slideTimer.current);
    slideTimer.current = window.setTimeout(() => {
      slideTimer.current = null;
      if (mountedRef.current) setSlide(0);
    }, 220);
  }

  function stepWeek(nextOffset: number) {
    if (!data?.weekStart || nextOffset === offset) return;
    playSlide(nextOffset > offset ? 1 : -1);
    syncWeek(nextOffset);
  }

  function moveCalendar(direction: -1 | 1) {
    if (!data?.weekStart) return;
    playSlide(direction);
    if (zoom === 'week') {
      setOffset((value) => value + direction);
      return;
    }
    const anchor = selected || viewedWeek;
    const next = zoom === 'month'
      ? new Date(Date.UTC(civil(anchor).getUTCFullYear(), civil(anchor).getUTCMonth() + direction, 1)).toISOString().slice(0, 10)
      : addDays(anchor, direction);
    setDay(next);
    setOffset(weekOffsetFromStart(data.weekStart, mondayOf(next)));
  }

  function chooseZoom(level: 'month' | 'week' | 'day') {
    setZoom(level);
    if (level !== 'day') return;
    window.requestAnimationFrame(() => {
      const node = dateRef.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      const tab = document.querySelector('.mk-bottom-tabs');
      const limit = tab ? tab.getBoundingClientRect().top : window.innerHeight;
      const visible = rect.top >= 0 && rect.bottom <= limit;
      if (!visible) node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }

  const nowMin = useDayClock(data?.today, data?.timezone, horaParam);

  const reloadWeekPlan = useCallback(() => {
    const token = getAccessToken();
    if (!token || !viewedWeekForFetch) return;
    void fetchWeekPlanWeek(token, viewedWeekForFetch)
      .then((view) => {
        if (view.weekStart === viewedWeekForFetch) setWeekPlanView(view);
      })
      .catch(() => {});
  }, [viewedWeekForFetch]);

  const minutesByActionId = useMemo(() => {
    const map = new Map<string, number | null>();
    for (const item of weekPlanView?.catalog?.available ?? []) {
      map.set(item.actionId, item.minutesPerOccasion);
    }
    return map;
  }, [weekPlanView?.catalog?.available]);

  const selectedAgendaDay = useMemo(
    () => organizedAgenda.find((row) => row.day === selected) ?? null,
    [organizedAgenda, selected],
  );

  const planActionContexts: PlanActionContext[] = useMemo(
    () =>
      displayActions.map((action) => {
        const live = data?.records.find((item) => item.actionId === action.id && item.day === selected);
        const frozenRecord = 'records' in action ? action.records.find((item) => item.day === selected) : undefined;
        const record = weekClosed ? frozenRecord : live;
        const readOnly = weekClosed || futureDay;
        const disabledReason = weekClosed
          ? 'Esta semana ya está cerrada.'
          : futureDay
            ? 'Podrás anotarla ese día.'
            : undefined;
        const rowKey = recordRowKey(action.id, selected);
        return {
          id: action.id,
          planId: action.planId ?? null,
          title: action.title,
          doneWhen: action.doneWhen,
          cue: action.cue ?? null,
          minimumVersion: action.minimumVersion ?? null,
          planTitle: action.planTitle ?? null,
          planTerritory: 'planTerritory' in action ? action.planTerritory ?? null : null,
          status: record?.status ?? null,
          note: !weekClosed && live?.note ? live.note : null,
          resultNote: frozenRecord && 'resultNote' in frozenRecord ? frozenRecord.resultNote : null,
          busy: pendingIds.has(action.id),
          error: rowErrors[rowKey] ?? null,
          readOnly,
          disabledReason,
        };
      }),
    [displayActions, data?.records, selected, weekClosed, futureDay, pendingIds, rowErrors],
  );

  const dayTimeline = useMemo(
    () =>
      buildDayTimeline({
        dayIso: selected,
        isToday: isClockToday(selected, data?.today),
        nowMin,
        agendaDay: selectedAgendaDay,
        planActions: planActionContexts,
        weekPayload: weekPlanView?.organization?.payload ?? null,
        minutesPerOccasionByActionId: minutesByActionId,
      }),
    [selected, data?.today, nowMin, selectedAgendaDay, planActionContexts, weekPlanView?.organization?.payload, minutesByActionId],
  );

  const timedActionIds = useMemo(
    () => new Set(dayTimeline.timed.filter((b) => b.planAction).map((b) => b.planAction!.id)),
    [dayTimeline.timed],
  );

  const flexibleDisplayActions = useMemo(
    () => displayActions.filter((action) => !timedActionIds.has(action.id)),
    [displayActions, timedActionIds],
  );

  const handleInspectGridBlock = useCallback((gridBlock: GridLaidOutBlock) => {
    setDay(gridBlock.day);
    setInspectedBlock({
      id: gridBlock.id,
      sourceId: gridBlock.sourceId,
      label: gridBlock.label,
      category: categoryForKind(gridBlock.kind, gridBlock.label),
      rawKind: gridBlock.kind,
      start: gridBlock.start,
      end: gridBlock.end,
      startMin: null,
      endMin: null,
      durationMin: gridBlock.durationMin,
      fromPreviousDay: gridBlock.fromBeforeGrid,
      overlapWith: gridBlock.overlapWith,
      phase: null,
    });
  }, []);

  const openQuickAddWith = useCallback((prefill?: { day?: string; start?: string; end?: string; mode?: 'choose' | 'commitment' | 'space' }) => {
    setQuickAddPrefill(prefill ?? null);
    setQuickAddOpen(true);
  }, []);

  const handleMoveGridBlock = useCallback(
    async (gridBlock: GridLaidOutBlock, targetDay: string, newStart: string, newEnd: string) => {
      const token = getAccessToken();
      const org = weekPlanView?.organization;
      if (!token || !org || !weekPlanView || weekClosed) return;
      const payload = normalizePayload(org.payload);
      const matched = (payload.commitments ?? []).find((c) => c.id === gridBlock.sourceId);
      if (!matched) return;
      const originWd = isoWeekday(gridBlock.day);
      const targetWd = isoWeekday(targetDay);
      const prevExceptions = matched.exceptions ?? [];
      const nextExceptions: CommitmentException[] = prevExceptions.filter(
        (ex) => ex.day !== originWd && ex.day !== targetWd,
      );
      if (targetWd !== originWd && matched.days.includes(originWd)) {
        nextExceptions.push({ day: originWd, kind: 'SKIP' });
      }
      nextExceptions.push({
        day: targetWd,
        kind: 'OVERRIDE',
        label: gridBlock.label,
        time: { kind: 'AT', start: newStart, end: newEnd },
      });
      nextExceptions.sort((a, b) => a.day - b.day);
      const nextCommitments = (payload.commitments ?? []).map((c) =>
        c.id === matched.id ? { ...c, exceptions: nextExceptions } : c,
      );
      try {
        const nextView = await saveWeekOrganization(token, weekPlanView.weekStart, {
          expectedRevision: org.revision,
          commitments: nextCommitments,
        });
        setWeekPlanView(nextView);
      } catch (err) {
        if (err instanceof WeekPlanStaleError) {
          reloadWeekPlan();
        }
        throw err;
      }
    },
    [weekPlanView, weekClosed, reloadWeekPlan],
  );

  if (!data && !error) {
    return (
      <div className="mk-week-wrap">
        <MemberLoading label="Cargando tu semana" lines={2} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mk-week-wrap">
        <MemberNote
          tone="error"
          actions={(
            <Button
              variant="primary"
              onClick={() => {
                setError('');
                void load();
              }}
            >
              Reintentar
            </Button>
          )}
        >
          <p>{error}</p>
        </MemberNote>
      </div>
    );
  }

  return (
    <WeekScreenShell
      view="actions"
      viewedWeek={viewedWeek}
      weekEnd={weekEnd}
      query={query}
      offset={offset}
      showOrganizeLink={showOrganizeLink}
      onAdd={!weekClosed ? () => openQuickAddWith({ day: selected || data.today }) : undefined}
      onPrevWeek={() => stepWeek(offset - 1)}
      onNextWeek={() => stepWeek(offset + 1)}
      onToday={() => stepWeek(0)}
    >
      {error ? (
        <MemberNote tone="error">
          <p>{error}</p>
        </MemberNote>
      ) : null}
      {unknownPlan ? <p role="status">No encontramos ese plan en tu cuenta.</p> : null}
      {pausedPlan && !hasOrganizedWeek ? (
        <MemberNote
          tone="warning"
          actions={<ButtonLink variant="ghost" href={`/planes/${pausedPlan.id}`}>Ver el plan en pausa</ButtonLink>}
        >
          <p>El plan «{pausedPlan.title}» está en pausa. No tiene acciones previstas esta semana.</p>
        </MemberNote>
      ) : null}
      {emptyWeek && !pausedPlan ? (
        <section className="mk-mx-next">
          {organizationReviewLink ? (
            <>
              <p className="mk-mx-next__body">
                {CALENDAR_EMPTY_ORG_READY_NO_PLAN}
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '12px' }}>
                <ButtonLink variant="primary" href={organizationReviewLink.href}>
                  Revisar organización
                </ButtonLink>
                {draftPlan ? (
                  <ButtonLink variant="secondary" href={`/disenar/${draftPlan.id}`}>
                    Continuar mi plan
                  </ButtonLink>
                ) : (
                  <ButtonLink variant="secondary" href="/disenar">
                    Elegir un cambio
                  </ButtonLink>
                )}
              </div>
            </>
          ) : weekEntry?.currentWeekOrganized ? (
            <>
              <p className="mk-mx-next__body">
                {CALENDAR_EMPTY_ORG_CONFIRMED_NO_PLAN}
              </p>
              {draftPlan ? (
                <ButtonLink variant="secondary" href={`/disenar/${draftPlan.id}`}>
                  Continuar mi plan
                </ButtonLink>
              ) : (
                <ButtonLink variant="secondary" href="/disenar">
                  Elegir un cambio
                </ButtonLink>
              )}
            </>
          ) : (
            <>
              <p className="mk-mx-next__body">
                Todavía no tienes bloques organizados para esta semana. Puedes empezar organizando tu semana o añadir un compromiso directamente.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '12px' }}>
                <ButtonLink
                  variant="primary"
                  href={`/semana/organizar${viewedWeek ? `?week=${encodeURIComponent(viewedWeek)}` : ''}`}
                >
                  Organizar mi semana
                </ButtonLink>
                {draftPlan ? (
                  <ButtonLink variant="secondary" href={`/disenar/${draftPlan.id}`}>
                    Continuar mi plan
                  </ButtonLink>
                ) : (
                  <ButtonLink variant="secondary" href="/disenar">
                    Crear un plan
                  </ButtonLink>
                )}
              </div>
            </>
          )}
        </section>
      ) : null}
      {emptyWeek && pausedPlan && organizationReviewLink ? (
        <WeekReviewAccess
          planReview={null}
          organizationReview={organizationReviewLink}
        />
      ) : null}
      {emptyWeek && weekPlanView?.organization && weekPlanView.weekStart === viewedWeek ? (
        <WeekOrganizedPanel
          view={weekPlanView}
          selectedDay={selected || data.today}
          hideActionIds={hideRegistrableIds}
          layout="disclosure"
        />
      ) : null}

      {data && !unknownPlan ? (
        <>
          <div
            className="mk-cal-stage"
            data-slide={slide === 0 ? undefined : slide > 0 ? 'next' : 'prev'}
            onTouchStart={(event) => {
              const point = event.changedTouches[0];
              touchRef.current = point ? { x: point.clientX, y: point.clientY } : null;
            }}
            onTouchEnd={(event) => {
              const start = touchRef.current;
              const point = event.changedTouches[0];
              touchRef.current = null;
              if (!start || !point) return;
              const dx = point.clientX - start.x;
              const dy = point.clientY - start.y;
              if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy)) return;
              moveCalendar(dx < 0 ? 1 : -1);
            }}
          >
          <div className={cal.head}>
            <div className={cal.date} ref={dateRef}>
              <MotionLabel
                selected={selected}
                today={data.today}
                actionCount={displayActions.length}
                zoom={zoom}
              />
            </div>
            <div className={cal.zoom} role="group" aria-label="Alcance del calendario">
              {(['month', 'week', 'day'] as const).map((level) => (
                <Button
                  key={level}
                  variant="ghost"
                  className={zoom === level ? `${cal.zoomBtn} ${cal.zoomBtnActive}` : cal.zoomBtn}
                  aria-pressed={zoom === level}
                  onClick={() => chooseZoom(level)}
                >
                  {level === 'month' ? 'Mes' : level === 'week' ? 'Semana' : 'Día'}
                </Button>
              ))}
            </div>
          </div>
          <div
            key={slideToken}
            className="mk-cal-pane"
            data-slide={slide === 0 ? undefined : slide > 0 ? 'next' : 'prev'}
          >
          <div
            className={`${weekDays.days} ${zoom === 'week' && weekLayout === 'grid' && organizedAgenda.length === 7 ? 'mk-cal-days--hide-desktop' : ''}`}
            role="group"
            aria-label="Días de la semana"
          >
            {days.map((date) => {
              const selectedDay = date === selected;
              const today = isClockToday(date, data?.today);
              const orgDay = organizedAgenda.find((row) => row.day === date);
              const marked = dayHasMark(data, date, visibleActionIds)
                || Boolean(orgDay && (orgDay.timed.length > 0 || orgDay.untimed.length > 0));
              return (
                <button
                  key={date}
                  type="button"
                  className={[weekDays.day, selectedDay ? weekDays.selected : '', today ? weekDays.today : ''].filter(Boolean).join(' ')}
                  aria-pressed={selectedDay}
                  aria-label={`${weekdayShort(date)} ${formatDay(date)}, ${weekdayLabel(date)}${today ? ', hoy' : ''}`}
                  onClick={() => {
                    setDay(date);
                    setZoom('day');
                  }}
                >
                  <span className={weekDays.letter}>{weekdayShort(date)}</span>{' '}
                  <strong className={weekDays.num}>{formatDay(date)}</strong>
                  <span
                    className={[weekDays.dot, today ? '' : marked ? weekDays.dotSoft : weekDays.dotEmpty].filter(Boolean).join(' ')}
                    aria-hidden
                  />
                </button>
              );
            })}
          </div>

          {zoom === 'day' ? (
          <>
          {selected !== data.today ? (
            <Button
              variant="ghost"
              onClick={() => {
                setDay(data.today);
                setOffset(weekOffsetFromStart(data.weekStart, mondayOf(data.today)));
                setZoom('day');
              }}
            >
              Volver a hoy
            </Button>
          ) : null}

          {hasOrganizedWeek ? (
            <DayTimeline
              dayIso={selected}
              isToday={isClockToday(selected, data.today)}
              nowMin={nowMin}
              timeline={dayTimeline}
              agendaDay={selectedAgendaDay}
              weekPlanView={weekPlanView}
              summary={!weekClosed && activePlans.length > 0 ? summary : null}
              multipleActivePlans={multipleActivePlans}
              onInspectBlock={(block) => setInspectedBlock(block)}
              onQuickToggleAction={(actionId, nextStatus) => void mark(actionId, nextStatus)}
              onAddInSlot={!weekClosed ? (slotStart, slotEnd) => openQuickAddWith({ day: selected, start: slotStart, end: slotEnd }) : undefined}
            />
          ) : null}

          <div className="mk-week-actions">
            {planId && scopedPlanTitle && multipleActivePlans ? (
              <p className="mk-week-scope">
                Mostrando «{scopedPlanTitle}».{' '}
                <Link className="mk-mx__textlink" href={`/semana${buildWeekQuery({ semana: viewedWeek })}`}>
                  Ver todas las acciones
                </Link>
              </p>
            ) : null}
            {weekClosed ? (
              <>
                <p className="mk-mx-next__body">Esta semana ya está cerrada. Lo anotado se mantiene.</p>
                {snapshotOutcomes(closedWeek?.snapshot).map((item) => (
                  <p key={item.id} className="mk-mx-next__meta">Resultado de esa semana: {item.outcome}</p>
                ))}
              </>
            ) : null}
            {displayActions.length === 0 && !emptyWeek && !hasOrganizedWeek ? (
              <p className="mk-week-empty">No hay acciones previstas para este día.</p>
            ) : null}
            {displayActions.length > 0 && primaryActionId == null && !weekClosed && !futureDay ? (
              <p className={cal.settledLine}>
                <AppIcon name="check" size={16} aria-hidden />
                <span>Este día no tiene acciones pendientes.</span>
              </p>
            ) : null}
            {flexibleDisplayActions.map((action) => {
              const live = data?.records.find((item) => item.actionId === action.id && item.day === selected);
              const frozenRecord = 'records' in action ? action.records.find((item) => item.day === selected) : undefined;
              const record = weekClosed ? frozenRecord : live;
              const readOnly = weekClosed || futureDay;
              const disabledReason = weekClosed
                ? 'Esta semana ya está cerrada.'
                : futureDay
                  ? 'Podrás anotarla ese día.'
                  : undefined;
              const rowKey = recordRowKey(action.id, selected);
              const emphasis = !readOnly && action.id === primaryActionId ? 'primary' : 'quiet';
              const territory = 'planTerritory' in action ? action.planTerritory ?? null : null;
              return (
                <TaskRow
                  key={action.id}
                  title={action.title}
                  detail={action.doneWhen}
                  when={minutesByActionId.get(action.id) ? `${minutesByActionId.get(action.id)} min` : undefined}
                  cue={action.cue ?? undefined}
                  minimum={action.minimumVersion ?? undefined}
                  context={action.planTitle ?? undefined}
                  planHref={action.planId ? `/planes/${action.planId}` : undefined}
                  territory={territory}
                  status={record?.status ?? null}
                  note={!weekClosed && live?.note ? live.note : null}
                  emphasis={emphasis}
                  disabled={readOnly}
                  disabledReason={disabledReason}
                  busy={pendingIds.has(action.id)}
                  error={rowErrors[rowKey] ?? null}
                  onSaveNote={readOnly ? undefined : (text) => saveNote(action.id, text)}
                  onStatus={(status) => mark(action.id, status)}
                />
              );
            })}
            {weekClosed && actions.map((action) => {
              const frozenRecord = 'records' in action ? action.records.find((item) => item.day === selected) : undefined;
              const note = frozenRecord && 'resultNote' in frozenRecord ? frozenRecord.resultNote : null;
              return note ? <p key={`${action.id}-note`} className="mk-mx-next__meta">Resultado: {note}</p> : null;
            })}
            {!weekClosed && activePlans.length === 1 && activePlans[0]?.outcome?.trim() ? (
              <details className="mk-week-outcome">
                <summary className="mk-week-outcome__summary">Resultado del plan</summary>
                <p className="mk-week-outcome__body">{activePlans[0]!.outcome}</p>
              </details>
            ) : null}
          </div>
          </>
          ) : null}

          {zoom === 'month' ? (
            <>
              <div className="mk-cal-months">
                {[-1, 0, 1].map((shift) => {
                  const anchor = new Date(Date.UTC(
                    civil(selected || viewedWeek).getUTCFullYear(),
                    civil(selected || viewedWeek).getUTCMonth() + shift,
                    1,
                  )).toISOString().slice(0, 10);
                  const label = `${['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][civil(anchor).getUTCMonth()]} ${civil(anchor).getUTCFullYear()}`;
                  return (
                    <section key={anchor} className="mk-cal-month-block" data-current={shift === 0 ? 'true' : undefined}>
                      <h2 className="mk-cal-month-block__title">{label}</h2>
                      <div className="mk-cal-month" role="group" aria-label={label}>
                        {['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'].map((name) => (
                          <span key={name} className="mk-cal-month__label">{name}</span>
                        ))}
                        {monthCells(anchor).map((cell) => {
                          const today = isClockToday(cell.date, data?.today);
                          const selectedDay = cell.date === selected;
                          const marks = titlesOn(cell.date);
                          const orgDay = organizedAgenda.find((row) => row.day === cell.date);
                          const hasOrgBlocks = Boolean(orgDay && (orgDay.timed.length > 0 || orgDay.untimed.length > 0));
                          const isReviewDay = weekPlanView?.organization?.reviewAt === cell.date;
                          const done = marks.filter(() => {
                            const record = data?.records.find((row) => row.day === cell.date && row.status === 'DONE');
                            return Boolean(record) && marks.length > 0;
                          });
                          const dotCount = Math.min(3, marks.length + (hasOrgBlocks && marks.length === 0 ? 1 : 0) + (isReviewDay ? 1 : 0));
                          const extraLabel = [
                            today ? 'hoy' : '',
                            marks.length ? `${marks.length} ${marks.length === 1 ? 'acción' : 'acciones'}` : '',
                            hasOrgBlocks ? 'con bloques organizados' : '',
                            isReviewDay ? 'revisión programada' : '',
                          ].filter(Boolean).join(', ');
                          return (
                            <button
                              key={cell.date}
                              type="button"
                              className={[
                                'mk-cal-month__day',
                                cell.inMonth ? '' : 'is-outside',
                                today ? 'is-today' : '',
                                selectedDay ? 'is-selected' : '',
                              ].filter(Boolean).join(' ')}
                              aria-label={`${weekdayLabel(cell.date)} ${formatDay(cell.date)}${extraLabel ? `, ${extraLabel}` : ''}`}
                              aria-pressed={selectedDay}
                              onClick={() => {
                                if (!data?.weekStart) return;
                                setOffset(weekOffsetFromStart(data.weekStart, mondayOf(cell.date)));
                                setDay(cell.date);
                                setZoom('day');
                              }}
                            >
                              <span className="mk-cal-month__num">{formatDay(cell.date)}</span>
                              <span className="mk-cal-month__dots" aria-hidden>
                                {Array.from({ length: dotCount }, (_, index) => (
                                  <i key={index} className={index === 0 && done.length === marks.length && marks.length > 0 ? 'is-done' : undefined} />
                                ))}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
              <ul className="mk-cal-legend">
                <li><i className="is-pending" /> Por hacer</li>
                <li><i className="is-done" /> Hecha</li>
                <li><i className="is-today" /> Hoy</li>
              </ul>
              {selected ? (
                <div className={cal.monthActionBar} role="region" aria-label="Acciones del día seleccionado">
                  <span className={cal.monthActionLabel}>
                    {civilDayLabel(selected) ?? selected}
                  </span>
                  <div className={cal.monthActionBtns}>
                    <Button variant="secondary" onClick={() => setZoom('day')}>
                      Ver día
                    </Button>
                    {!weekClosed ? (
                      <Button
                        variant="primary"
                        onClick={() => openQuickAddWith({ day: selected })}
                      >
                        Añadir actividad
                      </Button>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </>
          ) : null}

          {zoom === 'week' ? (
            <>
              {organizedAgenda.length === 7 ? (
                <div className="mk-cal-week-switch" role="group" aria-label="Formato de vista semanal">
                  <Button
                    variant={weekLayout === 'grid' ? 'secondary' : 'ghost'}
                    aria-pressed={weekLayout === 'grid'}
                    onClick={() => setWeekLayout('grid')}
                  >
                    Cuadrícula horaria
                  </Button>
                  <Button
                    variant={weekLayout === 'list' ? 'secondary' : 'ghost'}
                    aria-pressed={weekLayout === 'list'}
                    onClick={() => setWeekLayout('list')}
                  >
                    Lista
                  </Button>
                </div>
              ) : null}

              {organizedAgenda.length === 7 && weekLayout === 'grid' ? (
                <div className="mk-cal-timegrid-desktop">
                  <WeekTimeGrid
                    days={organizedAgenda}
                    today={data.today}
                    selectedDay={selected}
                    nowMin={nowMin}
                    weekClosed={weekClosed}
                    planTitlesByDay={Object.fromEntries(days.map((date) => [date, titlesOn(date)]))}
                    onSelectDay={(isoDay) => {
                      setDay(isoDay);
                      setZoom('day');
                    }}
                    onInspectBlock={handleInspectGridBlock}
                    onCreateAtSlot={!weekClosed ? (dayIso, slotStart, slotEnd) => openQuickAddWith({ day: dayIso, start: slotStart, end: slotEnd }) : undefined}
                    onMoveBlock={!weekClosed ? handleMoveGridBlock : undefined}
                  />
                </div>
              ) : null}

              <div className={organizedAgenda.length === 7 && weekLayout === 'grid' ? 'mk-cal-week--mobile-fallback' : undefined}>
                <MobileWeekOverview
                  days={days}
                  today={data.today}
                  selectedDay={selected}
                  organizedAgenda={organizedAgenda}
                  planTitlesByDay={Object.fromEntries(days.map((date) => [date, titlesOn(date)]))}
                  onSelectDay={(isoDay) => {
                    setDay(isoDay);
                    setZoom('day');
                  }}
                />
              </div>
            </>
          ) : null}

          </div>
          </div>

          {pausedPlan && hasOrganizedWeek ? (
            <MemberNote
              tone="warning"
              actions={<ButtonLink variant="ghost" href={`/planes/${pausedPlan.id}`}>Ver el plan en pausa</ButtonLink>}
            >
              <p>El plan «{pausedPlan.title}» está en pausa. No tiene acciones previstas esta semana.</p>
            </MemberNote>
          ) : null}

          {!emptyWeek && !weekClosed && activePlans.length > 0 && !hasOrganizedWeek ? (
            <WeekExecutionSummary
              data={summary}
              status={summaryStatus === 'idle' ? 'loading' : summaryStatus}
              onRetry={() => void loadSummary()}
            />
          ) : null}

          {!emptyWeek ? (
            <WeekReviewAccess
              planReview={planReviewLink}
              organizationReview={organizationReviewLink}
            />
          ) : null}

          {weekOrganizeBanner && !organizationReviewLink ? (
            <MemberNote
              tone="info"
              actions={(
                <ButtonLink variant="ghost" href={weekOrganizeBanner.href}>
                  {weekOrganizeBanner.label}
                </ButtonLink>
              )}
            >
              <p>{weekOrganizeBanner.body}</p>
            </MemberNote>
          ) : null}
          {weekPlanView?.openDraft && viewedWeek === weekPlanView.weekStart ? (
            <MemberNote
              tone="info"
              actions={<ButtonLink variant="ghost" href="/semana/organizar">Retomar</ButtonLink>}
            >
              <p>Dejaste la organización de esta semana sin confirmar.</p>
            </MemberNote>
          ) : null}
          {unfinishedOnce.length ? (
            <MemberNote
              tone="info"
              actions={(
                <ButtonLink
                  variant="ghost"
                  href={`/semana/revision${buildWeekQuery({ planId: unfinishedOnce[0]!.planId, semana: viewedWeek })}`}
                >
                  Decidir en la revisión
                </ButtonLink>
              )}
            >
              <p>
                {unfinishedOnce.length === 1
                  ? unfinishedOnce[0]!.markedNotDone
                    ? `La tarea «${unfinishedOnce[0]!.title}» quedó marcada como omitida.`
                    : `«${unfinishedOnce[0]!.title}» quedó sin anotar esa semana.`
                  : `Tienes ${unfinishedOnce.length} tareas pendientes de revisar.`}
              </p>
            </MemberNote>
          ) : null}
          {!weekClosed && offset === 0 && viewedWeek
            ? activePlans.flatMap((plan) =>
              plan.territory === 'MENTALIDAD' ? (
                [
                  <MenA1PrepBar
                    key={`prep-${plan.id}`}
                    territory={TERRITORY_SLUG[plan.territory!]}
                    planId={plan.id}
                    weekStart={viewedWeek}
                    planTitle={activePlans.length > 1 ? plan.title : undefined}
                  />,
                ]
              ) : [],
            )
            : null}
        </>
      ) : null}

      {weeks.length > 0 ? (
        <details className="mk-week-history">
          <summary className="mk-week-history__summary">Semanas cerradas</summary>
          <ul className="mk-week-history__list">
            {weeks.map((week) => (
              <li key={week.id}>
                {formatWeekRange(week.weekStart, addDays(week.weekStart, 6))}. {week.note || 'Sin nota.'}
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {inspectedBlock ? (
        <BlockInspectorSheet
          block={inspectedBlock}
          dayIso={selected || data.today}
          weekClosed={weekClosed}
          weekPlanView={weekPlanView}
          onClose={() => setInspectedBlock(null)}
          onWeekUpdated={(nextView) => setWeekPlanView(nextView)}
          onReloadWeek={reloadWeekPlan}
          onActionStatus={mark}
          onSaveActionNote={saveNote}
        />
      ) : null}

      {quickAddOpen ? (
        <QuickAddSheet
          open={quickAddOpen}
          selectedDay={quickAddPrefill?.day || selected || data.today}
          initialStart={quickAddPrefill?.start ?? null}
          initialEnd={quickAddPrefill?.end ?? null}
          initialMode={quickAddPrefill?.mode ?? 'choose'}
          weekClosed={weekClosed}
          weekPlanView={weekPlanView}
          hasActivePlan={activePlans.length > 0}
          onClose={() => {
            setQuickAddOpen(false);
            setQuickAddPrefill(null);
          }}
          onWeekUpdated={(nextView) => setWeekPlanView(nextView)}
          onReloadWeek={reloadWeekPlan}
        />
      ) : null}

      {undoToast ? (
        <Toast
          message={undoToast.message}
          actionLabel="Deshacer"
          onAction={() => {
            const current = undoToast;
            setUndoToast(null);
            if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
            void mark(current.actionId, current.revertStatus, {
              expectedRevisionOverride: current.confirmedRevision,
              suppressUndo: true,
              targetDay: current.day,
            });
          }}
        />
      ) : null}
    </WeekScreenShell>
  );
}

function MotionLabel({
  selected,
  today,
  actionCount,
  zoom,
}: {
  selected: string;
  today: string;
  actionCount: number;
  zoom: 'month' | 'week' | 'day';
}) {
  const isToday = selected === today;
  const title =
    zoom === 'week'
      ? 'Resumen de la semana'
      : zoom === 'month'
        ? 'Vista mensual'
        : isToday
          ? 'Para hoy'
          : `${weekdayShort(selected)} ${formatDay(selected)}, ${weekdayLabel(selected)}`;
  const meta = actionCount === 1
    ? (isToday ? '1 acción hoy' : '1 acción este día')
    : (isToday ? `${actionCount} acciones hoy` : `${actionCount} acciones este día`);

  return (
    <div className="mk-week-day-label">
      <h2 className="mk-week-day-label__title">{title}</h2>
      {zoom === 'day' && actionCount > 0 ? <p className="mk-week-day-label__meta">{meta}</p> : null}
    </div>
  );
}
