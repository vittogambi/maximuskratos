'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { getAccessToken } from '@/lib/auth-storage';
import {
  fetchMemberIntelligence,
  fetchMemory,
  journeyWeeks,
  type MemberIntelligenceView,
  type MemoryPlanRow,
  type MemoryView,
} from '@/lib/journey-api';
import {
  OrganizationHistoryWidget,
  WeeklyHistoryWidget,
  type ClosedWeekInput,
} from '@/components/widgets';
import { directionStatusLabel, savedDateLabel } from '@/lib/direction-ui';
import { getLife } from '@/lib/life-client';
import {
  fetchDailyReflections,
  fetchLifeWeekReviews,
  fetchRoutineSnapshots,
  type DailyReflectionDto,
  type LifeWeekReviewDto,
  type RoutineSnapshotDto,
} from '@/lib/life-v7-api';
import { ikigaiApi } from '@/lib/ikigai-api';
import {
  buildMemoryTimeline,
  formatCivilDayShort,
  formatCivilMonthHeading,
  type MemoryTimelineEvent,
} from '@/lib/memory-events';
import { RoutineEvolutionDiff } from './RoutineEvolutionDiff';
import { toInventoryActivity } from '@/app/prototipos/vida/present';
import { projectAgenda } from '@/app/prototipos/vida/v4/agenda';
import { formatMinutes } from '@/app/prototipos/vida/v4/time';
import type { TemplateResponse } from '@/app/prototipos/vida/life-types';
import { MemberError, MemberLoading } from '@/components/member/MemberState';
import { Button, ButtonLink } from '@/components/ui/Button';
import { MkMotionProvider, RevealBlock } from '@/components/motion/MkMotion';
import { MemberPage } from './MemberPage';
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

const CLOSURE_LABEL: Record<string, string> = {
  ACHIEVED: 'Logrado',
  LEARNED: 'Cerrado con lo aprendido',
  NO_LONGER_MATTERS: 'Ya no era una prioridad',
  REPLACED: 'Lo reemplazaste',
  DISCARDED: 'Borrador retirado',
  MEMBER_CHOICE: 'Lo cerraste',
  OTHER: 'Cerrado',
};

function planClosureLabel(row: MemoryPlanRow): string {
  if (row.achievedAt) return `Logrado el ${savedDateLabel(row.achievedAt)}`;
  if (row.closedReason && CLOSURE_LABEL[row.closedReason]) return CLOSURE_LABEL[row.closedReason];
  if (row.closedReason) return 'Cerrado';
  return 'Ciclo cerrado';
}

type MemorySnapshot = NonNullable<NonNullable<MemberIntelligenceView['reevaluation']['snapshots']>>[number];

