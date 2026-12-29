'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  BookOpen,
  Calendar,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronLeft,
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
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button, ButtonLink } from '@/components/ui/Button';
import { MkIcon, territoryIdentity } from '@/components/ui/MkIcon';
import { Toast } from '@/components/ui/Toast';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { getAccessToken } from '@/lib/auth/auth-storage';
import {
  fetchCalendarSummary,
  monthGridBoundsFor,
  weekBoundsFor,
  type DayActivitySummaryDto,
} from '@/lib/calendar-summary-api';
import { LivingDateStrip } from '@/features/week/calendar/LivingDateStrip';
import { monthListAround } from '@/features/week/calendar/scrollable-month';
import {
  JourneyApiError,
  saveRecord,
  type CalendarPayload,
  type PlanRow,
} from '@/lib/journey-api';
import { fetchPlansList } from '@/lib/plans-cache';
import { fetchPlanPlacements, type PlanPlacementsWeekDto } from '@/lib/plan-placements-api';
import { postLife } from '@/lib/life/life-client';
import { commandKey, defaultSchedule } from '@/lib/life/present';
import type { TemplateActivity } from '@/lib/life/life-types';
import {
  deleteLifeActivityLog,
  fetchActionLinks,
  fetchDailyReflections,
  fetchLifeActivityLogs,
  type DailyReflectionDto,
  type LifeActivityLogDto,
  type PlanActionActivityLinkDto,
} from '@/lib/life/life-records-api';
import type { AgendaProjection, AgendaRow } from '@/lib/life/agenda';
import { formatMinutes } from '@/lib/life/time';
import { TypeMark, typeColor } from '@/components/time/TypeMark';
import type { ActivityType, Incorporation } from '@/lib/life/model';
import { longCivilDay, shortWeekRange } from '@/lib/life/life-week';
import { CollapseMotion, MkMotionProvider, RevealBlock } from '@/components/motion/MkMotion';
import { AddActivitySheet, type AddActivityPersistResult } from '@/features/week/editor/AddActivitySheet';
import { persistResultFromCreateBody } from '@/features/week/editor/add-activity-catalog';
import { habitualPlanningSummary, pickTemplateActivity, semanaActivityHref } from '@/features/week/editor/activity-intent';
import {
  ActionRecordSheet,
  type ActionRecordStatus,
  type RecordTargetAction,
} from '@/features/week/records/ActionRecordSheet';
import { DailyReflectionSheet } from '@/features/week/records/DailyReflectionSheet';
import {
  QuickCaptureSheet,
  type QuickPlanOccurrence,
} from '@/features/week/records/QuickCaptureSheet';
import { creationOccurrenceKey } from '@/features/week/records/record-identity';
import { briefActionTitle } from '@/lib/catalog-presentation';
import { HelpSheet } from '@/features/search/HelpSheet';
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
  templateActivities = [],
  onLifeRefresh,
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
  templateActivities?: TemplateActivity[];
  onLifeRefresh?: () => Promise<void> | void;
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
  const [datePickerOpen, setDatePickerOpen] = useState(false);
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
      params.delete('accion');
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
  const [planPlacements, setPlanPlacements] = useState<PlanPlacementsWeekDto | null>(null);
  const [links, setLinks] = useState<PlanActionActivityLinkDto[]>([]);
  const [todayReflection, setTodayReflection] = useState<DailyReflectionDto | null>(null);
  const [reflectionOpen, setReflectionOpen] = useState(false);
  const [recordTarget, setRecordTarget] = useState<RecordTargetAction | null>(null);
  const [quickBusyId, setQuickBusyId] = useState<string | null>(null);
  const [recentPulseKey, setRecentPulseKey] = useState<string | null>(null);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [undoState, setUndoState] = useState<{
    actionId: string;
    day: string;
    occurrenceKey: string;
    title: string;
    previousStatus: ActionRecordStatus;
    revision: number | null;
  } | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);
  const [todayLogs, setTodayLogs] = useState<LifeActivityLogDto[]>([]);
  const [overnightLogs, setOvernightLogs] = useState<LifeActivityLogDto[]>([]);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [quickActivity, setQuickActivity] = useState<{ id: string; name: string; type?: ActivityType } | null>(null);
  const [quickPlanActionId, setQuickPlanActionId] = useState<string | null>(null);
  const [addActivityOpen, setAddActivityOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const consumedActionRef = useRef<string | null>(null);

  useEffect(() => {
    const accion = searchParams.get('accion');
    if (!accion) {
      consumedActionRef.current = null;
      return;
    }
    if (consumedActionRef.current === accion) return;
    consumedActionRef.current = accion;
    if (accion === 'registrar' && selectedDate <= today) {
      setQuickActivity(null);
      setQuickPlanActionId(null);
      setCaptureOpen(true);
    }
    if (accion === 'reflexion' && selectedDate <= today) {
      setReflectionOpen(true);
    }
    const params = new URLSearchParams(searchParams.toString());
    params.delete('accion');
    const q = params.toString();
    router.replace(q ? `/panel?${q}` : '/panel', { scroll: false });
  }, [router, searchParams, selectedDate, today]);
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
      fetchLifeActivityLogs(token, { from: addIsoDays(selectedDate, -1), to: selectedDate }).catch(() => [] as LifeActivityLogDto[]),
      fetchPlanPlacements(token, weekStart).catch(() => null),
    ]).then(([plans, actionLinks, reflections, logs, placements]) => {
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
      setOvernightLogs(logs.filter((l) => l.day === addIsoDays(selectedDate, -1)));
      setPlanPlacements(placements);
    });
    return () => {
      mounted = false;
    };
  }, [selectedDate, summaryBump, weekStart]);

  // Fetch calendar summaries only when the user opens the date picker sheet
  useEffect(() => {
    if (!datePickerOpen) return;
    const token = getAccessToken();
    if (!token) return;
    let cancelled = false;
    const bounds =
      calView === 'month'
        ? (() => {
            const months = monthListAround(selectedDate);
            return {
              from: monthGridBoundsFor(months[0]!).from,
              to: monthGridBoundsFor(months[months.length - 1]!).to,
            };
          })()
        : weekBoundsFor(selectedDate);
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
  }, [datePickerOpen, selectedDate, calView, summaryBump]);

  // Keep local records synced when calendar refreshes
  useEffect(() => {
    if (!calendar?.records) return;
    setLocalRecords(new Map());
  }, [calendar?.records]);

  useEffect(() => {
    if (!feedbackToast) return;
    const id = window.setTimeout(() => setFeedbackToast(null), 4200);
    return () => window.clearTimeout(id);
  }, [feedbackToast]);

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
    const withTodayAction = activeCalendarPlans.find((p) =>
      (p.actions ?? []).some((a) => a.active !== false && a.weekday === weekday(today)),
    );
    const focused = activeCalendarPlans.find((p) => (p as { isFocus?: boolean }).isFocus);
    return withTodayAction ?? focused ?? activeCalendarPlans[0] ?? null;
  }, [activeCalendarPlans, today]);

  const leadPlanActions = useMemo(() => {
    if (!leadPlan) return [];
    return allActivePlanActions.filter((a) => a.planId === leadPlan.id);
  }, [allActivePlanActions, leadPlan]);

  const leadMultiAction = useMemo(() => {
    if (!leadPlanActions.length) return null;
    return (
      [...leadPlanActions].sort(
        (a, b) => (b.occasionsPerWeek ?? 1) - (a.occasionsPerWeek ?? 1),
      )[0] ?? null
    );
  }, [leadPlanActions]);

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

  const representedActionIds = useMemo(() => {
    const set = new Set<string>();
    for (const row of selectedAgenda) {
      const link = linkByActivityId.get(row.activityId);
      if (link) set.add(link.planActionId);
    }
    return set;
  }, [selectedAgenda, linkByActivityId]);

  const [expandLeadSessions, setExpandLeadSessions] = useState(false);

  // Only include plan actions actually dated for this day (or explicitly recorded on a past day).
  // Never present undated weekly actions as obligations of today in the daily agenda.
  const scheduledTodayPlanActions = useMemo(
    () =>
      allActivePlanActions.filter((action) => {
        if (representedActionIds.has(action.id)) return false;
        const rec = recordFor(action.id, selectedDate, 'default');
        if (isPast && !hasVerifiableHistoricalPlan) {
          return Boolean(rec && rec.status !== 'PENDING');
        }
        const placedToday = (planPlacements?.placementsByActionId[action.id] ?? []).some((slot) => slot.day === selectedDayNum);
        if (placedToday) return true;
        if (action.weekday != null) {
          return action.weekday === selectedDayNum;
        }
        // Flexible action: only appears in the daily agenda if explicitly recorded on this exact day.
        return Boolean(rec && rec.status !== 'PENDING');
      }),
    [allActivePlanActions, representedActionIds, selectedDayNum, isPast, hasVerifiableHistoricalPlan, recordFor, selectedDate, planPlacements],
  );

  const planStartByActionId = useMemo(() => {
    const map = new Map<string, string>();
    if (!planPlacements) return map;
    for (const action of allActivePlanActions) {
      const slot = (planPlacements.placementsByActionId[action.id] ?? []).find(
        (row) => row.day === selectedDayNum && row.time.kind === 'AT',
      );
      if (slot?.time.kind === 'AT') map.set(action.id, slot.time.start);
    }
    return map;
  }, [planPlacements, allActivePlanActions, selectedDayNum]);

  // Unambiguous occurrence resolver for QuickCaptureSheet (Precision #2)
  const resolvePlanActionOccurrences = useCallback(
    (actionId: string, dayIso: string): QuickPlanOccurrence[] => {
      const dayNum = weekday(dayIso);
      const dayRows =
        dayIso === today
          ? agenda
          : (projection.days.find((d) => d.day === dayNum)?.clock ?? []);
      const linkedRows = dayRows.filter(
        (row) => linkByActivityId.get(row.activityId)?.planActionId === actionId,
      );

      const existingRecords = Array.from(allRecords.values()).filter(
        (r) => r.actionId === actionId && r.day === dayIso,
      );

      if (linkedRows.length > 1) {
        return linkedRows.map((row, idx) => {
          const key = row.sourceId || row.key;
          const rec = recordFor(actionId, dayIso, key);
          return {
            occurrenceKey: key,
            label: `${cleanName(row.name)} (${row.label || `Sesión ${idx + 1}`})`,
            currentStatus: rec?.status,
            currentRevision: typeof rec?.revision === 'number' ? rec.revision : null,
            currentNote: rec?.note ?? null,
          };
        });
      }

      if (existingRecords.length > 1) {
        return existingRecords.map((rec, idx) => ({
          occurrenceKey: rec.occurrenceKey,
          label: `Sesión ${idx + 1} (${rec.occurrenceKey})`,
          currentStatus: rec.status,
          currentRevision: typeof rec.revision === 'number' ? rec.revision : null,
          currentNote: rec.note ?? null,
        }));
      }

      if (linkedRows.length === 1) {
        const onlyRow = linkedRows[0]!;
        const keyCandidate = onlyRow.sourceId || onlyRow.key;
        const matched =
          recordFor(actionId, dayIso, keyCandidate) ??
          recordFor(actionId, dayIso, 'default');
        const occKey = matched ? matched.occurrenceKey : 'default';
        return [
          {
            occurrenceKey: occKey,
            label: `${cleanName(onlyRow.name)} (${onlyRow.label})`,
            currentStatus: matched?.status,
            currentRevision: typeof matched?.revision === 'number' ? matched.revision : null,
            currentNote: matched?.note ?? null,
          },
        ];
      }

      if (existingRecords.length === 1) {
        const rec = existingRecords[0]!;
        return [
          {
            occurrenceKey: rec.occurrenceKey,
            label: 'Sesión registrada hoy',
            currentStatus: rec.status,
            currentRevision: typeof rec.revision === 'number' ? rec.revision : null,
            currentNote: rec.note ?? null,
          },
        ];
      }

      return [
        {
          occurrenceKey: creationOccurrenceKey(dayIso, []),
          label: 'Sesión del día',
          currentStatus: 'PENDING',
          currentRevision: null,
          currentNote: null,
        },
      ];
    },
    [today, agenda, projection.days, linkByActivityId, allRecords, recordFor],
  );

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

  function pulseRecorded(key: string) {
    setRecentPulseKey(key);
    window.setTimeout(() => {
      setRecentPulseKey((cur) => (cur === key ? null : cur));
    }, 520);
  }

  async function handleCreateActivityFromHome(
    title: string,
    typeKey: string,
    incorporation: Incorporation,
    catalogKey: string | null,
  ): Promise<AddActivityPersistResult> {
    const token = getAccessToken();
    if (!token) return { ok: false, error: 'Inicia sesión para añadir actividades.' };
    setRecordError(null);
    try {
      const res = await postLife(token, '/life/activities', {
        commandKey: commandKey('create'),
        catalogKey,
        title,
        typeKey,
        commitment: typeKey === 'sleep' ? 'NON_NEGOTIABLE' : typeKey === 'work' ? 'REQUIRED' : 'DESIRED',
        tracking: catalogKey === 'gym' ? 'OPTIONAL' : 'NONE',
        incorporation,
        schedule: defaultSchedule(typeKey, catalogKey, incorporation),
      });
      if (res.unknown || res.status >= 400) {
        return { ok: false, error: 'No pudimos añadir la actividad. Inténtalo de nuevo.' };
      }
      await onLifeRefresh?.();
      setSummaryBump((n) => n + 1);
      const parsed = persistResultFromCreateBody(res.body, { catalogKey, title, incorporation });
      if (parsed.ok) setFeedbackToast(`Añadida a tu rutina: ${parsed.title}`);
      return parsed;
    } catch {
      return { ok: false, error: 'No pudimos añadir la actividad. Inténtalo de nuevo.' };
    }
  }

  async function handleIncorporateActivityFromHome(activityId: string): Promise<AddActivityPersistResult> {
    const token = getAccessToken();
    const row = templateActivities.find((a) => a.id === activityId);
    if (!token || !row) return { ok: false, error: 'No encontramos esa actividad.' };
    const res = await postLife(token, `/life/activities/${activityId}/policy`, {
      commandKey: commandKey('incorporate'),
      expectedPolicyRevision: row.policyRevision,
      incorporation: 'INCORPORATED',
    });
    if (res.unknown || res.status >= 400) {
      return { ok: false, error: 'No pudimos incorporar la actividad. Inténtalo de nuevo.' };
    }
    await onLifeRefresh?.();
    setSummaryBump((n) => n + 1);
    const fresh = pickTemplateActivity(res.body, { activityId }) ?? row;
    const title = fresh.policy?.title ?? 'Actividad';
    setFeedbackToast(`Incorporada a tu rutina: ${title}`);
    return {
      ok: true,
      activityId,
      title,
      incorporation: 'INCORPORATED',
      planningSummary: habitualPlanningSummary(fresh.policy),
    };
  }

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
      pulseRecorded(busyToken);
      if (nextStatus === 'DONE') {
        setFeedbackToast(null);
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
    const isPulsing = linked ? recentPulseKey === `${linked.planActionId}|${occKey}` : false;

    if (linked) {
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
                style={{ background: isLinkedPartial ? 'var(--mk-gold)' : isLinkedSkipped || isLinkedNA ? 'var(--color-text-muted)' : 'var(--color-success)' }}
                aria-hidden="true"
              />
              <span
                className={styles.iconPill}
                style={{ background: 'rgba(128, 197, 165, 0.16)', color: 'var(--color-success)', width: 32, height: 32 }}
              >
                <TypeMark type={rowType} size={15} />
              </span>
              {isFuture ? (
                <div style={{ minWidth: 0 }}>
                  <span className={styles.rowTitle}>{linked.actionTitle}</span>
                  <span className={styles.rowMeta}>{`Horario programado, ${cleanName(row.name)}`}</span>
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
                      ? `Realizada, ${cleanName(row.name)}`
                      : isLinkedPartial
                        ? `Parcial, ${cleanName(row.name)}`
                        : isLinkedSkipped
                          ? `No realizada, ${cleanName(row.name)}`
                          : isLinkedNA
                            ? `No correspondía, ${cleanName(row.name)}`
                            : `Vinculada con ${cleanName(row.name)}`}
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
                  className={`${styles.checkBtn} ${isLinkedDone ? styles.checkBtnDone : ''} ${isLinkedPartial ? styles.checkBtnPartial : ''} ${isLinkedSkipped || isLinkedNA ? styles.checkBtnMuted : ''} ${isPulsing ? styles.checkPop : ''}`}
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
                {(() => {
                  const planned =
                    row.piece === 'from'
                      ? 'Programada, continúa mañana'
                      : row.piece === 'until'
                        ? 'Programada, desde anoche'
                        : `Programada, ${formatMinutes(row.minutes)}`;
                  if (isFuture) return planned;
                  const logDay = row.piece === 'until' ? addIsoDays(selectedDate, -1) : selectedDate;
                  const pool = row.piece === 'until' ? overnightLogs : todayLogs;
                  const log =
                    pool.find((item) => item.occurrenceId === row.sourceId) ??
                    pool.find((item) => item.lifeActivityId === row.activityId && item.day === logDay);
                  if (!log) return 'Sin registro';
                  if (log.status === 'PARTIAL') return 'Parcial';
                  if (log.status === 'SKIPPED') return 'No realizada';
                  return 'Realizada';
                })()}
              </span>
            </span>
            <ChevronRight size={16} color="var(--color-text-secondary, #b8bac0)" aria-hidden="true" />
          </span>
        </Link>
      </li>
    );
  };

  const primaryUnrecordedAction = useMemo(() => {
    const firstOpen = allActivePlanActions.find((a) => recordFor(a.id, selectedDate)?.status !== 'DONE');
    return firstOpen ?? allActivePlanActions[0] ?? null;
  }, [allActivePlanActions, recordFor, selectedDate]);

  const singleUnquantifiedLogByActivity = useMemo(() => {
    const map = new Map<string, LifeActivityLogDto>();
    for (const act of unquantifiedActivities) {
      const matching = todayLogs.filter(
        (log) => log.source === 'HABITUAL' && log.lifeActivityId === act.id,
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

  const quickActivitiesList = useMemo(
    () =>
      Array.from(
        new Map([
          ...selectedAgenda.map((row) => [
            row.activityId,
            { id: row.activityId, name: cleanName(row.name), type: guessTypeFromName(row.name) },
          ] as const),
          ...unquantifiedActivities.map((act) => [
            act.id,
            { id: act.id, name: cleanName(act.name), type: act.type },
          ] as const),
        ]).values(),
      ),
    [selectedAgenda, unquantifiedActivities],
  );

  const quickPlanActionsList = useMemo(
    () =>
      allActivePlanActions.map((action) => ({
        actionId: action.id,
        planId: action.planId,
        title: action.title,
        planTitle: action.planTitle,
        doneWhen: action.doneWhen,
        flexible: action.weekday == null,
      })),
    [allActivePlanActions],
  );

  const showFirstRunOrientation = !leadPlan && !draftPlan && isToday && !orientationDismissed && agenda.length === 0;

  return (
    <MkMotionProvider>
      <section className={styles.wrap} aria-label="Inicio">
        {/* 1. Compact Header & Current Day Switcher (no permanent large calendar or legend) */}
        <header className={styles.compactHeader}>
          <div className={styles.headerLead}>
            <p className={styles.kicker}>{longCivilDay(selectedDate)}</p>
            <h2 className={styles.title}>
              {isFuture ? 'Lo que viene' : isPast ? 'Lo que ocurrió' : 'Hoy'}
            </h2>
            {returnHeadline && isToday ? (
              <p className={styles.sub}>{returnHeadline}</p>
            ) : null}
          </div>

          <div className={styles.dateBar} aria-label="Cambiar fecha">
            <button
              type="button"
              className={styles.dateIconBtn}
              aria-label="Día anterior"
              onClick={() => handleSelectDate(addIsoDays(selectedDate, -1))}
            >
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            {!isToday ? (
              <button
                type="button"
                className={styles.datePillBtn}
                onClick={() => handleSelectDate(today)}
              >
                Hoy
              </button>
            ) : null}
            <button
              type="button"
              className={styles.dateIconBtn}
              aria-label="Día siguiente"
              onClick={() => handleSelectDate(addIsoDays(selectedDate, 1))}
            >
              <ChevronRight size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={styles.datePillBtn}
              aria-label="Elegir otra fecha"
              onClick={() => setDatePickerOpen(true)}
            >
              <Calendar size={14} aria-hidden="true" />
              <span>Fechas</span>
            </button>
            <Link
              href={`/semana?vista=reloj&dia=${encodeURIComponent(selectedDate)}`}
              className={styles.dateWeekLink}
            >
              Semana
            </Link>
            <button
              type="button"
              className={styles.datePillBtn}
              onClick={() => setHelpOpen(true)}
            >
              Ayuda
            </button>
          </div>
        </header>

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

        {/* 2. Quick Actions Bar — direct actions reducing real steps */}
        <section className={styles.quickActionsWrap} aria-label="Acciones rápidas">
          {isFuture ? (
            <div className={styles.futureBar}>
              <div className={styles.quickGrid}>
                {pending.length > 0 ? (
                  <ButtonLink
                    variant="primary"
                    size="lg"
                    block
                    href={`/semana?vista=reloj&dia=${encodeURIComponent(selectedDate)}&programar=1`}
                  >
                    <CalendarPlus size={17} aria-hidden="true" />
                    <span>Agendar sesión</span>
                  </ButtonLink>
                ) : null}
                <ButtonLink
                  variant={pending.length > 0 ? 'secondary' : 'primary'}
                  size="lg"
                  block
                  href={`/semana?vista=reloj&dia=${encodeURIComponent(selectedDate)}`}
                >
                  <Calendar size={17} aria-hidden="true" />
                  <span>Organizar día</span>
                </ButtonLink>
                <Button
                  variant="secondary"
                  size="lg"
                  block
                  onClick={() => setAddActivityOpen(true)}
                >
                  <SlidersHorizontal size={17} aria-hidden="true" />
                  <span>Añadir a mi rutina</span>
                </Button>
                {draftPlan ? (
                  <ButtonLink variant="secondary" size="lg" block href={draftPlan.href}>
                    <Target size={17} aria-hidden="true" />
                    <span>Continuar diseño</span>
                  </ButtonLink>
                ) : !leadPlan ? (
                  <ButtonLink variant="secondary" size="lg" block href="/disenar">
                    <Target size={17} aria-hidden="true" />
                    <span>Diseñar un cambio</span>
                  </ButtonLink>
                ) : null}
              </div>
              <p className={styles.futureNotice} role="status">
                Podrás registrar lo ocurrido cuando llegue este día.
              </p>
            </div>
          ) : (
            <div className={styles.quickGrid}>
              <Button
                variant="primary"
                size="lg"
                block
                onClick={() => {
                  setQuickActivity(null);
                  setQuickPlanActionId(null);
                  setCaptureOpen(true);
                }}
              >
                <Plus size={17} aria-hidden="true" />
                <span>Registrar actividad</span>
              </Button>
              {pending.length > 0 ? (
                <ButtonLink
                  variant="secondary"
                  size="lg"
                  block
                  href={`/semana?vista=reloj&dia=${encodeURIComponent(selectedDate)}&programar=1`}
                >
                  <CalendarPlus size={17} aria-hidden="true" />
                  <span>Agendar sesión</span>
                </ButtonLink>
              ) : null}
              <Button
                variant="secondary"
                size="lg"
                block
                onClick={() => setAddActivityOpen(true)}
              >
                <SlidersHorizontal size={17} aria-hidden="true" />
                <span>Añadir a mi rutina</span>
              </Button>
              {draftPlan && !isToday ? (
                <ButtonLink variant="secondary" size="lg" block href={draftPlan.href}>
                  <Target size={17} aria-hidden="true" />
                  <span>Continuar diseño</span>
                </ButtonLink>
              ) : !leadPlan && !draftPlan ? (
                <ButtonLink variant="secondary" size="lg" block href="/disenar">
                  <Target size={17} aria-hidden="true" />
                  <span>Diseñar un cambio</span>
                </ButtonLink>
              ) : (
                <Button
                  variant="secondary"
                  size="lg"
                  block
                  onClick={() => setReflectionOpen(true)}
                >
                  <BookOpen size={17} aria-hidden="true" />
                  <span>Escribir reflexión</span>
                </Button>
              )}
            </div>
          )}
          {!isFuture && !todayReflection && !leadPlan && !draftPlan ? (
            <Button variant="ghost" onClick={() => setReflectionOpen(true)}>
              <BookOpen size={17} aria-hidden="true" />
              <span>Escribir reflexión</span>
            </Button>
          ) : null}
        </section>

        <div className={styles.desktopCols}>
          {/* LEFT COLUMN: 3. Upcoming relevant user actions (when real) + 4. Today's Agenda */}
          <div className={styles.colStack}>
            {continuityNotice && isToday ? (
              <section className={styles.continuityCard} aria-label="Para retomar">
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
            ) : null}

            {draftPlan && isToday ? (
              <section className={styles.continuityCard} aria-label="Borrador de plan">
                <div className={styles.sectionHead}>
                  <div>
                    <p className={styles.kicker}>Plan en diseño</p>
                    <h3 className={styles.orientTitle}>{draftPlan.title}</h3>
                  </div>
                  <ButtonLink variant="secondary" href={draftPlan.href}>
                    Continuar diseño
                  </ButtonLink>
                </div>
              </section>
            ) : null}

            {showFirstRunOrientation ? (
              <section aria-label="Por dónde empezar" className={styles.orientCard}>
                <div className={styles.orientHead}>
                  <div style={{ display: 'grid', gap: 2 }}>
                    <span className={styles.kicker}>Tu rutina está confirmada</span>
                    <h3 className={styles.orientTitle}>¿Por dónde quieres empezar?</h3>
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
                  <Link href="/disenar" className={styles.orientRow}>
                    <span className={styles.orientRowText}>
                      <strong>Diseñar un cambio</strong>
                      <span>Crea un plan propio o adapta una plantilla.</span>
                    </span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </Link>
                  <Link href="/explorar" className={styles.orientRow}>
                    <span className={styles.orientRowText}>
                      <strong>Explorar ámbitos</strong>
                      <span>Mentalidad, Finanzas, Relaciones y Salud física.</span>
                    </span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </Link>
                </div>
              </section>
            ) : null}

            {/* 3. Real Active Plan Card (clearly distinguished as weekly/plan actions, never fake today obligations) */}
            {leadPlan && isToday ? (
              <RevealBlock delay={0.02}>
                <div className={styles.heroCard}>
                  <div className={styles.heroTop}>
                    <span className={styles.heroEyebrow}>
                      {activeCalendarPlans.length > 1 ? 'Tu plan esta semana' : 'Tu cambio en marcha'}
                    </span>
                    <span className={styles.heroTerritory}>
                      {leadPlan.territory ? (() => {
                        const identity = territoryIdentity(leadPlan.territory);
                        return (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: identity.color }}>
                            <MkIcon concept={identity.concept} size={14} />
                            <span>{identity.label}</span>
                          </span>
                        );
                      })() : (
                        <Target size={15} color="var(--color-success)" aria-hidden="true" />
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
                            <p className={styles.planActionSub}>
                              <strong>{leadMultiAction.title}</strong>
                              {` · ${leadPlannedSessions} ${leadPlannedSessions === 1 ? 'vez' : 'veces'} esta semana`}
                            </p>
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
                                        ? { borderColor: 'rgba(217, 184, 123, 0.5)', color: 'var(--mk-gold)' }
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
                              <div className={styles.otherActionsList}>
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
                                      className={styles.otherActionBtn}
                                      onClick={() => openRecordSheetFor(act.id, firstRec?.occurrenceKey ?? 'default', firstRec?.day ?? today)}
                                    >
                                      <span style={{ display: 'grid', gap: 1, minWidth: 0 }}>
                                        <strong style={{ fontSize: 13.5 }}>{act.title}</strong>
                                        <small style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                                          {`${actTimes} ${actTimes === 1 ? 'vez' : 'veces'} esta semana · ${statusWord}`}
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
                        : `${leadPlanTotalSessions} ${leadPlanTotalSessions === 1 ? 'sesión programada' : 'sesiones programadas'} esta semana${leadPlanActions.length > 1 ? ` · ${leadPlanActions.length} acciones` : ''}`}
                    </span>
                    <Link href={`/planes/${leadPlan.id}`} className={styles.goldLink}>
                      Ver plan
                    </Link>
                  </div>
                </div>
              </RevealBlock>
            ) : null}

            {/* 4. Agenda de hoy */}
            <section className={styles.openSection} aria-label="Agenda del día">
              <div className={styles.sectionHead}>
                <h3 className={styles.sectionTitle}>
                  {isFuture ? 'Programado para este día' : isPast ? 'Registros del día' : 'Agenda de hoy'}
                </h3>
                {absent && isToday && agenda.length > 0 ? (
                  <span className={styles.routineTag}>Estás viendo tu rutina habitual</span>
                ) : null}
              </div>

              {isPast && visibleAgendaLogs.length > 0 ? (
                <ul className={styles.timeline} aria-label="Actividades registradas en esta fecha">
                  {visibleAgendaLogs.map((log) => (
                    <li key={`log-${log.id}`}>
                      <div className={styles.timeRow}>
                        <span className={styles.timeCol}>
                          <strong>{log.source === 'HABITUAL' ? 'Rutina' : 'Registro'}</strong>
                          <span>{log.actualMinutes ? `${log.actualMinutes} min` : 'Guardado'}</span>
                        </span>
                        <div className={`${styles.timeCard} ${log.status === 'DONE' ? styles.timeCardDone : ''}`}>
                          <span
                            className={styles.rail}
                            style={{ background: log.status === 'PARTIAL' ? 'var(--mk-gold)' : 'var(--color-success)' }}
                            aria-hidden="true"
                          />
                          <span
                            className={styles.iconPill}
                            style={{ background: 'rgba(128, 197, 165, 0.16)', color: 'var(--color-success)', width: 32, height: 32 }}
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
                    No hay una planificación guardada para este día. Puedes registrar lo que ocurrió si quieres conservarlo.
                  </p>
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
                        ? `1 actividad anterior · ${formatMinutes(earlierMinutes)}`
                        : `${earlierRows.length} actividades anteriores · ${formatMinutes(earlierMinutes)}`}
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

              {scheduledTodayPlanActions.length > 0 ? (
                <ul className={styles.timeline}>
                  {scheduledTodayPlanActions.map((action) => {
                    const rec = isFuture ? undefined : recordFor(action.id, selectedDate, 'default');
                    const isDone = rec?.status === 'DONE';
                    const isPartial = rec?.status === 'PARTIAL';
                    const isSkipped = rec?.status === 'SKIPPED';
                    const isNA = rec?.status === 'NOT_APPLICABLE';
                    const actionType = guessTypeFromName(action.title);
                    const linkInfo = linkByActionId.get(action.id);
                    const planOrigin = activeCalendarPlans.length > 1 ? `, ${action.planTitle}` : '';
                    const actionBusy = quickBusyId === `${action.id}|default`;
                    const isPulsing = recentPulseKey === `${action.id}|default`;
                    return (
                      <li key={action.id}>
                        <div className={styles.timeRow}>
                          <span className={styles.timeCol}>
                            <strong>Plan</strong>
                            <span>{planStartByActionId.get(action.id) ?? (action.weekday != null ? 'Hoy' : 'Registro')}</span>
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
                                <span className={styles.rowMeta}>{`Acción programada${planOrigin}`}</span>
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
                                            : `Sin registro${planOrigin}`}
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
                                className={`${styles.checkBtn} ${isDone ? styles.checkBtnDone : ''} ${isPartial ? styles.checkBtnPartial : ''} ${isSkipped || isNA ? styles.checkBtnMuted : ''} ${isPulsing ? styles.checkPop : ''}`}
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
                          <strong>{log.source === 'HABITUAL' ? 'Rutina' : 'Registro'}</strong>
                          <span>{log.actualMinutes ? `${log.actualMinutes} min` : 'Hoy'}</span>
                        </span>
                        <div className={`${styles.timeCard} ${log.status === 'DONE' ? styles.timeCardDone : ''}`}>
                          <span
                            className={styles.rail}
                            style={{ background: log.status === 'PARTIAL' ? 'var(--mk-gold)' : 'var(--color-success)' }}
                            aria-hidden="true"
                          />
                          <span
                            className={styles.iconPill}
                            style={{ background: 'rgba(128, 197, 165, 0.16)', color: 'var(--color-success)', width: 32, height: 32 }}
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

              {selectedAgenda.length === 0 &&
              scheduledTodayPlanActions.length === 0 &&
              visibleAgendaLogs.length === 0 &&
              !(isPast && !hasVerifiableHistoricalPlan) ? (
                <p className={styles.emptyAgenda}>
                  {isFuture
                    ? 'No hay actividades con horario fijo en esta fecha.'
                    : 'Sin actividades con horario fijo en este día.'}
                </p>
              ) : null}

              {!isFuture && primaryUnrecordedAction ? (
                <button
                  type="button"
                  className={styles.altRecordBtn}
                  onClick={() => openRecordSheetFor(primaryUnrecordedAction.id, 'default', selectedDate)}
                >
                  <SlidersHorizontal size={14} aria-hidden="true" />
                  <span>Registrar una sesión programada</span>
                </button>
              ) : null}
            </section>

            {/* Open activities for today (only when real) */}
            {openTodayRows.length > 0 ? (
              <section className={styles.card} aria-label="Sin horario fijo hoy">
                <div className={styles.sectionHead}>
                  <h3 className={styles.sectionTitle}>Por ubicar hoy</h3>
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
              </section>
            ) : null}

            {/* Unquantified habitual activities */}
            {!isFuture && (!isPast || hasVerifiableHistoricalPlan) && unquantifiedActivities.length > 0 ? (
              <section className={styles.card} aria-label="Otras actividades habituales">
                <div className={styles.sectionHead}>
                  <h3 className={styles.sectionTitle}>Actividades sin horario fijo</h3>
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
                    const rowStateCopy = linked
                      ? `Vinculada con ${linked.actionTitle}`
                      : singleLog?.status === 'PARTIAL'
                        ? 'Parcial'
                        : singleLog?.status === 'SKIPPED'
                          ? 'No realizada'
                          : singleLog
                            ? 'Registrada'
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
                                      label: 'Añadir otro registro',
                                      onSelect: () => {
                                        setQuickActivity({ id: act.id, name: actTitle, type: act.type });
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
                                    setQuickActivity({ id: act.id, name: actTitle, type: act.type });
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
                                    setQuickActivity({ id: act.id, name: actTitle, type: act.type });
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
              </section>
            ) : null}
          </div>

          {/* RIGHT COLUMN: 5. Contextual info (Week, Plans, Direction, Self-knowledge — zero duplicates) */}
          <div className={styles.colStack}>
            {!isFuture && todayReflection ? (
              <section className={`${styles.card} ${styles.reflectionCard}`} aria-label="Reflexión guardada">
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
                  Editar reflexión
                </Button>
              </section>
            ) : null}

            <section className={styles.card} aria-label="Tu semana">
              <div className={styles.sectionHead}>
                <h3 className={styles.sectionTitle}>Tu semana</h3>
                <Link href="/semana/revision" className={styles.goldLink}>
                  Revisar
                </Link>
              </div>
              <p className={styles.sub}>
                {pendingGrouped.length > 0
                  ? `${pendingGrouped.reduce((s, g) => s + g.count, 0)} sesiones pendientes de ubicar.`
                  : absent
                    ? 'Tu rutina habitual está lista. Los cambios se aplican solo a esta semana.'
                    : 'Consulta tus fechas y ajusta lo que cambie.'}
              </p>
              {absent && onPrepare && !isPast ? (
                <Button variant="secondary" block loading={preparing} loadingLabel="Preparando…" onClick={onPrepare}>
                  {`Preparar semana (${shortWeekRange(weekStart)})`}
                </Button>
              ) : (
                <ButtonLink variant="secondary" block href={`/semana?vista=reloj&dia=${encodeURIComponent(selectedDate)}`}>
                  Abrir semana
                </ButtonLink>
              )}
            </section>

            {activePlans.filter((p) => p.id !== leadPlan?.id).length > 0 ? (
              <section className={styles.card} aria-label="Otros planes">
                <div className={styles.sectionHead}>
                  <h3 className={styles.sectionTitle}>
                    {`Otros planes (${activePlans.filter((p) => p.id !== leadPlan?.id).length})`}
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
                            <ChevronRight size={16} color="var(--color-text-secondary, #b8bac0)" aria-hidden="true" />
                          </Link>
                        </li>
                      );
                    })}
                </ul>
              </section>
            ) : null}

            {directionStatement ? (
              <section className={styles.card} aria-label="Tu dirección">
                <p className={styles.kicker}>Tu dirección</p>
                <p className={styles.directionQuote}>{directionStatement}</p>
                <Link href="/proposito" className={styles.goldLink}>
                  Revisar mi dirección
                </Link>
              </section>
            ) : null}

            {territorySummary ? (
              <section className={styles.card} aria-label="Autoconocimiento">
                <div className={styles.sectionHead}>
                  <h3 className={styles.sectionTitle}>Autoconocimiento</h3>
                  <Link href="/explorar" className={styles.goldLink}>
                    Cuestionario
                  </Link>
                </div>
                <p className={styles.sub}>
                  {territorySummary.explored === territorySummary.total
                    ? 'Tus cuatro ámbitos tienen respuestas registradas.'
                    : territorySummary.explored > 0 || territorySummary.inProgress > 0
                      ? `${territorySummary.explored} de ${territorySummary.total} ámbitos explorados.`
                      : 'Explora Mentalidad, Finanzas, Relaciones y Salud física a tu ritmo.'}
                </p>
                <ButtonLink variant="secondary" block href="/explorar">
                  Explorar ámbitos
                </ButtonLink>
              </section>
            ) : null}
          </div>
        </div>

        {/* On-demand Date Picker Sheet (replaces permanent weekly calendar & legend on Inicio) */}
        <BottomSheet
          open={datePickerOpen}
          onOpenChange={setDatePickerOpen}
          title="Elegir fecha"
          contentInset="panel"
          description="Consulta otro día o abre tu semana completa."
          actions={
            <ButtonLink
              variant="secondary"
              block
              href={`/semana?vista=reloj&dia=${encodeURIComponent(selectedDate)}`}
              onClick={() => setDatePickerOpen(false)}
            >
              Ir a Semana
            </ButtonLink>
          }
        >
          <LivingDateStrip
            todayIso={today}
            selectedDate={selectedDate}
            onSelectDate={(iso) => {
              handleSelectDate(iso);
              setDatePickerOpen(false);
            }}
            summaries={calendarSummaries}
            loading={summaryLoading}
            error={summaryError}
            onRetry={() => setSummaryBump((n) => n + 1)}
            layoutContext="life-home-sheet"
            viewMode={calView}
            onViewModeChange={setCalView}
            showLegend={false}
            scrollableMonth
          />
        </BottomSheet>

        {/* Direct Add Activity Sheet from Inicio (Precision #1) */}
        <AddActivitySheet
          open={addActivityOpen}
          existingActivities={templateActivities}
          onClose={() => setAddActivityOpen(false)}
          onPickCatalog={(catalogKey, title, typeKey, incorporation) =>
            handleCreateActivityFromHome(title, typeKey, incorporation, catalogKey)
          }
          onCreateCustom={(title, typeKey, incorporation) =>
            handleCreateActivityFromHome(title, typeKey, incorporation, null)
          }
          onIncorporateExisting={handleIncorporateActivityFromHome}
          onViewRoutine={(id) => {
            setAddActivityOpen(false);
            router.push(semanaActivityHref(id, 'ver'));
          }}
          onOrganizeRoutine={(id, opts) => {
            if (opts?.dismissCatalog !== false) setAddActivityOpen(false);
            router.push(semanaActivityHref(id, 'organizar'));
          }}
          onEditActivity={(id) => {
            setAddActivityOpen(false);
            router.push(semanaActivityHref(id, 'editar'));
          }}
        />

        <ActionRecordSheet
          open={Boolean(recordTarget)}
          target={recordTarget}
          todayIso={today}
          onClose={() => setRecordTarget(null)}
          onConflict={() => {
            setSummaryBump((n) => n + 1);
            void onCalendarRefresh?.();
          }}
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
            pulseRecorded(`${saved.actionId}|${occ}`);
            setSummaryBump((n) => n + 1);
            void onCalendarRefresh?.();
          }}
        />

        <DailyReflectionSheet
          open={reflectionOpen && !isFuture}
          day={selectedDate}
          today={today}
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
            setFeedbackToast('Reflexión guardada');
          }}
        />

        <QuickCaptureSheet
          open={captureOpen && !isFuture}
          initialActivity={quickActivity}
          initialPlanActionId={quickPlanActionId}
          todayIso={today}
          selectedDate={selectedDate}
          activities={quickActivitiesList}
          planActions={quickPlanActionsList}
          resolvePlanActionOccurrences={resolvePlanActionOccurrences}
          plans={activePlans.map((p) => ({ id: p.id, title: p.title }))}
          onClose={() => {
            setCaptureOpen(false);
            setQuickActivity(null);
            setQuickPlanActionId(null);
          }}
          onConflict={() => {
            setSummaryBump((n) => n + 1);
            void onCalendarRefresh?.();
          }}
          onLogged={(savedLog) => {
            if (savedLog.day === selectedDate) {
              setTodayLogs((prev) => [savedLog, ...prev]);
            }
            setSummaryBump((n) => n + 1);
            setUndoState(null);
            setFeedbackToast(`Registro guardado: ${savedLog.title}`);
          }}
          onPlanActionSaved={(saved) => {
            setLocalRecords((prev) => {
              const next = new Map(prev);
              next.set(`${saved.actionId}|${saved.day}|${saved.occurrenceKey}`, {
                actionId: saved.actionId,
                day: saved.day,
                occurrenceKey: saved.occurrenceKey,
                status: saved.status,
                note: saved.note,
                revision: saved.revision ?? 0,
              });
              return next;
            });
            pulseRecorded(`${saved.actionId}|${saved.occurrenceKey}`);
            setFeedbackToast(null);
            setUndoState({
              actionId: saved.actionId,
              day: saved.day,
              occurrenceKey: saved.occurrenceKey,
              title: saved.title,
              previousStatus: saved.previousStatus,
              revision: saved.revision,
            });
            setSummaryBump((n) => n + 1);
            void onCalendarRefresh?.();
          }}
        />

        <HelpSheet
          open={helpOpen}
          onClose={() => setHelpOpen(false)}
          surface="home"
          weekNeedsPrepare={absent}
        />

        {undoState ? (
          <Toast
            message={`Registro guardado: ${undoState.title}`}
            actionLabel="Deshacer"
            onAction={() => void handleUndoQuick()}
          />
        ) : feedbackToast ? (
          <Toast
            message={feedbackToast}
            actionLabel="Cerrar"
            onAction={() => setFeedbackToast(null)}
          />
        ) : null}
      </section>
    </MkMotionProvider>
  );
}
