'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { refreshAccessOnce } from '@/lib/api';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Toast } from '@/components/ui/Toast';
import { MemberError } from '@/components/member/MemberState';
import { foundationPath, readFoundationAccess } from '@/lib/foundation-access';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { getLife, getLifeSessionGeneration, getLifeShared, postLife, setLifeSessionScope } from '@/lib/life/life-client';
import { memberSectionGeneration, peekWeekSection, rememberedMemberAccountId, writeWeekSection } from '@/lib/member-section-cache';
import { carryInOvernightSessions, draftSnapshot, occurrenceApplied, overlayWeek, weekSessions, clockAfter, type WeekSession } from '@/lib/life/life-overlay';
import { commandKeyForAttempt, editorAfterAttempt } from '@/features/week/life-save';
import { buildCompatibilityMap, resolveOverlapKind } from '@/lib/life/life-compatibility';
import { addIsoDays, compactCivilDay, glanceWhenLabel, isoFromWeekday, lifeErrorCopy, longCivilDay, mondayOf, santiagoNowMinutes, santiagoToday, weekdayFromIso } from '@/lib/life/life-week';
import { mergeV4IntoDoc } from '@/lib/life/life-schedule-map';
import { ConflictSheet } from '@/features/week/editor/ConflictSheet';
import { InsightScreen } from '@/features/week/InsightScreen';
import { HabitualLibrary } from '@/features/week/routine/HabitualLibrary';
import { SemanaScopeBar } from '@/features/week/SemanaScopeBar';
import semanaPanelStyles from '@/features/week/SemanaSurfacePanel.module.css';
import { AddActivitySheet } from '@/features/week/editor/AddActivitySheet';
import { persistResultFromCreateBody, type AddActivityPersistResult } from '@/features/week/editor/add-activity-catalog';
import {
  habitualPlanningSummary,
  parseSemanaActivityAction,
  pickTemplateActivity,
} from '@/features/week/editor/activity-intent';
import { PlanWeekStrip } from '@/features/week/PlanWeekStrip';
import { planCalendarBlocks, planTerritoriesByPlanId as buildPlanTerritoriesByPlanId } from '@/features/week/plan-calendar';
import { logCalendarBlocks, untimedSpontaneousLogs } from '@/features/week/log-calendar';
import { type SlotSelection } from '@/components/time/ActionSlotPicker';
import {
  fetchPlanPlacements,
  savePlanPlacements,
  type PlanPlacement,
  type PlanPlacementsActionDto,
  type PlanPlacementsWeekDto,
} from '@/lib/plan-placements-api';
import { saveRecord } from '@/lib/journey-api';
import {
  deleteLifeActivityLog,
  readLifeActivityLogs,
  saveLifeActivityLog,
  type LifeActivityLogDto,
} from '@/lib/life/life-records-api';
import { briefActionTitle } from '@/lib/catalog-presentation';
import { HelpSheet } from '@/features/search/HelpSheet';
import { CalendarExportSheet } from '@/features/week/CalendarExportSheet';
import styles from '@/components/time/Fundacion.module.css';
import weekLiveStyles from '@/features/week/calendar/WeekLive.module.css';
import {
  emptyWeekSnapshot,
  inferDatedWeekMode,
  setWeekCacheEntry,
  weekModeHint,
  type DatedWeekCacheEntry,
} from '@/features/week/calendar/calendar-week-view';
import { type ActivityType, type Incorporation } from '@/lib/life/model';
import { withMondayCarryIn, projectAgenda, type AgendaRow } from '@/lib/life/agenda';

