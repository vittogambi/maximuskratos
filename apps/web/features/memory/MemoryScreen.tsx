'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import {
  fetchMemberIntelligence,
  fetchMemory,
  journeyWeeks,
  type MemberIntelligenceView,
  type MemoryPlanRow,
  type MemoryView,
} from '@/lib/journey-api';
import { type ClosedWeekInput } from '@/components/widgets';
import { savedDateLabel } from '@/lib/direction-ui';
import { getLife } from '@/lib/life/life-client';
import {
  fetchDailyReflections,
  fetchLifeWeekReviews,
  fetchRoutineSnapshots,
  type DailyReflectionDto,
  type LifeWeekReviewDto,
  type RoutineSnapshotDto,
} from '@/lib/life/life-records-api';
import { ikigaiApi, type IkigaiMemberSessionSummary } from '@/lib/ikigai-api';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { SHOW_GENERAL_ALIGNMENT } from '@/lib/product-phase';
import {
  buildMemoryTimeline,
  formatCivilDayLong,
  formatCivilDayShort,
  formatCivilMonthHeading,
  isoToCivilDay,
  type MemoryTimelineEvent,
} from '@/features/memory/memory-events';
import { RoutineEvolutionDiff } from './RoutineEvolutionDiff';
import { toInventoryActivity } from '@/lib/life/present';
import { projectAgenda } from '@/lib/life/agenda';
import { mondayOf, santiagoToday } from '@/lib/life/life-week';
import type { ActivityType } from '@/lib/life/model';
import type { TemplateResponse } from '@/lib/life/life-types';
import { MemberError, MemberLoading } from '@/components/member/MemberState';
import { Button, ButtonLink } from '@/components/ui/Button';
import { ScopeTabBar, scopeTabClassName } from '@/components/ui/ScopeTabBar';
import { TypeMark, typeColor } from '@/components/time/TypeMark';
import { DailyReflectionSheet } from '@/features/week/records/DailyReflectionSheet';
import { MkMotionProvider } from '@/components/motion/MkMotion';
import { MemberPage } from '@/components/member/MemberPage';
import { MemoryEvolution } from './MemoryEvolution';
import { hasRepresentableEvolutionHistory } from './evolution-period';
import styles from './MemoryScreen.module.css';

const TERRITORY_NAME: Record<string, string> = {
  MENTALIDAD: 'Mentalidad',
  RELACIONES: 'Relaciones',
  FINANZAS: 'Finanzas',
  SALUD_FISICA: 'Salud física',
};

function memoryDestination(plans: MemoryPlanRow[]): { href: string; label: string; note: string } {
  const active = plans.find((row) => row.stage === 'ACTIVE' || row.stage === 'MAINTENANCE');
  if (active) {
    return {
      href: `/semana?planId=${encodeURIComponent(active.id)}`,
      label: 'Ir a mi semana',
      note: `«${active.title}» sigue en marcha. Un aprendizaje queda cuando cierras ese plan y dejas una nota.`,
    };
  }
  const preparing = plans.find((row) => row.stage === 'PREPARING');
  if (preparing) {
    return {
      href: `/disenar/${preparing.id}`,
      label: 'Continuar el borrador',
      note: `«${preparing.title}» está en preparación. Los aprendizajes aparecen al cerrar un plan.`,
    };
  }
  const paused = plans.find((row) => row.stage === 'PAUSED');
  if (paused) {
    return {
      href: `/planes/${paused.id}`,
      label: 'Ver el plan en pausa',
      note: `«${paused.title}» está en pausa. Puedes retomarlo desde la ficha.`,
    };
  }
  return {
    href: '/disenar',
    label: 'Crear un plan',
    note: 'Aparecen cuando cierras un plan y dejas una nota de lo que aprendiste. La dirección se guarda cuando tú la escribes, no al cerrar un plan.',
  };
}

type MemorySnapshot = NonNullable<NonNullable<MemberIntelligenceView['reevaluation']['snapshots']>>[number];

function cutFingerprint(snap: MemorySnapshot): string {
  // Group repeated same-day partial exploration snapshots into one clean timeline entry;
  // full individual snapshots stay accessible inside the expandable details block.
  return [
    isoToCivilDay(snap.createdAt) ?? snap.id,
    snap.territoryScope,
    SHOW_GENERAL_ALIGNMENT && snap.general != null ? `scored:${Math.round(snap.general)}` : 'partial',
  ].join('|');
}