function cutFingerprint(snap: MemorySnapshot): string {
  // Group repeated same-day partial exploration snapshots into one clean timeline entry;
  // full individual snapshots stay accessible inside the expandable details block.
  return [
    snap.createdAt.slice(0, 10),
    snap.territoryScope,
    snap.general != null ? `scored:${Math.round(snap.general)}` : 'partial',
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

const DECISION_LABEL: Record<string, string> = {
  KEEP: 'Decidiste mantener tu organización',
  ADJUST_NEXT_WEEK: 'Decidiste adaptar tu próxima semana',
  ADJUST_ROUTINE: 'Decidiste revisar tu rutina habitual',
  REVIEW_PLAN: 'Decidiste revisar tu plan',
  NO_CHANGE: 'Revisaste tu semana sin cambios',
};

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

export function MemoryScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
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
  const [ikigaiSynthesis, setIkigaiSynthesis] = useState<{ sessionId: string; text: string } | null>(null);
  const [filter, setFilter] = useState<MemoryFilter>(() => initialFilterFromParam(searchParams.get('filtro')));
  const [error, setError] = useState<string | null>(null);
  const [showAllCuts, setShowAllCuts] = useState(false);
  const [showAllOutcomes, setShowAllOutcomes] = useState(false);
  const [historyLimit, setHistoryLimit] = useState(10);

  const load = useCallback(() => {
    setError(null);
    const token = getAccessToken();
    if (!token) {
      setError('Inicia sesión para ver tu memoria.');
      return;
    }
    fetchMemory(token)
      .then(setData)
      .catch(() => setError('No pudimos cargar tu memoria. Inténtalo nuevamente.'));
    journeyWeeks(token)
      .then((rows) => {
        if (Array.isArray(rows)) setClosedWeeks(rows);
      })
      .catch(() => setClosedWeeks([]));
    fetchMemberIntelligence(token)
      .then(setIntelligence)
      .catch(() => setIntelligence(null));
    fetchDailyReflections(token)
      .then(setDailyReflections)
      .catch(() => setDailyReflections([]));
    fetchLifeWeekReviews(token)
      .then(setWeekReviews)
      .catch(() => setWeekReviews([]));
    fetchRoutineSnapshots(token, 25)
      .then(setRoutineSnapshots)
      .catch(() => setRoutineSnapshots([]));
    void ikigaiApi
      .listMine(5)
      .then((res) => {
        const done = res.sessions.find((s) => (s.status === 'COMPLETED' || s.status === 'FOLLOW_UP') && s.synthesisText);
        if (done?.synthesisText) {
          setIkigaiSynthesis({ sessionId: done.id, text: done.synthesisText });
          return;
        }
        setIkigaiSynthesis(null);
      })
      .catch(() => setIkigaiSynthesis(null));
    getLife(token, '/life/template')
      .then((res) => {
        if (res.unknown || res.status >= 400 || !res.body) return;
        const tpl = res.body as unknown as TemplateResponse;
        const activeActivities = (tpl.activities ?? []).filter((a) => a.archivedAt == null);
        const incorporated = activeActivities
          .map(toInventoryActivity)
          .filter((a) => a.incorporation === 'INCORPORATED' && a.type !== 'metric');
        if (activeActivities.length > 0) {
          const proj = projectAgenda(incorporated);
          setRoutineSummary({
            describedMinutes: proj.describedMinutes,
            activityCount: activeActivities.length,
            weekStart: tpl.weekStart,
          });
        }
      })
      .catch(() => setRoutineSummary(null));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (error) {
    return <MemberError title="Mi recorrido" message={error} onRetry={load} />;
  }

  if (!data) {
    return <MemberLoading label="Cargando tu memoria…" lines={3} />;
  }

  const history = data.directionHistory ?? [];
  const currentRevision = history.length ? Math.max(...history.map((row) => row.revision)) : null;
  const closedPlans = data.plans.filter((row) => row.stage === 'CLOSED');
  const learningRows = closedPlans.filter((row) => row.learningNote?.trim());
  const draft = data.draftPurpose;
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
  const isGlobalEmpty =
    !hasContract &&
    !hasDirectionHistory &&
    !hasLearning &&
    !hasClosed &&
    !hasWeeks &&
    !hasOrgHistory &&
    !hasOutcomes &&
    !hasCuts &&
    !hasPurposeWork &&
    !hasDailyReflections &&
    !hasWeekReviews &&
    !hasRoutineSnapshots &&
    !hasRoutine &&
    data.plans.length === 0;
  const destination = memoryDestination(data.plans);

  const summaryItems = [
    hasDailyReflections ? { label: 'Reflexiones', value: String(dailyReflections.length) } : null,
    hasWeekReviews ? { label: 'Revisiones', value: String(weekReviews.length) } : null,
    hasRoutineSnapshots ? { label: 'Versiones rutina', value: String(routineSnapshots.length) } : null,
    hasWeeks ? { label: 'Semanas cerradas', value: String(closedWeeks.length) } : null,
    hasLearning ? { label: 'Aprendizajes', value: String(learningRows.length) } : null,
    hasPurposeWork ? { label: 'Propósito', value: `${workedPurpose.length}/9` } : null,
  ].filter((item): item is { label: string; value: string } => item !== null);

  const visibleCuts = showAllCuts ? snapshots : snapshots.slice(0, 6);
  const cutGroups = groupCuts(visibleCuts);
  const visibleOutcomes = showAllOutcomes ? outcomeHistory : outcomeHistory.slice(0, 3);

  const showReflections = filter === 'all' || filter === 'reflections';
  const showChanges = filter === 'all' || filter === 'changes';
  const showRoutine = filter === 'all' || filter === 'routine';
  const showSelf = filter === 'all' || filter === 'self';
  const isHistory = perspective === 'historia';
  const isEvolution = perspective === 'evolucion';

  const timelineEvents = buildMemoryTimeline({
    memory: data,
    intelligence,
    reflections: dailyReflections,
    weekReviews,
    routineSnapshots,
  });
  const filteredTimeline = filter === 'all'
    ? timelineEvents
    : timelineEvents.filter((ev) => ev.category === filter);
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

  function selectPerspective(next: MemoryPerspective) {
    setPerspective(next);
    const params = new URLSearchParams(searchParams.toString());
    params.set('vista', next);
    router.replace(`/memoria?${params.toString()}`, { scroll: false });
  }

  return (
    <MkMotionProvider>
      <MemberPage
        eyebrow="MI RECORRIDO"
        title="Una vida en construcción."
        intro="Lo que has vivido, aprendido y decidido a lo largo del tiempo."
        className="mk-memory"
      >
        {documentsRequested ? (
          <p className="mk-m-callout" role="status">
            No hay una vista de documentos ni un perfil. Esta pantalla muestra dirección guardada y planes cerrados.
          </p>
        ) : null}

        {!isGlobalEmpty ? (
          <div className={styles.perspectiveBar} role="tablist" aria-label="Perspectivas de Mi recorrido">
            <button
              type="button"
              role="tab"
              aria-selected={isHistory}
              className={isHistory ? styles.perspectiveOn : styles.perspectiveBtn}
              onClick={() => selectPerspective('historia')}
            >
              Mi historia
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isEvolution}
              className={isEvolution ? styles.perspectiveOn : styles.perspectiveBtn}
              onClick={() => selectPerspective('evolucion')}
            >
              Mi evolución
            </button>
          </div>
        ) : null}

        {!isGlobalEmpty && isHistory ? (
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
                aria-selected={filter === key}
                className={filter === key ? styles.filterPillOn : styles.filterPill}
                onClick={() => selectFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}

        {isHistory && !isGlobalEmpty && timelineMonthGroups.length > 0 ? (
          <RevealBlock delay={0.04} className={styles.section}>
            {timelineMonthGroups.map((group) => (
              <div key={group.monthKey} style={{ display: 'grid', gap: 10 }}>
                <p
                  style={{
                    margin: '4px 0 0',
                    fontSize: 11,
                    fontWeight: 700,
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    color: '#ddb878',
                  }}
                >
                  {group.heading}
                </p>
                <ul className={styles.timeline}>
                  {group.items.map((ev) => (
                    <li key={ev.key} className={styles.node}>
                      <div className={styles.nodeHead}>
                        <span className={ev.badgeTone === 'gold' ? styles.badgeGold : styles.badgeMuted}>
                          {ev.badge}
                        </span>
                        <span className={styles.nodeDate}>{formatCivilDayShort(ev.civilDay)}</span>
                      </div>
                      <p className={styles.nodeTitle}>{ev.title}</p>
                      {ev.excerpt ? <p className={styles.editorialQuote}>«{ev.excerpt}»</p> : null}
                      {ev.meta ? <p className={styles.meta}>{ev.meta}</p> : null}
                      {ev.href && ev.hrefLabel ? (
                        <Link href={ev.href} className={styles.storyGoldLink}>
                          {`${ev.hrefLabel} →`}
                        </Link>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {filteredTimeline.length > historyLimit ? (
              <Button variant="secondary" block onClick={() => setHistoryLimit((n) => n + 10)}>
                {`Ver más de mi historia (${filteredTimeline.length - historyLimit} restantes)`}
              </Button>
            ) : null}
          </RevealBlock>
        ) : null}

        {isEvolution && !isGlobalEmpty ? (
          <div className={styles.evolutionStack}>
            {hasRoutineSnapshots && routineSnapshots.length >= 2 ? (
              <RevealBlock delay={0.04} className={styles.section}>
                <RoutineEvolutionDiff snapshots={routineSnapshots} />
              </RevealBlock>
            ) : (
              <RevealBlock delay={0.04} className={styles.section}>
                <div className={styles.storyRailCard}>
                  <div className={styles.storyRailMeta}>
                    <span className={styles.storyRailDot} aria-hidden="true" />
                    <span>Comparación de rutina</span>
                  </div>
                  <div className={styles.storyCardBody}>
                    <h2 className={styles.storyCardTitle}>Cómo cambia tu rutina</h2>
                    <p className={styles.meta}>
                      {routineSnapshots.length === 1
                        ? 'Tienes 1 versión registrada de tu rutina. La comparación aparecerá cuando guardes un cambio futuro real en tu plantilla habitual.'
                        : 'La comparación de rutina aparecerá cuando existan al menos dos versiones reales guardadas.'}
                    </p>
                  </div>
                </div>
              </RevealBlock>
            )}

            {hasDirectionHistory ? (
              <RevealBlock delay={0.07} className={styles.section}>
                <div className={styles.sectionHead}>
                  <h2 className="mk-m-section-title">Dirección en el tiempo</h2>
                  <span className={styles.countPill}>{history.length}</span>
                </div>
                <ul className={styles.timeline}>
                  {history.map((row) => {
                    const isCurrent = currentRevision !== null && row.revision === currentRevision;
                    return (
                      <li key={row.id} className={styles.node}>
                        <div className={styles.nodeHead}>
                          <span className={isCurrent ? styles.badgeGold : styles.badgeMuted}>
                            {isCurrent ? 'Dirección vigente' : 'Versión anterior'}
                          </span>
                          <span className={styles.nodeDate}>{savedDateLabel(row.createdAt)}</span>
                        </div>
                        {row.statement ? <p className={styles.editorialQuote}>«{row.statement}»</p> : null}
                        <p className={styles.meta}>
                          {directionStatusLabel(row.mode ?? null)}
                          {row.desiredChange ? `, ${row.desiredChange}` : ''}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              </RevealBlock>
            ) : null}

            {hasOutcomes ? (
              <RevealBlock delay={0.1} className={styles.section}>
                <div className={styles.sectionHead}>
                  <h2 className="mk-m-section-title">Comprobaciones de resultados</h2>
                  <span className={styles.countPill}>{outcomeHistory.length}</span>
                </div>
                <ul className={styles.timeline}>
                  {visibleOutcomes.map((ev) => (
                    <li key={ev.id} className={styles.node}>
                      <div className={styles.nodeHead}>
                        <span className={styles.badgeGold}>Evidencia registrada</span>
                        <span className={styles.nodeDate}>{savedDateLabel(ev.createdAt)}</span>
                      </div>
                      <p className={styles.nodeTitle}>{ev.planTitle}</p>
                      {ev.text?.trim() ? <p className={styles.editorialQuote}>«{ev.text.trim()}»</p> : null}
                      <Link href={`/planes/${ev.planId}`} className={styles.storyGoldLink}>
                        Ver este plan →
                      </Link>
                    </li>
                  ))}
                </ul>
              </RevealBlock>
            ) : null}

            {hasRoutine && routineSummary ? (
              <RevealBlock delay={0.12} className={styles.section}>
                <div className={styles.storyRailCard}>
                  <div className={styles.storyRailMeta}>
                    <span className={styles.storyRailDot} aria-hidden="true" />
                    <span>Estado vigente</span>
                  </div>
                  <div className={styles.storyCardBody}>
                    <h2 className={styles.storyCardTitle}>Tu rutina vigente</h2>
                    <p className={styles.storyBigMetric}>
                      {routineSummary.activityCount === 1
                        ? '1 actividad reconocida'
                        : `${routineSummary.activityCount} actividades reconocidas`}
                    </p>
                    <p className={styles.meta}>
                      Estado actual, separado de las versiones pasadas.
                    </p>
                    <Link href="/semana" className={styles.storyGoldLink}>
                      Consultar Semana →
                    </Link>
                  </div>
                </div>
              </RevealBlock>
            ) : null}
          </div>
        ) : null}

        {false && isHistory && hasDailyReflections && showReflections ? (
          <RevealBlock delay={0.04} className={styles.section}>
            <div className={styles.sectionHead}>
              <h2 className="mk-m-section-title">Reflexiones cotidianas</h2>
              <span className={styles.countPill}>{dailyReflections.length}</span>
            </div>
            <ul className={styles.timeline}>
              {dailyReflections.map((ref) => {
                const feelingLabel =
                  ref.feeling === 'GOOD'
                    ? 'Día bien vivido'
                    : ref.feeling === 'NORMAL'
                      ? 'Día normal'
                      : ref.feeling === 'DIFFICULT'
                        ? 'Día exigente'
                        : 'Reflexión';
                return (
                  <li key={ref.id} className={styles.node}>
                    <div className={styles.nodeHead}>
                      <span className={styles.badgeGold}>{feelingLabel}</span>
                      <span className={styles.nodeDate}>{savedDateLabel(ref.day)}</span>
                    </div>
                    {ref.note ? <p className={styles.editorialQuote}>«{ref.note}»</p> : null}
                    {ref.deepNote ? <p className={styles.meta}>{ref.deepNote}</p> : null}
                    {ref.linkedTerritory && TERRITORY_NAME[ref.linkedTerritory] ? (
                      <p className={styles.meta}>Relacionada con {TERRITORY_NAME[ref.linkedTerritory]}</p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </RevealBlock>
        ) : null}

        {false && isHistory && hasWeekReviews && (showReflections || showRoutine) ? (
          <RevealBlock delay={0.05} className={styles.section}>
            <div className={styles.sectionHead}>
              <h2 className="mk-m-section-title">Decisiones semanales</h2>
              <span className={styles.countPill}>{weekReviews.length}</span>
            </div>
            <ul className={styles.timeline}>
              {weekReviews.map((rev) => {
                const applied = rev.appliedScope === 'NEXT_WEEK' || rev.appliedScope === 'ROUTINE';
                const heading = applied
                  ? rev.appliedScope === 'NEXT_WEEK'
                    ? 'Ajuste aplicado en tu próxima semana'
                    : 'Ajuste aplicado en tu rutina'
                  : (rev.decision && DECISION_LABEL[rev.decision]) || 'Revisaste tu semana';
                return (
                  <li key={rev.id} className={styles.node}>
                    <div className={styles.nodeHead}>
                      <span className={applied ? styles.badgeGold : styles.badgeMuted}>
                        {applied ? 'Ajuste aplicado' : 'Decisión semanal'}
                      </span>
                      <span className={styles.nodeDate}>{savedDateLabel(rev.savedAt)}</span>
                    </div>
                    <p className={styles.nodeTitle}>{heading}</p>
                    {rev.adjustmentSummary ? <p className={styles.meta}>{rev.adjustmentSummary}</p> : null}
                    {rev.note ? <p className={styles.editorialQuote}>«{rev.note}»</p> : null}
                    <Link href="/semana/revision" className={styles.storyGoldLink}>
                      Consultar revisión →
                    </Link>
                  </li>
                );
              })}
            </ul>
          </RevealBlock>
        ) : null}

        {false && isHistory && hasRoutineSnapshots && showRoutine ? (
          <RevealBlock delay={0.06} className={styles.section}>
            <RoutineEvolutionDiff snapshots={routineSnapshots} />
          </RevealBlock>
        ) : null}

        {isHistory && data.plans.filter((p) => p.stage !== 'CLOSED').length > 0 && showChanges ? (
          <RevealBlock delay={0.07} className={styles.section}>
            <div className={styles.sectionHead}>
              <h2 className="mk-m-section-title">Cambios diseñados</h2>
              <span className={styles.countPill}>{data.plans.filter((p) => p.stage !== 'CLOSED').length}</span>
            </div>
            <ul className={styles.timeline}>
              {data.plans
                .filter((p) => p.stage !== 'CLOSED')
                .map((row) => (
                  <li key={row.id} className={styles.node}>
                    <div className={styles.nodeHead}>
                      <span className={row.stage === 'PAUSED' ? styles.badgeMuted : styles.badgeGold}>
                        {row.stage === 'PREPARING'
                          ? 'Estado actual · En preparación'
                          : row.stage === 'PAUSED'
                            ? 'Estado actual · En pausa'
                            : 'Estado actual · Plan en marcha'}
                      </span>
                    </div>
                    <Link href={row.stage === 'PREPARING' ? `/disenar/${row.id}` : `/planes/${row.id}`} className={styles.planLink}>
                      {row.title}
                    </Link>
                    {row.outcome ? <p className={styles.meta}>Buscas: {row.outcome}</p> : null}
                  </li>
                ))}
            </ul>
          </RevealBlock>
        ) : null}

        {isHistory && hasRoutine && routineSummary && showRoutine ? (
          <RevealBlock delay={0.08} className={styles.section}>
            <div className={styles.storyRailCard}>
              <div className={styles.storyRailMeta}>
                <span className={styles.storyRailDot} aria-hidden="true" />
                <span>Estado vigente · Tu rutina habitual</span>
              </div>
              <div className={styles.storyCardBody}>
                <h2 className={styles.storyCardTitle}>Tu rutina vigente</h2>
                <p className={styles.storyBigMetric}>
                  {routineSummary.activityCount === 1
                    ? '1 actividad'
                    : `${routineSummary.activityCount} actividades`}
                </p>
                <p className={styles.meta}>
                  Estado actual, no una fotografía del pasado.
                  {routineSummary.describedMinutes > 0
                    ? ` Tiempo cuantificado actualmente: ${formatMinutes(routineSummary.describedMinutes)}.`
                    : ''}
                </p>
                <Link href="/semana" className={styles.storyGoldLink}>
                  Consultar Semana →
                </Link>
              </div>
            </div>
          </RevealBlock>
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
          <nav className={styles.access} aria-label="Consultar">
            <Link href="/perfil">Perfil Maestro</Link>
            <Link href="/proposito">
              {draft?.statement ? 'Continuar tu dirección' : 'Tu dirección'}
            </Link>
            <Link href="/diagnostico/resultado">
              Respuestas del cuestionario
            </Link>
          </nav>
        </>
      ) : null}

      {isHistory && !isGlobalEmpty && summaryItems.length > 0 ? (
        <div className={styles.summaryStrip} aria-label="Resumen de tu historial">
          {summaryItems.map((item) => (
            <div key={item.label} className={styles.summaryCell}>
              <strong className={styles.summaryValue}>{item.value}</strong>
              <span className={styles.summaryLabel}>{item.label}</span>
            </div>
          ))}
        </div>
      ) : null}

      {!isGlobalEmpty && hasCuts && showSelf ? (
        <section className={styles.section} aria-labelledby="memory-cuts">
          <details className={styles.fold} open={filter === 'self'}>
            <summary id="memory-cuts" style={{ fontSize: 15, fontWeight: 650, color: '#f4f1ea', minHeight: 44, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span>Lecturas y registros técnicos ({snapshots.length})</span>
            </summary>
            <p className={styles.sectionNote} style={{ marginTop: 8 }}>
              {intelligence?.reevaluation.readyForComparison
                ? 'Hay registros de evolución compatibles disponibles. La diferencia entre dos registros no constituye una tendencia.'
                : 'Cada registro es puntual. Con menos de dos registros globales compatibles no se calcula diferencia.'}
            </p>
            <ul className={styles.timeline}>
              {cutGroups.map((group) => {
                const snap = group.items[0];
                const isTerritory = snap.territoryScope !== 'ALL';
                const scopeLabel = isTerritory
                  ? `Ámbito: ${TERRITORY_NAME[snap.territoryScope] ?? snap.territoryScope}`
                  : 'Lectura global';
                return (
                  <li key={group.fingerprint} className={styles.node}>
                    <div className={styles.nodeHead}>
                      <span className={isTerritory ? styles.badgeMuted : styles.badgeGold}>{scopeLabel}</span>
                      <span className={styles.nodeDate}>
                        {savedDateLabel(snap.createdAt)}
                        {group.items.length > 1 ? `, ${group.items.length} registros` : ''}
                      </span>
                    </div>
                    {snap.general != null ? (
                      <div className={styles.metricRow}>
                        <span className={styles.metricText}>
                          Alineación {Math.round(snap.general)} de 100
                          {snap.eligible != null && snap.required != null ? ` (${snap.eligible}/${snap.required} señales)` : ''}
                        </span>
                        <span className={styles.miniTrack} aria-hidden="true">
                          <span className={styles.miniFill} style={{ width: `${Math.max(0, Math.min(100, Math.round(snap.general)))}%` }} />
                        </span>
                      </div>
                    ) : (
                      <p className={styles.meta}>
                        {isTerritory
                          ? 'Registro de respuestas del ámbito, sin índice numérico propio.'
                          : `Progreso de exploración ${Math.round(snap.completionPct)}%, sin índice global completo.`}
                      </p>
                    )}
                    {group.items.length > 1 ? (
                      <details className={styles.fold}>
                        <summary>Ver los {group.items.length} registros</summary>
                        <p className={styles.meta}>
                          Comparten fecha, alcance y progreso de exploración. Eso no significa que las respuestas sean las mismas.
                        </p>
                        <ul className={styles.foldList}>
                          {group.items.map((item, index) => (
                            <li key={item.id}>
                              Registro {index + 1}, {new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(item.createdAt))}
                              {item.general != null ? `, alineación ${Math.round(item.general)} de 100` : `, progreso de exploración ${Math.round(item.completionPct)}%`}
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
                {showAllCuts ? 'Mostrar menos registros' : `Ver los ${snapshots.length - 6} registros restantes`}
              </Button>
            ) : null}
          </details>
        </section>
      ) : null}

      {isHistory && !isGlobalEmpty && ikigaiSynthesis && showSelf ? (
        <section className={styles.section} aria-labelledby="memory-ikigai">
          <div className={styles.sectionHead}>
            <h2 id="memory-ikigai" className="mk-m-section-title">Síntesis de IKIGAI</h2>
            <span className={styles.badgeMuted}>Estado vigente</span>
          </div>
          <div className={styles.contractCard}>
            <p className={styles.editorialQuote}>«{ikigaiSynthesis.text}»</p>
            <Link href={`/ikigai/s/${ikigaiSynthesis.sessionId}/resultado`} className={styles.storyGoldLink}>
              Consultar mi IKIGAI →
            </Link>
          </div>
        </section>
      ) : null}

      {isHistory && !isGlobalEmpty && hasPurposeWork && showSelf ? (
        <section className={styles.section} aria-labelledby="memory-purpose">
          <div className={styles.sectionHead}>
            <h2 id="memory-purpose" className="mk-m-section-title">Elaboración del propósito</h2>
            <Link href="/proposito/hoja" className={styles.headLink}>Ver hoja</Link>
          </div>
          <ul className={styles.purposeChips}>
            {workedPurpose.map((row) => (
              <li key={row.component} className={styles.purposeChip}>
                <span className={styles.purposeChipLabel}>{row.label}</span>
                <span className={styles.purposeChipStage}>{row.stage}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {isHistory && !isGlobalEmpty && hasWeeks && showRoutine ? <WeeklyHistoryWidget weeks={closedWeeks} /> : null}

      {isHistory && !isGlobalEmpty && hasOrgHistory && intelligence && showRoutine ? (
        <OrganizationHistoryWidget rows={intelligence.organizationHistory} />
      ) : null}

      {false && isHistory && !isGlobalEmpty && hasOutcomes && showChanges ? (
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

      {isHistory && !isGlobalEmpty && hasContract && showSelf ? (
        <section className={styles.contractCard} aria-labelledby="memory-contract">
          <h2 id="memory-contract" className="mk-m-section-title">Hoja firmada</h2>
          <p className={styles.editorialQuote}>{data.signedContract!.statement}</p>
          <p className={styles.meta}>Solo lectura. No se modifica desde aquí.</p>
        </section>
      ) : null}

      {false && isHistory && !isGlobalEmpty && hasDirectionHistory && (showReflections || showSelf) ? (
        <section className={styles.section} aria-labelledby="memory-direction">
          <h2 id="memory-direction" className="mk-m-section-title">Tu dirección en el tiempo</h2>
          <ul className={styles.timeline}>
            {history.map((row) => {
              const isCurrent = currentRevision !== null && row.revision === currentRevision;
              return (
                <li key={row.id} className={styles.node}>
                  {row.statement ? (
                    <>
                      <p className={styles.editorialQuote}>{row.statement}</p>
                      <p className={styles.meta}>
                        {directionStatusLabel(row.mode ?? null)}
                        {row.mode ? '. ' : ''}
                        Guardada el {savedDateLabel(row.createdAt)}.
                        {isCurrent ? ' Es la vigente.' : ''}
                      </p>
                    </>
                  ) : row.crossPossibility ? (
                    <>
                      <p className="mk-plans-body">
                        Guardaste una posibilidad en el cruce. No es una dirección que hayas escrito.
                      </p>
                      <p className={styles.meta}>
                        Propuesta del cruce: {row.crossPossibility}. {savedDateLabel(row.createdAt)}.
                      </p>
                    </>
                  ) : (
                    <p className={styles.meta}>Todavía no hay una frase de dirección en esta versión ({savedDateLabel(row.createdAt)}).</p>
                  )}
                  {row.desiredChange ? <p className={styles.meta}>Cambio que tenías en mente: {row.desiredChange}</p> : null}
                </li>
              );
            })}
          </ul>
          <Link href="/proposito" className={styles.subtleLink}>
            {draft?.statement ? 'Continuar tu dirección' : 'Ir a tu dirección'}
          </Link>
        </section>
      ) : null}

      {isHistory && !isGlobalEmpty && hasLearning && (showReflections || showChanges) ? (
        <section className={styles.section} aria-labelledby="memory-learning">
          <h2 id="memory-learning" className="mk-m-section-title">Lo que aprendiste</h2>
          <ul className={styles.timeline}>
            {learningRows.map((row) => (
              <li key={row.id} className={`${styles.node} ${styles.nodeLearning}`}>
                <p className={styles.editorialQuote}>{row.learningNote}</p>
                <p className={styles.meta}>
                  Plan: {row.title}. {planClosureLabel(row)}.
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {isHistory && !isGlobalEmpty && hasClosed && showChanges ? (
        <section className={styles.section} aria-labelledby="memory-closed">
          <h2 id="memory-closed" className="mk-m-section-title">Planes cerrados</h2>
          <ul className={styles.timeline}>
            {closedPlans.map((row) => (
              <li key={row.id} className={`${styles.node} ${styles.nodeClosed}`}>
                <Link href={`/planes/${row.id}`} className={styles.planLink}>
                  {row.title}
                </Link>
                <p className={styles.meta}>{planClosureLabel(row)}</p>
                {row.outcome ? <p className={styles.meta}>Buscaba: {row.outcome}</p> : null}
                {row.whyItMatters ? <p className={styles.meta}>Por qué importaba: {row.whyItMatters}</p> : null}
                {row.directionStatement ? (
                  <p className={styles.meta}>Con la dirección que tenías entonces: {row.directionStatement}</p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {!isGlobalEmpty ? (
        <nav className={styles.inlineNav} aria-label="Otros destinos">
          <Link href="/perfil" className={styles.subtleLink}>
            Ver Perfil Maestro
          </Link>
          {!hasDirectionHistory ? (
            <Link href="/proposito" className={styles.subtleLink}>
              {draft?.statement ? 'Continuar tu dirección' : 'Ir a tu dirección'}
            </Link>
          ) : null}
          <Link href="/planes" className={styles.subtleLink}>
            Ver planes
          </Link>
          <Link href="/diagnostico/resultado" className={styles.subtleLink}>
            Qué quedó guardado del cuestionario
          </Link>
        </nav>
      ) : null}
    </MemberPage>
    </MkMotionProvider>
  );
}