function clockFromMinutes(minutes: number): string {
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function activityPlannedMinutes(activity: { policy: { schedule: { lines: Array<{ kind: string; minutes?: number; minutesEach?: number; start?: string; end?: string; spansNextDay?: boolean }> } } | null } | undefined): number {
  const line = activity?.policy?.schedule.lines[0];
  if (!line) return 60;
  if (line.kind === 'COUNT' && line.minutesEach && line.minutesEach > 0) return line.minutesEach;
  if ((line.kind === 'DAY' || line.kind === 'WINDOW' || line.kind === 'WEEKLY_HOURS') && line.minutes && line.minutes > 0) return line.minutes;
  if (line.kind === 'CLOCK' && line.start && line.end) {
    const start = Number(line.start.slice(0, 2)) * 60 + Number(line.start.slice(3, 5));
    const end = Number(line.end.slice(0, 2)) * 60 + Number(line.end.slice(3, 5));
    const length = line.spansNextDay || end <= start ? end + 1440 - start : end - start;
    if (length > 0) return length;
  }
  return 60;
}

function persistedOccurrenceId(id: string): string | null {
  return id.startsWith('virtual:') ? null : id;
}

function sessionForAgendaRow(sessions: WeekSession[], row: AgendaRow, dayNumber: number, weekStart: string | null): WeekSession | undefined {
  const byId = sessions.find((item) => item.id === row.sourceId);
  if (byId) return byId;
  if (row.piece === 'until') {
    const prevIso = weekStart ? addIsoDays(isoFromWeekday(weekStart, dayNumber), -1) : null;
    return sessions.find((item) => item.activityId === row.activityId && item.iso === prevIso && item.spansNextDay);
  }
  const start = clockFromMinutes(row.order);
  return (
    sessions.find((item) => item.activityId === row.activityId && item.day === dayNumber && item.start === start) ??
    sessions.find((item) => item.activityId === row.activityId && item.day === dayNumber && Boolean(item.start))
  );
}
import { analyzeWeek, formatMinutes, formatSpanRange, overlapRanges, type ConflictPair } from '@/lib/life/time';
import { LineSheet, type Draft } from '@/features/week/editor/LineSheet';
import { RowScopeSheet } from '@/features/week/editor/RowScopeSheet';
import { rowEditScope, type RowScope } from '@/features/week/editor/row-scope';
import { SessionEditor } from '@/features/week/editor/SessionEditor';
import { SessionGlanceSheet } from '@/features/week/editor/SessionGlanceSheet';
import { SlotActionSheet, type SlotSheetResume, type SlotTarget } from '@/features/week/editor/SlotActionSheet';
import {
  WeekSkeleton,
  WeekSurface,
  type DragMoveProposal,
  type Period,
  type Presentation,
} from '@/features/week/calendar/WeekSurface';
import type {
  DatedWeekResponse,
  OccurrenceView,
  SnapshotResponse,
  TemplateResponse,
  VirtualItem,
} from '@/lib/life/life-types';
import { commandKey, defaultSchedule, toInventoryActivity } from '@/lib/life/present';
import {
  addDraftCompatibility,
  inventoryWithScheduleDraft,
  scheduleDraftConflicts,
} from '@/lib/life/schedule-conflicts';

type CommitResult = {
  ok: boolean;
  status: number;
  code?: string;
  unknown: boolean;
  body: Record<string, unknown> | null;
  message?: string;
};

type Surface = 'habitual' | 'dated' | 'analysis' | 'inventory';

function groupFreeSessions(sessions: WeekSession[]): WeekSession[][] {
  const groups = new Map<string, WeekSession[]>();
  for (const session of sessions) {
    const key = `${session.activityId}|${session.minutes}|${session.name}`;
    const list = groups.get(key) ?? [];
    list.push(session);
    groups.set(key, list);
  }
  return [...groups.values()];
}

async function api(path: string, token: string, init?: RequestInit) {
  const method = (init?.method ?? 'GET').toUpperCase();
  const payload = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
  const result = method === 'POST' ? await postLife(token, path, payload) : await getLife(token, path);
  return {
    status: result.unknown ? 0 : result.status,
    unknown: result.unknown,
    body: result.body as { code?: string; message?: string },
  };
}

function virtualAsSnapshot(week: DatedWeekResponse, template: TemplateResponse): SnapshotResponse {
  return {
        today: template.today,
        weekStart: week.weekStart,
        mode: week.mode === 'ABSENT' ? 'VIRTUAL' : week.mode,
    activities: week.activities.map((activity) => {
      const habitual = template.activities.find((row) => row.id === activity.id);
      const policy = activity.policy ?? habitual?.policy ?? activity.policies?.find((row) => row.effectiveTo === null) ?? null;
      const virtual: OccurrenceView[] = (activity.items ?? []).map((item: VirtualItem) => ({
        id: null,
        persisted: false,
        ref: item.ref,
        slot: item.lineOrdinal,
        habitualKey: item.habitualKey,
        lineOrdinal: item.lineOrdinal,
        plannedDay: item.plannedDay,
        plannedStart: item.plannedStart,
        plannedEnd: item.plannedEnd,
        spansNextDay: item.spansNextDay,
        origin: 'PROJECTED',
        status: 'EXPECTED',
        revision: 0,
        nominalMinutes: item.nominalMinutes,
        shield: null,
      }));
      const occs = activity.occurrences ?? virtual;
      return {
        id: activity.id,
        catalogKey: habitual?.catalogKey ?? null,
        archivedAt: activity.archivedAt ?? null,
        policyRevision: habitual?.policyRevision ?? 0,
        policy,
        occurrences: occs.filter((row) => row.status !== 'CANCELLED'),
        allOccurrences: occs,
        figures: activity.figures ?? habitual?.figures ?? { reservedMinutes: 0, estimatedMinutes: 0, totalMinutes: 0 },
      };
    }),
  };
}

export function SemanaApp() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuthSession();
  const accountId = user?.id ?? rememberedMemberAccountId();
  const [token, setToken] = useState<string | null>(null);
  const vistaRaw = searchParams.get('vista');
  const vista = vistaRaw === 'rutina' ? 'habitual' : vistaRaw;
  const lifeWeek = searchParams.get('lifeWeek') ?? searchParams.get('semana');
  const requestedDiaParam = searchParams.get('dia');
  const requestedLifeDiaParam = searchParams.get('lifeDia');
  const requestedPlanId = searchParams.get('planId');
  const requestedProgramar = searchParams.get('programar') === '1';
  const requestedExport = searchParams.get('exportar') === '1';
  const requestedActivityId = searchParams.get('actividad');
  const requestedActivityAction = parseSemanaActivityAction(searchParams.get('accion'));
  const consumedProgramarRef = useRef(false);
  const consumedExportRef = useRef(false);
  const requestGenRef = useRef(0);
  const [template, setTemplate] = useState<TemplateResponse | null>(null);
  const [snapshot, setSnapshot] = useState<SnapshotResponse | null>(null);
  const [dated, setDated] = useState<SnapshotResponse | null>(null);
  const [previousWeek, setPreviousWeek] = useState<SnapshotResponse | null>(null);
  const [datedMode, setDatedMode] = useState<'REALIZED' | 'VIRTUAL' | 'FORECAST' | 'ABSENT' | null>(null);
  const [surface, setSurface] = useState<Surface>(
    vista === 'habitual' ? 'habitual' : 'dated',
  );
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const consumedAddRef = useRef(false);
  const [addChooserOpen, setAddChooserOpen] = useState(false);
  const [schedulePickerOpen, setSchedulePickerOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [sessionChoices, setSessionChoices] = useState<WeekSession[] | null>(null);
  const [period, setPeriod] = useState<Period>('week');
  const [presentation, setPresentation] = useState<Presentation>('grid');
  const desktopInitRef = useRef(false);

  useLayoutEffect(() => {
    if (desktopInitRef.current) return;
    desktopInitRef.current = true;
    if (typeof window === 'undefined') return;
    setPeriod(window.matchMedia('(max-width: 767px)').matches ? 'day' : 'week');
    setPresentation('grid');
    setNowMinutes(santiagoNowMinutes());
  }, []);

  useEffect(() => {
    if (!template) return;
    let refreshedFor = '';
    const tick = () => {
      const realToday = santiagoToday();
      if (realToday !== template.today) {
        setNowMinutes(null);
        if (token && refreshedFor !== realToday) {
          refreshedFor = realToday;
          void refresh(token);
        }
        return;
      }
      setNowMinutes(santiagoNowMinutes());
    };
    tick();
    const timer = window.setInterval(tick, 60_000);
    return () => window.clearInterval(timer);
  }, [template, token]);
  const sheetReturnFocusRef = useRef<HTMLElement | null>(null);
  const captureSheetFocus = useCallback(() => {
    sheetReturnFocusRef.current =
      typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
  }, []);
  const [focusDay, setFocusDay] = useState(1);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [organizeId, setOrganizeId] = useState<string | null>(null);
  const [catalogConfiguredIds, setCatalogConfiguredIds] = useState<string[]>([]);
  const [routineFocusId, setRoutineFocusId] = useState<string | null>(null);
  const activityIntentConsumedRef = useRef<string | null>(null);
  const activities = useMemo(
    () => (template?.activities ?? []).filter((row) => !row.archivedAt),
    [template?.activities],
  );
  const [sessionId, setSessionId] = useState<string | null>(searchParams.get('sesion'));
  const [sessionSeed, setSessionSeed] = useState<{ day: number; start?: string | null } | null>(null);
  const [slotTarget, setSlotTarget] = useState<SlotTarget | null>(null);
  const [slotResume, setSlotResume] = useState<SlotSheetResume | null>(null);
  const slotResumeTargetRef = useRef<SlotTarget | null>(null);
  const [slotPlacedId, setSlotPlacedId] = useState<string | null>(null);
  const [slotLogBusy, setSlotLogBusy] = useState(false);
  const [slotLogError, setSlotLogError] = useState<string | null>(null);
  const [slotSessionBusy, setSlotSessionBusy] = useState(false);
  const [slotSessionError, setSlotSessionError] = useState<string | null>(null);
  const [planPlacements, setPlanPlacements] = useState<PlanPlacementsWeekDto | null>(null);
  const [planPlacementsLoading, setPlanPlacementsLoading] = useState(false);
  const [slotPlanAction, setSlotPlanAction] = useState<PlanPlacementsActionDto | null>(null);
  const [slotPlanPick, setSlotPlanPick] = useState<SlotSelection>(null);
  const [slotPlanBusy, setSlotPlanBusy] = useState(false);
  const [slotPlanError, setSlotPlanError] = useState<string | null>(null);
  const [planEditRequest, setPlanEditRequest] = useState<{ actionId: string; placementId: string } | null>(null);
  const [weekLogs, setWeekLogs] = useState<LifeActivityLogDto[]>([]);
  const [glance, setGlance] = useState<
    | { kind: 'life'; session: WeekSession; dayIso: string | null }
    | { kind: 'preview'; activityId: string; name: string; day: number; dayIso: string; startMin: number }
    | { kind: 'plan'; actionId: string; placementId: string; title: string; day: number; startMin: number }
    | { kind: 'log'; logId: string }
    | null
  >(null);
  const [glanceBusy, setGlanceBusy] = useState(false);
  const [glanceError, setGlanceError] = useState<string | null>(null);
  const planPlacementsReq = useRef(0);
  const [scopeTarget, setScopeTarget] = useState<{ activityId: string; name: string; dayIso: string | null } | null>(null);
  const [scopeKind, setScopeKind] = useState<Exclude<RowScope, { kind: 'session' }> | null>(null);
  const [routineFromCalendar, setRoutineFromCalendar] = useState(false);
  const [conflict, setConflict] = useState<ConflictPair | null>(null);
  const [pendingOrganizeDraft, setPendingOrganizeDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [weekMissing, setWeekMissing] = useState<string | null>(null);
  const [pendingControl, setPendingControl] = useState<string | null>(null);
  const [sessionConflict, setSessionConflict] = useState(false);
  const [attemptKey, setAttemptKey] = useState<string | null>(null);
  const [attemptBody, setAttemptBody] = useState<string | null>(null);
  const [gate, setGate] = useState<'loading' | 'ok' | 'blocked' | 'mismatch' | 'error' | 'guest'>('loading');
  const [datedStatus, setDatedStatus] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle');
  const [datedTick, setDatedTick] = useState(0);
  const [summaryBump, setSummaryBump] = useState(0);
  const [nowMinutes, setNowMinutes] = useState<number | null>(null);
  const [moveProposal, setMoveProposal] = useState<{
    session: WeekSession;
    fromDay: number;
    fromStart: string;
    toDay: number;
    toStart: string;
  } | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [undoMove, setUndoMove] = useState<{
    sessionId: string;
    title: string;
    prevDay: number;
    prevStart: string | null;
    expectedRevision: number;
  } | null>(null);
  const [undoConflict, setUndoConflict] = useState<{
    sessionId: string;
    title: string;
    currentDay: string | null;
    currentStart: string | null;
    currentEnd: string | null;
  } | null>(null);

  const currentMonday = template ? mondayOf(template.today) : null;
  const urlMonday =
    lifeWeek && /^\d{4}-\d{2}-\d{2}$/.test(lifeWeek)
      ? mondayOf(lifeWeek)
      : requestedDiaParam && /^\d{4}-\d{2}-\d{2}$/.test(requestedDiaParam)
        ? mondayOf(requestedDiaParam)
        : currentMonday;
  const [viewMonday, setViewMonday] = useState<string | null>(null);
  const [planScheduleActionId, setPlanScheduleActionId] = useState<string | null>(null);
  const weekCacheRef = useRef(new Map<string, DatedWeekCacheEntry>());
  const selectedMondayRef = useRef<string | null>(null);
  const weekInflightRef = useRef(new Set<string>());
  useEffect(() => {
    if (urlMonday) setViewMonday(urlMonday);
  }, [urlMonday]);
  const selectedMonday = viewMonday ?? urlMonday;
  selectedMondayRef.current = selectedMonday;

  const refresh = useCallback(
    async (access: string, ownerScope?: string | null) => {
      const reqId = ++requestGenRef.current;
      const lifeGen = getLifeSessionGeneration();
      const cacheGen = memberSectionGeneration();
      const isCurrent = () => reqId === requestGenRef.current && lifeGen === getLifeSessionGeneration() && cacheGen === memberSectionGeneration();
      try {
        let habit = await api('/life/template', access, { method: 'GET' });
        if (!isCurrent()) return;
        if (habit.status === 403) {
          // Guard against post-confirm timing race: re-verify foundation access once before redirecting.
          const accessCheck = await readFoundationAccess(access);
          if (!isCurrent()) return;
          if (accessCheck.allowed) {
            habit = await api('/life/template', access, { method: 'GET' });
            if (!isCurrent()) return;
          }
        }
        if (habit.status === 401) {
          setGate('guest');
          return;
        }
        if (habit.status === 403) {
          setGate('blocked');
          return;
        }
        if (habit.status === 404) {
          setGate('mismatch');
          return;
        }
        if (habit.status >= 400 || habit.status === 0) {
          setError(lifeErrorCopy(habit.body.code, habit.body.message ?? 'No se pudo leer tu rutina.'));
          setGate('error');
          return;
        }
        setTemplate(habit.body as TemplateResponse);
        setGate('ok');
        const snap = await getLifeShared(access, '/life/snapshot', ownerScope ?? accountId);
        if (!isCurrent() || snap.stale) return;
        if (snap.status >= 400 || snap.status === 0) {
          setSnapshot(null);
          setWeekMissing('No pudimos leer esta semana. Tu rutina habitual sigue disponible.');
          setGate('ok');
          if (accountId) {
            writeWeekSection({ userId: accountId, template: habit.body as TemplateResponse, snapshot: null }, cacheGen);
          }
          return;
        }
        setSnapshot(snap.body as SnapshotResponse);
        setWeekMissing(null);
        setGate('ok');
        setError(null);
        if (accountId) {
          writeWeekSection({
            userId: accountId,
            template: habit.body as TemplateResponse,
            snapshot: snap.body as SnapshotResponse,
          }, cacheGen);
        }
      } catch {
        if (!isCurrent()) return;
        setError('No se pudo leer la semana. Comprueba la conexión e inténtalo de nuevo.');
        if (!peekWeekSection(accountId)) setGate('error');
      }
    },
    [accountId],
  );

  useLayoutEffect(() => {
    const cached = peekWeekSection(accountId);
    if (!cached) return;
    setTemplate(cached.template);
    setSnapshot(cached.snapshot);
    setGate('ok');
  }, [accountId]);

  useEffect(() => {
    let cancelled = false;
    setLifeSessionScope(accountId);
    openedOnce.current = false;
    const cached = peekWeekSection(accountId);
    if (cached) {
      setTemplate(cached.template);
      setSnapshot(cached.snapshot);
      setGate('ok');
    } else {
      setTemplate(null);
      setSnapshot(null);
      setGate('loading');
    }
    setDated(null);
    setDatedMode(null);
    async function boot() {
      try {
        let access = getAccessToken();
        if (!access) access = await refreshAccessOnce();
        if (cancelled) return;
        if (!access) {
          setGate('guest');
          return;
        }
        setToken(access);
        await refresh(access, accountId);
      } catch {
        if (cancelled) return;
        setError('No se pudo abrir Semana.');
        setGate('error');
      }
    }
    void boot();
    return () => {
      cancelled = true;
    };
  }, [refresh, accountId]);

  useEffect(() => {
    if (lifeWeek || requestedDiaParam || requestedPlanId || vista === 'reloj' || vista === 'calendario' || vista === 'vivida') {
      setSurface('dated');
    } else if (vista === 'habitual') {
      setSurface('habitual');
    }
  }, [lifeWeek, requestedDiaParam, requestedPlanId, vista]);

  useEffect(() => {
    if (searchParams.get('anadir') !== '1') {
      consumedAddRef.current = false;
      return;
    }
    if (consumedAddRef.current) return;
    consumedAddRef.current = true;
    setAddSheetOpen(true);
    const params = new URLSearchParams(searchParams.toString());
    params.delete('anadir');
    const query = params.toString();
    router.replace(query ? `/semana?${query}` : '/semana', { scroll: false });
  }, [router, searchParams]);

  const applyActivityIntent = useCallback(
    (activityId: string, action: 'ver' | 'organizar' | 'editar') => {
      setSurface('habitual');
      if (action === 'ver') {
        setRoutineFocusId(activityId);
        return;
      }
      if (action === 'organizar') {
        const row = activities.find((item) => item.id === activityId);
        if (row?.policy?.incorporation === 'ASPIRATIONAL') {
          setRoutineFocusId(activityId);
          return;
        }
        setOrganizeId(activityId);
        setEditingId(null);
        return;
      }
      setEditingId(activityId);
      setOrganizeId(null);
    },
    [activities],
  );

  const handleOrganizeRoutine = useCallback(
    (activityId: string, opts?: { dismissCatalog?: boolean }) => {
      if (opts?.dismissCatalog) setAddSheetOpen(false);
      applyActivityIntent(activityId, 'organizar');
    },
    [applyActivityIntent],
  );

  useEffect(() => {
    if (!requestedActivityId || !template) return;
    const action = requestedActivityAction ?? 'ver';
    const signature = `${requestedActivityId}:${action}:${template.today}`;
    if (activityIntentConsumedRef.current === signature) return;
    const row = activities.find((item) => item.id === requestedActivityId && !item.archivedAt);
    if (!row) return;
    activityIntentConsumedRef.current = signature;
    applyActivityIntent(requestedActivityId, action);
    const params = new URLSearchParams(searchParams.toString());
    params.delete('actividad');
    params.delete('accion');
    const query = params.toString();
    router.replace(query ? `/semana?${query}` : '/semana', { scroll: false });
  }, [
    activities,
    applyActivityIntent,
    requestedActivityAction,
    requestedActivityId,
    router,
    searchParams,
    template,
  ]);

  useEffect(() => {
    if (!requestedProgramar) {
      consumedProgramarRef.current = false;
      return;
    }
    if (consumedProgramarRef.current) return;
    consumedProgramarRef.current = true;
    setSurface('dated');
    setSchedulePickerOpen(true);
    const params = new URLSearchParams(searchParams.toString());
    params.delete('programar');
    const query = params.toString();
    router.replace(query ? `/semana?${query}` : '/semana', { scroll: false });
  }, [requestedProgramar, router, searchParams]);

  useEffect(() => {
    if (!requestedExport) {
      consumedExportRef.current = false;
      return;
    }
    if (consumedExportRef.current) return;
    consumedExportRef.current = true;
    setSurface('dated');
    setExportOpen(true);
    const params = new URLSearchParams(searchParams.toString());
    params.delete('exportar');
    const query = params.toString();
    router.replace(query ? `/semana?${query}` : '/semana', { scroll: false });
  }, [requestedExport, router, searchParams]);

  useEffect(() => {
    const returnTo = typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : '/semana';
    if (gate === 'blocked') router.replace(foundationPath(returnTo));
    if (gate === 'guest') router.replace('/login');
  }, [gate, router]);

  const fetchDatedWeek = useCallback(
    async (monday: string, options?: { applyUi?: boolean }) => {
      if (!token || !template || monday === currentMonday) return;
      const applyUi = options?.applyUi !== false && selectedMondayRef.current === monday;

      const cached = weekCacheRef.current.get(monday);
      if (cached) {
        if (applyUi) {
          setDatedMode(cached.mode);
          setDated(cached.snapshot);
          setDatedStatus('ok');
          setError(null);
        }
        return;
      }

      if (weekInflightRef.current.has(monday)) return;
      weekInflightRef.current.add(monday);

      if (applyUi) {
        setDatedStatus('loading');
        setDated((prev) => (prev?.weekStart === monday ? prev : emptyWeekSnapshot(monday, template)));
        setDatedMode(inferDatedWeekMode(monday, currentMonday));
      }

      try {
        const result = await api(`/life/week?weekStart=${monday}`, token, { method: 'GET' });
        if (result.status >= 400) {
          if (applyUi && selectedMondayRef.current === monday) {
            setError(lifeErrorCopy(result.body.code, result.body.message ?? 'No se pudo leer esa semana.'));
            setDatedStatus('error');
          }
          return;
        }
        const week = result.body as DatedWeekResponse;
        const snap = virtualAsSnapshot(week, template);
        setWeekCacheEntry(weekCacheRef.current, monday, { snapshot: snap, mode: week.mode });
        if (selectedMondayRef.current === monday) {
          setDatedMode(week.mode);
          setDated(snap);
          setDatedStatus('ok');
          setError(null);
        }
      } catch {
        if (selectedMondayRef.current === monday) {
          setError('No se pudo leer esa semana.');
          setDatedStatus('error');
        }
      } finally {
        weekInflightRef.current.delete(monday);
      }
    },
    [token, template, currentMonday],
  );

  useEffect(() => {
    if (!token || !template || !selectedMonday || selectedMonday === currentMonday) {
      setDated(null);
      setDatedMode(null);
      setDatedStatus('idle');
      return;
    }
    void fetchDatedWeek(selectedMonday, { applyUi: true });
  }, [token, template, selectedMonday, currentMonday, datedTick, fetchDatedWeek]);

  useEffect(() => {
    if (summaryBump === 0 || !selectedMonday || selectedMonday === currentMonday || surface !== 'dated') return;
    weekCacheRef.current.delete(selectedMonday);
    void fetchDatedWeek(selectedMonday, { applyUi: true });
  }, [summaryBump, selectedMonday, currentMonday, surface, fetchDatedWeek]);

  useEffect(() => {
    if (!token || !template || !selectedMonday || surface !== 'dated') return;
    const previous = addIsoDays(selectedMonday, -7);
    const next = addIsoDays(selectedMonday, 7);
    if (previous !== currentMonday) void fetchDatedWeek(previous, { applyUi: false });
    if (next !== currentMonday) void fetchDatedWeek(next, { applyUi: false });
  }, [token, template, selectedMonday, currentMonday, surface, fetchDatedWeek]);

  const flight = useRef<string | null>(null);
  const openedOnce = useRef(false);
  const openKey = useRef<string | null>(null);

  useEffect(() => {
    if (!template) return;
    if (requestedDiaParam && /^\d{4}-\d{2}-\d{2}$/.test(requestedDiaParam)) {
      openedOnce.current = true;
      setFocusDay(weekdayFromIso(requestedDiaParam));
      return;
    }
    if (requestedLifeDiaParam && /^[1-7]$/.test(requestedLifeDiaParam)) {
      openedOnce.current = true;
      setFocusDay(Number(requestedLifeDiaParam));
      return;
    }
    if (openedOnce.current) return;
    openedOnce.current = true;
    setFocusDay(weekdayFromIso(template.today));
  }, [template, requestedDiaParam, requestedLifeDiaParam]);

  async function commit(control: string, path: string, body: Record<string, unknown>, opts?: { skipTemplate?: boolean }): Promise<CommitResult> {
    if (!token || flight.current) return { ok: false, status: 0, unknown: false, body: null };
    flight.current = control;
    setPendingControl(control);
    try {
      const result = await api(path, token, { method: 'POST', body: JSON.stringify(body) });
      if (result.unknown || result.status === 0) {
        setError('No pudimos confirmar el guardado. Comprueba la conexión antes de reintentar.');
        return { ok: false, status: 0, unknown: true, body: null };
      }
      if (result.status >= 400) {
        const message = lifeErrorCopy(result.body.code, result.body.message ?? 'No se pudo guardar.');
        setError(message);
        return { ok: false, status: result.status, code: result.body.code, unknown: false, body: null, message };
      }
      const saved = result.body && typeof result.body === 'object' && 'mode' in result.body ? (result.body as unknown as SnapshotResponse) : null;
      if (saved) setSnapshot(saved);
      if (!opts?.skipTemplate) await refresh(token);
      setError(null);
      return { ok: true, status: result.status, unknown: false, body: result.body as unknown as Record<string, unknown> };
    } finally {
      flight.current = null;
      setPendingControl(null);
    }
  }

  async function mutate(path: string, body: Record<string, unknown>, opts?: { skipTemplate?: boolean }) {
    const result = await commit('save', path, body, opts);
    return result.ok ? result.body : null;
  }

  const editing = activities.find((row) => row.id === editingId) ?? null;
  const organizing = activities.find((row) => row.id === organizeId) ?? null;
  const inventory = useMemo(() => activities.map(toInventoryActivity), [activities]);
  const conflictActivities = useMemo(() => {
    if (pendingOrganizeDraft && organizing) {
      return inventoryWithScheduleDraft(activities, organizing.id, pendingOrganizeDraft);
    }
    return inventory;
  }, [activities, organizing, inventory, pendingOrganizeDraft]);
  const compatMap = useMemo(() => buildCompatibilityMap(inventory), [inventory]);
  const report = useMemo(() => analyzeWeek(inventory), [inventory]);
  const metrics = template?.metrics ?? [];
  const viewingCurrent = !selectedMonday || selectedMonday === currentMonday;
  const displayMonday = selectedMonday ?? currentMonday;
  const datedWeekAligned = Boolean(dated && displayMonday && dated.weekStart === displayMonday);
  const liveSnapshot = viewingCurrent ? snapshot : datedWeekAligned ? dated : null;
  const weekLoading = surface === 'dated' && !viewingCurrent && datedStatus === 'loading';
  const planWeekStart = displayMonday ?? liveSnapshot?.weekStart ?? template?.weekStart ?? null;
  const planWeekAligned = Boolean(planWeekStart && displayMonday && planWeekStart === displayMonday);

  const reloadPlanPlacements = useCallback(() => {
    if (!token || !planWeekStart) return;
    const request = ++planPlacementsReq.current;
    setPlanPlacementsLoading(true);
    void fetchPlanPlacements(token, planWeekStart, null)
      .then((res) => {
        if (request !== planPlacementsReq.current) return;
        setPlanPlacements(res);
      })
      .catch(() => {
        if (request !== planPlacementsReq.current) return;
        setPlanPlacements(null);
      })
      .finally(() => {
        if (request === planPlacementsReq.current) setPlanPlacementsLoading(false);
      });
  }, [token, planWeekStart]);

  useEffect(() => {
    if (!token || !planWeekStart || surface !== 'dated') return;
    let cancelled = false;
    void readLifeActivityLogs(token, { from: addIsoDays(planWeekStart, -1), to: addIsoDays(planWeekStart, 6) }).then((result) => {
      if (!cancelled && result.ok) setWeekLogs(result.rows);
    });
    return () => {
      cancelled = true;
    };
  }, [token, planWeekStart, surface, summaryBump]);

  useEffect(() => {
    if (!token || !template || !planWeekStart || surface !== 'dated') {
      setPreviousWeek(null);
      return;
    }
    let cancelled = false;
    const previousMonday = addIsoDays(planWeekStart, -7);
    void api(`/life/week?weekStart=${previousMonday}`, token, { method: 'GET' })
      .then((result) => {
        if (cancelled) return;
        if (result.status >= 400) {
          setPreviousWeek(null);
          return;
        }
        setPreviousWeek(virtualAsSnapshot(result.body as DatedWeekResponse, template));
      })
      .catch(() => {
        if (!cancelled) setPreviousWeek(null);
      });
    return () => {
      cancelled = true;
    };
  }, [token, template, planWeekStart, surface, datedTick, summaryBump]);

  useEffect(() => {
    if (surface !== 'dated') return;
    reloadPlanPlacements();
  }, [surface, reloadPlanPlacements, summaryBump]);
  const readOnly = Boolean(!viewingCurrent && datedMode && datedMode !== 'REALIZED');
  const calendarModeHint = weekModeHint(viewingCurrent ? null : datedMode);
  const planPendingActions = useMemo(() => {
    if (!planWeekAligned || !planPlacements) return [];
    return planPlacements.actions.filter(
      (action) => (planPlacements.placementsByActionId[action.actionId] ?? []).length < action.occasionsPerWeek,
    );
  }, [planPlacements, planWeekAligned]);
  const planTerritoriesByPlanId = useMemo(() => buildPlanTerritoriesByPlanId(planPlacements), [planPlacements]);

  async function authorizeHabitualCompatibility(activityAId: string, activityBId: string) {
    const actA = activities.find((a) => a.id === activityAId);
    const actB = activities.find((a) => a.id === activityBId);
    const res = await commit('compat', '/life/compatibilities', {
      commandKey: commandKey('compat'),
      activityAId,
      activityBId,
      allowed: true,
      expectedRevisionA: actA?.policyRevision,
      expectedRevisionB: actB?.policyRevision,
    });
    if (res.ok) {
      setSummaryBump((b) => b + 1);
    }
  }

  async function createActivity(
    title: string,
    typeKey: string,
    incorporation: Incorporation,
    catalogKey: string | null,
  ): Promise<AddActivityPersistResult> {
    if (typeKey === 'sleep' || catalogKey === 'sleep') {
      const existing = activities.find((row) => row.catalogKey === 'sleep' || row.policy?.typeKey === 'sleep');
      if (existing) {
        return {
          ok: true,
          activityId: existing.id,
          title: existing.policy?.title ?? title,
          incorporation: existing.policy?.incorporation ?? 'INCORPORATED',
          planningSummary: habitualPlanningSummary(existing.policy),
        };
      }
    }
    const created = await mutate('/life/activities', {
      commandKey: commandKey('create'),
      catalogKey,
      title,
      typeKey,
      commitment: typeKey === 'sleep' ? 'NON_NEGOTIABLE' : typeKey === 'work' ? 'REQUIRED' : 'DESIRED',
      tracking: catalogKey === 'gym' ? 'OPTIONAL' : 'NONE',
      incorporation,
      schedule: defaultSchedule(typeKey, catalogKey, incorporation),
    });
    if (!created) {
      return { ok: false, error: 'No pudimos añadir la actividad. Inténtalo de nuevo.' };
    }
    setSummaryBump((b) => b + 1);
    return persistResultFromCreateBody(created, { catalogKey, title, incorporation });
  }

  async function commitOrganizePolicy(draft: Draft, row: (typeof activities)[number]) {
    const result = await mutate(`/life/activities/${row.id}/policy`, {
      commandKey: commandKey('policy'),
      expectedPolicyRevision: row.policyRevision,
      title: draft.title,
      commitment: draft.commitment,
      tracking: draft.tracking,
      incorporation: draft.incorporation,
      schedule: draft.schedule,
      territory: draft.territory,
    });
    if (result) {
      if (addSheetOpen) {
        setCatalogConfiguredIds((prev) => (prev.includes(row.id) ? prev : [...prev, row.id]));
      } else {
        setRoutineFocusId(row.id);
      }
      setOrganizeId(null);
      setPendingOrganizeDraft(null);
      setConflict(null);
    }
  }

  function tryOrganizeSave(draft: Draft) {
    if (!organizing) return;
    const pairs = scheduleDraftConflicts(activities, organizing.id, draft);
    if (pairs.length === 0) {
      void commitOrganizePolicy(draft, organizing);
      return;
    }
    setPendingOrganizeDraft(draft);
    setConflict(pairs[0] ?? null);
  }

  async function incorporateExistingActivity(activityId: string): Promise<AddActivityPersistResult> {
    const row = activities.find((a) => a.id === activityId);
    if (!row) return { ok: false, error: 'No encontramos esa actividad.' };
    const result = await mutate(`/life/activities/${activityId}/policy`, {
      commandKey: commandKey('incorporate'),
      expectedPolicyRevision: row.policyRevision,
      incorporation: 'INCORPORATED',
    });
    if (!result) {
      return { ok: false, error: 'No pudimos incorporar la actividad. Inténtalo de nuevo.' };
    }
    setSummaryBump((b) => b + 1);
    const fresh = pickTemplateActivity(result, { activityId }) ?? row;
    return {
      ok: true,
      activityId,
      title: fresh.policy?.title ?? 'Actividad',
      incorporation: 'INCORPORATED',
      planningSummary: habitualPlanningSummary(fresh.policy),
    };
  }

  function scrollSemanaPageTop() {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    const main = document.querySelector('.mk-app-content');
    if (main instanceof HTMLElement) main.scrollTop = 0;
  }

  function goWeek(monday: string | null, nextSurface: Surface) {
    setSurface(nextSurface);
    if (nextSurface === 'dated') {
      setViewMonday(monday && template ? monday : currentMonday);
    }
    const params = new URLSearchParams(searchParams.toString());
    if (nextSurface === 'habitual') {
      params.set('vista', 'habitual');
      if (!monday) params.delete('lifeWeek');
    } else if (nextSurface === 'dated') {
      params.set('vista', 'reloj');
      if (monday && template && monday !== mondayOf(template.today)) {
        params.set('lifeWeek', monday);
      } else {
        params.delete('lifeWeek');
      }
    }
    const query = params.toString();
    const href = query ? `/semana?${query}` : '/semana';
    const current = `${window.location.pathname}${window.location.search}`;
    if (current !== href) router.replace(href, { scroll: false });
  }

  function switchSemanaSurface(next: 'dated' | 'habitual') {
    if (surface === next) return;
    goWeek(next === 'dated' ? currentMonday : null, next);
    requestAnimationFrame(() => {
      scrollSemanaPageTop();
      requestAnimationFrame(scrollSemanaPageTop);
    });
  }

  const incorporated = inventory.filter((row) => row.incorporation === 'INCORPORATED');
  const previousSunday = planWeekStart ? addIsoDays(planWeekStart, -1) : null;
  const shown = surface === 'dated' ? overlayWeek(incorporated, liveSnapshot) : incorporated;
  const repeatingWeek = surface !== 'dated' || !liveSnapshot || liveSnapshot.mode === 'ABSENT';
  const carrySessions =
    surface === 'dated' && previousSunday ? carryInOvernightSessions(incorporated, previousWeek, previousSunday) : [];
  const carryInIds = new Set(carrySessions.map((row) => row.id));
  const projection = (() => {
    const raw = projectAgenda(shown, analyzeWeek(shown), { includeCarried: repeatingWeek });
    return surface === 'dated' ? withMondayCarryIn(raw, shown, carrySessions) : raw;
  })();
  const sessions = [
    ...weekSessions(incorporated, surface === 'dated' ? liveSnapshot : null),
    ...carrySessions,
  ];
  const openSession = sessions.find((row) => row.id === sessionId) ?? null;
  const freeSessions = sessions.filter((row) => row.day === null && row.status !== 'CANCELLED');
  const pendingSessions = freeSessions.filter(
    (session) => !weekLogs.some((log) => log.occurrenceId === session.id),
  );

  function dayPreview(source: typeof shown, day: number) {
    const slice = projectAgenda(source, analyzeWeek(source), { includeCarried: repeatingWeek }).days[day - 1];
    if (!slice) return null;
    return { clocked: slice.clockedMinutes, open: slice.openMinutes, undescribed: slice.undescribedMinutes };
  }

  const autoPreparedWeekRef = useRef<string | null>(null);
  const slotPrepareTriedRef = useRef<string | null>(null);

  async function prepareWeek(): Promise<SnapshotResponse | null> {
    if (!token || !liveSnapshot || flight.current) return null;
    if (!openKey.current) openKey.current = commandKey('open');
    const result = await commit('open', '/life/weeks/open', {
      commandKey: openKey.current,
      weekStart: liveSnapshot.weekStart,
    });
    const saved = result.body && 'mode' in result.body ? (result.body as unknown as SnapshotResponse) : null;
    if (saved?.mode === 'REALIZED') {
      openKey.current = null;
      return saved;
    }
    if (result.unknown) {
      const fresh = await getLife(token, '/life/snapshot');
      const snap = fresh.body as unknown as SnapshotResponse;
      if (!fresh.unknown && fresh.status < 400 && snap.mode === 'REALIZED') {
        setSnapshot(snap);
        openKey.current = null;
        return snap;
      }
    }
    return null;
  }

  useEffect(() => {
    if (!token || surface !== 'dated' || !viewingCurrent) return;
    if (!liveSnapshot || liveSnapshot.mode !== 'ABSENT') return;
    if (incorporated.length === 0) return;
    if (autoPreparedWeekRef.current === liveSnapshot.weekStart) return;
    autoPreparedWeekRef.current = liveSnapshot.weekStart;
    void prepareWeek();
  }, [token, surface, viewingCurrent, liveSnapshot, incorporated.length]);

  useEffect(() => {
    if (!slotTarget) {
      slotPrepareTriedRef.current = null;
      return;
    }
    if (surface !== 'dated' || !viewingCurrent) return;
    if (!liveSnapshot || liveSnapshot.mode !== 'ABSENT') return;
    if (pendingControl) return;
    const key = `${liveSnapshot.weekStart}:${slotTarget.day}:${slotTarget.start}`;
    if (slotPrepareTriedRef.current === key) return;
    slotPrepareTriedRef.current = key;
    void prepareWeek();
  }, [slotTarget, surface, viewingCurrent, liveSnapshot, pendingControl]);

  async function writePlace(
    session: WeekSession,
    draft: { day: number; start: string | null },
    control: 'save' | 'replace' | 'clear-hour',
    expectedRevisionOverride?: number,
  ): Promise<{ ok: boolean; conflict?: boolean; revision?: number; message?: string }> {
    if (!liveSnapshot || session.shield) return { ok: false, message: session.shield ? 'Esta sesión está protegida.' : 'No pudimos agendar esta sesión.' };
    const iso = isoFromWeekday(liveSnapshot.weekStart, draft.day);
    const payload = {
      expectedRevision: expectedRevisionOverride ?? session.revision,
      day: iso,
      exception: true,
      ...(draft.start ? { start: draft.start } : {}),
    };
    const serialized = JSON.stringify(payload);
    const key = commandKeyForAttempt(attemptKey, control !== 'save' || attemptBody !== serialized, commandKey('place'));
    setAttemptKey(key);
    setAttemptBody(serialized);
    const result = await commit(control, `/life/occurrences/${session.id}/place`, { commandKey: key, ...payload }, { skipTemplate: true });
    if (result.status === 409) {
      setSessionConflict(true);
      return { ok: false, conflict: true, message: 'Esta sesión cambió. Vuelve a cargar.' };
    }
    const read = result.body && 'activities' in result.body ? (result.body as unknown as SnapshotResponse) : null;
    const confirmed = Boolean(read && occurrenceApplied(read, session.id, { day: iso, start: draft.start }));
    if (result.ok && !confirmed) setError('El servidor respondió, pero el cambio no quedó en la sesión.');
    if (!confirmed && result.unknown && token) {
      const fresh = await getLife(token, '/life/snapshot');
      const snap = fresh.body as unknown as SnapshotResponse;
      if (!fresh.unknown && fresh.status < 400 && occurrenceApplied(snap, session.id, { day: iso, start: draft.start })) {
        setSnapshot(snap);
        setSessionId(null);
        setSessionConflict(false);
        setAttemptKey(null);
        const freshOcc = snap.activities.flatMap((a) => a.occurrences).find((o) => o.id === session.id);
        return { ok: true, revision: freshOcc?.revision };
      }
    }
    if (editorAfterAttempt(confirmed ? 'confirmed' : 'absent', !result.ok || !confirmed) === 'close') {
      setSessionId(null);
      setSessionConflict(false);
      setAttemptKey(null);
      setSummaryBump((n) => n + 1);
      const savedOcc = read?.activities.flatMap((a) => a.occurrences).find((o) => o.id === session.id);
      return { ok: true, revision: savedOcc?.revision };
    }
    return { ok: false, message: result.message ?? 'No pudimos agendar esta sesión.' };
  }

  function handleProposeMove(proposal: DragMoveProposal) {
    if (surface !== 'dated' || readOnly || liveSnapshot?.mode === 'ABSENT') return;
    const targetSession = sessions.find((row) => row.id === proposal.sourceId);
    if (!targetSession || targetSession.shield) return;
    setMoveError(null);
    setMoveProposal({
      session: targetSession,
      fromDay: proposal.fromDay,
      fromStart: proposal.fromStart,
      toDay: proposal.toDay,
      toStart: proposal.toStart,
    });
  }

  async function confirmMoveProposal() {
    if (!moveProposal) return;
    const { session, fromDay, fromStart, toDay, toStart } = moveProposal;
    setMoveError(null);
    const res = await writePlace(session, { day: toDay, start: toStart }, 'save');
    if (res.ok) {
      setMoveProposal(null);
      setFocusDay(toDay);
      setUndoMove({
        sessionId: session.id,
        title: session.name,
        prevDay: fromDay,
        prevStart: fromStart,
        expectedRevision: res.revision ?? session.revision + 1,
      });
    } else if (res.conflict) {
      setMoveError('Esta sesión cambió en otra ventana. Recarga antes de moverla.');
      if (token) {
        const fresh = await getLife(token, '/life/snapshot');
        if (!fresh.unknown && fresh.status < 400 && fresh.body && 'activities' in fresh.body) {
          setSnapshot(fresh.body as unknown as SnapshotResponse);
        }
      }
    } else {
      setMoveError('No pudimos confirmar el movimiento. Tu sesión sigue en su horario anterior.');
    }
  }

  async function handleUndoMove() {
    if (!undoMove) return;
    const latestSession = sessions.find((row) => row.id === undoMove.sessionId);
    const target = undoMove;
    setUndoMove(null);
    if (!latestSession) {
      setError('La sesión cambió. Ábrela para moverla de nuevo.');
      return;
    }
    const res = await writePlace(
      latestSession,
      { day: target.prevDay, start: target.prevStart },
      'save',
      target.expectedRevision,
    );
    if (res.conflict) {
      let currentDay: string | null = null;
      let currentStart: string | null = null;
      let currentEnd: string | null = null;
      if (token) {
        const fresh = await getLife(token, '/life/snapshot');
        if (!fresh.unknown && fresh.status < 400 && fresh.body && 'activities' in fresh.body) {
          const snap = fresh.body as unknown as SnapshotResponse;
          setSnapshot(snap);
          const occ = snap.activities.flatMap((a) => a.occurrences).find((o) => o.id === target.sessionId);
          if (occ) {
            currentDay = occ.plannedDay;
            currentStart = occ.plannedStart;
            currentEnd = occ.plannedEnd;
          }
        }
      }
      setUndoConflict({
        sessionId: target.sessionId,
        title: target.title,
        currentDay,
        currentStart,
        currentEnd,
      });
    }
  }

  async function writeSimple(session: WeekSession, path: 'unanchor' | 'cancel', expect: { day: string | null; start: string | null; status?: string }) {
    if (session.shield) return;
    const result = await commit(path, `/life/occurrences/${session.id}/${path}`, {
      commandKey: commandKey(path),
      expectedRevision: session.revision,
    }, { skipTemplate: true });
    if (result.status === 409) {
      setSessionConflict(true);
      return;
    }
    const read = result.body && 'activities' in result.body ? (result.body as unknown as SnapshotResponse) : null;
    const confirmed = Boolean(read && occurrenceApplied(read, session.id, expect));
    if (editorAfterAttempt(confirmed ? 'confirmed' : 'absent', !confirmed) === 'close') {
      setSessionId(null);
      setSessionConflict(false);
    }
  }

  function glanceLog(): LifeActivityLogDto | null {
    if (!glance) return null;
    if (glance.kind === 'log') return weekLogs.find((row) => row.id === glance.logId) ?? null;
    if (glance.kind === 'life') {
      return (
        weekLogs.find((row) => row.occurrenceId === glance.session.id) ??
        weekLogs.find((row) => row.lifeActivityId === glance.session.activityId && row.day === glance.session.iso) ??
        null
      );
    }
    if (glance.kind === 'preview') {
      return weekLogs.find((row) => row.lifeActivityId === glance.activityId && row.day === glance.dayIso) ?? null;
    }
    return null;
  }

  function canMutateGlanceLog() {
    return Boolean(glanceLog() && viewingCurrent && !readOnly);
  }

  function canDeleteGlanceSession() {
    if (!glance || !viewingCurrent || readOnly || !template?.today) return false;
    if (glance.kind === 'life') {
      return Boolean(
        glance.session.iso &&
          glance.session.iso >= template.today &&
          !glance.session.shield &&
          persistedOccurrenceId(glance.session.id),
      );
    }
    if (glance.kind === 'preview') return glance.dayIso >= template.today;
    return false;
  }

  async function saveGlanceLog(patch: { day?: string; start?: string | null; title?: string }) {
    if (!token || !template?.today) return;
    const existing = glanceLog();
    if (!existing) return;
    const day = patch.day ?? existing.day;
    const start = patch.start !== undefined ? patch.start : existing.start;
    if (day === existing.day && (start ?? null) === (existing.start ?? null) && (patch.title ?? existing.title) === existing.title) {
      setGlance(null);
      return;
    }
    if (day > template.today) {
      await scheduleGlanceLog(existing, day, start ?? '12:00');
      return;
    }
    if (existing.lifeActivityId && day !== existing.day) {
      const effectiveFrom = activities.find((row) => row.id === existing.lifeActivityId)?.policy?.effectiveFrom?.slice(0, 10) ?? null;
      if (effectiveFrom && day < effectiveFrom) {
        setGlanceError('La actividad todavía no existía ese día.');
        return;
      }
    }
    setGlanceBusy(true);
    setGlanceError(null);
    const saved = await saveLifeActivityLog(token, {
      id: existing.id,
      day,
      source: existing.source,
      lifeActivityId: existing.lifeActivityId,
      occurrenceId: existing.occurrenceId,
      title: patch.title ?? existing.title,
      status: existing.status,
      actualMinutes: existing.actualMinutes,
      start: patch.start !== undefined ? patch.start : existing.start,
      expectedRevision: existing.revision,
    });
    setGlanceBusy(false);
    if (!saved.ok) {
      setGlanceError(saved.message ?? 'No se pudo guardar el registro.');
      return;
    }
    setWeekLogs((rows) => {
      const next = rows.filter((row) => row.id !== existing.id);
      if (saved.log) next.push(saved.log);
      return next;
    });
    setSummaryBump((b) => b + 1);
    setGlance(null);
  }

  async function scheduleGlanceLog(existing: LifeActivityLogDto, dayIso: string, start: string) {
    if (!token || !existing.occurrenceId) {
      setGlanceError('Este registro libre se queda en hoy o en un día pasado.');
      return;
    }
    setGlanceBusy(true);
    setGlanceError(null);
    let snap = liveSnapshot;
    if (!snap || snap.mode === 'ABSENT') snap = await prepareWeek();
    if (!snap) {
      setGlanceBusy(false);
      setGlanceError('Preparando esta semana para poder agendar.');
      return;
    }
    const session = weekSessions(incorporated, snap).find((row) => row.id === existing.occurrenceId);
    if (!session) {
      setGlanceBusy(false);
      setGlanceError('No está esa sesión.');
      return;
    }
    const placed = await writePlace(session, { day: weekdayFromIso(dayIso), start }, 'save');
    if (!placed.ok) {
      setGlanceBusy(false);
      setGlanceError(placed.message ?? 'No pudimos agendar esta sesión.');
      return;
    }
    const deleted = await deleteLifeActivityLog(token, existing.id);
    setGlanceBusy(false);
    if (!deleted.ok) {
      setGlanceError('Quedó agendada, pero no se pudo quitar el registro.');
      setSummaryBump((b) => b + 1);
      return;
    }
    setWeekLogs((rows) => rows.filter((row) => row.id !== existing.id));
    setFocusDay(weekdayFromIso(dayIso));
    setSummaryBump((b) => b + 1);
    setGlance(null);
  }

  async function deleteGlanceLog() {
    if (!token) return;
    const existing = glanceLog();
    if (!existing) return;
    setGlanceBusy(true);
    setGlanceError(null);
    const deleted = await deleteLifeActivityLog(token, existing.id);
    setGlanceBusy(false);
    if (!deleted.ok) {
      setGlanceError('No se pudo eliminar el registro.');
      return;
    }
    setWeekLogs((rows) => rows.filter((row) => row.id !== existing.id));
    setSummaryBump((b) => b + 1);
    setGlance(null);
  }

  async function deleteGlanceSession() {
    if (!glance || !template?.today) return;
    setGlanceBusy(true);
    setGlanceError(null);
    let session: WeekSession | null = glance.kind === 'life' ? glance.session : null;
    if (glance.kind === 'preview') {
      let snap = liveSnapshot;
      if (!snap || snap.mode === 'ABSENT') snap = await prepareWeek();
      if (!snap) {
        setGlanceBusy(false);
        setGlanceError('Preparando esta semana para poder quitar esta sesión.');
        return;
      }
      session = weekSessions(incorporated, snap).find(
        (row) => row.activityId === glance.activityId && row.iso === glance.dayIso && row.status !== 'CANCELLED',
      ) ?? null;
    }
    if (!session || !persistedOccurrenceId(session.id)) {
      setGlanceBusy(false);
      setGlanceError('No está esa sesión.');
      return;
    }
    if (session.shield) {
      setGlanceBusy(false);
      setGlanceError('Esta sesión está protegida.');
      return;
    }
    const result = await commit('unanchor', `/life/occurrences/${session.id}/unanchor`, {
      commandKey: commandKey('unanchor'),
      expectedRevision: session.revision,
    }, { skipTemplate: true });
    const read = result.body && 'activities' in result.body ? (result.body as unknown as SnapshotResponse) : null;
    const confirmed = Boolean(read && occurrenceApplied(read, session.id, { day: null, start: null }));
    setGlanceBusy(false);
    if (!confirmed) {
      setGlanceError(result.message ?? 'No se pudo eliminar la sesión.');
      return;
    }
    setSummaryBump((b) => b + 1);
    setGlance(null);
  }

  async function saveGlance(status: 'DONE' | 'PARTIAL' | 'SKIPPED', actualMinutes?: number) {
    if (!token || !glance || !template?.today) return;
    const glanceDay =
      glance.kind === 'life'
        ? glance.dayIso ?? glance.session.iso
        : glance.kind === 'preview'
          ? glance.dayIso
          : glance.kind === 'log'
            ? weekLogs.find((row) => row.id === glance.logId)?.day ?? null
            : planWeekStart
              ? isoFromWeekday(planWeekStart, glance.day)
              : null;
    if (!glanceDay || glanceDay > template.today || (glance.kind === 'life' && (!glance.session.iso || glance.session.iso > template.today))) {
      setGlanceError('Podrás registrar lo ocurrido cuando llegue este día.');
      return;
    }
    setGlanceBusy(true);
    try {
      if (glance.kind === 'life') {
        const session = glance.session;
        if (!session.iso) return;
        const occurrenceId = persistedOccurrenceId(session.id);
        const existing =
          weekLogs.find((row) => occurrenceId && row.occurrenceId === occurrenceId) ??
          weekLogs.find((row) => row.lifeActivityId === session.activityId && row.day === session.iso);
        const saved = await saveLifeActivityLog(token, {
          id: existing?.id,
          day: session.iso,
          source: 'HABITUAL',
          lifeActivityId: session.activityId,
          occurrenceId,
          title: session.name,
          status,
          actualMinutes: status === 'SKIPPED' ? null : (actualMinutes ?? session.minutes),
          start: session.start,
          expectedRevision: existing?.revision,
        });
        if (!saved.ok) {
          setError(saved.message ?? 'No se pudo guardar el registro.');
          return;
        }
        setWeekLogs((rows) => {
          const next = rows.filter((row) =>
            occurrenceId ? row.occurrenceId !== occurrenceId : !(row.lifeActivityId === session.activityId && row.day === session.iso),
          );
          if (saved.log) next.push(saved.log);
          return next;
        });
        setGlance(null);
        return;
      }
      if (glance.kind === 'preview') {
        const existing = weekLogs.find(
          (row) => row.lifeActivityId === glance.activityId && row.day === glance.dayIso,
        );
        const plannedMinutes = activityPlannedMinutes(activities.find((row) => row.id === glance.activityId));
        const saved = await saveLifeActivityLog(token, {
          id: existing?.id,
          day: glance.dayIso,
          source: 'HABITUAL',
          lifeActivityId: glance.activityId,
          title: glance.name,
          status,
          actualMinutes: status === 'SKIPPED' ? null : (actualMinutes ?? plannedMinutes),
          expectedRevision: existing?.revision,
        });
        if (!saved.ok) {
          setError(saved.message ?? 'No se pudo guardar el registro.');
          return;
        }
        setWeekLogs((rows) => {
          const next = rows.filter(
            (row) => !(row.lifeActivityId === glance.activityId && row.day === glance.dayIso),
          );
          if (saved.log) next.push(saved.log);
          return next;
        });
        setGlance(null);
        return;
      }
      if (glance.kind === 'log') {
        const existing = weekLogs.find((row) => row.id === glance.logId);
        if (!existing) return;
        const saved = await saveLifeActivityLog(token, {
          id: existing.id,
          day: existing.day,
          source: existing.source,
          lifeActivityId: existing.lifeActivityId,
          occurrenceId: existing.occurrenceId,
          title: existing.title,
          status,
          actualMinutes: status === 'SKIPPED' ? null : (actualMinutes ?? existing.actualMinutes),
          start: existing.start,
          expectedRevision: existing.revision,
        });
        if (!saved.ok) {
          setError(saved.message ?? 'No se pudo guardar el registro.');
          return;
        }
        setWeekLogs((rows) => {
          const next = rows.filter((row) => row.id !== existing.id);
          if (saved.log) next.push(saved.log);
          return next;
        });
        setGlance(null);
        return;
      }
      const dayIso = planWeekStart ? isoFromWeekday(planWeekStart, glance.day) : '';
      if (!dayIso) return;
      await saveRecord(token, {
        actionId: glance.actionId,
        day: dayIso,
        status,
        actualMinutes: status === 'SKIPPED' ? null : (actualMinutes ?? null),
        expectedRevision: null,
      });
      reloadPlanPlacements();
      setSummaryBump((b) => b + 1);
      setGlance(null);
    } catch {
      setError('No se pudo guardar el registro.');
    } finally {
      setGlanceBusy(false);
    }
  }

  function onAgendaRow(row: AgendaRow) {
    if (surface !== 'dated') {
      setRoutineFromCalendar(false);
      setEditingId(row.activityId);
      return;
    }
    const dayNumber = row.day ?? focusDay;
    const dayIso = selectedMonday ? isoFromWeekday(selectedMonday, dayNumber) : null;
    const session = sessionForAgendaRow(sessions, row, dayNumber, selectedMonday);
    const scope = rowEditScope({
      mode: (viewingCurrent ? liveSnapshot?.mode : datedMode) ?? null,
      viewingCurrent,
      dayIso,
      today: template?.today ?? '',
      hasSession: Boolean(session),
      planAssignment: false,
    });
    if (session && (scope.kind === 'session' || scope.kind === 'past-date' || scope.kind === 'past-week' || row.piece === 'until')) {
      captureSheetFocus();
      setGlanceError(null);
      setGlance({ kind: 'life', session, dayIso });
      return;
    }
    if ((scope.kind === 'apply' || scope.kind === 'past-date' || scope.kind === 'past-week') && dayIso) {
      captureSheetFocus();
      setGlanceError(null);
      setGlance({
        kind: 'preview',
        activityId: row.activityId,
        name: row.name,
        day: dayNumber,
        dayIso: row.piece === 'until' ? addIsoDays(dayIso, -1) : dayIso,
        startMin: row.order,
      });
      return;
    }
    captureSheetFocus();
    setScopeKind(scope.kind === 'session' ? null : scope);
    setScopeTarget({ activityId: row.activityId, name: row.name, dayIso });
  }

  function openUndatedSession(session: WeekSession) {
    captureSheetFocus();
    const todayNumber = template?.today ? weekdayFromIso(template.today) : focusDay;
    const seedDay = viewingCurrent && focusDay < todayNumber ? todayNumber : focusDay;
    setSessionConflict(false);
    setSessionSeed(session.day == null ? { day: seedDay } : null);
    setSessionId(session.id);
  }

  function closeSlotSheet() {
    setSlotTarget(null);
    setSlotResume(null);
    slotResumeTargetRef.current = null;
    setSlotPlacedId(null);
    setSlotPlanAction(null);
    setSlotPlanPick(null);
    setSlotPlanError(null);
    setSlotLogError(null);
    setSlotSessionError(null);
    setSlotSessionBusy(false);
    setSlotLogBusy(false);
    setSlotPlanBusy(false);
  }

  function existingLogForSession(session: WeekSession, dayIso: string) {
    return (
      weekLogs.find((row) => row.occurrenceId === session.id) ??
      weekLogs.find((row) => row.lifeActivityId === session.activityId && row.day === dayIso && !row.occurrenceId) ??
      null
    );
  }

  function slotBlockReason(session: WeekSession, target: SlotTarget): string | null {
    if (session.shield) return 'Esta sesión está protegida.';
    if (session.minutes < 1) return 'Esta sesión no tiene duración. Indícala en la rutina antes de ponerle hora.';
    const iso = planWeekStart ? isoFromWeekday(planWeekStart, target.day) : '';
    const effectiveFrom = activities.find((row) => row.id === session.activityId)?.policy?.effectiveFrom ?? null;
    if (iso && template?.today && iso < template.today) {
      return readOnly ? 'Esta semana no se puede registrar.' : null;
    }
    if (iso && effectiveFrom && iso < effectiveFrom) return 'La actividad todavía no existía ese día.';
    if (!viewingCurrent || readOnly) return 'Esta semana no se puede agendar.';
    return null;
  }

  function slotOverlap(session: WeekSession, target: SlotTarget) {
    if (!target.start || session.minutes < 1) return null;
    const startMin = target.minute;
    const sessionEnd = startMin + session.minutes;
    const rows = [
      ...(projection.days.find((item) => item.day === target.day)?.clock ?? []),
      ...(target.day < 7 ? projection.days.find((item) => item.day === target.day + 1)?.clock ?? [] : []),
    ];
    const blocks = rows.flatMap((row) => {
      if (row.sourceId === session.id) return [];
      const origin = row.day !== target.day ? 1440 + row.order : row.order;
      return [{
        start: origin,
        end: origin + row.minutes,
        name: row.name,
        activityId: row.activityId,
      }];
    });
    const hits = blocks.filter((block) => block.start < sessionEnd && block.end > startMin);
    const ranges = overlapRanges(startMin, session.minutes, hits);
    if (hits.length === 0 || ranges.length === 0) return null;
    const names = Array.from(new Set(hits.map((hit) => hit.name)));
    const conflictHits = hits.filter(
      (hit) => resolveOverlapKind(session.activityId, hit.activityId, compatMap) === 'conflict',
    );
    return {
      kind: conflictHits.length > 0 ? 'conflict' as const : 'allowed' as const,
      names: conflictHits.length > 0 ? Array.from(new Set(conflictHits.map((hit) => hit.name))) : names,
      rangeLabel: ranges.map(formatSpanRange).join(' y '),
    };
  }

  async function confirmSlotSession(
    session: WeekSession,
    target: SlotTarget,
    opts: { record?: 'DONE' | 'PARTIAL' | 'SKIPPED'; actualMinutes?: number | null; acceptConflict?: boolean },
  ) {
    if (!token || !planWeekStart || !template?.today) return;
    const iso = isoFromWeekday(planWeekStart, target.day);
    const blocked = slotBlockReason(session, target);
    if (blocked) {
      setSlotSessionError(blocked);
      return;
    }
    const persistLog = async (status: 'DONE' | 'PARTIAL' | 'SKIPPED') => {
      const existing = existingLogForSession(session, iso);
      return saveLifeActivityLog(token, {
        id: existing?.id,
        day: iso,
        source: 'HABITUAL',
        lifeActivityId: session.activityId,
        occurrenceId: session.id,
        title: session.name,
        status,
        actualMinutes: status === 'SKIPPED' ? null : (opts.actualMinutes ?? session.minutes),
        start: target.start,
        expectedRevision: existing?.revision,
      });
    };

    if (iso < template.today) {
      setSlotSessionBusy(true);
      setSlotSessionError(null);
      const saved = await persistLog(opts.record ?? 'DONE');
      setSlotSessionBusy(false);
      if (!saved.ok) {
        setSlotSessionError(saved.message ?? 'No se pudo guardar el registro.');
        return;
      }
      if (saved.log) {
        setWeekLogs((rows) => [...rows.filter((row) => row.occurrenceId !== session.id && row.id !== saved.log!.id), saved.log!]);
      }
      setSummaryBump((b) => b + 1);
      closeSlotSheet();
      return;
    }
    if (liveSnapshot?.mode === 'ABSENT') {
      setSlotSessionError('Preparando esta semana para poder agendar.');
      return;
    }
    const overlap = slotOverlap(session, target);
    if (overlap?.kind === 'conflict' && !opts.acceptConflict) {
      setSlotSessionError('Coincide con otra actividad. Acepta la coincidencia para agendar.');
      return;
    }
    setSlotSessionBusy(true);
    setSlotSessionError(null);
    if (slotPlacedId !== session.id) {
      const placed = await writePlace(session, { day: target.day, start: target.start }, 'save');
      if (!placed.ok) {
        setSlotSessionBusy(false);
        setSlotSessionError(placed.message ?? 'No pudimos agendar esta sesión.');
        return;
      }
      setSlotPlacedId(session.id);
    }
    if (opts.record && iso <= template.today) {
      const saved = await persistLog(opts.record);
      if (!saved.ok) {
        setSlotSessionBusy(false);
        setSlotSessionError(saved.message ?? 'Quedó agendada, pero no se pudo guardar el registro.');
        setSummaryBump((b) => b + 1);
        return;
      }
      if (saved.log) {
        setWeekLogs((rows) => [...rows.filter((row) => row.occurrenceId !== session.id && row.id !== saved.log!.id), saved.log!]);
      }
    }
    setSlotSessionBusy(false);
    closeSlotSheet();
  }

  function confirmSlotPlan() {
    if (!token || !slotTarget || !slotPlanAction || !planPlacements || !planWeekStart) return;
    if (!slotPlanAction.minutesPerOccasion || slotPlanAction.minutesPerOccasion < 1) {
      setSlotPlanError('Esta acción no tiene una duración definida. Ábrela en el plan para indicarla antes de agendar.');
      return;
    }
    const pick = slotPlanPick ?? { day: slotTarget.day, start: slotTarget.start };
    const current = planPlacements.placementsByActionId[slotPlanAction.actionId] ?? [];
    if (current.length >= slotPlanAction.occasionsPerWeek) {
      setSlotPlanError('Esta acción ya tiene todas sus sesiones ubicadas.');
      return;
    }
    const duplicate = current.some(
      (slot) => slot.day === pick.day && slot.time.kind === 'AT' && slot.time.start === pick.start,
    );
    if (duplicate) {
      setSlotPlanError('Ya tienes esa sesión en ese mismo horario.');
      return;
    }
    const next: PlanPlacement[] = [
      ...current,
      {
        id: `pl-${slotPlanAction.actionId.slice(0, 8)}-${Date.now().toString(36)}`,
        day: pick.day,
        time: { kind: 'AT', start: pick.start },
      },
    ];
    setSlotPlanBusy(true);
    setSlotPlanError(null);
    void savePlanPlacements(token, planWeekStart, {
      actionId: slotPlanAction.actionId,
      placements: next,
      expectedRevision: planPlacements.revision,
    }).then((res) => {
      setSlotPlanBusy(false);
      if (!res.ok) {
        setSlotPlanError(res.message ?? 'No pudimos guardar el horario.');
        return;
      }
      closeSlotSheet();
      reloadPlanPlacements();
      setSummaryBump((b) => b + 1);
    });
  }

  function saveSlotLog(input: { title: string; status: 'DONE' | 'PARTIAL' | 'SKIPPED'; actualMinutes: number | null; target: SlotTarget }) {
    if (!token || !planWeekStart || slotLogBusy) return;
    const dayIso = isoFromWeekday(planWeekStart, input.target.day);
    if (template?.today && dayIso > template.today) {
      setSlotLogError('Podrás registrar lo ocurrido cuando llegue este día.');
      return;
    }
    const existing = weekLogs.find(
      (row) =>
        row.source === 'SPONTANEOUS' &&
        row.day === dayIso &&
        row.start === input.target.start &&
        row.title === input.title,
    );
    setSlotLogBusy(true);
    setSlotLogError(null);
    void saveLifeActivityLog(token, {
      id: existing?.id,
      day: dayIso,
      source: 'SPONTANEOUS',
      title: input.title,
      status: input.status,
      actualMinutes: input.status === 'SKIPPED' ? null : (input.actualMinutes ?? input.target.durationMinutes),
      start: input.target.start,
      expectedRevision: existing?.revision,
    }).then((res) => {
      setSlotLogBusy(false);
      if (!res.ok) {
        setSlotLogError(res.message ?? 'No se pudo guardar el registro.');
        return;
      }
      if (res.log) {
        setWeekLogs((rows) => [...rows.filter((row) => row.id !== res.log!.id), res.log!]);
      }
      setSummaryBump((b) => b + 1);
      closeSlotSheet();
    });
  }

  async function applyFromScope() {
    const target = scopeTarget;
    const saved = await prepareWeek();
    setScopeTarget(null);
    setScopeKind(null);
    if (!saved || !target?.dayIso) return;
    for (const activity of saved.activities) {
      if (activity.id !== target.activityId) continue;
      const occurrence = activity.occurrences.find(
        (row) => row.id && row.plannedDay === target.dayIso && row.status !== 'CANCELLED',
      );
      if (occurrence?.id) setSessionId(occurrence.id);
    }
  }

  if (gate === 'loading') {
    return (
      <div className={`${styles.shell} ${styles.weekShell}`} data-mk-page="week" data-ready="0" data-gate="loading" data-state="loading" data-route-loading="1" aria-busy="true">
        <WeekSkeleton />
      </div>
    );
  }

  if (gate === 'blocked' || gate === 'guest') {
    return (
      <div className={`${styles.shell} ${styles.weekShell}`} data-mk-page="week" data-ready="0" data-gate={gate} data-state={gate}>
        <div className={styles.main}>
          <p className={styles.muted} role="status">
            {gate === 'blocked'
              ? 'Configura tu rutina para empezar. Te llevamos ahí.'
              : 'Comprobando tu sesión…'}
          </p>
        </div>
      </div>
    );
  }

  if (gate === 'mismatch') {
    return (
      <MemberError
        title="No pudimos abrir Semana"
        message="Recarga la página. Si sigue igual, inténtalo más tarde."
        onRetry={() => token && void refresh(token)}
      />
    );
  }

  if (gate === 'error' && !template) {
    return (
      <MemberError
        title="No pudimos abrir Semana"
        message={typeof navigator !== 'undefined' && navigator.onLine === false ? 'No tienes conexión. Inténtalo cuando vuelvas a tenerla.' : 'Inténtalo de nuevo.'}
        onRetry={() => token && void refresh(token)}
      />
    );
  }

  return (
    <div className={`${styles.shell} ${styles.weekShell}`} data-mk-page="week" data-mk-hm="true" data-busy={pendingControl ? '1' : '0'} data-ready={template ? '1' : '0'} data-route-loading={surface === 'dated' && viewingCurrent && ((!snapshot && !weekMissing) || nowMinutes === null) ? '1' : undefined} data-surface={surface} data-sessions={sessions.length}>
      <div className={styles.main}>
        {surface === 'habitual' && template ? (
          <SemanaScopeBar
            surface="habitual"
            onSelectDated={() => switchSemanaSurface('dated')}
            onSelectHabitual={() => switchSemanaSurface('habitual')}
          />
        ) : null}
        {template ? (
          <div className={semanaPanelStyles.stack}>
          <div
            id="semana-panel-habitual"
            role="tabpanel"
            aria-labelledby="semana-tab-habitual"
            className={semanaPanelStyles.panel}
            hidden={surface !== 'habitual'}
            aria-hidden={surface !== 'habitual'}
          >
            <HabitualLibrary
              chromeExternal
              template={template}
              report={report}
              focusActivityId={routineFocusId}
              onFocusActivityDone={() => setRoutineFocusId(null)}
              onHelp={() => setHelpOpen(true)}
              onEdit={(id) => {
                setError(null);
                setEditingId(id);
                setOrganizeId(null);
              }}
              onAdd={() => {
                setError(null);
                setAddSheetOpen(true);
              }}
            />
          </div>
          <div
            id="semana-panel-dated"
            role="tabpanel"
            aria-labelledby="semana-tab-dated"
            className={semanaPanelStyles.panel}
            data-plan-context={requestedPlanId ? '1' : '0'}
            hidden={surface !== 'dated'}
            aria-hidden={surface !== 'dated'}
          >
          <WeekSurface
            scope="dated"
            suppressScopeChrome
            scopeBar={
              <SemanaScopeBar
                embedded
                surface="dated"
                onSelectDated={() => switchSemanaSurface('dated')}
                onSelectHabitual={() => switchSemanaSurface('habitual')}
              />
            }
            viewingCurrent={viewingCurrent}
            calendarModeHint={calendarModeHint}
            absent={Boolean(liveSnapshot && liveSnapshot.mode === 'ABSENT')}
            readOnly={surface !== 'dated' || readOnly || !viewingCurrent}
            weekStart={selectedMonday ?? liveSnapshot?.weekStart ?? template.weekStart}
            today={template.today}
            nowMinutes={nowMinutes ?? undefined}
            focusDay={focusDay}
            period={period}
            presentation={presentation}
            activities={shown}
            projection={projection}
            carryInIds={surface === 'dated' ? carryInIds : undefined}
            carrySessions={surface === 'dated' ? carrySessions : undefined}
            pendingControl={pendingControl}
            weekError={surface === 'dated' ? weekMissing : null}
            weekLoading={weekLoading}
            summaryBump={summaryBump}
            onPeriod={setPeriod}
            onPresentation={setPresentation}
            onFocusDay={setFocusDay}
            onScope={switchSemanaSurface}
            onShiftWeek={
              surface === 'dated' && selectedMonday
                ? (delta) => goWeek(addIsoDays(selectedMonday, delta * 7), 'dated')
                : undefined
            }
            onPrepare={surface === 'dated' && liveSnapshot?.mode === 'ABSENT' && viewingCurrent ? () => void prepareWeek() : undefined}
            onRetryWeek={() => token && void refresh(token)}
            onRow={onAgendaRow}
            onProposeMove={surface === 'dated' && !readOnly && liveSnapshot?.mode !== 'ABSENT' ? handleProposeMove : undefined}
            onAdd={() => {
              setError(null);
              setAddChooserOpen(true);
            }}
            onExport={token && (selectedMonday ?? template.weekStart) ? () => setExportOpen(true) : undefined}
            onHelp={() => setHelpOpen(true)}
            planBlocks={planWeekAligned ? planCalendarBlocks(planPlacements) : []}
            planTerritoriesByPlanId={planTerritoriesByPlanId}
            logBlocks={
              planWeekAligned && planWeekStart
                ? logCalendarBlocks(
                    weekLogs,
                    planWeekStart,
                    new Set(sessions.filter((row) => row.day != null).map((row) => row.id)),
                  )
                : []
            }
            planPendingActions={planPendingActions}
            onPlanPendingAction={(actionId) => setPlanScheduleActionId(actionId)}
            planWeekHost={
              token && planWeekAligned ? (
                <PlanWeekStrip
                  token={token}
                  weekStart={planWeekStart ?? template.weekStart}
                  todayIso={template.today}
                  activities={shown}
                  planFilterId={null}
                  sharedPlacements={planPlacements}
                  sharedLoading={planPlacementsLoading}
                  onReloadPlacements={reloadPlanPlacements}
                  hidePromotedCard
                  scheduleActionId={planScheduleActionId}
                  onScheduleActionConsumed={() => setPlanScheduleActionId(null)}
                  onSelectPlan={(planId) => {
                    const params = new URLSearchParams(searchParams.toString());
                    params.set('planId', planId);
                    router.replace(`/semana?${params.toString()}`, { scroll: false });
                  }}
                  onClearPlan={() => {
                    const params = new URLSearchParams(searchParams.toString());
                    params.delete('planId');
                    const qs = params.toString();
                    router.replace(qs ? `/semana?${qs}` : '/semana', { scroll: false });
                  }}
                  onChanged={() => setSummaryBump((b) => b + 1)}
                  editRequest={planEditRequest}
                  onEditRequestConsumed={() => setPlanEditRequest(null)}
                />
              ) : null
            }
            untimedLogs={untimedSpontaneousLogs(weekLogs)}
            onLogBlock={(block) => {
              setGlanceError(null);
              setGlance({ kind: 'log', logId: block.id });
            }}
            sessionMarks={(() => {
              const marks: Record<string, 'DONE' | 'SKIPPED' | 'PARTIAL'> = {};
              for (const log of weekLogs) {
                if (log.status !== 'DONE' && log.status !== 'SKIPPED' && log.status !== 'PARTIAL') continue;
                if (log.occurrenceId) marks[log.occurrenceId] = log.status;
                if (log.lifeActivityId && log.day) marks[`${log.lifeActivityId}:${log.day}`] = log.status;
              }
              const weekStartIso = planWeekStart;
              if (weekStartIso && planPlacements) {
                for (const block of planCalendarBlocks(planPlacements)) {
                  const dayIso = isoFromWeekday(weekStartIso, block.day);
                  const rec = planPlacements.records.find((row) => row.actionId === block.actionId && row.day === dayIso);
                  if (rec && (rec.status === 'DONE' || rec.status === 'SKIPPED' || rec.status === 'PARTIAL')) {
                    marks[block.id] = rec.status;
                  }
                }
              }
              return marks;
            })()}
            onPlanBlock={(block) => {
              setGlanceError(null);
              setGlance({
                kind: 'plan',
                actionId: block.actionId,
                placementId: block.id,
                title: block.title,
                day: block.day,
                startMin: block.startMin,
              });
            }}
            onPickEmptySlot={
              surface === 'dated' && !readOnly
                ? (day, minute, durationMinutes = 60) => {
                    captureSheetFocus();
                    const start = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
                    setSlotLogError(null);
                    setSlotPlanAction(null);
                    setSlotPlanPick(null);
                    setSlotPlanError(null);
                    setSlotResume(null);
                    slotResumeTargetRef.current = null;
                    setSlotPlacedId(null);
                    setSlotTarget({ day, minute, start, durationMinutes });
                  }
                : undefined
            }
            freeSessions={pendingSessions.map((row) => ({ id: row.id, name: row.name, minutes: row.minutes, type: row.type }))}
          />
          </div>
          </div>
        ) : null}
        <p
          hidden
          data-testid="projection"
          data-clocked={projection.clockedMinutes}
          data-open={projection.unscheduledMinutes}
          data-undescribed={projection.undescribedMinutes}
          data-described={projection.describedMinutes}
          data-monday-clocked={projection.days[0]?.clockedMinutes ?? 0}
          data-monday-open={projection.days[0]?.openMinutes ?? 0}
        />
        {surface === 'habitual' && metrics.length > 0 ? (
          <div className={styles.panel} data-testid="metrics">
            <h2 className={styles.sectionTitle}>Indicadores</h2>
            <p className={styles.muted}>Son datos que observas aparte y no ocupan horas en tu calendario.</p>
            {metrics.map((metric) => (
              <div key={metric.id} className={styles.activityCard}>
                <span className={styles.activityName}>{metric.title}</span>
                <p className={styles.activityMeta}>
                  {metric.unit}
                  {metric.targetValue != null ? `, objetivo ${metric.targetValue}` : ''}
                </p>
              </div>
            ))}
          </div>
        ) : null}
        {surface === 'dated' && datedStatus === 'error' && !dated ? (
          <MemberError
            title="No pudimos leer esa semana"
            message={typeof navigator !== 'undefined' && navigator.onLine === false ? 'No tienes conexión. Inténtalo cuando vuelvas a tenerla.' : 'Inténtalo de nuevo.'}
            onRetry={() => setDatedTick((tick) => tick + 1)}
          />
        ) : null}
        <SessionGlanceSheet
          open={glance !== null}
          title={
            glance?.kind === 'life'
              ? glance.session.name
              : glance?.kind === 'preview'
                ? glance.name
                : glance?.kind === 'plan'
                  ? glance.title
                  : glance?.kind === 'log'
                    ? weekLogs.find((row) => row.id === glance.logId)?.title ?? 'Registro'
                    : 'Sesión'
          }
          when={
            glance?.kind === 'life' && glance.session.iso
              ? glanceWhenLabel(glance.session.iso, glance.session.start, glance.session.end, glance.session.spansNextDay)
              : glance?.kind === 'preview'
                ? glanceWhenLabel(
                    glance.dayIso,
                    `${String(Math.floor(glance.startMin / 60)).padStart(2, '0')}:${String(glance.startMin % 60).padStart(2, '0')}`,
                  )
                : glance?.kind === 'plan' && planWeekStart
                  ? glanceWhenLabel(
                      isoFromWeekday(planWeekStart, glance.day),
                      `${String(Math.floor(glance.startMin / 60)).padStart(2, '0')}:${String(glance.startMin % 60).padStart(2, '0')}`,
                    )
                  : glance?.kind === 'log'
                    ? (() => {
                        const log = weekLogs.find((row) => row.id === glance.logId);
                        if (!log) return '';
                        if (!log.start) return compactCivilDay(log.day);
                        const startMin = Number(log.start.slice(0, 2)) * 60 + Number(log.start.slice(3, 5));
                        const minutes = log.actualMinutes && log.actualMinutes > 0 ? log.actualMinutes : 60;
                        const rawEnd = startMin + minutes;
                        const overnight = rawEnd > 1440;
                        const endMin = overnight ? rawEnd - 1440 : Math.min(1440, rawEnd);
                        const end = overnight
                          ? `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`
                          : endMin >= 1440
                            ? '24:00'
                            : `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`;
                        return glanceWhenLabel(log.day, log.start, end, overnight);
                      })()
                    : ''
          }
          status={(() => {
            if (!glance) return '';
            if (glance.kind === 'life') {
              const log =
                weekLogs.find((row) => row.occurrenceId === glance.session.id) ??
                weekLogs.find((row) => row.lifeActivityId === glance.session.activityId && row.day === glance.session.iso);
              if (log?.status === 'DONE') return 'Realizada';
              if (log?.status === 'SKIPPED') return 'No realizada';
              if (log?.status === 'PARTIAL') return 'Parcial';
              if (template?.today && ((glance.dayIso && glance.dayIso > template.today) || (glance.session.iso && glance.session.iso > template.today))) {
                return 'Programada';
              }
              return 'Sin registro';
            }
            if (glance.kind === 'preview') {
              const log = weekLogs.find(
                (row) => row.lifeActivityId === glance.activityId && row.day === glance.dayIso,
              );
              if (log?.status === 'DONE') return 'Realizada';
              if (log?.status === 'SKIPPED') return 'No realizada';
              if (log?.status === 'PARTIAL') return 'Parcial';
              if (template?.today && glance.dayIso > template.today) return 'Programada';
              return 'Sin registro';
            }
            if (glance.kind === 'log') {
              const log = weekLogs.find((row) => row.id === glance.logId);
              if (log?.status === 'DONE') return 'Realizada';
              if (log?.status === 'SKIPPED') return 'No realizada';
              if (log?.status === 'PARTIAL') return 'Parcial';
              return 'Sin registro';
            }
            const dayIso = planWeekStart ? isoFromWeekday(planWeekStart, glance.day) : '';
            const rec = planPlacements?.records.find((row) => row.actionId === glance.actionId && row.day === dayIso);
            if (rec?.status === 'DONE') return 'Realizada';
            if (rec?.status === 'SKIPPED') return 'No realizada';
            if (rec?.status === 'PARTIAL') return 'Parcial';
            if (dayIso && template?.today && dayIso > template.today) return 'Programada';
            return 'Sin registro';
          })()}
          canRecord={(() => {
            if (!glance || !template?.today) return false;
            if (glance.kind === 'life') {
              const viewedDay = glance.dayIso ?? glance.session.iso;
              return Boolean(glance.session.iso && glance.session.iso <= template.today && viewedDay && viewedDay <= template.today);
            }
            if (glance.kind === 'preview') return glance.dayIso <= template.today;
            if (glance.kind === 'log') {
              const log = weekLogs.find((row) => row.id === glance.logId);
              return Boolean(log && log.day <= template.today);
            }
            const dayIso = planWeekStart ? isoFromWeekday(planWeekStart, glance.day) : '';
            return Boolean(dayIso && dayIso <= template.today);
          })()}
          canEdit={(() => {
            if (!glance || !viewingCurrent || readOnly) return false;
            if (glance.kind === 'life') {
              return Boolean(
                persistedOccurrenceId(glance.session.id) &&
                  (!template?.today || !glance.session.iso || glance.session.iso >= template.today),
              );
            }
            if (glance.kind === 'preview') return Boolean(template?.today && glance.dayIso >= template.today);
            if (glance.kind === 'log') return false;
            return true;
          })()}
          canDelete={canMutateGlanceLog() || canDeleteGlanceSession()}
          deleteLabel={glanceLog() ? 'Eliminar registro' : 'Eliminar sesión'}
          deleteKeepLabel={glanceLog() ? 'Conservar registro' : 'Conservar sesión'}
          deleteNote={
            glanceLog()
              ? glance?.kind === 'log'
                ? 'Este registro se quitará del calendario.'
                : 'Se quitará el registro. La sesión seguirá en el calendario.'
              : 'Esta sesión se quitará del calendario y quedará pendiente de horario.'
          }
          error={glanceError}
          logMove={(() => {
            if (!glance || glance.kind !== 'log' || !canMutateGlanceLog() || !planWeekStart || !template?.today) return null;
            const log = glanceLog();
            if (!log) return null;
            return {
              weekStart: planWeekStart,
              todayIso: template.today,
              day: weekdayFromIso(log.day),
              start: log.start ?? '12:00',
              durationMinutes: log.actualMinutes && log.actualMinutes > 0 ? log.actualMinutes : 60,
              allowFutureDays: Boolean(log.occurrenceId),
              onSave: (next: { day: number; start: string }) => {
                void saveGlanceLog({ day: isoFromWeekday(planWeekStart, next.day), start: next.start });
              },
            };
          })()}
          titleEdit={(() => {
            if (!glance || glance.kind !== 'log' || !canMutateGlanceLog()) return null;
            const log = glanceLog();
            if (!log || log.source !== 'SPONTANEOUS') return null;
            return {
              value: log.title,
              onSave: (title: string) => {
                void saveGlanceLog({ title });
              },
            };
          })()}
          recordMinutes={(() => {
            if (!glance) return null;
            if (glance.kind === 'life') {
              const log =
                weekLogs.find((row) => row.occurrenceId === glance.session.id) ??
                weekLogs.find((row) => row.lifeActivityId === glance.session.activityId && row.day === glance.session.iso);
              return { plannedMinutes: glance.session.minutes, actualMinutes: log?.actualMinutes ?? null };
            }
            if (glance.kind === 'preview') {
              const log = weekLogs.find((row) => row.lifeActivityId === glance.activityId && row.day === glance.dayIso);
              const plannedMinutes = activityPlannedMinutes(activities.find((row) => row.id === glance.activityId));
              return { plannedMinutes, actualMinutes: log?.actualMinutes ?? null };
            }
            if (glance.kind === 'log') {
              const log = weekLogs.find((row) => row.id === glance.logId);
              if (!log) return null;
              return {
                plannedMinutes: log.actualMinutes && log.actualMinutes > 0 ? log.actualMinutes : 60,
                actualMinutes: log.actualMinutes,
              };
            }
            const dayIso = planWeekStart ? isoFromWeekday(planWeekStart, glance.day) : '';
            const plannedMinutes =
              planPlacements?.actions.find((row) => row.actionId === glance.actionId)?.minutesPerOccasion ?? 60;
            return { plannedMinutes: plannedMinutes && plannedMinutes > 0 ? plannedMinutes : 60, actualMinutes: null };
          })()}
          busy={glanceBusy}
          onDone={(minutes) => void saveGlance('DONE', minutes)}
          onPartial={(minutes) => void saveGlance('PARTIAL', minutes)}
          onSkip={() => void saveGlance('SKIPPED')}
          onEdit={() => {
            if (!glance) return;
            if (glance.kind === 'life') {
              setSessionConflict(false);
              setSessionSeed(glance.session.day == null ? { day: focusDay } : null);
              setSessionId(glance.session.id);
              setGlance(null);
              return;
            }
            if (glance.kind === 'log') return;
            if (glance.kind === 'preview') {
              const target = glance;
              setGlanceBusy(true);
              void prepareWeek().then((saved) => {
                setGlanceBusy(false);
                setGlance(null);
                if (!saved) return;
                for (const activity of saved.activities) {
                  if (activity.id !== target.activityId) continue;
                  const occurrence = activity.occurrences.find(
                    (row) => row.id && row.plannedDay === target.dayIso && row.status !== 'CANCELLED',
                  );
                  if (occurrence?.id) {
                    setSessionConflict(false);
                    setSessionSeed(null);
                    setSessionId(occurrence.id);
                  }
                }
              });
              return;
            }
            setPlanEditRequest({ actionId: glance.actionId, placementId: glance.placementId });
            setGlance(null);
          }}
          onDelete={() => {
            if (glanceLog()) void deleteGlanceLog();
            else void deleteGlanceSession();
          }}
          onClose={() => {
            setGlanceError(null);
            setGlance(null);
          }}
        />
        <SessionEditor
          session={openSession}
          weekStart={liveSnapshot?.weekStart ?? template?.weekStart ?? ''}
          todayIso={template?.today ?? ''}
          effectiveFrom={activities.find((row) => row.id === openSession?.activityId)?.policy?.effectiveFrom ?? null}
          initialDay={sessionSeed?.day}
          initialStart={sessionSeed?.start}
          finalFocus={sheetReturnFocusRef}
          pending={pendingControl}
          error={sessionConflict ? null : error}
          conflict={sessionConflict}
          before={openSession?.day ? dayPreview(shown, openSession.day) : focusDay ? dayPreview(shown, focusDay) : null}
          previewFor={(day, start) => {
            if (!liveSnapshot || !openSession) return null;
            const iso = isoFromWeekday(liveSnapshot.weekStart, day);
            const end = start ? clockAfter(start, openSession.minutes) : null;
            const next = overlayWeek(incorporated, draftSnapshot(liveSnapshot, openSession.id, {
              day: iso,
              start,
              end: end?.end ?? null,
              spansNextDay: end?.spansNextDay ?? false,
            }));
            return dayPreview(next, day);
          }}
          dayBlocksFor={(day) => {
            const dayRow = projection.days.find((d) => d.day === day);
            if (!dayRow) return [];
            const cleanMap: Record<string, string> = {
              Dormir: 'Descanso',
              Trabajar: 'Trabajo',
              Estudiar: 'Estudios',
              Alimentarme: 'Comidas',
              Trasladarme: 'Traslados',
              'Mantener mi hogar': 'Hogar',
              'Tiempo en familia': 'Familia',
              Ocio: 'Tiempo personal',
            };
            const blockColor = (name: string) => {
              const lower = name.toLowerCase();
              if (/dormir|descanso/.test(lower)) return '#7a7cc9';
              if (/trabaj/.test(lower)) return '#54829e';
              if (/gimnasio|entren|deport/.test(lower)) return '#62b886';
              if (/comida|aliment/.test(lower)) return '#ddb878';
              if (/traslad/.test(lower)) return '#b89470';
              return '#6e7382';
            };
            return dayRow.clock
              .filter((r) => !openSession || r.sourceId !== openSession.id)
              .map((r) => ({
                id: r.key,
                name: cleanMap[r.name] ?? r.name,
                startMin: Math.max(0, r.order),
                endMin: Math.min(1440, r.order + r.minutes),
                color: blockColor(r.name),
              }));
          }}
          overlapFor={(day, start) => {
            if (!openSession || !start) return null;
            const [sh, sm] = start.split(':').map(Number);
            if (!Number.isFinite(sh) || !Number.isFinite(sm)) return null;
            const startMin = sh * 60 + sm;
            const sessionEnd = startMin + openSession.minutes;
            const cleanMap: Record<string, string> = {
              Dormir: 'Descanso',
              Trabajar: 'Trabajo',
              Estudiar: 'Estudios',
              Alimentarme: 'Comidas',
              Trasladarme: 'Traslados',
              'Mantener mi hogar': 'Hogar',
              'Tiempo en familia': 'Familia',
              Ocio: 'Tiempo personal',
            };
            const rows = [
              ...(projection.days.find((item) => item.day === day)?.clock ?? []),
              ...(day < 7 ? projection.days.find((item) => item.day === day + 1)?.clock ?? [] : []),
            ];
            const blocks = rows.flatMap((row) => {
              if (row.sourceId === openSession.id) return [];
              const onNextDay = row.day !== day;
              const origin = onNextDay ? 1440 + row.order : row.order;
              return [{
                start: origin,
                end: origin + row.minutes,
                name: cleanMap[row.name] ?? row.name,
                activityId: row.activityId,
              }];
            });
            const hits = blocks.filter((block) => block.start < sessionEnd && block.end > startMin);
            const ranges = overlapRanges(startMin, openSession.minutes, hits);
            if (hits.length === 0 || ranges.length === 0) return null;
            const names = Array.from(new Set(hits.map((hit) => hit.name)));
            const conflictHits = hits.filter(
              (hit) => resolveOverlapKind(openSession.activityId, hit.activityId, compatMap) === 'conflict',
            );
            return {
              kind: conflictHits.length > 0 ? 'conflict' as const : 'allowed' as const,
              names: conflictHits.length > 0 ? Array.from(new Set(conflictHits.map((hit) => hit.name))) : names,
              rangeLabel: ranges.map(formatSpanRange).join(' y '),
            };
          }}
          onDismiss={() => {
            setSessionId(null);
            setSessionSeed(null);
            setSessionConflict(false);
            setError(null);
          }}
          onSave={(draft) => openSession && void writePlace(openSession, draft, 'save')}
          onClearHour={(day) => openSession && void writePlace(openSession, { day, start: null }, 'clear-hour')}
          onClearDay={() => openSession && void writeSimple(openSession, 'unanchor', { day: null, start: null })}
          onOmit={() => openSession && void writeSimple(openSession, 'cancel', { day: openSession.iso, start: openSession.start, status: 'CANCELLED' })}
          onLoadAccepted={() => {
            if (!token) return;
            void getLife(token, '/life/snapshot').then((fresh) => {
              if (fresh.unknown || fresh.status >= 400) return;
              setSnapshot(fresh.body as unknown as SnapshotResponse);
              setSessionConflict(false);
              setAttemptKey(null);
              setError(null);
            });
          }}
          onReplace={(draft) => {
            if (!token || !openSession) return;
            void getLife(token, '/life/snapshot').then(async (fresh) => {
              if (fresh.unknown || fresh.status >= 400) return;
              const snap = fresh.body as unknown as SnapshotResponse;
              setSnapshot(snap);
              const current = weekSessions(incorporated, snap).find((row) => row.id === openSession.id);
              if (!current) return;
              setAttemptKey(null);
              setAttemptBody(null);
              await writePlace(current, draft, 'replace');
            });
          }}
          onEditRoutine={() => {
            if (!openSession) return;
            setSessionId(null);
            setRoutineFromCalendar(true);
            setEditingId(openSession.activityId);
          }}
        />
        {surface === 'analysis' ? (
          <InsightScreen
            activities={inventory}
            report={report}
            focusDay={focusDay}
            overloadAccepted
            onAcceptOverload={() => undefined}
            onEdit={setEditingId}
            onOrganize={() => goWeek(currentMonday, 'dated')}
            onFocusDay={setFocusDay}
          />
        ) : null}
        <BottomSheet
          open={addChooserOpen}
          onOpenChange={(open) => {
            if (!open) setAddChooserOpen(false);
          }}
          title="Añadir"
        >
          <div style={{ display: 'grid', gap: 8 }}>
            <Button
              variant="primary"
              block
              onClick={() => {
                setAddChooserOpen(false);
                setSchedulePickerOpen(true);
              }}
            >
              Agendar una sesión sin horario
            </Button>
            <Button
              variant="secondary"
              block
              onClick={() => {
                setAddChooserOpen(false);
                setAddSheetOpen(true);
              }}
            >
              Añadir a la rutina habitual
            </Button>
          </div>
        </BottomSheet>
        <SlotActionSheet
          slotTarget={slotTarget}
          canRecord={Boolean(
            slotTarget &&
              planWeekStart &&
              template?.today &&
              isoFromWeekday(planWeekStart, slotTarget.day) <= template.today,
          )}
          preferRecord={Boolean(
            slotTarget &&
              planWeekStart &&
              template?.today &&
              isoFromWeekday(planWeekStart, slotTarget.day) < template.today,
          )}
          preparing={liveSnapshot?.mode === 'ABSENT'}
          canScheduleWeek={Boolean(viewingCurrent && !readOnly)}
          freeSessions={freeSessions}
          weekLogs={weekLogs}
          resume={slotResume}
          schedulablePlanActions={
            viewingCurrent
              ? (planPlacements?.actions ?? []).filter(
                  (action) =>
                    (planPlacements?.placementsByActionId[action.actionId] ?? []).length < action.occasionsPerWeek &&
                    Boolean(action.minutesPerOccasion && action.minutesPerOccasion >= 1),
                )
              : []
          }
          planTerritoriesByPlanId={planTerritoriesByPlanId}
          missingDurationPlanCount={
            viewingCurrent
              ? (planPlacements?.actions ?? []).filter(
                  (action) =>
                    (planPlacements?.placementsByActionId[action.actionId] ?? []).length < action.occasionsPerWeek &&
                    !(action.minutesPerOccasion && action.minutesPerOccasion >= 1),
                ).length
              : 0
          }
          weekStart={planWeekStart ?? ''}
          todayIso={template?.today ?? ''}
          finalFocus={sheetReturnFocusRef}
          selectedPlanAction={slotPlanAction}
          selectedPlanPick={slotPlanPick}
          planBusy={slotPlanBusy}
          planError={slotPlanError}
          logBusy={slotLogBusy}
          logError={slotLogError}
          sessionBusy={slotSessionBusy}
          sessionError={slotSessionError}
          overlapFor={slotOverlap}
          blockReasonFor={slotBlockReason}
          onClose={closeSlotSheet}
          onConfirmFreeSession={(session, target, opts) => {
            void confirmSlotSession(session, target, opts);
          }}
          onPickPlanAction={(action, target) => {
            setSlotPlanAction(action);
            setSlotPlanPick({ day: target.day, start: target.start });
            setSlotPlanError(null);
          }}
          onPlanPickChange={setSlotPlanPick}
          onConfirmPlanAction={confirmSlotPlan}
          onBackFromPlanAction={() => {
            setSlotPlanAction(null);
            setSlotPlanPick(null);
            setSlotPlanError(null);
          }}
          onSaveQuickLog={saveSlotLog}
          onAddToRoutine={(context) => {
            if (!slotTarget) return;
            slotResumeTargetRef.current = slotTarget;
            setSlotResume(context);
            setSlotTarget(null);
            setAddSheetOpen(true);
          }}
        />
        <BottomSheet
          open={schedulePickerOpen}
          onOpenChange={(open) => {
            if (!open) setSchedulePickerOpen(false);
          }}
          title="Agendar sesión"
          actions={
            <Button variant="ghost" block onClick={() => setSchedulePickerOpen(false)}>
              Cancelar
            </Button>
          }
        >
          {pendingSessions.length === 0 ? (
            <p className={styles.muted}>
              No tienes sesiones pendientes de agendar.
            </p>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {groupFreeSessions(pendingSessions).map((group) => (
                <Button
                  key={group[0].id}
                  variant="secondary"
                  block
                  onClick={() => {
                    setSchedulePickerOpen(false);
                    if (group.length === 1) {
                      openUndatedSession(group[0]);
                      return;
                    }
                    setSessionChoices(group);
                  }}
                >
                  {`${group[0].name}, ${formatMinutes(group[0].minutes)} por sesión, ${group.length === 1 ? '1 pendiente' : `${group.length} pendientes`}`}
                </Button>
              ))}
            </div>
          )}
        </BottomSheet>
        <BottomSheet
          open={sessionChoices !== null}
          onOpenChange={(open) => {
            if (!open) setSessionChoices(null);
          }}
          title={sessionChoices?.[0]?.name ?? 'Elige la sesión'}
          description="Cada fila es una sesión distinta, aunque duren lo mismo."
          actions={
            <Button variant="ghost" block onClick={() => setSessionChoices(null)}>
              Cancelar
            </Button>
          }
        >
          <div style={{ display: 'grid', gap: 8 }}>
            {(sessionChoices ?? []).map((session, index) => (
              <Button
                key={session.id}
                variant="secondary"
                block
                onClick={() => {
                  setSessionChoices(null);
                  openUndatedSession(session);
                }}
              >
                {`Sesión ${index + 1} de ${sessionChoices?.length ?? 0}, ${formatMinutes(session.minutes)}`}
              </Button>
            ))}
          </div>
        </BottomSheet>
        <AddActivitySheet
          open={addSheetOpen}
          existingActivities={activities}
          orchestrateSetup
          activeSetupId={organizeId}
          configuredSetupIds={catalogConfiguredIds}
          onClose={() => {
            setAddSheetOpen(false);
            setCatalogConfiguredIds([]);
            const resumeTarget = slotResumeTargetRef.current;
            slotResumeTargetRef.current = null;
            if (resumeTarget) setSlotTarget(resumeTarget);
          }}
          onPickCatalog={(catalogKey, title, typeKey, incorporation) =>
            createActivity(title, typeKey, incorporation, catalogKey)
          }
          onCreateCustom={(title, typeKey: ActivityType, incorporation) =>
            createActivity(title, typeKey, incorporation, null)
          }
          onIncorporateExisting={incorporateExistingActivity}
          onViewRoutine={(id) => {
            setAddSheetOpen(false);
            slotResumeTargetRef.current = null;
            setSlotResume(null);
            applyActivityIntent(id, 'ver');
          }}
          onOrganizeRoutine={handleOrganizeRoutine}
          onEditActivity={(id) => {
            setAddSheetOpen(false);
            slotResumeTargetRef.current = null;
            setSlotResume(null);
            applyActivityIntent(id, 'editar');
          }}
        />
        <HelpSheet
          open={helpOpen}
          onClose={() => setHelpOpen(false)}
          surface={surface === 'habitual' ? 'habitual' : 'calendar'}
          weekForecast={calendarModeHint === 'FORECAST'}
          weekNeedsPrepare={liveSnapshot?.mode === 'ABSENT'}
        />
        {token && (selectedMonday ?? template?.weekStart) && template ? (
          <CalendarExportSheet
            open={exportOpen}
            token={token}
            weekStart={selectedMonday ?? template.weekStart}
            today={template.today}
            onClose={() => setExportOpen(false)}
          />
        ) : null}
        {error ? (
          <p className={styles.muted} role="alert">
            {error}
          </p>
        ) : null}
        {template ? (
          <p
            data-testid="ids"
            hidden
            data-activity-ids={activities.map((row) => row.id).join(' ')}
            data-policy-ids={activities.map((row) => row.policy?.id ?? '').join(' ')}
            data-line-keys={activities.map((row) => row.lineKeys.join(',')).join('|')}
            data-realization-count={String(template.realizationCount)}
            data-snapshot-mode={snapshot?.mode ?? ''}
            data-dated-mode={datedMode ?? ''}
          />
        ) : null}
      </div>
      <RowScopeSheet
        open={scopeTarget !== null && scopeKind !== null}
        title={scopeTarget?.name ?? ''}
        scope={scopeKind}
        busy={pendingControl === 'open'}
        onClose={() => {
          setScopeTarget(null);
          setScopeKind(null);
        }}
        onApply={() => void applyFromScope()}
        onEditRoutine={() => {
          if (!scopeTarget) return;
          setRoutineFromCalendar(true);
          setEditingId(scopeTarget.activityId);
          setScopeTarget(null);
          setScopeKind(null);
        }}
      />
      <LineSheet
        activity={editing}
        variant="full"
        busy={pendingControl !== null}
        error={editing ? error : null}
        fromCalendar={routineFromCalendar}
        peerActivities={activities}
        onClose={() => {
          setEditingId(null);
          setRoutineFromCalendar(false);
          setError(null);
        }}
        onSave={(draft: Draft) => {
          if (!editing) return;
          void mutate(`/life/activities/${editing.id}/policy`, {
            commandKey: commandKey('policy'),
            expectedPolicyRevision: editing.policyRevision,
            title: draft.title,
            commitment: draft.commitment,
            tracking: draft.tracking,
            incorporation: draft.incorporation,
            schedule: draft.schedule,
            territory: draft.territory,
          }).then((result) => {
            if (result) setEditingId(null);
          });
        }}
        onArchive={() => {
          if (!editing) return;
          void mutate(`/life/activities/${editing.id}/archive`, {
            commandKey: commandKey('archive'),
            expectedPolicyRevision: editing.policyRevision,
          }).then(() => setEditingId(null));
        }}
        onIncorporate={() => {
          if (!editing) return;
          void mutate(`/life/activities/${editing.id}/policy`, {
            commandKey: commandKey('incorporate'),
            expectedPolicyRevision: editing.policyRevision,
            incorporation: 'INCORPORATED',
          });
        }}
      />
      <LineSheet
        activity={organizing}
        variant="organize"
        busy={pendingControl !== null}
        error={organizing ? error : null}
        onClose={() => {
          setOrganizeId(null);
          setPendingOrganizeDraft(null);
          setConflict(null);
          setError(null);
        }}
        peerActivities={activities}
        draftOverride={pendingOrganizeDraft}
        onConflictReview={(draft) => tryOrganizeSave(draft)}
        onSave={(draft: Draft) => {
          tryOrganizeSave(draft);
        }}
        onArchive={() => undefined}
        onIncorporate={() => undefined}
      />
      {moveProposal && liveSnapshot ? (() => {
        const { session, fromDay, fromStart, toDay, toStart } = moveProposal;
        const fromIso = isoFromWeekday(liveSnapshot.weekStart, fromDay);
        const toIso = isoFromWeekday(liveSnapshot.weekStart, toDay);
        const fromEnd = clockAfter(fromStart, session.minutes)?.end ?? fromStart;
        const toEnd = clockAfter(toStart, session.minutes)?.end ?? toStart;
        const [sh, sm] = toStart.split(':').map(Number);
        const targetStartMin = sh * 60 + sm;
        const targetEndMin = targetStartMin + session.minutes;
        const targetDayRow = projection.days.find((d) => d.day === toDay);
        const overlapHits = (targetDayRow?.clock ?? []).filter(
          (r) => r.sourceId !== session.id && r.order < targetEndMin && r.order + r.minutes > targetStartMin,
        );
        const conflictHits = overlapHits.filter(
          (h) => resolveOverlapKind(session.activityId, h.activityId, compatMap) === 'conflict',
        );
        const allowedHits = overlapHits.filter(
          (h) => resolveOverlapKind(session.activityId, h.activityId, compatMap) === 'allowed',
        );
        const firstConflictPeerId = conflictHits[0]?.activityId ?? null;
        return (
          <BottomSheet
            open
            finalFocus={sheetReturnFocusRef}
            onOpenChange={(open) => {
              if (!open && pendingControl === null) {
                setMoveProposal(null);
                setMoveError(null);
              }
            }}
            title={`Revisar movimiento: ${session.name}`}
            description={`${formatMinutes(session.minutes)}. Nada cambia hasta que confirmes.`}
            actions={
              <>
                <Button
                  variant="primary"
                  block
                  loading={pendingControl === 'save'}
                  disabled={pendingControl !== null && pendingControl !== 'save'}
                  onClick={() => void confirmMoveProposal()}
                >
                  Confirmar movimiento
                </Button>
                {firstConflictPeerId ? (
                  <Button
                    variant="secondary"
                    block
                    loading={pendingControl === 'compat'}
                    disabled={pendingControl !== null && pendingControl !== 'compat'}
                    onClick={() => void authorizeHabitualCompatibility(session.activityId, firstConflictPeerId)}
                  >
                    Pueden coincidir habitualmente
                  </Button>
                ) : null}
                <Button
                  variant="secondary"
                  block
                  disabled={pendingControl !== null}
                  onClick={() => {
                    const id = session.id;
                    setMoveProposal(null);
                    setMoveError(null);
                    setSessionId(id);
                  }}
                >
                  Ajustar en editor
                </Button>
                <Button
                  variant="ghost"
                  block
                  disabled={pendingControl !== null}
                  onClick={() => {
                    setMoveProposal(null);
                    setMoveError(null);
                  }}
                >
                  Cancelar
                </Button>
              </>
            }
          >
            <div style={{ display: 'grid', gap: 12 }}>
              <div className={weekLiveStyles.moveCompareGrid}>
                <div className={weekLiveStyles.moveBox}>
                  <span className={weekLiveStyles.moveBoxLabel}>Antes</span>
                  <span className={weekLiveStyles.moveBoxDay}>{longCivilDay(fromIso)}</span>
                  <span className={weekLiveStyles.moveBoxTime}>{`${fromStart}–${fromEnd}`}</span>
                </div>
                <div className={`${weekLiveStyles.moveBox} ${weekLiveStyles.moveBoxProposed}`}>
                  <span className={weekLiveStyles.moveBoxLabel}>Propuesta</span>
                  <span className={weekLiveStyles.moveBoxDay}>{longCivilDay(toIso)}</span>
                  <span className={weekLiveStyles.moveBoxTime}>{`${toStart}–${toEnd}`}</span>
                </div>
              </div>
              {conflictHits.length > 0 ? (
                <div className={weekLiveStyles.overlapCard} role="alert">
                  <p className={weekLiveStyles.moveScopeNote} style={{ color: '#f3f0ea' }}>
                    {`Coincide con ${Array.from(new Set(conflictHits.map((h) => h.name))).join(', ')} en esta franja. Puedes mover esta sesión igual o autorizar que coincidan habitualmente.`}
                  </p>
                </div>
              ) : allowedHits.length > 0 ? (
                <p className={weekLiveStyles.moveScopeNote}>
                  {`Coincidencia autorizada con ${Array.from(new Set(allowedHits.map((h) => h.name))).join(', ')}.`}
                </p>
              ) : (
                <p className={weekLiveStyles.moveScopeNote}>
                  Sin coincidencias en esta franja.
                </p>
              )}
              <p className={weekLiveStyles.moveScopeNote}>
                Solo cambia la planificación de esta sesión. Los registros ya guardados y tu rutina habitual no cambian.
              </p>
              {moveError ? (
                <p className={weekLiveStyles.moveScopeNote} style={{ color: '#e87979' }} role="alert">
                  {moveError}
                </p>
              ) : null}
            </div>
          </BottomSheet>
        );
      })() : null}

      {undoConflict ? (
        <BottomSheet
          open
          onOpenChange={(open) => {
            if (!open) setUndoConflict(null);
          }}
          title="No pudimos deshacer este movimiento."
          description="Esta sesión se modificó después de tu último cambio. Conservamos su horario actual."
          actions={
            <>
              <Button
                variant="primary"
                block
                onClick={() => {
                  const id = undoConflict.sessionId;
                  setUndoConflict(null);
                  setSessionConflict(false);
                  setSessionId(id);
                }}
              >
                Revisar sesión actual
              </Button>
              <Button variant="secondary" block onClick={() => setUndoConflict(null)}>
                Cerrar
              </Button>
            </>
          }
        >
          <div style={{ display: 'grid', gap: 10 }}>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#d9b87b' }}>
              Cambio posterior detectado
            </span>
            <div className={weekLiveStyles.moveBox}>
              <span className={weekLiveStyles.moveBoxLabel}>Horario vigente</span>
              <span className={weekLiveStyles.moveBoxDay}>
                {undoConflict.currentDay ? longCivilDay(undoConflict.currentDay) : undoConflict.title}
              </span>
              {undoConflict.currentStart ? (
                <span className={weekLiveStyles.moveBoxTime}>
                  {undoConflict.currentEnd
                    ? `${undoConflict.currentStart}–${undoConflict.currentEnd}`
                    : undoConflict.currentStart}
                </span>
              ) : null}
            </div>
            <p className={weekLiveStyles.moveScopeNote}>
              Tu rutina habitual y tus registros de ejecución permanecen intactos.
            </p>
          </div>
        </BottomSheet>
      ) : null}

      {undoMove ? (
        <Toast
          message={`Movida: ${undoMove.title}`}
          actionLabel="Deshacer"
          onAction={() => void handleUndoMove()}
        />
      ) : null}

      <ConflictSheet
        pair={conflict}
        activities={conflictActivities}
        elevation={organizeId ? 'raised' : 'default'}
        onClose={() => setConflict(null)}
        onMove={(id, schedule) => {
          if (pendingOrganizeDraft && organizing && id === organizing.id && schedule.kind !== 'weekly_count') {
            const next: Draft = {
              ...pendingOrganizeDraft,
              schedule: mergeV4IntoDoc(pendingOrganizeDraft.schedule, schedule),
            };
            setPendingOrganizeDraft(next);
            const pairs = scheduleDraftConflicts(activities, organizing.id, next);
            setConflict(pairs.length > 0 ? pairs[0]! : null);
            if (pairs.length === 0) void commitOrganizePolicy(next, organizing);
            return;
          }
          const row = activities.find((item) => item.id === id);
          if (!row?.policy || schedule.kind === 'weekly_count') return;
          void mutate(`/life/activities/${id}/policy`, {
            commandKey: commandKey('policy'),
            expectedPolicyRevision: row.policyRevision,
            schedule: mergeV4IntoDoc(row.policy.schedule, schedule),
          });
          setConflict(null);
        }}
        onEdit={(id) => {
          setConflict(null);
          if (organizing && id === organizing.id) return;
          setEditingId(id);
        }}
        onCompatible={(a, b) => {
          void (async () => {
            await authorizeHabitualCompatibility(a, b);
            if (!pendingOrganizeDraft || !organizing) {
              setConflict(null);
              return;
            }
            let next = pendingOrganizeDraft;
            if (a === organizing.id) next = addDraftCompatibility(next, b);
            if (b === organizing.id) next = addDraftCompatibility(next, a);
            setPendingOrganizeDraft(next);
            const pairs = scheduleDraftConflicts(activities, organizing.id, next, {
              bilateralCompatPeerIds: [a, b],
            });
            if (pairs.length === 0) {
              setConflict(null);
              await commitOrganizePolicy(next, organizing);
              return;
            }
            setConflict(pairs[0] ?? null);
          })();
        }}
      />
    </div>
  );
}