function groupCuts(snaps: MemorySnapshot[]): Array<{ fingerprint: string; items: MemorySnapshot[] }> {
  const groups: Array<{ fingerprint: string; items: MemorySnapshot[] }> = [];
  for (const snap of snaps) {
    const fingerprint = cutFingerprint(snap);
    const last = groups[groups.length - 1];
    if (last && last.fingerprint === fingerprint) last.items.push(snap);
    else groups.push({ fingerprint, items: [snap] });
  }
  return groups;
}

type MemoryFilter = 'all' | 'reflections' | 'changes' | 'routine' | 'self';

function ownWords(kind: MemoryTimelineEvent['kind']): boolean {
  return kind === 'DIRECTION_VERSION' || kind === 'REFLECTION';
}

function TimelineEntry({ ev }: { ev: MemoryTimelineEvent }) {
  const quote = ownWords(ev.kind) && ev.excerpt;
  return (
    <li className={styles.entry}>
      <div className={styles.entryHead}>
        <span className={ev.badgeTone === 'gold' ? styles.entryKicker : styles.entryKickerMuted}>{ev.badge}</span>
        <time className={styles.entryDate} dateTime={ev.civilDay}>
          {formatCivilDayShort(ev.civilDay)}
        </time>
      </div>
      {quote ? <p className={styles.entryQuote}>{ev.excerpt}</p> : <p className={styles.entryTitle}>{ev.title}</p>}
      {quote ? <p className={styles.entryWhisper}>{ev.title}</p> : ev.excerpt ? <p className={styles.entryBody}>{ev.excerpt}</p> : null}
      {ev.meta ? <p className={styles.entryMeta}>{ev.meta}</p> : null}
      {ev.href && ev.hrefLabel ? (
        <Link href={ev.href} className={styles.entryLink}>
          {ev.hrefLabel}
        </Link>
      ) : null}
    </li>
  );
}

function initialFilterFromParam(raw: string | null): MemoryFilter {
  if (raw === 'reflexiones' || raw === 'reflections') return 'reflections';
  if (raw === 'cambios' || raw === 'changes') return 'changes';
  if (raw === 'rutina' || raw === 'routine') return 'routine';
  if (raw === 'autoconocimiento' || raw === 'self') return 'self';
  return 'all';
}

type MemoryPerspective = 'historia' | 'evolucion';

function initialPerspectiveFromParam(raw: string | null): MemoryPerspective {
  return raw === 'evolucion' ? 'evolucion' : 'historia';
}

const IKIGAI_LIST_LIMIT = 20;

