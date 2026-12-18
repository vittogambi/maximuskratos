'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Circle,
  Contrast,
  Minus,
  Plus,
  SlidersHorizontal,
  Sun,
  Target,
} from 'lucide-react';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { getAccessToken } from '@/lib/auth/auth-storage';
import {
  fetchCalendarSummary,
  monthGridBoundsFor,
  weekBoundsFor,
  type DayActivitySummaryDto,
} from '@/lib/calendar-summary-api';
import { LivingDateStrip } from '@/features/week/calendar/LivingDateStrip';
import {
  JourneyApiError,
  saveRecord,
  type CalendarPayload,
  type PlanRow,
} from '@/lib/journey-api';
import { fetchPlansList } from '@/lib/plans-cache';
import {
  deleteLifeActivityLog,
  fetchActionLinks,
  fetchDailyReflections,
  fetchLifeActivityLogs,
  type DailyReflectionDto,
  type LifeActivityLogDto,
  type PlanActionActivityLinkDto,
} from '@/lib/life/life-records-api';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Toast } from '@/components/ui/Toast';
import type { AgendaProjection, AgendaRow } from '@/lib/life/agenda';
import { formatMinutes } from '@/lib/life/time';
import { TypeMark, typeColor } from '@/components/time/TypeMark';
import type { ActivityType } from '@/lib/life/model';
import { longCivilDay, shortWeekRange } from '@/lib/life/life-week';
import { CollapseMotion, MkMotionProvider, RevealBlock } from '@/components/motion/MkMotion';
import {
  ActionRecordSheet,
  type ActionRecordStatus,
  type RecordTargetAction,
} from '@/features/week/records/ActionRecordSheet';
import { DailyReflectionSheet } from '@/features/week/records/DailyReflectionSheet';
import { QuickCaptureSheet } from '@/features/week/records/QuickCaptureSheet';
import { briefActionTitle } from '@/lib/catalog-presentation';
import styles from './LifeHomeV4.module.css';

type LocalActionRecord = {
  actionId: string;
  day: string;
  occurrenceKey: string;
  status: ActionRecordStatus;
  note: string | null;
  revision?: number;
};

type FlatPlanAction = PlanRow['actions'][number] & {
  planId: string;
  planTitle: string;
  planTerritory: string | null;
};

const LABEL_MAP: Record<string, string> = {
  Dormir: 'Descanso',
  Trabajar: 'Trabajo',
  Estudiar: 'Estudios',
  Alimentarme: 'Comidas',
  Trasladarme: 'Traslados',
  'Mantener mi hogar': 'Hogar',
  'Tiempo en familia': 'Familia',
  Ocio: 'Tiempo personal',
};

const TERRITORY_LABELS: Record<string, string> = {
  MENTALIDAD: 'Mentalidad',
  RELACIONES: 'Relaciones',
  FINANZAS: 'Finanzas',
  SALUD_FISICA: 'Salud física',
};

const DAY_LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

function cleanName(name: string): string {
  if (LABEL_MAP[name]) return LABEL_MAP[name];
  let out = name;
  for (const [raw, pretty] of Object.entries(LABEL_MAP)) {
    if (out.startsWith(`${raw} `) || out.startsWith(`${raw}·`)) {
      out = `${pretty}${out.slice(raw.length)}`;
    }
  }
  return out;
}

function weekday(iso: string): number {
  const [year, month, day] = iso.split('-').map(Number);
  const value = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return value === 0 ? 7 : value;
}

function addIsoDays(iso: string, offset: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + offset)).toISOString().slice(0, 10);
}

