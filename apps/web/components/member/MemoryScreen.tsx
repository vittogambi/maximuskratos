'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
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
import { fetchDailyReflections, type DailyReflectionDto } from '@/lib/life-v7-api';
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

type MemoryFilter = 'all' | 'reflections' | 'routine' | 'history';

export function MemoryScreen() {
  const searchParams = useSearchParams();
  const documentsRequested = searchParams.get('vista') === 'documentos';
  const [data, setData] = useState<MemoryView | null>(null);
  const [closedWeeks, setClosedWeeks] = useState<ClosedWeekInput[]>([]);
  const [intelligence, setIntelligence] = useState<MemberIntelligenceView | null>(null);
  const [routineSummary, setRoutineSummary] = useState<{ describedMinutes: number; activityCount: number; weekStart: string } | null>(null);
  const [dailyReflections, setDailyReflections] = useState<DailyReflectionDto[]>([]);
  const [filter, setFilter] = useState<MemoryFilter>('all');
  const [error, setError] = useState<string | null>(null);
  const [showAllCuts, setShowAllCuts] = useState(false);
  const [showAllOutcomes, setShowAllOutcomes] = useState(false);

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
    getLife(token, '/life/template')
      .then((res) => {
        if (res.unknown || res.status >= 400 || !res.body) return;
        const tpl = res.body as unknown as TemplateResponse;
        const incorporated = (tpl.activities ?? [])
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
  const hasRoutine = Boolean(routineSummary && routineSummary.describedMinutes > 0);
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
    !hasRoutine;
  const destination = memoryDestination(data.plans);

  const summaryItems = [
    hasWeeks ? { label: 'Semanas cerradas', value: String(closedWeeks.length) } : null,
    hasCuts ? { label: 'Registros de evolución', value: String(snapshots.length) } : null,
    hasOutcomes ? { label: 'Comprobaciones', value: String(outcomeHistory.length) } : null,
    hasLearning ? { label: 'Aprendizajes', value: String(learningRows.length) } : null,
    hasPurposeWork ? { label: 'Componentes propósito', value: `${workedPurpose.length}/9` } : null,
  ].filter((item): item is { label: string; value: string } => item !== null);

  const visibleCuts = showAllCuts ? snapshots : snapshots.slice(0, 6);
  const cutGroups = groupCuts(visibleCuts);
  const visibleOutcomes = showAllOutcomes ? outcomeHistory : outcomeHistory.slice(0, 3);

  const showReflections = filter === 'all' || filter === 'reflections';
  const showRoutine = filter === 'all' || filter === 'routine';
  const showHistory = filter === 'all' || filter === 'history';

  return (
    <MkMotionProvider>
      <MemberPage
        eyebrow="MI RECORRIDO"
        title="Tu historia en MK."
        intro="Vuelve a las decisiones, respuestas, rutina y reflexiones que has registrado."
        className="mk-memory"
      >
        {documentsRequested ? (
          <p className="mk-m-callout" role="status">
            No hay una vista de documentos ni un perfil. Esta pantalla muestra dirección guardada y planes cerrados.
          </p>
        ) : null}

        {!isGlobalEmpty ? (
          <div className={styles.filterPills} role="tablist" aria-label="Filtrar recorrido">
            {(
              [
                ['all', 'Todo'],
                ['reflections', 'Reflexiones'],
                ['routine', 'Rutina'],
                ['history', 'Historial'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={filter === key}
                className={filter === key ? styles.filterPillOn : styles.filterPill}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}

        {hasRoutine && routineSummary && showRoutine ? (
          <RevealBlock delay={0.04} className={styles.section}>
            <div className={styles.storyRailCard}>
              <div className={styles.storyRailMeta}>
                <span className={styles.storyRailDot} aria-hidden="true" />
                <span>Estado vigente · Rutina habitual actual</span>
              </div>
              <div className={styles.storyCardBody}>
                <h2 className={styles.storyCardTitle}>Tu rutina habitual</h2>
                <p className={styles.storyBigMetric}>{formatMinutes(routineSummary.describedMinutes)}</p>
                <p className={styles.meta}>
                  Tiempo descrito actualmente ({routineSummary.activityCount}{' '}
                  {routineSummary.activityCount === 1 ? 'actividad' : 'actividades'}). Refleja tu configuración vigente, no una fotografía fija del pasado.
                </p>
                <Link href="/semana" className={styles.storyGoldLink}>
                  Consultar origen en Semana →
                </Link>
              </div>
            </div>
          </RevealBlock>
        ) : null}

        {data.plans.filter((p) => p.stage !== 'CLOSED').length > 0 && showHistory ? (
          <RevealBlock delay={0.06} className={styles.section}>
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
                      <span className={styles.badgeGold}>{row.stage === 'PREPARING' ? 'En preparación' : 'Plan activo'}</span>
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

        {hasDailyReflections && showReflections ? (
          <RevealBlock delay={0.07} className={styles.section}>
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
                        : 'Reflexión personal';
                return (
                  <li key={ref.id} className={styles.node}>
                    <div className={styles.nodeHead}>
                      <span className={styles.badgeGold}>{feelingLabel}</span>
                      <span className={styles.nodeDate}>{savedDateLabel(ref.day)}</span>
                    </div>
                    {ref.note ? <p className={styles.editorialQuote}>{ref.note}</p> : null}
                  </li>
                );
              })}
            </ul>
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

      {!isGlobalEmpty && summaryItems.length > 0 ? (
        <div className={styles.summaryStrip} aria-label="Resumen de tu historial">
          {summaryItems.map((item) => (
            <div key={item.label} className={styles.summaryCell}>
              <strong className={styles.summaryValue}>{item.value}</strong>
              <span className={styles.summaryLabel}>{item.label}</span>
            </div>
          ))}
        </div>
      ) : null}

      {!isGlobalEmpty && hasCuts && showHistory ? (
        <section className={styles.section} aria-labelledby="memory-cuts">
          <div className={styles.sectionHead}>
            <h2 id="memory-cuts" className="mk-m-section-title">Registros de evolución</h2>
            <span className={styles.countPill}>{snapshots.length}</span>
          </div>
          <p className={styles.sectionNote}>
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
        </section>
      ) : null}

      {!isGlobalEmpty && hasPurposeWork ? (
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

      {!isGlobalEmpty && hasWeeks ? <WeeklyHistoryWidget weeks={closedWeeks} /> : null}

      {!isGlobalEmpty && hasOrgHistory && intelligence ? (
        <OrganizationHistoryWidget rows={intelligence.organizationHistory} />
      ) : null}

      {!isGlobalEmpty && hasOutcomes ? (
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

      {!isGlobalEmpty && hasContract ? (
        <section className={styles.contractCard} aria-labelledby="memory-contract">
          <h2 id="memory-contract" className="mk-m-section-title">Hoja firmada</h2>
          <p className={styles.editorialQuote}>{data.signedContract!.statement}</p>
          <p className={styles.meta}>Solo lectura. No se modifica desde aquí.</p>
        </section>
      ) : null}

      {!isGlobalEmpty && hasDirectionHistory && showReflections ? (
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

      {!isGlobalEmpty && hasLearning ? (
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

      {!isGlobalEmpty && hasClosed ? (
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
