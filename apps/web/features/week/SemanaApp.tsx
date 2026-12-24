'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { memberSectionGeneration, peekWeekSection, writeWeekSection } from '@/lib/member-section-cache';
import { draftSnapshot, occurrenceApplied, overlayWeek, weekSessions, clockAfter, type WeekSession } from '@/lib/life/life-overlay';
import { commandKeyForAttempt, editorAfterAttempt } from '@/features/week/life-save';
import { buildCompatibilityMap, resolveOverlapKind } from '@/lib/life/life-compatibility';
import { addIsoDays, isoFromWeekday, lifeErrorCopy, longCivilDay, mondayOf, santiagoNowMinutes, santiagoToday, weekdayFromIso } from '@/lib/life/life-week';
import { mergeV4IntoDoc } from '@/lib/life/life-schedule-map';
import { ConflictSheet } from '@/features/week/editor/ConflictSheet';
import { InsightScreen } from '@/features/week/InsightScreen';
import { HabitualLibrary } from '@/features/week/routine/HabitualLibrary';
import { AddActivitySheet } from '@/features/week/editor/AddActivitySheet';
import { PlanWeekStrip } from '@/features/week/PlanWeekStrip';
import { ActionSlotPicker, type SlotSelection } from '@/components/time/ActionSlotPicker';
import {
  fetchPlanPlacements,
  savePlanPlacements,
  type PlanPlacement,
  type PlanPlacementsActionDto,
  type PlanPlacementsWeekDto,
} from '@/lib/plan-placements-api';
import { briefActionTitle } from '@/lib/catalog-presentation';
import { HelpSheet } from '@/features/search/HelpSheet';
import { CalendarExportSheet } from '@/features/week/CalendarExportSheet';
import styles from '@/components/time/Fundacion.module.css';
import weekLiveStyles from '@/features/week/calendar/WeekLive.module.css';
import { DAY_LABEL, type ActivityType, type Incorporation } from '@/lib/life/model';
import { projectAgenda, type AgendaRow } from '@/lib/life/agenda';
import { analyzeWeek, formatMinutes, formatSpanRange, overlapRanges, type ConflictPair } from '@/lib/life/time';
import { LineSheet, type Draft } from '@/features/week/editor/LineSheet';
import { RowScopeSheet } from '@/features/week/editor/RowScopeSheet';
import { rowEditScope, type RowScope } from '@/features/week/editor/row-scope';
import { SessionEditor } from '@/features/week/editor/SessionEditor';
import {
  WeekSkeleton,
  WeekSurface,
  type DragMoveProposal,
  type Period,
  type Presentation,
} from '@/features/week/calendar/WeekSurface';
import { earliestRoutineEffectiveFrom } from '@/features/week/calendar/plan-day';
import type {
  DatedWeekResponse,
  OccurrenceView,
  SnapshotResponse,
  TemplateResponse,
  VirtualItem,
} from '@/lib/life/life-types';
import { commandKey, defaultSchedule, toInventoryActivity } from '@/lib/life/present';