export function MemoryScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuthSession();
  const loadGen = useRef(0);
  const documentsRequested = searchParams.get('vista') === 'documentos';
  const [perspective, setPerspective] = useState<MemoryPerspective>(() =>
    initialPerspectiveFromParam(searchParams.get('vista')),
  );
  const [data, setData] = useState<MemoryView | null>(null);
  const [closedWeeks, setClosedWeeks] = useState<ClosedWeekInput[]>([]);
  const [intelligence, setIntelligence] = useState<MemberIntelligenceView | null>(null);
  const [routineSummary, setRoutineSummary] = useState<{ describedMinutes: number; activityCount: number; weekStart: string } | null>(null);
  const [dailyReflections, setDailyReflections] = useState<DailyReflectionDto[]>([]);
  const [weekReviews, setWeekReviews] = useState<LifeWeekReviewDto[]>([]);
  const [routineSnapshots, setRoutineSnapshots] = useState<RoutineSnapshotDto[]>([]);
  const [ikigaiSessions, setIkigaiSessions] = useState<IkigaiMemberSessionSummary[]>([]);
  const [ikigaiLoad, setIkigaiLoad] = useState<'loading' | 'ok' | 'error'>('loading');
  const [filter, setFilter] = useState<MemoryFilter>(() => initialFilterFromParam(searchParams.get('filtro')));
  const [error, setError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [partialFailureCount, setPartialFailureCount] = useState(0);
  const [showAllCuts, setShowAllCuts] = useState(false);
  const [showAllOutcomes, setShowAllOutcomes] = useState(false);
  const [historyLimit, setHistoryLimit] = useState(10);
  const [reflectionOpen, setReflectionOpen] = useState(false);
  const pagerRef = useRef<HTMLDivElement>(null);
  const fromPagerRef = useRef(false);
  const settleTimerRef = useRef<number | null>(null);
  const dragRef = useRef<{ x: number; y: number; dragged: boolean } | null>(null);
  const perspectiveRef = useRef(perspective);
  const [mobile, setMobile] = useState(false);
  perspectiveRef.current = perspective;

  const load = useCallback(() => {
    const gen = ++loadGen.current;
    setError(null);
    setHydrated(false);
    setPartialFailureCount(0);
    setIkigaiLoad('loading');
    const token = getAccessToken();
    if (!token) {
      setError('Inicia sesión para ver Mi recorrido.');
      return;
    }
    const alive = () => gen === loadGen.current;
    const markPartialFailure = () => {
      if (alive()) setPartialFailureCount((n) => n + 1);
    };
    void Promise.allSettled([
      fetchMemory(token)
        .then((view) => {
          if (alive()) setData(view);
        })
        .catch(() => {
          if (alive()) setError('No pudimos cargar Mi recorrido. Inténtalo nuevamente.');
        }),
      journeyWeeks(token)
        .then((rows) => {
          if (alive() && Array.isArray(rows)) setClosedWeeks(rows);
        })
        .catch(() => {
          if (!alive()) return;
          setClosedWeeks([]);
          markPartialFailure();
        }),
      fetchMemberIntelligence(token)
        .then((view) => {
          if (alive()) setIntelligence(view);
        })
        .catch(() => {
          if (!alive()) return;
          setIntelligence(null);
          markPartialFailure();
        }),
      fetchDailyReflections(token)
        .then((rows) => {
          if (alive()) setDailyReflections(rows);
        })
        .catch(() => {
          if (!alive()) return;
          setDailyReflections([]);
          markPartialFailure();
        }),
      fetchLifeWeekReviews(token)
        .then((rows) => {
          if (alive()) setWeekReviews(rows);
        })
        .catch(() => {
          if (!alive()) return;
          setWeekReviews([]);
          markPartialFailure();
        }),
      fetchRoutineSnapshots(token, 25)
        .then((rows) => {
          if (alive()) setRoutineSnapshots(rows);
        })
        .catch(() => {
          if (!alive()) return;
          setRoutineSnapshots([]);
          markPartialFailure();
        }),
      ikigaiApi
        .listMine(IKIGAI_LIST_LIMIT)
        .then((res) => {
          if (!alive()) return;
          setIkigaiSessions(res.sessions ?? []);
          setIkigaiLoad('ok');
        })
        .catch(() => {
          if (!alive()) return;
          setIkigaiSessions([]);
          setIkigaiLoad('error');
          markPartialFailure();
        }),
      getLife(token, '/life/template')
        .then((res) => {
          if (res.unknown || res.status >= 400 || !res.body) {
            if (res.status !== 403 && res.status !== 404) markPartialFailure();
            return;
          }
          if (!alive()) return;
          const tpl = res.body as unknown as TemplateResponse;
          const activeActivities = (tpl.activities ?? []).filter((a) => a.archivedAt == null);
          const incorporated = activeActivities
            .map(toInventoryActivity)
            .filter((a) => a.incorporation === 'INCORPORATED' && a.type !== 'metric');
          if (incorporated.length > 0) {
            const proj = projectAgenda(incorporated);
            setRoutineSummary({
              describedMinutes: proj.describedMinutes,
              activityCount: incorporated.length,
              weekStart: tpl.weekStart,
            });
          }
        })
        .catch(() => {
          if (!alive()) return;
          setRoutineSummary(null);
          markPartialFailure();
        }),
    ]).then(() => {
      if (alive()) setHydrated(true);
    });
  }, [user?.id]);

  useEffect(() => {
    load();
    return () => {
      loadGen.current += 1;
    };
  }, [load]);

  const pageWidth = useCallback(() => Math.max(1, pagerRef.current?.clientWidth ?? 1), []);

  const scrollToPerspective = useCallback(
    (next: MemoryPerspective) => {
      const node = pagerRef.current;
      if (!node) return;
      node.scrollLeft = next === 'evolucion' ? Math.round(pageWidth()) : 0;
    },
    [pageWidth],
  );

  useLayoutEffect(() => {
    const media = window.matchMedia('(max-width: 959px)');
    const sync = () => setMobile(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  useLayoutEffect(() => {
    if (!mobile || !hydrated) return;
    if (fromPagerRef.current) {
      fromPagerRef.current = false;
      return;
    }
    scrollToPerspective(perspective);
  }, [mobile, perspective, scrollToPerspective, hydrated]);

  useEffect(() => {
    if (!mobile || !hydrated) return;
    const node = pagerRef.current;
    if (!node) return;
    const settle = () => {
      const width = pageWidth();
      const index = Math.round(node.scrollLeft / width);
      const nearest = Math.max(0, Math.min(1, index)) * width;
      if (Math.abs(node.scrollLeft - nearest) > 8) return;
      const next: MemoryPerspective = nearest > 0 ? 'evolucion' : 'historia';
      if (next === perspectiveRef.current) return;
      fromPagerRef.current = true;
      perspectiveRef.current = next;
      setPerspective(next);
      const params = new URLSearchParams(searchParams.toString());
      params.set('vista', next);
      router.replace(`/memoria?${params.toString()}`, { scroll: false });
    };
    const onScroll = () => {
      if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = window.setTimeout(settle, 80);
    };
    const onScrollEnd = () => {
      if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
      settle();
    };
    const onResize = () => scrollToPerspective(perspectiveRef.current);
    node.addEventListener('scroll', onScroll, { passive: true });
    node.addEventListener('scrollend', onScrollEnd);
    window.addEventListener('resize', onResize);
    return () => {
      node.removeEventListener('scroll', onScroll);
      node.removeEventListener('scrollend', onScrollEnd);
      window.removeEventListener('resize', onResize);
      if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
    };
  }, [mobile, pageWidth, router, scrollToPerspective, searchParams, hydrated]);

  if (error) {
    return <MemberError title="Mi recorrido" message={error} onRetry={load} />;
  }

  if (!data || ikigaiLoad === 'loading' || !hydrated) {
    return <MemberLoading label="Cargando Mi recorrido…" lines={3} />;
  }

  const history = data.directionHistory ?? [];
  const closedPlans = data.plans.filter((row) => row.stage === 'CLOSED');
  const learningRows = closedPlans.filter((row) => row.learningNote?.trim());
  const hasDirectionHistory = history.some((row) => row.statement?.trim() || row.crossPossibility);
  const hasContract = Boolean(data.signedContract?.statement);
  const hasLearning = learningRows.length > 0;
  const outcomeHistory = intelligence?.outcomeHistory ?? [];
  const snapshots = intelligence?.reevaluation.snapshots ?? [];
  const workedPurpose = (intelligence?.purposeSheet ?? []).filter((row) => row.stage !== 'Sin trabajo documentado');
  const hasOrgHistory = Boolean(intelligence?.organizationHistory.length);
  const hasOutcomes = outcomeHistory.length > 0;
  const hasCuts = snapshots.length > 0;
  const hasPurposeWork = workedPurpose.length > 0;
  const hasClosed = closedPlans.length > 0;
  const hasWeeks = closedWeeks.length > 0;
  const hasDailyReflections = dailyReflections.length > 0;
  const hasWeekReviews = weekReviews.length > 0;
  const hasRoutineSnapshots = routineSnapshots.length > 0;
  const hasRoutine = Boolean(routineSummary && routineSummary.activityCount > 0);
  const hasTerritoryCuts = Boolean(intelligence?.territoryCuts?.length);
  const hasIkigaiCompleted = ikigaiSessions.some(
    (session) => (session.status === 'COMPLETED' || session.status === 'FOLLOW_UP') && Boolean(session.completedAt),
  );
  const isGlobalEmpty =
    partialFailureCount === 0 &&
    ikigaiLoad === 'ok' &&
    !hasContract &&
    !hasDirectionHistory &&
    !hasLearning &&
    !hasClosed &&
    !hasWeeks &&
    !hasOrgHistory &&
    !hasOutcomes &&
    !hasCuts &&
    !hasTerritoryCuts &&
    !hasPurposeWork &&
    !hasDailyReflections &&
    !hasWeekReviews &&
    !hasRoutineSnapshots &&
    !hasRoutine &&
    !hasIkigaiCompleted &&
    data.plans.length === 0;
  const destination = memoryDestination(data.plans);
  const today = santiagoToday();
  const hasHistoricalData = hasRepresentableEvolutionHistory({
    closedWeekStarts: closedWeeks.map((row) => row.weekStart),
    reviewWeekStarts: weekReviews.map((row) => row.weekStart),
    today,
  });
  const foundationSnapshot = [...routineSnapshots]
    .filter((snap) => snap.source === 'FOUNDATION_CONFIRMED')
    .sort((a, b) => a.capturedAt.localeCompare(b.capturedAt))[0] ?? null;
  const accountStartedDay = isoToCivilDay(user?.createdAt ?? null);
  const foundationStartedDay = foundationSnapshot ? isoToCivilDay(foundationSnapshot.capturedAt) : null;
  const journeyStartedDay = accountStartedDay ?? foundationStartedDay;
  const journeyStartedLabel = journeyStartedDay ? formatCivilDayLong(journeyStartedDay) : null;
  const journeyStartMonday = journeyStartedDay ? mondayOf(journeyStartedDay) : null;
  const todayReflection = dailyReflections.find((row) => row.day === today) ?? null;

  const visibleCuts = showAllCuts ? snapshots : snapshots.slice(0, 6);
  const cutGroups = groupCuts(visibleCuts);
  const visibleOutcomes = showAllOutcomes ? outcomeHistory : outcomeHistory.slice(0, 3);

  const isHistory = perspective === 'historia';
  const isEvolution = perspective === 'evolucion';

  const timelineEvents = buildMemoryTimeline({
    memory: data,
    intelligence,
    reflections: dailyReflections,
    weekReviews,
    routineSnapshots,
    ikigaiSessions,
  });
  const timelineCategories = new Set(timelineEvents.map((ev) => ev.category));
  const filtersVisible = timelineEvents.length >= 5 && timelineCategories.size >= 2;
  const activeFilter = filtersVisible ? filter : 'all';
  const showChanges = activeFilter === 'all' || activeFilter === 'changes';
  const showSelf = activeFilter === 'self';
  const filteredTimeline = activeFilter === 'all'
    ? timelineEvents
    : timelineEvents.filter((ev) => ev.category === activeFilter);
  const visibleTimeline = filteredTimeline.slice(0, historyLimit);
  const timelineMonthGroups = visibleTimeline.reduce<Array<{ monthKey: string; heading: string; items: MemoryTimelineEvent[] }>>((acc, ev) => {
    const monthKey = ev.civilDay.slice(0, 7);
    const last = acc[acc.length - 1];
    if (last && last.monthKey === monthKey) {
      last.items.push(ev);
    } else {
      acc.push({ monthKey, heading: formatCivilMonthHeading(ev.civilDay), items: [ev] });
    }
    return acc;
  }, []);

  function selectFilter(next: MemoryFilter) {
    setFilter(next);
    setHistoryLimit(10);
    const params = new URLSearchParams(searchParams.toString());
    if (next === 'all') params.delete('filtro');
    else params.set('filtro', next);
    const q = params.toString();
    router.replace(q ? `/memoria?${q}` : '/memoria', { scroll: false });
  }

  async function refreshReflections() {
    const token = getAccessToken();
    if (!token) return;
    try {
      setDailyReflections(await fetchDailyReflections(token));
    } catch {
      setPartialFailureCount((n) => n + 1);
    }
  }

  function selectPerspective(next: MemoryPerspective) {
    setPerspective(next);
    const params = new URLSearchParams(searchParams.toString());
    params.set('vista', next);
    router.replace(`/memoria?${params.toString()}`, { scroll: false });
  }

  return (
    <MkMotionProvider>
      <MemberPage
        title="Mi recorrido"
        intro="Lo que has escrito, decidido y organizado."
        className={`mk-memory ${styles.pageWide}`}
      >
        {documentsRequested ? (
          <p className="mk-m-callout" role="status">
            No hay una vista de documentos ni un perfil. Esta pantalla muestra dirección guardada y planes cerrados.
          </p>
        ) : null}

        {data.directionTotalCount && data.directionTotalCount > history.length ? (
          <p className="mk-m-callout" role="status">
            {`Mostrando las últimas ${history.length} versiones de tu dirección de ${data.directionTotalCount} guardadas.`}
          </p>
        ) : null}

        {partialFailureCount > 0 ? (
          <div className="mk-m-callout" role="alert" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <span>
              {ikigaiLoad === 'error'
                ? 'No pudimos cargar tus exploraciones de IKIGAI. El resto de Mi recorrido sigue disponible.'
                : 'Algunas fuentes de Mi recorrido no se pudieron cargar ahora. Mostramos la información disponible.'}
            </span>
            <Button variant="secondary" onClick={load}>
              Reintentar
            </Button>
          </div>
        ) : null}

        {ikigaiLoad === 'ok' && ikigaiSessions.length >= IKIGAI_LIST_LIMIT ? (
          <p className="mk-m-callout" role="status">
            Mostramos las exploraciones de IKIGAI más recientes. Esta lista no afirma cubrir todo el historial.
          </p>
        ) : null}

        {isGlobalEmpty && !documentsRequested ? (
        <>
          <section className={styles.emptyCard} aria-labelledby="memory-empty">
            <h2 id="memory-empty" className="mk-m-section-title">Aún no tienes aprendizajes guardados</h2>
            <p className="mk-m-muted">{destination.note}</p>
            <ButtonLink variant="primary" href={destination.href}>
              {destination.label}
            </ButtonLink>
          </section>
        </>
      ) : null}

        {!isGlobalEmpty ? (
          <div className={styles.shell}>
          <ScopeTabBar label="Mi recorrido">
            <button
              type="button"
              role="tab"
              id="memoria-tab-historia"
              aria-controls="memoria-panel-historia"
              aria-selected={isHistory}
              className={scopeTabClassName(isHistory)}
              onClick={() => selectPerspective('historia')}
            >
              Mi historia
            </button>
            <button
              type="button"
              role="tab"
              id="memoria-tab-evolucion"
              aria-controls="memoria-panel-evolucion"
              aria-selected={isEvolution}
              className={scopeTabClassName(isEvolution)}
              onClick={() => selectPerspective('evolucion')}
            >
              Mi evolución
            </button>
          </ScopeTabBar>
          <div
            ref={pagerRef}
            className={styles.pager}
            onPointerDown={(event) => {
              dragRef.current = { x: event.clientX, y: event.clientY, dragged: false };
            }}
            onPointerMove={(event) => {
              const drag = dragRef.current;
              if (!drag) return;
              const dx = Math.abs(event.clientX - drag.x);
              const dy = Math.abs(event.clientY - drag.y);
              if (dx > 10 && dx > dy) drag.dragged = true;
            }}
            onClickCapture={(event) => {
              if (!dragRef.current?.dragged) return;
              event.preventDefault();
              event.stopPropagation();
            }}
          >
          <div
            id="memoria-panel-historia"
            role="tabpanel"
            aria-labelledby="memoria-tab-historia"
            className={styles.panel}
            data-active={isHistory ? '1' : '0'}
            aria-hidden={!isHistory}
          >

        {filtersVisible ? (
          <div className={styles.filterPills} role="tablist" aria-label="Filtrar historia">
            {(
              [
                ['all', 'Todo'],
                ['reflections', 'Reflexiones'],
                ['changes', 'Cambios'],
                ['routine', 'Rutina'],
                ['self', 'Autoconocimiento'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={activeFilter === key}
                className={activeFilter === key ? styles.filterPillOn : styles.filterPill}
                onClick={() => selectFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}

        {foundationSnapshot && activeFilter === 'all' && timelineEvents.length <= 1 ? (
          <section className={styles.milestone} aria-labelledby="memory-first-routine">
            <p className={styles.milestoneDate}>{journeyStartedLabel ?? formatCivilDayShort(isoToCivilDay(foundationSnapshot.capturedAt) ?? '')}</p>
            <h2 id="memory-first-routine" className={styles.milestoneTitle}>Tu primera rutina</h2>
            <p className={styles.milestoneMeta}>
              {foundationSnapshot.activityCount === 1
                ? '1 actividad incorporada'
                : `${foundationSnapshot.activityCount} actividades incorporadas`}
            </p>
            {(foundationSnapshot.payload?.activities ?? []).filter((row) => row.incorporation === 'INCORPORATED').length > 0 ? (
              <ul className={styles.milestoneList}>
                {(foundationSnapshot.payload?.activities ?? [])
                  .filter((row) => row.incorporation === 'INCORPORATED')
                  .map((row) => (
                    <li key={row.activityId}>
                      <span className={styles.milestoneMark} style={{ color: typeColor((row.typeKey as ActivityType) || 'other') }}>
                        <TypeMark type={(row.typeKey as ActivityType) || 'other'} size={18} />
                      </span>
                      <span>{row.title}</span>
                    </li>
                  ))}
              </ul>
            ) : null}
            <Link href="/semana?vista=habitual" className={styles.entryLink}>
              Ver rutina actual
            </Link>
          </section>
        ) : null}

        {!hasDailyReflections && (activeFilter === 'all' || activeFilter === 'reflections') ? (
          <section className={styles.reflectionInvite} aria-labelledby="memory-first-reflection">
            <p id="memory-first-reflection" className={styles.inviteLead}>¿Qué quieres recordar de hoy?</p>
            <Button variant="secondary" onClick={() => setReflectionOpen(true)}>
              Escribir una reflexión
            </Button>
          </section>
        ) : null}

        {!isGlobalEmpty && timelineMonthGroups.length > 0 && !(foundationSnapshot && activeFilter === 'all' && timelineEvents.length <= 1) ? (
          <div className={styles.journal}>
            {timelineMonthGroups.map((group) => (
              <div key={group.monthKey} className={styles.monthGroup}>
                <h2 className={styles.monthHeading}>{group.heading}</h2>
                <ul className={styles.rail}>
                  {group.items.map((ev) => (
                    <TimelineEntry key={ev.key} ev={ev} />
                  ))}
                </ul>
              </div>
            ))}
            {filteredTimeline.length > historyLimit ? (
              <Button variant="secondary" block onClick={() => setHistoryLimit((n) => n + 10)}>
                {`Ver más (${filteredTimeline.length - historyLimit})`}
              </Button>
            ) : null}
          </div>
        ) : null}

        {routineSnapshots.length >= 2 && activeFilter === 'routine' ? (
          <RoutineEvolutionDiff snapshots={routineSnapshots} />
        ) : null}

        {data.plans.filter((p) => p.stage !== 'CLOSED').length > 0 && showChanges ? (
          <section className={styles.openPlans} aria-labelledby="memory-open-plans">
            <h2 id="memory-open-plans" className={styles.quietTitle}>Cambios en marcha</h2>
            <ul className={styles.openPlanList}>
              {data.plans
                .filter((p) => p.stage !== 'CLOSED')
                .map((row) => (
                  <li key={row.id}>
                    <Link href={row.stage === 'PREPARING' ? `/disenar/${row.id}` : `/planes/${row.id}`} className={styles.openPlanRow}>
                      <span className={styles.openPlanTitle}>{row.title}</span>
                      <span className={styles.openPlanMeta}>
                        {row.stage === 'PREPARING'
                          ? 'En preparación'
                          : row.stage === 'PAUSED'
                            ? 'En pausa'
                            : 'En marcha'}
                        {row.outcome ? ` · ${row.outcome}` : ''}
                      </span>
                    </Link>
                  </li>
                ))}
            </ul>
          </section>
        ) : null}

      {!isGlobalEmpty && hasCuts && activeFilter === 'self' ? (
        <section className={styles.foldSection} aria-labelledby="memory-cuts">
            <details className={styles.fold} open>
            <summary id="memory-cuts">
              Exploración registrada
            </summary>
            <p className={styles.sectionNote}>
              {intelligence?.reevaluation.readyForComparison
                ? 'Hay registros comparables. La diferencia entre dos cortes no es una tendencia.'
                : 'Cada registro es puntual. Con menos de dos cortes globales comparables no se calcula diferencia.'}
            </p>
            <ul className={styles.rail}>
              {cutGroups.map((group) => {
                const snap = group.items[0];
                const isTerritory = snap.territoryScope !== 'ALL';
                const scopeLabel = isTerritory
                  ? TERRITORY_NAME[snap.territoryScope] ?? snap.territoryScope
                  : 'Lectura global';
                return (
                  <li key={group.fingerprint} className={styles.entry}>
                    <div className={styles.entryHead}>
                      <span className={isTerritory ? styles.entryKickerMuted : styles.entryKicker}>{scopeLabel}</span>
                      <time className={styles.entryDate}>
                        {savedDateLabel(snap.createdAt)}
                        {group.items.length > 1 ? ` · ${group.items.length} registros` : ''}
                      </time>
                    </div>
                    {SHOW_GENERAL_ALIGNMENT && snap.general != null ? (
                      <p className={styles.entryMeta}>
                        Alineación {Math.round(snap.general)} de 100
                        {snap.eligible != null && snap.required != null ? ` · ${snap.eligible} de ${snap.required} señales` : ''}
                      </p>
                    ) : (
                      <p className={styles.entryMeta}>
                        {isTerritory
                          ? 'Respuestas de este ámbito, sin índice propio.'
                          : snap.eligible != null && snap.required != null
                            ? `${snap.eligible} de ${snap.required} señales · exploración ${Math.round(snap.completionPct)}%`
                            : `Exploración ${Math.round(snap.completionPct)}%`}
                      </p>
                    )}
                    {group.items.length > 1 ? (
                      <details className={styles.fold}>
                        <summary>Ver los {group.items.length} registros</summary>
                        <p className={styles.entryMeta}>
                          Comparten fecha, alcance y progreso. Eso no significa que las respuestas sean las mismas.
                        </p>
                        <ul className={styles.foldList}>
                          {group.items.map((item, index) => (
                            <li key={item.id}>
                              Registro {index + 1}, {new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(item.createdAt))}
                              {SHOW_GENERAL_ALIGNMENT && item.general != null
                                ? `, alineación ${Math.round(item.general)} de 100`
                                : `, exploración ${Math.round(item.completionPct)}%`}
                            </li>
                          ))}
                        </ul>
                      </details>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            {snapshots.length > 6 ? (
              <Button variant="ghost" onClick={() => setShowAllCuts((prev) => !prev)}>
                {showAllCuts ? 'Mostrar menos registros' : `Ver los ${snapshots.length - 6} restantes`}
              </Button>
            ) : null}
          </details>
        </section>
      ) : null}

      {false && !isGlobalEmpty && hasOutcomes && showChanges ? (
        <section className={styles.section} aria-labelledby="memory-outcomes">
          <div className={styles.sectionHead}>
            <h2 id="memory-outcomes" className="mk-m-section-title">Comprobaciones y evidencias</h2>
            <span className={styles.countPill}>{outcomeHistory.length}</span>
          </div>
          <ul className={styles.timeline}>
            {visibleOutcomes.map((ev) => {
              const kindLabel =
                ev.outcomeKind === 'QUANTITATIVE'
                  ? 'Cuantitativo'
                  : ev.outcomeKind === 'EXPLORATION'
                    ? 'Exploración'
                    : 'Cualitativo';
              return (
                <li key={ev.id} className={`${styles.node} ${styles.nodeOutcome}`}>
                  <div className={styles.nodeHead}>
                    <span className={styles.badgeMuted}>{kindLabel}</span>
                    <span className={styles.nodeDate}>
                      {new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(ev.createdAt))}
                    </span>
                  </div>
                  <p className={styles.nodeTitle}>{ev.planTitle}</p>
                  <Link href={`/planes/${ev.planId}`} className={styles.subtleLink}>Ver este plan</Link>
                  {ev.territory ? (
                    <p className={styles.meta}>Ámbito: {TERRITORY_NAME[ev.territory] ?? ev.territory}</p>
                  ) : null}
                  {ev.text?.trim() && ev.text.trim() !== ev.planTitle ? (
                    <p className={styles.editorialQuote}>{ev.text}</p>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {outcomeHistory.length > 3 ? (
            <Button variant="ghost" onClick={() => setShowAllOutcomes((prev) => !prev)}>
              {showAllOutcomes ? 'Mostrar menos comprobaciones' : `Ver ${outcomeHistory.length - 3} comprobaciones más`}
            </Button>
          ) : null}
        </section>
      ) : null}

      {!isGlobalEmpty && hasContract && showSelf ? (
        <section className={styles.contractCard} aria-labelledby="memory-contract">
          <h2 id="memory-contract" className={styles.quietTitle}>Hoja firmada</h2>
          <p className={styles.entryQuote}>{data.signedContract!.statement}</p>
          <p className={styles.entryMeta}>Solo lectura. No se modifica desde aquí.</p>
        </section>
      ) : null}

      {!hasLearning && destination.href.startsWith('/semana?planId=') ? (
        <section className={styles.section} aria-label="Plan en marcha">
          <p className="mk-m-muted">{destination.note}</p>
          <ButtonLink variant="primary" href={destination.href}>
            {destination.label}
          </ButtonLink>
        </section>
      ) : null}

          </div>
          <div
            id="memoria-panel-evolucion"
            role="tabpanel"
            aria-labelledby="memoria-tab-evolucion"
            className={styles.panel}
            data-active={isEvolution ? '1' : '0'}
            aria-hidden={!isEvolution}
          >
            {getAccessToken() ? (
              <MemoryEvolution
                token={getAccessToken()!}
                closedWeeks={closedWeeks}
                plans={data.plans}
                intelligence={intelligence}
                weekReviews={weekReviews}
                hasHistoricalData={hasHistoricalData}
                journeyStartedLabel={journeyStartedLabel}
                journeyStartMonday={journeyStartMonday}
                onOpenHistory={() => selectPerspective('historia')}
              />
            ) : null}
          </div>
          </div>
          </div>
        ) : null}

      <DailyReflectionSheet
        open={reflectionOpen}
        day={today}
        today={today}
        initial={todayReflection}
        plans={data.plans
          .filter((plan) => plan.stage === 'ACTIVE' || plan.stage === 'MAINTENANCE')
          .map((plan) => ({ id: plan.id, label: plan.title }))}
        onClose={() => setReflectionOpen(false)}
        onSaved={() => {
          setReflectionOpen(false);
          void refreshReflections();
        }}
      />
    </MemberPage>
    </MkMotionProvider>
  );
}