function currentMinutesLocal(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

function guessTypeFromName(name: string): ActivityType {
  const lower = name.toLowerCase();
  if (/dormir|descanso/.test(lower)) return 'sleep';
  if (/trabaj/.test(lower)) return 'work';
  if (/gimnasio|fútbol|correr|entren|deport|movim/.test(lower)) return 'sport';
  if (/comida|aliment|cocin/.test(lower)) return 'food';
  if (/traslad|viaj/.test(lower)) return 'transit';
  if (/estudi|leer|curso|piano|revisar|organiz/.test(lower)) return 'learning';
  if (/familia|amig|social/.test(lower)) return 'social';
  if (/hogar|casa/.test(lower)) return 'home';
  return 'other';
}

export function LifeHome({
  today,
  weekStart,
  absent,
  projection,
  agenda,
  unquantifiedActivities = [],
  pending,
  directionStatement,
  calendar,
  continuityNotice = null,
  onDismissContinuity,
  returnHeadline = null,
  draftPlan = null,
  territorySummary = null,
  onCalendarRefresh,
  preparing,
  weekError,
  onPrepare,
}: {
  today: string;
  weekStart: string;
  absent: boolean;
  projection: AgendaProjection;
  next: { href: string; title: string; detail: string } | null;
  agenda: AgendaRow[];
  unquantifiedActivities?: { id: string; name: string; type: ActivityType }[];
  pending: { id: string; name: string; minutes: number; type: ActivityType; href: string }[];
  directionStatement?: string | null;
  calendar?: CalendarPayload | null;
  continuityNotice?: {
    id: string;
    headline: string;
    summary: string;
    action: { label: string; href: string } | null;
  } | null;
  onDismissContinuity?: () => void;
  returnHeadline?: string | null;
  draftPlan?: { id: string; title: string; href: string } | null;
  territorySummary?: { explored: number; inProgress: number; total: number } | null;
  onCalendarRefresh?: () => Promise<void> | void;
  preparing: boolean;
  weekError: boolean;
  onPrepare?: () => void;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialFecha = searchParams.get('fecha');
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    initialFecha && /^\d{4}-\d{2}-\d{2}$/.test(initialFecha) ? initialFecha : today,
  );
  const [calView, setCalView] = useState<'week' | 'month'>('week');
  const [calendarSummaries, setCalendarSummaries] = useState<Record<string, DayActivitySummaryDto>>({});
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [summaryBump, setSummaryBump] = useState(0);

  const isFuture = selectedDate > today;
  const isPast = selectedDate < today;
  const isToday = selectedDate === today;

  const handleSelectDate = useCallback(
    (iso: string) => {
      setSelectedDate(iso);
      const params = new URLSearchParams(searchParams.toString());
      if (iso === today) params.delete('fecha');
      else params.set('fecha', iso);
      const q = params.toString();
      router.replace(q ? `/panel?${q}` : '/panel', { scroll: false });
    },
    [router, searchParams, today],
  );

  const { user } = useAuthSession();
  const orientationStorageKey = `mk-life-home-orientation-dismissed:${user?.id ?? 'default'}`;
  const [showEarlier, setShowEarlier] = useState(false);
  const [orientationDismissed, setOrientationDismissed] = useState<boolean>(false);

  useEffect(() => {
    try {
      setOrientationDismissed(window.localStorage.getItem(orientationStorageKey) === '1');
    } catch {
      setOrientationDismissed(false);
    }
  }, [orientationStorageKey]);

  const dismissOrientation = useCallback(() => {
    setOrientationDismissed(true);
    try {
      window.localStorage.setItem(orientationStorageKey, '1');
    } catch {
      /* ignore storage errors */
    }
  }, [orientationStorageKey]);
  const [activePlans, setActivePlans] = useState<PlanRow[]>([]);
  const [links, setLinks] = useState<PlanActionActivityLinkDto[]>([]);
  const [todayReflection, setTodayReflection] = useState<DailyReflectionDto | null>(null);
  const [reflectionOpen, setReflectionOpen] = useState(false);
  const [recordTarget, setRecordTarget] = useState<RecordTargetAction | null>(null);
  const [quickBusyId, setQuickBusyId] = useState<string | null>(null);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [undoState, setUndoState] = useState<{
    actionId: string;
    day: string;
    occurrenceKey: string;
    title: string;
    previousStatus: ActionRecordStatus;
    revision: number | null;
  } | null>(null);
  const [todayLogs, setTodayLogs] = useState<LifeActivityLogDto[]>([]);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [quickActivity, setQuickActivity] = useState<{ id: string; name: string } | null>(null);
  const [localRecords, setLocalRecords] = useState<Map<string, LocalActionRecord>>(new Map());
  const quickLockRef = useRef(false);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    let mounted = true;
    Promise.all([
      fetchPlansList(token).catch(() => [] as PlanRow[]),
      fetchActionLinks(token).catch(() => [] as PlanActionActivityLinkDto[]),
      fetchDailyReflections(token, { from: selectedDate, to: selectedDate }).catch(() => [] as DailyReflectionDto[]),
      fetchLifeActivityLogs(token, { from: selectedDate, to: selectedDate }).catch(() => [] as LifeActivityLogDto[]),
    ]).then(([plans, actionLinks, reflections, logs]) => {
      if (!mounted) return;
      setActivePlans(
        plans.filter((p) => {
          const s = p.stage ?? p.status;
          return s === 'ACTIVE' || s === 'MAINTENANCE' || s === 'PREPARING';
        }),
      );
      setLinks(actionLinks);
      setTodayReflection(reflections.find((r) => r.day === selectedDate) ?? null);
      setTodayLogs(logs.filter((l) => l.day === selectedDate));
    });
    return () => {
      mounted = false;
    };
  }, [selectedDate, summaryBump]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    let cancelled = false;
    const bounds = calView === 'month' ? monthGridBoundsFor(selectedDate) : weekBoundsFor(selectedDate);
    setSummaryLoading(true);
    setSummaryError(null);
    void fetchCalendarSummary(token, { from: bounds.from, to: bounds.to })
      .then((res) => {
        if (cancelled) return;
        if (!res) {
          setSummaryError('No pudimos cargar los marcadores del calendario.');
          return;
        }
        setCalendarSummaries((prev) => {
          const next = { ...prev };
          for (const row of res.days) next[row.date] = row;
          return next;
        });
      })
      .finally(() => {
        if (!cancelled) setSummaryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedDate, calView, summaryBump]);

  // Keep local optimistic/confirmed records synced when calendar refreshes
  useEffect(() => {
    if (!calendar?.records) return;
    setLocalRecords(new Map());
  }, [calendar?.records]);

  const weekEnd = useMemo(() => addIsoDays(weekStart, 6), [weekStart]);

  const allRecords = useMemo(() => {
    const map = new Map<string, LocalActionRecord>();
    for (const r of calendar?.records ?? []) {
      const occKey = (r as { occurrenceKey?: string }).occurrenceKey?.trim() || 'default';
      const key = `${r.actionId}|${r.day}|${occKey}`;
      map.set(key, {
        actionId: r.actionId,
        day: r.day,
        occurrenceKey: occKey,
        status: r.status as ActionRecordStatus,
        note: r.note,
        revision: r.revision,
      });
    }
    for (const [k, r] of localRecords.entries()) {
      map.set(k, r);
    }
    return map;
  }, [calendar?.records, localRecords]);

  const recordFor = useCallback(
    (actionId: string, dayIso: string, occKey = 'default'): LocalActionRecord | undefined => {
      const exact = allRecords.get(`${actionId}|${dayIso}|${occKey}`);
      if (exact) return exact;
      if (occKey !== 'default') return undefined;
      return allRecords.get(`${actionId}|${dayIso}|default`);
    },
    [allRecords],
  );

  // Active plans from calendar (with fallback to fetched activePlans so Hero never falsely drops to planless)
  const activeCalendarPlans = useMemo(() => {
    const isActivePlan = (p: { status?: string | null; stage?: string | null }) => {
      if (p.status === 'PAUSED' || p.status === 'ARCHIVED' || p.stage === 'PAUSED' || p.stage === 'CLOSED') {
        return false;
      }
      return p.status === 'ACTIVE' || p.stage === 'ACTIVE' || p.stage === 'MAINTENANCE';
    };
    const fromCal = (calendar?.plans ?? []).filter(isActivePlan);
    if (fromCal.length > 0) return fromCal;
    return activePlans.filter(isActivePlan);
  }, [calendar?.plans, activePlans]);

  const allActivePlanActions = useMemo<FlatPlanAction[]>(
    () =>
      activeCalendarPlans.flatMap((p) =>
        (p.actions ?? [])
          .filter((a) => a.active !== false)
          .map((a) => ({
            ...a,
            title: briefActionTitle(a.title),
            planId: p.id,
            planTitle: p.title,
            planTerritory: p.territory ?? null,
          })),
      ),
    [activeCalendarPlans],
  );

  const leadPlan = useMemo(() => {
    if (activeCalendarPlans.length === 0) return null;
    // Deterministic stable criterion: plan with an active action today first, then explicit focus, then existing order
    const withTodayAction = activeCalendarPlans.find((p) =>
      (p.actions ?? []).some((a) => a.active !== false && (a.weekday == null || a.weekday === weekday(today))),
    );
    const focused = activeCalendarPlans.find((p) => (p as { isFocus?: boolean }).isFocus);
    return withTodayAction ?? focused ?? activeCalendarPlans[0] ?? null;
  }, [activeCalendarPlans, today]);
  const leadPlanActions = useMemo(() => {
    if (!leadPlan) return [];
    return allActivePlanActions.filter((a) => a.planId === leadPlan.id);
  }, [allActivePlanActions, leadPlan]);

  // Primary multi-session action for session chips widget
  const leadMultiAction = useMemo(() => {
    if (!leadPlanActions.length) return null;
    return (
      [...leadPlanActions].sort(
        (a, b) => (b.occasionsPerWeek ?? 1) - (a.occasionsPerWeek ?? 1),
      )[0] ?? null
    );
  }, [leadPlanActions]);

  // Real weekly records for the lead multi-session action (all explicit non-pending states, ordered by day & occurrence)
  const leadMultiWeekRecords = useMemo(() => {
    if (!leadMultiAction) return [] as LocalActionRecord[];
    const rows: LocalActionRecord[] = [];
    for (const r of allRecords.values()) {
      if (
        r.actionId === leadMultiAction.id &&
        r.status !== 'PENDING' &&
        r.day >= weekStart &&
        r.day <= weekEnd
      ) {
        rows.push(r);
      }
    }
    return rows.sort((a, b) => a.day.localeCompare(b.day) || a.occurrenceKey.localeCompare(b.occurrenceKey));
  }, [allRecords, leadMultiAction, weekStart, weekEnd]);

  const leadPlannedSessions = Math.max(1, Math.min(7, leadMultiAction?.occasionsPerWeek ?? 1));
  const otherLeadActions = useMemo(
    () => leadPlanActions.filter((a) => a.id !== leadMultiAction?.id),
    [leadPlanActions, leadMultiAction],
  );
  const leadPlanTotalSessions = useMemo(
    () => leadPlanActions.reduce((sum, a) => sum + Math.max(1, a.occasionsPerWeek ?? 1), 0),
    [leadPlanActions],
  );
  const leadPlanRecordCounts = useMemo(() => {
    const ids = new Set(leadPlanActions.map((a) => a.id));
    let done = 0;
    let partial = 0;
    let skipped = 0;
    for (const r of allRecords.values()) {
      if (!ids.has(r.actionId) || r.status === 'PENDING' || r.day < weekStart || r.day > weekEnd) continue;
      if (r.status === 'DONE') done += 1;
      else if (r.status === 'PARTIAL') partial += 1;
      else if (r.status === 'SKIPPED') skipped += 1;
    }
    return { done, partial, skipped };
  }, [allRecords, leadPlanActions, weekStart, weekEnd]);

  // Linked maps: lifeActivityId -> PlanActionActivityLinkDto and planActionId -> PlanActionActivityLinkDto
  const linkByActivityId = useMemo(() => {
    const map = new Map<string, PlanActionActivityLinkDto>();
    for (const link of links) map.set(link.lifeActivityId, link);
    return map;
  }, [links]);

  const linkByActionId = useMemo(() => {
    const map = new Map<string, PlanActionActivityLinkDto>();
    for (const link of links) map.set(link.planActionId, link);
    return map;
  }, [links]);

  const selectedDayNum = weekday(selectedDate);
  const selectedDayProj = projection.days.find((row) => row.day === selectedDayNum);
  const isInLoadedWeek = selectedDate >= weekStart && selectedDate <= weekEnd;
  const hasVerifiableHistoricalPlan = isToday ? !absent : isPast ? (!absent && isInLoadedWeek) : true;
  const selectedAgenda = isToday
    ? agenda
    : isPast
      ? hasVerifiableHistoricalPlan
        ? (selectedDayProj?.clock ?? [])
        : []
      : (selectedDayProj?.clock ?? []);
  const openTodayRows = !absent && hasVerifiableHistoricalPlan && selectedDayProj ? selectedDayProj.open : [];

  const nowMin = currentMinutesLocal();
  const earlierRows = isToday ? selectedAgenda.filter((row) => row.order + row.minutes <= nowMin) : [];
  const upcomingRows = isToday ? selectedAgenda.filter((row) => row.order + row.minutes > nowMin) : selectedAgenda;
  const earlierMinutes = earlierRows.reduce((sum, row) => sum + row.minutes, 0);

  // Deduplicate: which planActionIds are ALREADY represented by a linked habitual row in selected day's clocked agenda?
  const representedActionIds = useMemo(() => {
    const set = new Set<string>();
    for (const row of selectedAgenda) {
      const link = linkByActivityId.get(row.activityId);
      if (link) set.add(link.planActionId);
    }
    return set;
  }, [selectedAgenda, linkByActivityId]);

  const [expandLeadSessions, setExpandLeadSessions] = useState(false);

  const unlinkedTodayPlanActions = useMemo(
    () =>
      allActivePlanActions.filter((action) => {
        if (representedActionIds.has(action.id)) return false;
        if (isPast && !hasVerifiableHistoricalPlan) {
          // On historical dates without verified planning, show only actions with an explicit saved record on that date
          const rec = recordFor(action.id, selectedDate, 'default');
          return Boolean(rec && rec.status !== 'PENDING');
        }
        if (action.weekday != null && action.weekday !== selectedDayNum) return false;
        return true;
      }),
    [allActivePlanActions, representedActionIds, selectedDayNum, isPast, hasVerifiableHistoricalPlan, recordFor, selectedDate],
  );

  // Group pending sessions by activity name
  const pendingGrouped = useMemo(
    () =>
      Array.from(
        pending
          .reduce((map, row) => {
            const key = `${row.name}|${row.minutes}`;
            const prev = map.get(key);
            if (prev) prev.count += 1;
            else map.set(key, { ...row, count: 1 });
            return map;
          }, new Map<string, { id: string; name: string; minutes: number; type: ActivityType; href: string; count: number }>())
          .values(),
      ),
    [pending],
  );

  async function handleQuickToggleDone(
    actionId: string,
    title: string,
    dayIso: string,
    occurrenceKey = 'default',
  ) {
    const token = getAccessToken();
    const busyToken = `${actionId}|${occurrenceKey}`;
    if (!token || quickLockRef.current) return;
    quickLockRef.current = true;
    setQuickBusyId(busyToken);
    setRecordError(null);
    const existing = recordFor(actionId, dayIso, occurrenceKey);
    const prevStatus: ActionRecordStatus = existing?.status ?? 'PENDING';
    const nextStatus: ActionRecordStatus = prevStatus === 'DONE' ? 'PENDING' : 'DONE';
    const expectedRevision = typeof existing?.revision === 'number' ? existing.revision : null;
    try {
      const saved = await saveRecord(token, {
        actionId,
        day: dayIso,
        occurrenceKey: occurrenceKey === 'default' ? undefined : occurrenceKey,
        status: nextStatus,
        expectedRevision,
      });
      setLocalRecords((prev) => {
        const next = new Map(prev);
        next.set(`${actionId}|${dayIso}|${occurrenceKey}`, {
          actionId,
          day: dayIso,
          occurrenceKey,
          status: nextStatus,
          note: existing?.note ?? null,
          revision: typeof saved?.revision === 'number' ? saved.revision : (existing?.revision ?? 0) + 1,
        });
        return next;
      });
      if (nextStatus === 'DONE') {
        setUndoState({
          actionId,
          day: dayIso,
          occurrenceKey,
          title,
          previousStatus: prevStatus,
          revision: typeof saved?.revision === 'number' ? saved.revision : null,
        });
      } else {
        setUndoState(null);
      }
      setSummaryBump((n) => n + 1);
      await onCalendarRefresh?.();
    } catch (err) {
      if (err instanceof JourneyApiError && err.status === 409) {
        setRecordError('Este registro cambió en otra ventana. Actualizamos tu jornada.');
        setSummaryBump((n) => n + 1);
      await onCalendarRefresh?.();
      } else {
        setRecordError('No se pudo actualizar el registro. Inténtalo de nuevo.');
      }
    } finally {
      quickLockRef.current = false;
      setQuickBusyId(null);
    }
  }

  async function handleUndoQuick() {
    const token = getAccessToken();
    if (!token || !undoState || quickLockRef.current) return;
    quickLockRef.current = true;
    const prev = undoState;
    setUndoState(null);
    try {
      const saved = await saveRecord(token, {
        actionId: prev.actionId,
        day: prev.day,
        occurrenceKey: prev.occurrenceKey === 'default' ? undefined : prev.occurrenceKey,
        status: prev.previousStatus,
        expectedRevision: prev.revision,
      });
      setLocalRecords((cur) => {
        const next = new Map(cur);
        next.set(`${prev.actionId}|${prev.day}|${prev.occurrenceKey}`, {
          actionId: prev.actionId,
          day: prev.day,
          occurrenceKey: prev.occurrenceKey,
          status: prev.previousStatus,
          note: null,
          revision: typeof saved?.revision === 'number' ? saved.revision : 0,
        });
        return next;
      });
      setSummaryBump((n) => n + 1);
      await onCalendarRefresh?.();
    } catch {
      setRecordError('No se pudo deshacer el registro.');
    } finally {
      quickLockRef.current = false;
    }
  }

  function openRecordSheetFor(actionId: string, occurrenceKey = 'default', dayIso = selectedDate) {
    if (dayIso > today) return;
    const action = allActivePlanActions.find((a) => a.id === actionId);
    if (!action) return;
    const rec = recordFor(action.id, dayIso, occurrenceKey);
    setRecordTarget({
      actionId: action.id,
      planId: action.planId,
      title: action.title,
      territoryLabel: action.planTerritory ? TERRITORY_LABELS[action.planTerritory] ?? action.planTerritory : null,
      day: dayIso,
      occurrenceKey: occurrenceKey === 'default' ? undefined : occurrenceKey,
      doneWhen: action.doneWhen,
      currentStatus: rec?.status,
      currentNote: rec?.note,
      currentRevision: typeof rec?.revision === 'number' ? rec.revision : null,
    });
  }

  const weekDays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const iso = addIsoDays(weekStart, i);
        const dayNum = Number(iso.slice(8, 10));
        return { iso, letter: DAY_LETTERS[i], dayNum, isToday: iso === today };
      }),
    [weekStart, today],
  );

  const renderTimelineRow = (row: AgendaRow) => {
    const rowType = guessTypeFromName(row.name);
    const color = typeColor(rowType);
    let startTime = '';
    let endTime = '';
    if (row.piece === 'until') {
      startTime = '00:00';
      endTime = row.label.replace(/^Hasta las\s+/i, '').trim();
    } else if (row.piece === 'from') {
      startTime = row.label.replace(/^Desde las\s+/i, '').trim();
      endTime = '24:00';
    } else {
      const parts = row.label.split(' a ');
      startTime = parts[0] ?? row.label;
      endTime = parts[1] ?? '';
    }

    const linked = linkByActivityId.get(row.activityId);
    const sameActionRowsDay = linked
      ? selectedAgenda.filter((r) => linkByActivityId.get(r.activityId)?.planActionId === linked.planActionId).length
      : 0;
    const occKey =
      linked && sameActionRowsDay > 1
        ? row.sourceId || row.key
        : linked && recordFor(linked.planActionId, selectedDate, row.sourceId || row.key)
          ? row.sourceId || row.key
          : 'default';
    const linkedRecord = linked && !isFuture ? recordFor(linked.planActionId, selectedDate, occKey) : undefined;
    const isLinkedDone = linkedRecord?.status === 'DONE';
    const isLinkedPartial = linkedRecord?.status === 'PARTIAL';
    const isLinkedSkipped = linkedRecord?.status === 'SKIPPED';
    const isLinkedNA = linkedRecord?.status === 'NOT_APPLICABLE';
    const linkedBusy = linked ? quickBusyId === `${linked.planActionId}|${occKey}` : false;

    if (linked) {
      // Unified single row per occurrence: habitual activity linked explicitly to a PlanAction
      return (
        <li key={row.key}>
          <div className={styles.timeRow}>
            <span className={styles.timeCol}>
              <strong>{startTime}</strong>
              <span>{endTime}</span>
            </span>
            <div
              className={`${styles.timeCard} ${isLinkedDone ? styles.timeCardDone : ''} ${isLinkedPartial ? styles.timeCardPartial : ''}`}
            >
              <span
                className={styles.rail}
                style={{ background: isLinkedPartial ? '#ddb878' : isLinkedSkipped || isLinkedNA ? '#6d717c' : '#7ac99c' }}
                aria-hidden="true"
              />
              <span
                className={styles.iconPill}
                style={{ background: 'rgba(122, 201, 156, 0.16)', color: '#7ac99c', width: 32, height: 32 }}
              >
                <TypeMark type={rowType} size={15} />
              </span>
              {isFuture ? (
                <div style={{ minWidth: 0 }}>
                  <span className={styles.rowTitle}>{linked.actionTitle}</span>
                  <span className={styles.rowMeta}>{`Horario previsto, ${cleanName(row.name)}`}</span>
                </div>
              ) : (
                <button
                  type="button"
                  className={styles.rowTextBtn}
                  onClick={() => openRecordSheetFor(linked.planActionId, occKey, selectedDate)}
                >
                  <span className={styles.rowTitle}>{linked.actionTitle}</span>
                  <span className={styles.rowMeta}>
                    {isLinkedDone
                      ? `Registrada como hecha, ${cleanName(row.name)}`
                      : isLinkedPartial
                        ? `Hice una parte, ${cleanName(row.name)}`
                        : isLinkedSkipped
                          ? `No realizada, ${cleanName(row.name)}`
                          : isLinkedNA
                            ? `No correspondía, ${cleanName(row.name)}`
                            : `Vinculada con ${cleanName(row.name)}, acción de tu plan`}
                  </span>
                </button>
              )}
              {isFuture ? (
                <Link href={`/semana?vista=reloj&dia=${encodeURIComponent(selectedDate)}`} className={styles.pillAction}>
                  Mover
                </Link>
              ) : (
                <button
                  type="button"
                  className={`${styles.checkBtn} ${isLinkedDone ? styles.checkBtnDone : ''} ${isLinkedPartial ? styles.checkBtnPartial : ''} ${isLinkedSkipped || isLinkedNA ? styles.checkBtnMuted : ''}`}
                  aria-label={
                    isLinkedDone
                      ? `Desmarcar ${linked.actionTitle}`
                      : isLinkedPartial
                        ? `Revisar registro parcial de ${linked.actionTitle}`
                        : `Marcar ${linked.actionTitle} como hecha`
                  }
                  aria-pressed={isLinkedDone}
                  disabled={linkedBusy}
                  onClick={() => {
                    if (isLinkedPartial || isLinkedSkipped || isLinkedNA) {
                      openRecordSheetFor(linked.planActionId, occKey, selectedDate);
                    } else {
                      void handleQuickToggleDone(linked.planActionId, linked.actionTitle, selectedDate, occKey);
                    }
                  }}
                >
                  {isLinkedDone ? (
                    <Check size={15} strokeWidth={2.75} aria-hidden="true" />
                  ) : isLinkedPartial ? (
                    <Contrast size={15} aria-hidden="true" />
                  ) : isLinkedSkipped || isLinkedNA ? (
                    <Minus size={14} aria-hidden="true" />
                  ) : null}
                </button>
              )}
            </div>
          </div>
        </li>
      );
    }

    // Pure habitual activity: NO mandatory checkbox!
    return (
      <li key={row.key}>
        <Link href={`/semana?vista=reloj&lifeDia=${row.day ?? selectedDayNum}&sesion=${row.sourceId}`} className={styles.timeRow}>
          <span className={styles.timeCol}>
            <strong>{startTime}</strong>
            <span>{endTime}</span>
          </span>
          <span className={styles.timeCard}>
            <span className={styles.rail} style={{ background: color }} aria-hidden="true" />
            <span
              className={styles.iconPill}
              style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color, width: 32, height: 32 }}
            >
              <TypeMark type={rowType} size={15} />
            </span>
            <span style={{ minWidth: 0 }}>
              <span className={styles.rowTitle}>{cleanName(row.name)}</span>
              <span className={styles.rowMeta}>
                {row.piece === 'from'
                  ? 'Actividad habitual · Continúa mañana'
                  : row.piece === 'until'
                    ? 'Actividad habitual · Desde anoche'
                    : `Actividad habitual · ${formatMinutes(row.minutes)}`}
              </span>
            </span>
            <ChevronRight size={16} color="var(--color-text-secondary, #a6a9b2)" aria-hidden="true" />
          </span>
        </Link>
      </li>
    );
  };

  const primaryUnrecordedAction = useMemo(() => {
    const firstOpen = allActivePlanActions.find((a) => recordFor(a.id, today)?.status !== 'DONE');
    return firstOpen ?? allActivePlanActions[0] ?? null;
  }, [allActivePlanActions, recordFor, today]);

  // G0.1: Presentation-only deduplication when an unquantified habitual activity has a single
  // HABITUAL log today — show it once inside "Lo que forma parte de tu vida" with its real state
  // while keeping spontaneous logs and multiple distinct occurrences untouched.
  const singleUnquantifiedLogByActivity = useMemo(() => {
    const map = new Map<string, LifeActivityLogDto>();
    for (const act of unquantifiedActivities) {
      const actTitle = cleanName(act.name).toLowerCase();
      const matching = todayLogs.filter(
        (log) =>
          log.source === 'HABITUAL' &&
          (log.lifeActivityId === act.id || (!log.lifeActivityId && log.title.toLowerCase() === actTitle)),
      );
      if (matching.length === 1) {
        map.set(act.id, matching[0]);
      }
    }
    return map;
  }, [unquantifiedActivities, todayLogs]);

  const representedLogIds = useMemo(
    () => new Set(Array.from(singleUnquantifiedLogByActivity.values()).map((l) => l.id)),
    [singleUnquantifiedLogByActivity],
  );

  const visibleAgendaLogs = useMemo(
    () => todayLogs.filter((l) => !representedLogIds.has(l.id)),
    [todayLogs, representedLogIds],
  );

  return (
    <MkMotionProvider>
      <section className={styles.wrap} aria-label="Tu día">
        <RevealBlock delay={0}>
          <header className={styles.header}>
            <p className={styles.kicker}>{longCivilDay(selectedDate)}</p>
            <h2 className={styles.title}>
              {isFuture
                ? 'Lo que viene'
                : isPast
                  ? 'Lo que ocurrió'
                  : 'Tu día'}
            </h2>
            <p className={styles.sub}>
              {isFuture
                ? 'Sesiones previstas para esta fecha.'
                : isPast
                  ? 'Tus registros y notas de este día.'
                  : returnHeadline
                    ? returnHeadline
                    : absent
                      ? 'Tu rutina está lista. Aplica esta semana para ajustar fechas concretas.'
                      : leadPlan
                        ? 'Tu agenda de hoy y tu cambio en marcha.'
                        : 'Tu agenda y lo que quieras registrar hoy.'}
            </p>
          </header>
        </RevealBlock>

        <LivingDateStrip
          todayIso={today}
          selectedDate={selectedDate}
          onSelectDate={handleSelectDate}
          summaries={calendarSummaries}
          loading={summaryLoading}
          error={summaryError}
          onRetry={() => setSummaryBump((n) => n + 1)}
          layoutContext="life-home"
          viewMode={calView}
          onViewModeChange={setCalView}
        />

        {weekError ? (
          <p className={styles.errorNote} role="alert">
            No pudimos leer esta semana. Tu rutina habitual sigue intacta.
          </p>
        ) : null}

        {recordError ? (
          <p className={styles.errorNote} role="alert">
            {recordError}
          </p>
        ) : null}

        <div className={styles.desktopCols}>
          {/* LEFT COLUMN: Quick Capture + Active Change + Mi día + Unquantified + Por organizar hoy */}
          <div className={styles.colStack}>
            {/* 1. Quick Capture Bar (Today & Past) OR Future Planning Bar (NEVER recording on future dates) */}
            <RevealBlock delay={0.03}>
              {isFuture ? (
                <div style={{ display: 'grid', gap: 10 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <ButtonLink variant="primary" size="lg" block href={`/semana?vista=reloj&dia=${encodeURIComponent(selectedDate)}`}>
                      Organizar día
                    </ButtonLink>
                    <ButtonLink variant="secondary" size="lg" block href="/semana?vista=habitual">
                      Mi rutina
                    </ButtonLink>
                  </div>
                  <p className={styles.futureNotice} role="status">
                    Podrás registrar lo ocurrido cuando llegue este día.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <Button variant="primary" size="lg" block onClick={() => setCaptureOpen(true)}>
                    <Plus size={16} aria-hidden="true" />
                    Registrar algo
                  </Button>
                  <Button variant="secondary" size="lg" block onClick={() => setReflectionOpen(true)}>
                    Reflexionar
                  </Button>
                </div>
              )}
            </RevealBlock>

            {continuityNotice && isToday ? (
              <RevealBlock delay={0.035}>
                <section className={styles.continuityCard} aria-label="Continuidad">
                  <p className={styles.kicker}>Para retomar</p>
                  <h3 className={styles.orientTitle}>{continuityNotice.headline}</h3>
                  {continuityNotice.summary ? (
                    <p className={styles.sub}>{continuityNotice.summary}</p>
                  ) : null}
                  <div className={styles.continuityActions}>
                    {continuityNotice.action ? (
                      <ButtonLink variant="secondary" href={continuityNotice.action.href}>
                        {continuityNotice.action.label}
                      </ButtonLink>
                    ) : null}
                    {onDismissContinuity ? (
                      <button
                        type="button"
                        className={styles.dismissBtn}
                        onClick={onDismissContinuity}
                      >
                        Ocultar
                      </button>
                    ) : null}
                  </div>
                </section>
              </RevealBlock>
            ) : null}

            {/* 1b. Contextual, dismissible first-run orientation: full card only when member has neither active plans nor sessions today; compact bar when member already has sessions */}
            {!leadPlan && isToday && !orientationDismissed && agenda.length === 0 ? (
              <RevealBlock delay={0.04}>
                <section aria-label="Por dónde empezar" className={styles.orientCard}>
                  <div className={styles.orientHead}>
                    <div style={{ display: 'grid', gap: 2 }}>
                      <span className={styles.kicker}>Tu rutina ya está confirmada</span>
                      <h2 className={styles.orientTitle}>¿Por dónde quieres empezar hoy?</h2>
                    </div>
                    <button
                      type="button"
                      onClick={dismissOrientation}
                      aria-label="Ocultar orientación inicial"
                      className={styles.dismissBtn}
                    >
                      Ocultar
                    </button>
                  </div>
                  <div className={styles.orientList}>
                    <Link href="/semana" className={styles.orientRow}>
                      <span className={styles.orientRowText}>
                        <strong>Ver semana</strong>
                        <span>Ajusta horarios o aplica tus próximos días.</span>
                      </span>
                      <ChevronRight size={16} aria-hidden="true" />
                    </Link>
                    <Link href={draftPlan ? draftPlan.href : '/disenar'} className={styles.orientRow}>
                      <span className={styles.orientRowText}>
                        <strong>{draftPlan ? `Continuar: ${draftPlan.title}` : 'Diseñar un cambio'}</strong>
                        <span>{draftPlan ? 'Retoma tu borrador de plan.' : 'Crea un plan propio o adapta una plantilla.'}</span>
                      </span>
                      <ChevronRight size={16} aria-hidden="true" />
                    </Link>
                    <Link href="/explorar" className={styles.orientRow}>
                      <span className={styles.orientRowText}>
                        <strong>Explorar ámbitos</strong>
                        <span>Recorre Mentalidad, Finanzas, Relaciones y Salud física.</span>
                      </span>
                      <ChevronRight size={16} aria-hidden="true" />
                    </Link>
                  </div>
                </section>
              </RevealBlock>
            ) : !leadPlan && isToday && !orientationDismissed && agenda.length > 0 ? (
              <section aria-label="Siguientes opciones" className={styles.orientBar}>
                <div className={styles.orientLinks}>
                  <Link href={draftPlan ? draftPlan.href : '/disenar'} className={styles.orientPrimaryLink}>
                    {draftPlan ? 'Continuar borrador' : 'Diseñar un cambio'}
                  </Link>
                  <Link href="/explorar" className={styles.orientSecondaryLink}>
                    Explorar ámbitos
                  </Link>
                </div>
                <button
                  type="button"
                  onClick={dismissOrientation}
                  aria-label="Ocultar orientación inicial"
                  className={styles.dismissBtn}
                >
                  Ocultar
                </button>
              </section>
            ) : null}

            {/* 2. Primary Hero Card: Active Change (compact single row for 1 session; max 4 chips + expand for multi) */}
            {leadPlan && isToday ? (
              <RevealBlock delay={0.05}>
                <div className={styles.heroCard}>
                  <div className={styles.heroTop}>
                    <span className={styles.heroEyebrow}>
                      {activeCalendarPlans.length > 1 ? 'Tu cambio esta semana' : 'Tu cambio en marcha'}
                    </span>
                    <span className={styles.heroTerritory}>
                      {leadPlan.territory ? TERRITORY_LABELS[leadPlan.territory] ?? leadPlan.territory : (
                        <Target size={15} color="#80c5a5" aria-hidden="true" />
                      )}
                    </span>
                  </div>
                  {leadMultiAction && leadPlannedSessions === 1 && otherLeadActions.length === 0 ? (() => {
                    const rec = leadMultiWeekRecords[0];
                    const st = rec?.status;
                    const completed = st === 'DONE';
                    const partial = st === 'PARTIAL';
                    const skipped = st === 'SKIPPED';
                    const notApplicable = st === 'NOT_APPLICABLE';
                    const stateWord = completed
                      ? 'realizada'
                      : partial
                        ? 'parcial'
                        : skipped
                          ? 'no realizada'
                          : notApplicable
                            ? 'no correspondía'
                            : 'sin registro';
                    return (
                      <button
                        type="button"
                        className={`${styles.heroSingleRow} ${completed ? styles.heroSingleRowDone : partial ? styles.heroSingleRowPartial : ''}`}
                        onClick={() => openRecordSheetFor(leadMultiAction.id, rec?.occurrenceKey ?? 'default', rec?.day ?? today)}
                      >
                        <span className={styles.heroSingleBadge} aria-hidden="true">
                          {completed ? (
                            <Check size={15} strokeWidth={2.5} />
                          ) : partial ? (
                            <Contrast size={15} />
                          ) : skipped || notApplicable ? (
                            <Minus size={14} />
                          ) : (
                            <Circle size={14} />
                          )}
                        </span>
                        <span className={styles.heroSingleCopy}>
                          <strong className={styles.heroSingleTitle}>{leadPlan.title}</strong>
                          <span className={styles.heroSingleSub}>{`${leadMultiAction.title} · ${stateWord}`}</span>
                        </span>
                        <span className={styles.heroSingleAction} aria-hidden="true">
                          {completed ? <Check size={15} strokeWidth={2.4} /> : <ChevronRight size={16} />}
                        </span>
                      </button>
                    );
                  })() : (
                    <>
                      <h3 className={styles.heroTitle}>{leadPlan.title}</h3>
                      {leadMultiAction ? (() => {
                        const visibleCount = expandLeadSessions ? leadPlannedSessions : Math.min(4, leadPlannedSessions);
                        const remaining = Math.max(0, leadPlannedSessions - visibleCount);
                        return (
                          <>
                            {leadPlanActions.length > 1 ? (
                              <p style={{ margin: '2px 0 6px', fontSize: 12.5, color: 'var(--color-text-secondary)' }}>
                                <strong style={{ color: '#f3f1ed', fontWeight: 600 }}>{leadMultiAction.title}</strong>
                                {` · ${leadPlannedSessions} ${leadPlannedSessions === 1 ? 'vez' : 'veces'} por semana`}
                              </p>
                            ) : null}
                            <div className={styles.sessionChips} role="group" aria-label={`Sesiones de ${leadMultiAction.title}`}>
                              {Array.from({ length: visibleCount }, (_, idx) => {
                                const rec = leadMultiWeekRecords[idx];
                                const st = rec?.status;
                                const completed = st === 'DONE';
                                const partial = st === 'PARTIAL';
                                const skipped = st === 'SKIPPED';
                                const notApplicable = st === 'NOT_APPLICABLE';
                                const stateLabel = completed
                                  ? 'Realizada'
                                  : partial
                                    ? 'Parcial'
                                    : skipped
                                      ? 'No realizada'
                                      : notApplicable
                                        ? 'No correspondía'
                                        : 'Sin registro';
                                return (
                                  <button
                                    key={idx}
                                    type="button"
                                    className={`${styles.sessionChip} ${completed ? styles.sessionChipDone : ''}`}
                                    style={
                                      partial
                                        ? { borderColor: 'rgba(217, 184, 123, 0.5)', color: '#d9b87b' }
                                        : skipped || notApplicable
                                          ? { opacity: 0.78 }
                                          : undefined
                                    }
                                    onClick={() => openRecordSheetFor(leadMultiAction.id, rec?.occurrenceKey ?? 'default', rec?.day ?? today)}
                                  >
                                    {completed ? (
                                      <Check size={14} strokeWidth={2.5} aria-hidden="true" />
                                    ) : partial ? (
                                      <Contrast size={14} aria-hidden="true" />
                                    ) : skipped || notApplicable ? (
                                      <Minus size={14} aria-hidden="true" />
                                    ) : (
                                      <Circle size={14} aria-hidden="true" />
                                    )}
                                    <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1.18 }}>
                                      <strong>{`Sesión ${idx + 1}`}</strong>
                                      <small style={{ fontSize: 11, fontWeight: 500, opacity: 0.85 }}>{stateLabel}</small>
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                            {remaining > 0 || (expandLeadSessions && leadPlannedSessions > 4) ? (
                              <button
                                type="button"
                                className={styles.expandChipsBtn}
                                onClick={() => setExpandLeadSessions((v) => !v)}
                              >
                                {expandLeadSessions ? 'Ver menos sesiones' : `Ver ${remaining} sesiones más`}
                              </button>
                            ) : null}
                            {otherLeadActions.length > 0 ? (
                              <div style={{ display: 'grid', gap: 6, marginTop: 10, paddingTop: 10, borderTop: '1px solid rgba(244, 240, 232, 0.08)' }}>
                                {otherLeadActions.map((act) => {
                                  const actRecs = Array.from(allRecords.values()).filter(
                                    (r) => r.actionId === act.id && r.status !== 'PENDING' && r.day >= weekStart && r.day <= weekEnd,
                                  );
                                  const firstRec = actRecs[0];
                                  const actTimes = Math.max(1, act.occasionsPerWeek ?? 1);
                                  const statusWord =
                                    firstRec?.status === 'DONE'
                                      ? 'Realizada'
                                      : firstRec?.status === 'PARTIAL'
                                        ? 'Parcial'
                                        : firstRec?.status === 'SKIPPED'
                                          ? 'No realizada'
                                          : 'Sin registro';
                                  return (
                                    <button
                                      key={act.id}
                                      type="button"
                                      onClick={() => openRecordSheetFor(act.id, firstRec?.occurrenceKey ?? 'default', firstRec?.day ?? today)}
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: 10,
                                        minHeight: 44,
                                        padding: '8px 10px',
                                        borderRadius: 10,
                                        border: '1px solid rgba(244, 240, 232, 0.08)',
                                        background: 'rgba(16, 18, 22, 0.72)',
                                        color: '#f3f1ed',
                                        font: 'inherit',
                                        textAlign: 'left',
                                        cursor: 'pointer',
                                      }}
                                    >
                                      <span style={{ display: 'grid', gap: 1, minWidth: 0 }}>
                                        <strong style={{ fontSize: 13.5 }}>{act.title}</strong>
                                        <small style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                                          {`${actTimes} ${actTimes === 1 ? 'vez' : 'veces'} por semana · ${statusWord}`}
                                        </small>
                                      </span>
                                      <ChevronRight size={15} aria-hidden="true" style={{ flexShrink: 0, color: 'var(--color-text-secondary)' }} />
                                    </button>
                                  );
                                })}
                              </div>
                            ) : null}
                          </>
                        );
                      })() : null}
                    </>
                  )}
                  <div className={styles.heroFoot}>
                    <span className={styles.heroMeta} data-testid="home-plan-week-summary">
                      {leadPlanRecordCounts.done > 0 || leadPlanRecordCounts.partial > 0 || leadPlanRecordCounts.skipped > 0
                        ? [
                            leadPlanRecordCounts.done > 0 ? `${leadPlanRecordCounts.done} ${leadPlanRecordCounts.done === 1 ? 'realizada' : 'realizadas'}` : null,
                            leadPlanRecordCounts.partial > 0 ? `${leadPlanRecordCounts.partial} ${leadPlanRecordCounts.partial === 1 ? 'parcial' : 'parciales'}` : null,
                            leadPlanRecordCounts.skipped > 0 ? `${leadPlanRecordCounts.skipped} ${leadPlanRecordCounts.skipped === 1 ? 'no realizada' : 'no realizadas'}` : null,
                          ]
                            .filter(Boolean)
                            .join(', ')
                        : `${leadPlanTotalSessions} ${leadPlanTotalSessions === 1 ? 'sesión prevista' : 'sesiones previstas'} esta semana${leadPlanActions.length > 1 ? ` · ${leadPlanActions.length} acciones` : ''}`}
                    </span>
                    <Link href={`/planes/${leadPlan.id}`} className={styles.goldLink} style={{ minHeight: 'auto' }}>
                      Ver plan
                    </Link>
                  </div>
                </div>
              </RevealBlock>
            ) : null}

            {/* 3. Mi día / Lo que ocurrió / Lo que viene */}
            {selectedAgenda.length > 0 || unlinkedTodayPlanActions.length > 0 || (!isFuture && visibleAgendaLogs.length > 0) || isPast ? (
              <RevealBlock delay={0.08} className={styles.openSection}>
                <div className={styles.sectionHead}>
                  <h3 className={styles.sectionTitle}>
                    {isFuture ? 'Lo que viene' : isPast ? 'Lo que ocurrió' : absent ? 'Tu agenda habitual' : 'Tu agenda'}
                  </h3>
                  <Link href={`/semana?vista=reloj&dia=${encodeURIComponent(selectedDate)}`} className={styles.goldLink}>
                    Ver semana
                  </Link>
                </div>
                {absent && isToday && agenda.length > 0 ? (
                  <p className={styles.rowMeta} style={{ marginTop: -4 }}>
                    Vista previa, esta semana aún no se ha aplicado.
                  </p>
                ) : null}

                {/* On past dates, render recorded facts FIRST before any historical planning */}
                {isPast && visibleAgendaLogs.length > 0 ? (
                  <ul className={styles.timeline} aria-label="Hechos registrados en esta fecha">
                    {visibleAgendaLogs.map((log) => (
                      <li key={`log-${log.id}`}>
                        <div className={styles.timeRow}>
                          <span className={styles.timeCol}>
                            <strong>{log.source === 'HABITUAL' ? 'Rutina' : 'Hecho'}</strong>
                            <span>{log.actualMinutes ? `${log.actualMinutes} min` : 'Registrado'}</span>
                          </span>
                          <div className={`${styles.timeCard} ${log.status === 'DONE' ? styles.timeCardDone : ''}`}>
                            <span
                              className={styles.rail}
                              style={{ background: log.status === 'PARTIAL' ? '#d9b87b' : '#80c5a5' }}
                              aria-hidden="true"
                            />
                            <span
                              className={styles.iconPill}
                              style={{ background: 'rgba(128, 197, 165, 0.16)', color: '#80c5a5', width: 32, height: 32 }}
                            >
                              <Check size={15} aria-hidden="true" />
                            </span>
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <span className={styles.rowTitle}>{log.title}</span>
                              <span className={styles.rowMeta}>
                                {log.status === 'PARTIAL'
                                  ? 'Parcial'
                                  : log.status === 'SKIPPED'
                                    ? 'No realizada'
                                    : 'Realizada'}
                                {log.source === 'SPONTANEOUS' ? ', espontánea' : ', actividad habitual'}
                                {log.note ? `, ${log.note}` : ''}
                              </span>
                            </div>
                            <ActionMenu
                              label={`Opciones de ${log.title}`}
                              items={[
                                {
                                  label: 'Retirar este registro',
                                  destructive: true,
                                  onSelect: () => {
                                    const token = getAccessToken();
                                    if (!token) return;
                                    void deleteLifeActivityLog(token, log.id).then((res) => {
                                      if (res.ok) {
                                        setTodayLogs((prev) => prev.filter((item) => item.id !== log.id));
                                        setSummaryBump((n) => n + 1);
                                      }
                                    });
                                  },
                                },
                              ]}
                            />
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : null}

                {isPast && !hasVerifiableHistoricalPlan ? (
                  <div className={styles.historicalNotice}>
                    <p className={styles.historicalNoticeText}>
                      No tenemos una planificación guardada para este día. Puedes registrar lo que recuerdes.
                    </p>
                    <button
                      type="button"
                      className={styles.voluntaryBtn}
                      onClick={() => setCaptureOpen(true)}
                    >
                      Registrar otra actividad
                    </button>
                  </div>
                ) : null}

                {earlierRows.length > 0 ? (
                  <div>
                    <button
                      type="button"
                      className={styles.earlierToggle}
                      aria-expanded={showEarlier}
                      onClick={() => setShowEarlier((open) => !open)}
                    >
                      <span>
                        {earlierRows.length === 1
                          ? `1 actividad anterior · ${formatMinutes(earlierMinutes)} planificadas`
                          : `${earlierRows.length} actividades anteriores · ${formatMinutes(earlierMinutes)} planificadas`}
                      </span>
                      {showEarlier ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
                    </button>
                    <CollapseMotion open={showEarlier}>
                      <ul className={styles.timeline} style={{ paddingTop: '8px', paddingBottom: '8px', opacity: 0.85 }}>
                        {earlierRows.map(renderTimelineRow)}
                      </ul>
                    </CollapseMotion>
                  </div>
                ) : null}

                {upcomingRows.length > 0 ? (
                  <ul className={styles.timeline}>{upcomingRows.map(renderTimelineRow)}</ul>
                ) : null}

                {unlinkedTodayPlanActions.length > 0 ? (
                  <ul className={styles.timeline}>
                    {unlinkedTodayPlanActions.map((action) => {
                      const rec = isFuture ? undefined : recordFor(action.id, selectedDate, 'default');
                      const isDone = rec?.status === 'DONE';
                      const isPartial = rec?.status === 'PARTIAL';
                      const isSkipped = rec?.status === 'SKIPPED';
                      const isNA = rec?.status === 'NOT_APPLICABLE';
                      const actionType = guessTypeFromName(action.title);
                      const linkInfo = linkByActionId.get(action.id);
                      const minsPerOccasion = (action as { minutesPerOccasion?: number | null }).minutesPerOccasion ?? null;
                      const planOrigin = activeCalendarPlans.length > 1 ? `, ${action.planTitle}` : '';
                      const shownInHero =
                        Boolean(leadPlan && isToday && leadMultiAction && leadPlannedSessions === 1 && otherLeadActions.length === 0 && action.id === leadMultiAction.id);
                      if (shownInHero) return null;
                      const actionBusy = quickBusyId === `${action.id}|default`;
                      return (
                        <li key={action.id}>
                          <div className={styles.timeRow}>
                            <span className={styles.timeCol}>
                              <strong>Sin día</strong>
                              <span>semana</span>
                            </span>
                            <div className={`${styles.timeCard} ${isDone ? styles.timeCardDone : ''} ${isPartial ? styles.timeCardPartial : ''}`}>
                              <span
                                className={styles.rail}
                                style={{
                                  background: isDone
                                    ? 'var(--color-success)'
                                    : isPartial
                                      ? 'var(--mk-gold)'
                                      : isSkipped || isNA
                                        ? 'var(--color-text-muted)'
                                        : 'var(--mk-gold)',
                                }}
                                aria-hidden="true"
                              />
                              <span
                                className={styles.iconPill}
                                style={{
                                  background: isDone ? 'rgba(128, 197, 165, 0.16)' : 'rgba(217, 184, 123, 0.14)',
                                  color: isDone ? 'var(--color-success)' : 'var(--mk-gold)',
                                  width: 32,
                                  height: 32,
                                }}
                              >
                                <TypeMark type={actionType} size={15} />
                              </span>
                              {isFuture ? (
                                <div style={{ minWidth: 0 }}>
                                  <span className={styles.rowTitle}>{action.title}</span>
                                  <span className={styles.rowMeta}>{`Sin día asignado, acción de esta semana${planOrigin}`}</span>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  className={styles.rowTextBtn}
                                  onClick={() => openRecordSheetFor(action.id, 'default', selectedDate)}
                                >
                                  <span className={styles.rowTitle}>{action.title}</span>
                                  <span className={styles.rowMeta}>
                                    {isDone
                                      ? `Realizada${planOrigin}`
                                      : isPartial
                                        ? `Parcial${planOrigin}`
                                        : isSkipped
                                          ? `No realizada${planOrigin}`
                                          : isNA
                                            ? `No correspondía${planOrigin}`
                                            : linkInfo
                                              ? `Vinculada con ${linkInfo.lifeActivityTitle}${planOrigin}`
                                              : minsPerOccasion
                                                ? `${formatMinutes(minsPerOccasion)}, sin día asignado${planOrigin}`
                                                : `Sin día asignado esta semana${planOrigin}`}
                                  </span>
                                </button>
                              )}
                              {isFuture ? (
                                <Link href={`/planes/${action.planId}`} className={styles.pillAction}>
                                  Ver plan
                                </Link>
                              ) : (
                                <button
                                  type="button"
                                  className={`${styles.checkBtn} ${isDone ? styles.checkBtnDone : ''} ${isPartial ? styles.checkBtnPartial : ''} ${isSkipped || isNA ? styles.checkBtnMuted : ''}`}
                                  aria-label={
                                    isDone
                                      ? `Desmarcar ${action.title}`
                                      : isPartial
                                        ? `Revisar registro parcial de ${action.title}`
                                        : `Marcar ${action.title} como hecha`
                                  }
                                  aria-pressed={isDone}
                                  disabled={actionBusy}
                                  onClick={() => {
                                    if (isPartial || isSkipped || isNA) {
                                      openRecordSheetFor(action.id, 'default', selectedDate);
                                    } else {
                                      void handleQuickToggleDone(action.id, action.title, selectedDate, 'default');
                                    }
                                  }}
                                >
                                  {isDone ? (
                                    <Check size={15} strokeWidth={2.75} aria-hidden="true" />
                                  ) : isPartial ? (
                                    <Contrast size={15} aria-hidden="true" />
                                  ) : isSkipped || isNA ? (
                                    <Minus size={14} aria-hidden="true" />
                                  ) : null}
                                </button>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}

                {!isPast && visibleAgendaLogs.length > 0 ? (
                  <ul className={styles.timeline} aria-label="Actividades registradas hoy">
                    {visibleAgendaLogs.map((log) => (
                      <li key={`log-${log.id}`}>
                        <div className={styles.timeRow}>
                          <span className={styles.timeCol}>
                            <strong>{log.source === 'HABITUAL' ? 'Rutina' : isPast ? 'Hecho' : 'Hoy'}</strong>
                            <span>{log.actualMinutes ? `${log.actualMinutes} min` : 'Registrado'}</span>
                          </span>
                          <div className={`${styles.timeCard} ${log.status === 'DONE' ? styles.timeCardDone : ''}`}>
                            <span
                              className={styles.rail}
                              style={{ background: log.status === 'PARTIAL' ? '#ddb878' : '#8ec8aa' }}
                              aria-hidden="true"
                            />
                            <span
                              className={styles.iconPill}
                              style={{ background: 'rgba(142, 200, 170, 0.16)', color: '#8ec8aa', width: 32, height: 32 }}
                            >
                              <Check size={15} aria-hidden="true" />
                            </span>
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <span className={styles.rowTitle}>{log.title}</span>
                              <span className={styles.rowMeta}>
                                {log.status === 'PARTIAL'
                                  ? 'Parcial'
                                  : log.status === 'SKIPPED'
                                    ? 'No realizada'
                                    : isPast
                                      ? 'Realizada'
                                      : 'Realizada hoy'}
                                {log.source === 'SPONTANEOUS' ? ', espontánea' : ', actividad habitual'}
                                {log.note ? `, ${log.note}` : ''}
                              </span>
                            </div>
                            <ActionMenu
                              label={`Opciones de ${log.title}`}
                              items={[
                                {
                                  label: 'Retirar este registro',
                                  destructive: true,
                                  onSelect: () => {
                                    const token = getAccessToken();
                                    if (!token) return;
                                    void deleteLifeActivityLog(token, log.id).then((res) => {
                                      if (res.ok) {
                                        setTodayLogs((prev) => prev.filter((item) => item.id !== log.id));
                                      }
                                    });
                                  },
                                },
                              ]}
                            />
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : null}

                {!isFuture && primaryUnrecordedAction ? (
                  <button
                    type="button"
                    className={styles.altRecordBtn}
                    onClick={() => openRecordSheetFor(primaryUnrecordedAction.id, 'default', selectedDate)}
                  >
                    <SlidersHorizontal size={14} aria-hidden="true" />
                    <span>Registrar de otra manera</span>
                  </button>
                ) : null}
              </RevealBlock>
            ) : null}

            {/* 3. Por organizar hoy — ONLY when relevant open activities exist today */}
            {openTodayRows.length > 0 ? (
              <RevealBlock delay={0.13} className={styles.card}>
                <div className={styles.sectionHead}>
                  <h3 className={styles.sectionTitle}>Por organizar hoy</h3>
                  <span className={styles.sectionCount}>
                    {openTodayRows.length === 1 ? '1 actividad' : `${openTodayRows.length} actividades`}
                  </span>
                </div>
                <ul className={styles.actionList}>
                  {openTodayRows.map((row) => {
                    const rowType = guessTypeFromName(row.name);
                    const color = typeColor(rowType);
                    return (
                      <li key={row.key}>
                        <div className={styles.actionRow}>
                          <div className={styles.actionLeft}>
                            <span
                              className={styles.iconPill}
                              style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}
                            >
                              <TypeMark type={rowType} size={16} />
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <span className={styles.rowTitle}>{cleanName(row.name)}</span>
                              <span className={styles.rowMeta}>{formatMinutes(row.minutes)} sin horario fijo</span>
                            </div>
                          </div>
                          <Link
                            href={`/semana?vista=reloj&lifeDia=${selectedDayNum}&sesion=${row.sourceId}`}
                            className={styles.pillAction}
                          >
                            Poner hora
                          </Link>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </RevealBlock>
            ) : null}
            {/* 3b. También forma parte de tu vida (Unquantified recognized activities — today only, or past dates with confirmed week) */}
            {!isFuture && (!isPast || hasVerifiableHistoricalPlan) && unquantifiedActivities.length > 0 ? (
              <RevealBlock delay={0.14} className={styles.card}>
                <div className={styles.sectionHead}>
                  <h3 className={styles.sectionTitle}>Lo que forma parte de tu vida</h3>
                  <Link href="/semana?vista=habitual" className={styles.goldLink}>
                    Mi rutina
                  </Link>
                </div>
                <ul className={styles.actionList}>
                  {unquantifiedActivities.map((act) => {
                    const color = typeColor(act.type);
                    const actTitle = cleanName(act.name);
                    const linked = linkByActivityId.get(act.id);
                    const singleLog = singleUnquantifiedLogByActivity.get(act.id);
                    const loggedToday = Boolean(singleLog);
                    const rowStateCopy = linked
                      ? `Vinculada con ${linked.actionTitle}`
                      : singleLog?.status === 'PARTIAL'
                        ? 'Hice una parte'
                        : singleLog?.status === 'SKIPPED'
                          ? 'Hoy no la hice'
                          : singleLog
                            ? 'Registrada hoy'
                            : 'Actividad habitual';
                    return (
                      <li key={act.id}>
                        <div className={styles.actionRow}>
                          <div className={styles.actionLeft}>
                            <span
                              className={styles.iconPill}
                              style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}
                            >
                              <TypeMark type={act.type} size={16} />
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <span className={styles.rowTitle}>{actTitle}</span>
                              <span className={styles.rowMeta}>{rowStateCopy}</span>
                            </div>
                          </div>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                            {singleLog ? (
                              <>
                                <ActionMenu
                                  label={`Opciones de ${actTitle}`}
                                  items={[
                                    {
                                      label: 'Registrar otra experiencia',
                                      onSelect: () => {
                                        setQuickActivity({ id: act.id, name: actTitle });
                                        setCaptureOpen(true);
                                      },
                                    },
                                    {
                                      label: 'Retirar registro de hoy',
                                      destructive: true,
                                      onSelect: () => {
                                        const token = getAccessToken();
                                        if (!token) return;
                                        void deleteLifeActivityLog(token, singleLog.id).then((res) => {
                                          if (res.ok) {
                                            setTodayLogs((prev) => prev.filter((item) => item.id !== singleLog.id));
                                          }
                                        });
                                      },
                                    },
                                  ]}
                                />
                                <button
                                  type="button"
                                  className={`${styles.checkBtn} ${singleLog.status === 'DONE' ? styles.checkBtnDone : ''} ${singleLog.status === 'PARTIAL' ? styles.checkBtnPartial : ''} ${singleLog.status === 'SKIPPED' ? styles.checkBtnMuted : ''}`}
                                  aria-label={`Estado registrado de ${actTitle}`}
                                  onClick={() => {
                                    setQuickActivity({ id: act.id, name: actTitle });
                                    setCaptureOpen(true);
                                  }}
                                >
                                  {singleLog.status === 'DONE' ? (
                                    <Check size={15} strokeWidth={2.75} aria-hidden="true" />
                                  ) : singleLog.status === 'PARTIAL' ? (
                                    <Contrast size={15} aria-hidden="true" />
                                  ) : (
                                    <Minus size={14} aria-hidden="true" />
                                  )}
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                className={styles.voluntaryBtn}
                                aria-label={`Registrar ${actTitle}`}
                                onClick={() => {
                                  if (linked) {
                                    openRecordSheetFor(linked.planActionId);
                                  } else {
                                    setQuickActivity({ id: act.id, name: actTitle });
                                    setCaptureOpen(true);
                                  }
                                }}
                              >
                                Registrar
                              </button>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <p className={styles.rowMeta} style={{ margin: 0 }}>
                  Registra cuando tenga sentido para ti. Sin obligaciones diarias.
                </p>
              </RevealBlock>
            ) : null}
          </div>

          {/* RIGHT COLUMN: Saved Reflection (only when present) + Esta semana strip + Tu dirección */}
          <div className={styles.colStack}>
            {!isFuture && todayReflection ? (
              <RevealBlock delay={0.14} className={`${styles.card} ${styles.reflectionCard}`}>
                <div className={styles.reflectionTop}>
                  <span className={styles.reflectionIcon} aria-hidden="true">
                    <Sun size={18} />
                  </span>
                  <div>
                    <h3 className={styles.sectionTitle}>
                      {isPast ? 'Tu reflexión de este día' : 'Tu reflexión de hoy'}
                    </h3>
                    <p className={styles.rowMeta}>Guardada por ti</p>
                  </div>
                </div>
                {todayReflection.note ? (
                  <p className={styles.reflectionPreview}>«{todayReflection.note}»</p>
                ) : null}
                <Button variant="secondary" block onClick={() => setReflectionOpen(true)}>
                  Revisar mi reflexión
                </Button>
              </RevealBlock>
            ) : null}

            {/* 5. Esta semana (contextual link to Week & Review, NO duplicate day strip or 168h bar) */}
            <RevealBlock delay={0.18} className={styles.card}>
              <div className={styles.sectionHead}>
                <h3 className={styles.sectionTitle}>Tu semana</h3>
                <Link href="/semana/revision" className={styles.goldLink}>
                  Revisar
                </Link>
              </div>
              <p className={styles.sub}>
                {pendingGrouped.length > 0
                  ? `${pendingGrouped.reduce((s, g) => s + g.count, 0)} sesiones pendientes de organizar. Ajusta lo que cambie.`
                  : absent
                    ? 'Tu rutina está disponible. Puedes organizar fechas concretas cuando quieras.'
                    : 'Consulta lo organizado y ajusta lo que cambie.'}
              </p>
              {absent && onPrepare && !isPast ? (
                <div style={{ display: 'grid', gap: 8 }}>
                  <ButtonLink variant="secondary" block href={`/semana?vista=reloj&dia=${encodeURIComponent(selectedDate)}`}>
                    Consultar semana
                  </ButtonLink>
                  <Button variant="ghost" block loading={preparing} onClick={onPrepare}>
                    {`Preparar semana (${shortWeekRange(weekStart)})`}
                  </Button>
                </div>
              ) : (
                <ButtonLink variant="secondary" block href={`/semana?vista=reloj&dia=${encodeURIComponent(selectedDate)}`}>
                  {isPast ? 'Consultar semana' : 'Abrir semana'}
                </ButtonLink>
              )}
            </RevealBlock>

            {/* 6. Other plans (compact, showing real stage clearly; PREPARING != ACTIVE) */}
            {activePlans.filter((p) => p.id !== leadPlan?.id).length > 0 ? (
              <RevealBlock delay={0.2} className={styles.card}>
                <div className={styles.sectionHead}>
                  <h3 className={styles.sectionTitle}>
                    {`Otros cambios (${activePlans.filter((p) => p.id !== leadPlan?.id).length})`}
                  </h3>
                  <Link href="/planes" className={styles.goldLink}>
                    Ver todos
                  </Link>
                </div>
                <ul className={styles.actionList}>
                  {activePlans
                    .filter((p) => p.id !== leadPlan?.id)
                    .slice(0, 4)
                    .map((plan) => {
                      const stage = plan.stage ?? plan.status;
                      const stageLabel =
                        stage === 'PREPARING'
                          ? 'En preparación'
                          : stage === 'PAUSED'
                            ? 'En pausa'
                            : 'En marcha';
                      return (
                        <li key={plan.id}>
                          <Link href={`/planes/${plan.id}`} className={styles.actionRow}>
                            <div style={{ minWidth: 0 }}>
                              <span className={styles.rowTitle}>{plan.title}</span>
                              <span className={styles.rowMeta}>{stageLabel}</span>
                            </div>
                            <ChevronRight size={16} color="var(--color-text-secondary, #a6a9b2)" aria-hidden="true" />
                          </Link>
                        </li>
                      );
                    })}
                </ul>
              </RevealBlock>
            ) : null}

            {/* 7. Tu dirección (ONLY when real persisted direction exists) */}
            {directionStatement ? (
              <RevealBlock delay={0.22} className={styles.card}>
                <p className={styles.kicker}>Tu dirección</p>
                <p className={styles.directionQuote}>{directionStatement}</p>
                <Link href="/proposito" className={styles.goldLink} style={{ minHeight: 'auto' }}>
                  Revisar mi dirección
                </Link>
              </RevealBlock>
            ) : null}

            {/* 8. Autoconocimiento y ámbitos (compacto, sin duplicar matriz 4x3) */}
            {territorySummary ? (
              <RevealBlock delay={0.24} className={styles.card}>
                <div className={styles.sectionHead}>
                  <h3 className={styles.sectionTitle}>Autoconocimiento</h3>
                  <Link href="/explorar" className={styles.goldLink}>
                    Ver ámbitos
                  </Link>
                </div>
                <p className={styles.sub}>
                  {territorySummary.explored === territorySummary.total
                    ? 'Tus cuatro ámbitos están explorados.'
                    : territorySummary.explored > 0 || territorySummary.inProgress > 0
                      ? `${territorySummary.explored} de ${territorySummary.total} ámbitos explorados.`
                      : 'Explora Mentalidad, Finanzas, Relaciones y Salud física a tu ritmo.'}
                </p>
                <div className={styles.inlineActionRow}>
                  <ButtonLink variant="secondary" href="/explorar">
                    Explorar ámbitos
                  </ButtonLink>
                  <Link href="/diagnostico?alcance=general" className={styles.orientSecondaryLink}>
                    Cuestionario
                  </Link>
                </div>
              </RevealBlock>
            ) : null}
          </div>
        </div>

        <ActionRecordSheet
          open={Boolean(recordTarget)}
          target={recordTarget}
          todayIso={today}
          onClose={() => setRecordTarget(null)}
          onSaved={(saved) => {
            const occ = saved.occurrenceKey?.trim() || 'default';
            setLocalRecords((prev) => {
              const next = new Map(prev);
              next.set(`${saved.actionId}|${saved.day}|${occ}`, {
                actionId: saved.actionId,
                day: saved.day,
                occurrenceKey: occ,
                status: saved.status,
                note: saved.note,
                revision: saved.revision ?? 0,
              });
              return next;
            });
            setSummaryBump((n) => n + 1);
            void onCalendarRefresh?.();
          }}
        />

        <DailyReflectionSheet
          open={reflectionOpen && !isFuture}
          day={selectedDate}
          initial={todayReflection}
          activities={Array.from(
            new Map(
              selectedAgenda.map((row) => [row.activityId, { id: row.activityId, label: cleanName(row.name) }]),
            ).values(),
          )}
          plans={activePlans.map((p) => ({ id: p.id, label: p.title }))}
          onClose={() => setReflectionOpen(false)}
          onSaved={(saved) => {
            setTodayReflection(saved);
            setSummaryBump((n) => n + 1);
          }}
        />

        <QuickCaptureSheet
          open={captureOpen && !isFuture}
          initialActivity={quickActivity}
          todayIso={today}
          selectedDate={selectedDate}
          activities={Array.from(
            new Map([
              ...selectedAgenda.map((row) => [row.activityId, { id: row.activityId, name: cleanName(row.name) }] as const),
              ...unquantifiedActivities.map((act) => [act.id, { id: act.id, name: cleanName(act.name) }] as const),
            ]).values(),
          )}
          plans={activePlans.map((p) => ({ id: p.id, title: p.title }))}
          onClose={() => {
            setCaptureOpen(false);
            setQuickActivity(null);
          }}
          onOpenReflection={() => setReflectionOpen(true)}
          onLogged={(savedLog) => {
            if (savedLog.day === selectedDate) {
              setTodayLogs((prev) => [savedLog, ...prev]);
            }
            setSummaryBump((n) => n + 1);
          }}
        />

        {undoState ? (
          <Toast
            message={`Registrada: ${undoState.title}`}
            actionLabel="Deshacer"
            onAction={() => void handleUndoQuick()}
          />
        ) : null}
      </section>
    </MkMotionProvider>
  );
}