type CommitResult = {
  ok: boolean;
  status: number;
  code?: string;
  unknown: boolean;
  body: Record<string, unknown> | null;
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
  const accountId = user?.id ?? null;
  const [token, setToken] = useState<string | null>(null);
  const vistaRaw = searchParams.get('vista');
  const vista = vistaRaw === 'rutina' ? 'habitual' : vistaRaw;
  const lifeWeek = searchParams.get('lifeWeek') ?? searchParams.get('semana');
  const requestedDiaParam = searchParams.get('dia');
  const requestedLifeDiaParam = searchParams.get('lifeDia');
  const requestedPlanId = searchParams.get('planId');
  const requestedProgramar = searchParams.get('programar') === '1';
  const requestedExport = searchParams.get('exportar') === '1';
  const consumedProgramarRef = useRef(false);
  const consumedExportRef = useRef(false);
  const requestGenRef = useRef(0);
  const cachedWeek = peekWeekSection(accountId);
  const [template, setTemplate] = useState<TemplateResponse | null>(cachedWeek?.template ?? null);
  const [snapshot, setSnapshot] = useState<SnapshotResponse | null>(cachedWeek?.snapshot ?? null);
  const [dated, setDated] = useState<SnapshotResponse | null>(null);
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

  useEffect(() => {
    if (desktopInitRef.current) return;
    desktopInitRef.current = true;
    if (typeof window !== 'undefined' && window.innerWidth >= 960) {
      setPeriod('week');
      setPresentation('grid');
    }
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
  const routineEffectiveFrom = useMemo(
    () => earliestRoutineEffectiveFrom(template?.activities),
    [template?.activities],
  );
  const [focusDay, setFocusDay] = useState(1);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(searchParams.get('sesion'));
  const [sessionSeed, setSessionSeed] = useState<{ day: number; start?: string | null } | null>(null);
  const [slotTarget, setSlotTarget] = useState<{ day: number; minute: number; start: string } | null>(null);
  const [planPlacements, setPlanPlacements] = useState<PlanPlacementsWeekDto | null>(null);
  const [planPlacementsLoading, setPlanPlacementsLoading] = useState(false);
  const [slotPlanAction, setSlotPlanAction] = useState<PlanPlacementsActionDto | null>(null);
  const [slotPlanPick, setSlotPlanPick] = useState<SlotSelection>(null);
  const [slotPlanBusy, setSlotPlanBusy] = useState(false);
  const [slotPlanError, setSlotPlanError] = useState<string | null>(null);
  const planPlacementsReq = useRef(0);
  const [gapChoice, setGapChoice] = useState<{ day: number; start: string; options: { id: string; name: string; minutes: number }[] } | null>(null);
  const [scopeTarget, setScopeTarget] = useState<{ activityId: string; name: string; dayIso: string | null } | null>(null);
  const [scopeKind, setScopeKind] = useState<Exclude<RowScope, { kind: 'session' }> | null>(null);
  const [routineFromCalendar, setRoutineFromCalendar] = useState(false);
  const [conflict, setConflict] = useState<ConflictPair | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [weekMissing, setWeekMissing] = useState<string | null>(null);
  const [pendingControl, setPendingControl] = useState<string | null>(null);
  const [sessionConflict, setSessionConflict] = useState(false);
  const [attemptKey, setAttemptKey] = useState<string | null>(null);
  const [attemptBody, setAttemptBody] = useState<string | null>(null);
  const [gate, setGate] = useState<'loading' | 'ok' | 'blocked' | 'mismatch' | 'error' | 'guest'>(cachedWeek ? 'ok' : 'loading');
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
  const selectedMonday =
    lifeWeek && /^\d{4}-\d{2}-\d{2}$/.test(lifeWeek)
      ? mondayOf(lifeWeek)
      : requestedDiaParam && /^\d{4}-\d{2}-\d{2}$/.test(requestedDiaParam)
        ? mondayOf(requestedDiaParam)
        : currentMonday;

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
    if (gate === 'guest') router.replace(`/login?next=${encodeURIComponent(returnTo)}`);
  }, [gate, router]);

  useEffect(() => {
    if (!token || !template || !selectedMonday || selectedMonday === currentMonday) {
      setDated(null);
      setDatedMode(null);
      setDatedStatus('idle');
      return;
    }
    let cancelled = false;
    setDatedStatus('loading');
    void api(`/life/week?weekStart=${selectedMonday}`, token, { method: 'GET' })
      .then((result) => {
        if (cancelled) return;
        if (result.status >= 400) {
          setError(lifeErrorCopy(result.body.code, result.body.message ?? 'No se pudo leer esa semana.'));
          setDatedStatus('error');
          return;
        }
        const week = result.body as DatedWeekResponse;
        setDatedMode(week.mode);
        setDated(virtualAsSnapshot(week, template));
        setDatedStatus('ok');
        setError(null);
      })
      .catch(() => {
        if (cancelled) return;
        setError('No se pudo leer esa semana.');
        setDatedStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [token, template, selectedMonday, currentMonday, datedTick]);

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
        setError(lifeErrorCopy(result.body.code, result.body.message ?? 'No se pudo guardar.'));
        return { ok: false, status: result.status, code: result.body.code, unknown: false, body: null };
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

  const activities = (template?.activities ?? []).filter((row) => !row.archivedAt);
  const editing = activities.find((row) => row.id === editingId) ?? null;
  const inventory = useMemo(() => activities.map(toInventoryActivity), [activities]);
  const compatMap = useMemo(() => buildCompatibilityMap(inventory), [inventory]);
  const report = useMemo(() => analyzeWeek(inventory), [inventory]);
  const metrics = template?.metrics ?? [];
  const liveSnapshot = dated ?? snapshot;
  const viewingCurrent = !selectedMonday || selectedMonday === currentMonday;
  const planWeekStart = selectedMonday ?? liveSnapshot?.weekStart ?? template?.weekStart ?? null;

  const reloadPlanPlacements = useCallback(() => {
    if (!token || !planWeekStart) return;
    const request = ++planPlacementsReq.current;
    setPlanPlacementsLoading(true);
    void fetchPlanPlacements(token, planWeekStart, requestedPlanId)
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
  }, [token, planWeekStart, requestedPlanId]);

  useEffect(() => {
    if (surface !== 'dated') return;
    reloadPlanPlacements();
  }, [surface, reloadPlanPlacements, summaryBump]);
  const readOnly = Boolean(datedMode && datedMode !== 'REALIZED');
  const modeLabel =
    datedMode === 'VIRTUAL'
      ? 'Historial no materializado'
      : datedMode === 'FORECAST'
        ? 'Previsión futura'
        : datedMode === 'REALIZED' && !viewingCurrent
          ? 'Semana persistida'
          : 'Semana actual';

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

  async function createActivity(title: string, typeKey: string, incorporation: Incorporation, catalogKey: string | null) {
    if (typeKey === 'sleep' || catalogKey === 'sleep') {
      const existing = activities.find((row) => row.catalogKey === 'sleep' || row.policy?.typeKey === 'sleep');
      if (existing) {
        setAddSheetOpen(false);
        setEditingId(existing.id);
        return;
      }
    }
    const created = (await mutate('/life/activities', {
      commandKey: commandKey('create'),
      catalogKey,
      title,
      typeKey,
      commitment: typeKey === 'sleep' ? 'NON_NEGOTIABLE' : typeKey === 'work' ? 'REQUIRED' : 'DESIRED',
      tracking: catalogKey === 'gym' ? 'OPTIONAL' : 'NONE',
      incorporation,
      schedule: defaultSchedule(typeKey, catalogKey, incorporation),
    })) as { activities?: { id: string; policy?: { title?: string } }[] } | null;
    const id =
      created?.activities?.find((row: { policy?: { title?: string } }) => row.policy?.title === title)?.id ??
      created?.activities?.at(-1)?.id;
    setAddSheetOpen(false);
    if (id) setEditingId(id);
  }

  function goWeek(monday: string | null, nextSurface: Surface) {
    const params = new URLSearchParams();
    if (nextSurface === 'habitual') params.set('vista', 'habitual');
    if (nextSurface === 'dated') params.set('vista', 'reloj');
    if (monday && template && monday !== mondayOf(template.today)) params.set('lifeWeek', monday);
    const href = params.toString() ? `/semana?${params.toString()}` : '/semana';
    const current = `${window.location.pathname}${window.location.search}`;
    if (current !== href) router.replace(href);
    setSurface(nextSurface);
  }

  const incorporated = inventory.filter((row) => row.incorporation === 'INCORPORATED');
  const shown = surface === 'dated' ? overlayWeek(incorporated, liveSnapshot) : incorporated;
  const repeatingWeek = surface !== 'dated' || !liveSnapshot || liveSnapshot.mode === 'ABSENT';
  const projection = projectAgenda(shown, analyzeWeek(shown), { includeCarried: repeatingWeek });
  const sessions = weekSessions(incorporated, surface === 'dated' ? liveSnapshot : null);
  const openSession = sessions.find((row) => row.id === sessionId) ?? null;
  const freeSessions = sessions.filter((row) => row.day === null && row.status !== 'CANCELLED');

  function dayPreview(source: typeof shown, day: number) {
    const slice = projectAgenda(source, analyzeWeek(source), { includeCarried: repeatingWeek }).days[day - 1];
    if (!slice) return null;
    return { clocked: slice.clockedMinutes, open: slice.openMinutes, undescribed: slice.undescribedMinutes };
  }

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

  async function writePlace(
    session: WeekSession,
    draft: { day: number; start: string | null },
    control: 'save' | 'replace' | 'clear-hour',
    expectedRevisionOverride?: number,
  ): Promise<{ ok: boolean; conflict?: boolean; revision?: number }> {
    if (!liveSnapshot || session.shield) return { ok: false };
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
      return { ok: false, conflict: true };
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
    return { ok: false };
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

  function onAgendaRow(row: AgendaRow) {
    if (surface !== 'dated') {
      setRoutineFromCalendar(false);
      setEditingId(row.activityId);
      return;
    }
    const dayNumber = row.day ?? focusDay;
    const dayIso = selectedMonday ? isoFromWeekday(selectedMonday, dayNumber) : null;
    const session = sessions.find((item) => item.id === row.sourceId);
    const scope = rowEditScope({
      mode: (viewingCurrent ? liveSnapshot?.mode : datedMode) ?? null,
      viewingCurrent,
      dayIso,
      today: template?.today ?? '',
      hasSession: Boolean(session),
      planAssignment: false,
    });
    if (scope.kind === 'session' && session) {
      captureSheetFocus();
      setSessionConflict(false);
      const todayNumber = template?.today ? weekdayFromIso(template.today) : focusDay;
      const seedDay = viewingCurrent && focusDay < todayNumber ? todayNumber : focusDay;
      setSessionSeed(session.day == null ? { day: seedDay } : null);
      setSessionId(session.id);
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
      <div className={`${styles.shell} ${styles.weekShell}`} data-ready="0" data-gate="loading" data-state="loading" aria-busy="true">
        <WeekSkeleton />
      </div>
    );
  }

  if (gate === 'blocked' || gate === 'guest') {
    return (
      <div className={`${styles.shell} ${styles.weekShell}`} data-ready="0" data-gate={gate} data-state={gate}>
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
    <div className={`${styles.shell} ${styles.weekShell}`} data-mk-hm="true" data-busy={pendingControl ? '1' : '0'} data-ready={template ? '1' : '0'} data-surface={surface} data-sessions={sessions.length}>
      <div className={styles.main}>
        {surface === 'dated' && !viewingCurrent && datedMode ? (
          <p className={styles.muted}>
            {datedMode === 'VIRTUAL'
              ? 'Esta semana ya pasó. Ves tu rutina habitual como referencia. No se puede modificar.'
              : datedMode === 'FORECAST'
                ? 'Esta semana todavía no empieza. Ves tu rutina habitual como referencia.'
                : 'Esta semana ya pasó. Los horarios ya no se pueden cambiar.'}
          </p>
        ) : null}
        {surface === 'habitual' && template ? (
          <HabitualLibrary
            template={template}
            report={report}
            datedTabLabel="Calendario"
            onSelectDated={() => goWeek(currentMonday, 'dated')}
            onEdit={(id) => {
              setError(null);
              setEditingId(id);
            }}
            onAdd={() => {
              setError(null);
              setAddSheetOpen(true);
            }}
          />
        ) : null}
        {surface === 'dated' && template && token ? (
          <div className={weekLiveStyles.mobilePlanStrip}>
            <PlanWeekStrip
              token={token}
              weekStart={selectedMonday ?? liveSnapshot?.weekStart ?? template.weekStart}
              todayIso={template.today}
              activities={shown}
              planFilterId={requestedPlanId}
              sharedPlacements={planPlacements}
              sharedLoading={planPlacementsLoading}
              onReloadPlacements={reloadPlanPlacements}
              onSelectPlan={(planId) => {
                const params = new URLSearchParams(searchParams.toString());
                params.set('planId', planId);
                router.replace(`/semana?${params.toString()}`);
              }}
              onClearPlan={() => {
                const params = new URLSearchParams(searchParams.toString());
                params.delete('planId');
                const qs = params.toString();
                router.replace(qs ? `/semana?${qs}` : '/semana');
              }}
              onChanged={() => setSummaryBump((b) => b + 1)}
            />
          </div>
        ) : null}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
          {surface === 'dated' && token && (selectedMonday ?? template?.weekStart) ? (
            <Button variant="ghost" onClick={() => setExportOpen(true)}>
              Exportar calendario
            </Button>
          ) : null}
          <Button variant="ghost" onClick={() => setHelpOpen(true)}>
            Ayuda
          </Button>
        </div>
        {surface === 'dated' && template ? (
          <div data-plan-context={requestedPlanId ? '1' : '0'}>
          <WeekSurface
            scope={surface}
            viewingCurrent={viewingCurrent}
            absent={Boolean(liveSnapshot && liveSnapshot.mode === 'ABSENT')}
            readOnly={surface === 'dated' && (readOnly || !viewingCurrent)}
            weekStart={selectedMonday ?? liveSnapshot?.weekStart ?? template.weekStart}
            today={template.today}
            routineEffectiveFrom={routineEffectiveFrom}
            nowMinutes={nowMinutes ?? undefined}
            focusDay={focusDay}
            period={period}
            presentation={presentation}
            activities={shown}
            projection={projection}
            pendingControl={pendingControl}
            weekError={surface === 'dated' ? weekMissing : null}
            summaryBump={summaryBump}
            onPeriod={setPeriod}
            onPresentation={setPresentation}
            onFocusDay={setFocusDay}
            onScope={(next) => goWeek(next === 'dated' ? currentMonday : null, next)}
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
            onPickEmptySlot={
              surface === 'dated' && !readOnly && liveSnapshot?.mode !== 'ABSENT'
                ? (day, minute) => {
                    captureSheetFocus();
                    const start = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
                    setSlotTarget({ day, minute, start });
                  }
                : undefined
            }
            planPanelNode={
              surface === 'dated' && token ? (
                <PlanWeekStrip
                  token={token}
                  weekStart={selectedMonday ?? liveSnapshot?.weekStart ?? template.weekStart}
                  todayIso={template.today}
                  activities={shown}
                  planFilterId={requestedPlanId}
                  sharedPlacements={planPlacements}
                  sharedLoading={planPlacementsLoading}
                  onReloadPlacements={reloadPlanPlacements}
                  onSelectPlan={(planId) => {
                    const params = new URLSearchParams(searchParams.toString());
                    params.set('planId', planId);
                    router.replace(`/semana?${params.toString()}`);
                  }}
                  onClearPlan={() => {
                    const params = new URLSearchParams(searchParams.toString());
                    params.delete('planId');
                    const qs = params.toString();
                    router.replace(qs ? `/semana?${qs}` : '/semana');
                  }}
                  onChanged={() => setSummaryBump((b) => b + 1)}
                />
              ) : null
            }
            onGap={(day, minute, gapMinutes) => {
              const start = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
              const eligible = freeSessions.filter((row) => row.minutes <= gapMinutes);
              if (eligible.length === 0) return;
              if (eligible.length === 1) {
                setSessionSeed({ day, start });
                setSessionConflict(false);
                setSessionId(eligible[0].id);
                return;
              }
              setGapChoice({
                day,
                start,
                options: eligible.map((row) => ({ id: row.id, name: row.name, minutes: row.minutes })),
              });
            }}
            freeSessions={freeSessions.map((row) => ({ id: row.id, name: row.name, minutes: row.minutes, type: row.type }))}
          />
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
        {surface === 'dated' && !viewingCurrent && datedStatus === 'loading' && !dated ? (
          <WeekSkeleton />
        ) : null}
        {surface === 'dated' && datedStatus === 'error' && !dated ? (
          <MemberError
            title="No pudimos leer esa semana"
            message={typeof navigator !== 'undefined' && navigator.onLine === false ? 'No tienes conexión. Inténtalo cuando vuelvas a tenerla.' : 'Inténtalo de nuevo.'}
            onRetry={() => setDatedTick((tick) => tick + 1)}
          />
        ) : null}
        <SessionEditor
          session={openSession}
          weekStart={liveSnapshot?.weekStart ?? template?.weekStart ?? ''}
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
          description="Agenda una sesión que ya existe o añade una actividad a tu rutina."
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
              Agendar sesión
            </Button>
            <Button
              variant="secondary"
              block
              onClick={() => {
                setAddChooserOpen(false);
                setAddSheetOpen(true);
              }}
            >
              Añadir a mi rutina
            </Button>
          </div>
        </BottomSheet>
        <BottomSheet
          open={slotTarget !== null}
          onOpenChange={(open) => {
            if (!open) {
              setSlotTarget(null);
              setSlotPlanAction(null);
              setSlotPlanPick(null);
              setSlotPlanError(null);
            }
          }}
          finalFocus={sheetReturnFocusRef}
          title="Agendar sesión"
          description={
            slotTarget
              ? `${DAY_LABEL[slotTarget.day]} · ${slotTarget.start}`
              : 'Elige qué quieres agendar.'
          }
          actions={
            slotPlanAction ? (
              <>
                <Button
                  variant="primary"
                  block
                  loading={slotPlanBusy}
                  onClick={() => {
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
                      setSlotTarget(null);
                      setSlotPlanAction(null);
                      setSlotPlanPick(null);
                      reloadPlanPlacements();
                      setSummaryBump((b) => b + 1);
                    });
                  }}
                >
                  Confirmar horario
                </Button>
                <Button
                  variant="secondary"
                  block
                  onClick={() => {
                    setSlotPlanPick(slotPlanPick ?? (slotTarget ? { day: slotTarget.day, start: slotTarget.start } : null));
                  }}
                >
                  Cambiar horario
                </Button>
                <Button
                  variant="ghost"
                  block
                  onClick={() => {
                    setSlotPlanAction(null);
                    setSlotPlanPick(null);
                    setSlotPlanError(null);
                  }}
                >
                  Volver
                </Button>
              </>
            ) : (
              <Button
                variant="ghost"
                block
                onClick={() => {
                  setSlotTarget(null);
                  setSlotPlanAction(null);
                }}
              >
                Cancelar
              </Button>
            )
          }
        >
          {slotPlanAction && slotTarget ? (
            <div style={{ display: 'grid', gap: 10 }}>
              <p style={{ margin: 0 }}>{briefActionTitle(slotPlanAction.title)}</p>
              <p className={styles.muted} style={{ margin: 0 }}>
                {`${DAY_LABEL[(slotPlanPick ?? slotTarget).day]} · ${(slotPlanPick ?? slotTarget).start}`}
                {slotPlanAction.minutesPerOccasion ? ` · ${slotPlanAction.minutesPerOccasion} min` : ''}
              </p>
              {slotPlanPick ? (
                <ActionSlotPicker
                  activityName={briefActionTitle(slotPlanAction.title)}
                  durationMinutes={slotPlanAction.minutesPerOccasion}
                  activities={shown}
                  weekStart={planWeekStart ?? ''}
                  todayIso={template?.today ?? ''}
                  value={slotPlanPick}
                  onChange={setSlotPlanPick}
                  allowFlexible={false}
                />
              ) : null}
              {slotPlanError ? <p className={styles.muted} role="alert">{slotPlanError}</p> : null}
            </div>
          ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {freeSessions.length > 0 ? (
              <>
                <p className={styles.muted} style={{ margin: 0, fontSize: 12.5 }}>
                  Sesiones pendientes
                </p>
                {groupFreeSessions(freeSessions).map((group) => (
                  <Button
                    key={group[0].id}
                    variant="secondary"
                    block
                    onClick={() => {
                      if (!slotTarget) return;
                      const picked = slotTarget;
                      setSlotTarget(null);
                      setSessionSeed({ day: picked.day, start: picked.start });
                      setSessionConflict(false);
                      setSessionId(group[0].id);
                    }}
                  >
                    {`${group[0].name} · ${formatMinutes(group[0].minutes)}`}
                  </Button>
                ))}
              </>
            ) : null}
            {viewingCurrent && planPlacements?.actions?.some((action) => (planPlacements.placementsByActionId[action.actionId] ?? []).length < action.occasionsPerWeek) ? (
              <>
                <p className={styles.muted} style={{ margin: 0, fontSize: 12.5 }}>
                  Acciones de mis planes
                </p>
                {planPlacements.actions
                  .filter((action) => (planPlacements.placementsByActionId[action.actionId] ?? []).length < action.occasionsPerWeek && Boolean(action.minutesPerOccasion && action.minutesPerOccasion >= 1))
                  .map((action) => (
                    <Button
                      key={action.actionId}
                      variant="secondary"
                      block
                      onClick={() => {
                        if (!slotTarget) return;
                        setSlotPlanAction(action);
                        setSlotPlanPick({ day: slotTarget.day, start: slotTarget.start });
                        setSlotPlanError(null);
                      }}
                    >
                      {`${briefActionTitle(action.title)}${action.minutesPerOccasion ? ` · ${action.minutesPerOccasion} min` : ''}`}
                    </Button>
                  ))}
                {planPlacements.actions.some((action) => (planPlacements.placementsByActionId[action.actionId] ?? []).length < action.occasionsPerWeek && !(action.minutesPerOccasion && action.minutesPerOccasion >= 1)) ? (
                  <p className={styles.muted} style={{ margin: 0, fontSize: 12.5 }}>
                    Hay acciones sin duración definida. Ábrelas en el plan para indicarla antes de agendar.
                  </p>
                ) : null}
              </>
            ) : null}
            <p className={styles.muted} style={{ margin: 0, fontSize: 12.5 }}>
              Otras opciones
            </p>
            <Button
              variant="secondary"
              block
              onClick={() => {
                setSlotTarget(null);
                setAddSheetOpen(true);
              }}
            >
              Añadir a mi rutina
            </Button>
            <p className={styles.muted} style={{ margin: 0, fontSize: 12.5 }}>
              Añadir a mi rutina modifica lo que se repite cada semana.
            </p>
          </div>
          )}
        </BottomSheet>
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
          {freeSessions.length === 0 ? (
            <p className={styles.muted}>
              No tienes sesiones pendientes de agendar.
            </p>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {groupFreeSessions(freeSessions).map((group) => (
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
          busy={pendingControl !== null}
          existingActivities={activities}
          onClose={() => setAddSheetOpen(false)}
          onPickCatalog={(catalogKey, title, typeKey, incorporation) => {
            void createActivity(title, typeKey, incorporation, catalogKey);
          }}
          onCreateCustom={(title, typeKey: ActivityType, incorporation) => {
            void createActivity(title, typeKey, incorporation, null);
          }}
          onEditExisting={(id) => {
            setAddSheetOpen(false);
            setEditingId(id);
          }}
        />
        <HelpSheet open={helpOpen} onClose={() => setHelpOpen(false)} />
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
      <BottomSheet
        open={gapChoice !== null}
        onOpenChange={(open) => {
          if (!open) setGapChoice(null);
        }}
        title="Agendar sesión"
        description={gapChoice ? `${longCivilDay(isoFromWeekday(selectedMonday ?? template?.weekStart ?? '', gapChoice.day))}, desde las ${gapChoice.start}` : undefined}
        actions={
          <Button variant="ghost" block onClick={() => setGapChoice(null)}>
            Cancelar
          </Button>
        }
      >
        <div style={{ display: 'grid', gap: 8 }}>
          {gapChoice?.options.map((option) => (
            <Button
              key={option.id}
              variant="secondary"
              block
              onClick={() => {
                setSessionSeed({ day: gapChoice.day, start: gapChoice.start });
                setSessionConflict(false);
                setSessionId(option.id);
                setGapChoice(null);
              }}
            >
              {`${option.name}, ${formatMinutes(option.minutes)}`}
            </Button>
          ))}
        </div>
      </BottomSheet>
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
        busy={pendingControl !== null}
        error={editing ? error : null}
        fromCalendar={routineFromCalendar}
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
        activities={inventory}
        onClose={() => setConflict(null)}
        onMove={(id, schedule) => {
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
          setEditingId(id);
        }}
        onCompatible={() => setConflict(null)}
      />
    </div>
  );
}
