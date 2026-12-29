'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button, ButtonLink } from '@/components/ui/Button';
import { TypeMark, typeColor } from '@/components/time/TypeMark';
import type { ClosedWeekInput } from '@/components/widgets';
import type { MemberIntelligenceView, MemoryPlanRow } from '@/lib/journey-api';
import type { LifeWeekReviewDto } from '@/lib/life/life-records-api';
import { santiagoToday } from '@/lib/life/life-week';
import {
  buildActivities,
  buildAnnotated,
  buildCommitments,
  buildResults,
  buildTemplateReference,
  buildTimeWeek,
  hoursShort,
  STATUS_COLOR,
  WEEK_MINUTES,
  type AnnotatedDuration,
  type EvolutionBundle,
  type HabitualActivityRow,
  type TemplateReference,
  type TimeWeek,
} from './evolution-model';
import { loadEvolutionReads } from './evolution-load';
import {
  buildPeriod,
  canShiftBack,
  canShiftForward,
  clampPeriod,
  currentMonday,
  initialEvolutionPeriod,
  lastFourCompletePeriod,
  periodFitsStart,
  samePeriod,
  selectedWeekCaption,
  shiftPeriod,
  thisWeekPeriod,
  weekShortLabel,
  type EvolutionPeriod,
} from './evolution-period';
import styles from './MemoryEvolution.module.css';

type SheetKind = 'period' | 'commitments' | 'time' | 'activity' | 'results' | 'reviews' | null;

const DECISION_LABEL: Record<string, string> = {
  KEEP: 'Mantener lo que funciona',
  ADJUST_NEXT_WEEK: 'Ajustar la próxima semana',
  ADJUST_ROUTINE: 'Revisar la rutina habitual',
  REVIEW_PLAN: 'Revisar el plan',
  NO_CHANGE: 'Cerrar sin cambios',
};

const ACTIVITY_PREVIEW = 6;

function kindLabel(kind: EvolutionBundle['commitments'][number]['kind']): string {
  if (kind === 'closed') return 'Semana cerrada';
  if (kind === 'current') return 'Semana en curso';
  if (kind === 'open') return 'Semana sin cierre';
  return 'Sin cierre';
}

function modeLabel(mode: EvolutionBundle['timeWeeks'][number]['mode']): string | null {
  if (mode === 'VIRTUAL') return 'Proyección de la rutina de esa semana';
  if (mode === 'FORECAST' || mode === 'ABSENT') return 'Proyección de la semana';
  if (mode === 'MISSING') return 'Sin información de esta semana';
  return null;
}

function TimeBreakdown({
  time,
  caption,
}: {
  time: TimeWeek;
  caption?: string | null;
}) {
  if (!time.reliable) {
    return <p className={styles.note}>Sin minutos cuantificados.</p>;
  }
  const typeMax = Math.max(1, ...time.byType.map((row) => row.minutes));
  return (
    <div className={styles.timeDetail}>
      {caption ? <p className={styles.heroMeta}>{caption}</p> : null}
      <p className={styles.heroMetric}>
        <strong>{hoursShort(time.describedMinutes)}</strong>
        <span>previstas</span>
      </p>
      <div
        className={styles.timeBar}
        role="img"
        aria-label={`Con horario ${hoursShort(time.occupiedMinutes)}, flexibles ${hoursShort(time.flexibleMinutes)}, sin información ${hoursShort(time.unknownMinutes)}`}
      >
        <span style={{ width: `${(time.occupiedMinutes / WEEK_MINUTES) * 100}%`, background: 'var(--color-text)' }} />
        <span style={{ width: `${(time.flexibleMinutes / WEEK_MINUTES) * 100}%`, background: 'var(--mk-gold)' }} />
        <span style={{ width: `${(time.unknownMinutes / WEEK_MINUTES) * 100}%`, background: 'color-mix(in srgb, var(--color-text) 18%, transparent)' }} />
      </div>
      <ul className={styles.sheetSplit}>
        <li>
          <i style={{ background: 'var(--color-text)' }} />
          <strong>{hoursShort(time.occupiedMinutes)}</strong>
          <span>Con horario</span>
        </li>
        <li>
          <i style={{ background: 'var(--mk-gold)' }} />
          <strong>{hoursShort(time.flexibleMinutes)}</strong>
          <span>Flexibles</span>
        </li>
        <li>
          <i style={{ background: 'color-mix(in srgb, var(--color-text) 28%, transparent)' }} />
          <strong>{hoursShort(time.unknownMinutes)}</strong>
          <span>Sin información</span>
        </li>
      </ul>
      <p className={styles.note}>Sin información no es tiempo libre.</p>
      {time.byType.length > 0 ? (
        <div className={styles.sheetSection}>
          <h3 className={styles.sheetSectionTitle}>Por tipo</h3>
          <ul className={styles.typeRows}>
            {time.byType.map((row) => (
              <li key={row.type} className={styles.typeRow}>
                <span className={styles.activityIcon} style={{ color: typeColor(row.type) }}>
                  <TypeMark type={row.type} />
                </span>
                <span className={styles.typeCopy}>
                  <strong>{row.label}</strong>
                  <i className={styles.typeTrack} aria-hidden="true">
                    <i style={{ width: `${Math.round((row.minutes / typeMax) * 100)}%`, background: typeColor(row.type) }} />
                  </i>
                </span>
                <b>{hoursShort(row.minutes)}</b>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function DurationDetail({ annotated }: { annotated: AnnotatedDuration | undefined }) {
  if (!annotated || annotated.withDuration <= 0) return null;
  return (
    <div className={styles.sheetSection}>
      <h3 className={styles.sheetSectionTitle}>Duración anotada</h3>
      <p className={styles.heroMetric}>
        <strong>{hoursShort(annotated.minutes)}</strong>
        <span>
          en {annotated.withDuration} de {annotated.eligible} registros
        </span>
      </p>
    </div>
  );
}

function ActivityRows({
  rows,
  onOpen,
}: {
  rows: HabitualActivityRow[];
  onOpen: (activityId: string, trigger: HTMLElement) => void;
}) {
  return (
    <ul className={styles.rows}>
      {rows.map((row) => (
        <li key={row.activityId}>
          <button
            type="button"
            className={styles.activityRow}
            onClick={(event) => onOpen(row.activityId, event.currentTarget)}
          >
            <span className={styles.activityIcon} style={{ color: typeColor(row.type) }}>
              <TypeMark type={row.type} catalogKey={row.catalogKey} />
            </span>
            <span className={styles.activityCopy}>
              <strong>{row.title}</strong>
              {row.subtitle ? <em>{row.subtitle}</em> : null}
            </span>
            {row.valueLabel ? <span className={styles.activityValue}>{row.valueLabel}</span> : <span />}
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function MemoryEvolution({
  token,
  closedWeeks,
  plans,
  intelligence,
  weekReviews,
  hasHistoricalData,
  journeyStartedLabel,
  journeyStartMonday,
  onOpenHistory,
}: {
  token: string;
  closedWeeks: ClosedWeekInput[];
  plans: MemoryPlanRow[];
  intelligence: MemberIntelligenceView | null;
  weekReviews: LifeWeekReviewDto[];
  hasHistoricalData: boolean;
  journeyStartedLabel: string | null;
  journeyStartMonday: string | null;
  onOpenHistory: () => void;
}) {
  const today = santiagoToday();
  const [period, setPeriod] = useState<EvolutionPeriod>(() => initialEvolutionPeriod(hasHistoricalData, today, journeyStartMonday));
  const [selectedWeek, setSelectedWeek] = useState(() => initialEvolutionPeriod(hasHistoricalData, today, journeyStartMonday).endMonday);
  const [bundle, setBundle] = useState<EvolutionBundle | null>(null);
  const [reference, setReference] = useState<TemplateReference | null>(null);
  const [updating, setUpdating] = useState(true);
  const [readFailed, setReadFailed] = useState(false);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [activityId, setActivityId] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const requestRef = useRef(0);
  const triggerRef = useRef<HTMLElement | null>(null);
  const readsRef = useRef<Awaited<ReturnType<typeof loadEvolutionReads>> | null>(null);
  const selectedWeekRef = useRef(selectedWeek);
  const presentedPeriodRef = useRef<EvolutionPeriod | null>(null);
  selectedWeekRef.current = selectedWeek;

  const closedStarts = useMemo(() => new Set(closedWeeks.map((row) => row.weekStart)), [closedWeeks]);

  useEffect(() => {
    const gen = ++requestRef.current;
    setUpdating(true);
    void loadEvolutionReads(token, period, closedStarts).then((reads) => {
      if (gen !== requestRef.current) return;
      readsRef.current = reads;
      if (reads.failed) {
        setReadFailed(true);
        setUpdating(false);
        if (presentedPeriodRef.current) setPeriod(presentedPeriodRef.current);
        return;
      }
      const commitments = buildCommitments({
        period,
        today,
        closedWeeks,
        liveSummaries: reads.liveSummaries,
      });
      const timeWeeks = period.weekStarts.map((weekStart) => buildTimeWeek(reads.weeks[weekStart] ?? null, reads.template, weekStart));
      const activities = buildActivities({
        period,
        today,
        weeks: reads.weeks,
        template: reads.template,
        logs: reads.logs,
        timeWeeks,
      });
      const nextSelected = period.weekStarts.includes(selectedWeekRef.current) ? selectedWeekRef.current : period.endMonday;
      setSelectedWeek(nextSelected);
      setReference(buildTemplateReference(reads.template, today));
      setBundle({
        period,
        selectedWeek: nextSelected,
        today,
        commitments,
        timeWeeks,
        activities,
        annotated: buildAnnotated(reads.logs, nextSelected, period),
        results: buildResults({ plans, intelligence, commitments, period }),
        reviews: weekReviews.filter((row) => period.weekStarts.includes(row.weekStart)),
        incomplete: reads.partial,
      });
      presentedPeriodRef.current = period;
      setReadFailed(false);
      setUpdating(false);
    });
  }, [token, period, closedStarts, closedWeeks, plans, intelligence, weekReviews, today, reloadTick]);

  const view = bundle;
  const presented = view;
  const selected = presented?.commitments.find((row) => row.weekStart === selectedWeek) ?? presented?.commitments.find((row) => row.weekStart === presented.selectedWeek) ?? null;
  const time = presented?.timeWeeks.find((row) => row.weekStart === (selected?.weekStart ?? selectedWeek)) ?? null;
  const annotated = readsRef.current && presented
    ? buildAnnotated(readsRef.current.logs, selected?.weekStart ?? presented.selectedWeek, presented.period)
    : presented?.annotated;
  const maxCounted = Math.max(1, ...(presented?.commitments.map((row) => (row.kind === 'closed' ? row.counted : 0)) ?? [1]));
  const viewingCurrentWeek = Boolean(presented?.period.weekStarts.includes(currentMonday(today)));
  const dayOneReference = !hasHistoricalData && viewingCurrentWeek && presented?.period.span === 1 && Boolean(reference);
  const periodActivities = dayOneReference
    ? (reference?.activities ?? [])
    : (presented?.activities ?? []).filter((row) => row.tracking !== 'NONE' || row.plannedMinutes > 0);
  const visibleActivities = periodActivities.slice(0, ACTIVITY_PREVIEW);
  const hasReliableTime = dayOneReference ? Boolean(reference?.time.reliable) : Boolean(time?.reliable);
  const hasActivities = periodActivities.length > 0;
  const hasAnnotatedDuration = (annotated?.withDuration ?? 0) > 0;
  const hasClosedWeeks = presented?.commitments.some((week) => week.kind === 'closed') ?? false;
  const hasPlanDataForPeriod = plans.length > 0 && (hasClosedWeeks || (presented?.commitments.some((week) => week.counted > 0) ?? false));
  const hasRelevantReviews = (presented?.reviews.length ?? 0) > 0;
  const hasPlanResults = (presented?.results.length ?? 0) > 0 && (hasClosedWeeks || presented?.results.some((row) => row.evaluationKnown) === true);
  const activity = periodActivities.find((row) => row.activityId === activityId)
    ?? presented?.activities.find((row) => row.activityId === activityId)
    ?? null;
  const displayTime = dayOneReference ? reference?.time ?? null : time;
  const periodEmpty = Boolean(
    presented
    && !readFailed
    && !dayOneReference
    && !hasReliableTime
    && !hasActivities
    && !hasClosedWeeks
    && !hasPlanDataForPeriod
    && !hasRelevantReviews
    && !hasAnnotatedDuration,
  );

  function openSheet(kind: SheetKind, trigger: HTMLElement | null, nextActivity?: string) {
    triggerRef.current = trigger;
    if (nextActivity) setActivityId(nextActivity);
    setSheet(kind);
  }

  function changePeriod(next: EvolutionPeriod) {
    const clamped = clampPeriod(next, today, journeyStartMonday);
    setPeriod(clamped);
    setSelectedWeek(clamped.endMonday);
  }

  const fourComplete = lastFourCompletePeriod(today);
  const canUseFourComplete = periodFitsStart(fourComplete, journeyStartMonday);

  if (!view && updating) {
    return (
      <div className={styles.observe} aria-busy="true">
        <p className={styles.note}>Cargando tu evolución…</p>
      </div>
    );
  }

  if (readFailed && !view) {
    return (
      <div className={styles.observe}>
        <p className={styles.note} role="alert">No pudimos leer este periodo.</p>
        <Button variant="secondary" onClick={() => setReloadTick((n) => n + 1)}>Reintentar</Button>
      </div>
    );
  }

  if (!presented) {
    return (
      <div className={styles.observe} aria-busy="true">
        <p className={styles.note}>Cargando tu evolución…</p>
      </div>
    );
  }

  const barPeriod = (updating || readFailed) && view ? view.period : period;

  return (
    <div className={styles.observe} aria-busy={updating}>
      {readFailed ? (
        <div className={styles.retryRow} role="alert">
          <p className={styles.note}>No pudimos leer este periodo.</p>
          <Button variant="secondary" onClick={() => setReloadTick((n) => n + 1)}>Reintentar</Button>
        </div>
      ) : null}
      {presented.incomplete && !readFailed && !periodEmpty ? (
        <p className={styles.note} role="status">
          Parte de este periodo no se pudo leer por completo.
        </p>
      ) : null}

      <div className={styles.periodBar}>
        <Button
          variant="icon"
          aria-label="Periodo anterior"
          disabled={!canShiftBack(barPeriod, today, journeyStartMonday)}
          onClick={() => changePeriod(shiftPeriod(barPeriod, -1, today, journeyStartMonday))}
        >
          <ChevronLeft size={18} aria-hidden="true" />
        </Button>
        <button
          type="button"
          className={styles.periodBtn}
          onClick={(event) => openSheet('period', event.currentTarget)}
        >
          <span className={styles.periodRange}>{barPeriod.rangeLabel}</span>
          <span className={styles.periodSpan}>{barPeriod.spanLabel}</span>
        </button>
        <Button
          variant="icon"
          aria-label="Periodo siguiente"
          disabled={!canShiftForward(barPeriod, today)}
          onClick={() => changePeriod(shiftPeriod(barPeriod, 1, today, journeyStartMonday))}
        >
          <ChevronRight size={18} aria-hidden="true" />
        </Button>
      </div>

      {periodEmpty ? (
        <section className={styles.emptyPeriod} aria-labelledby="evo-empty">
          <h2 id="evo-empty" className={styles.heroTitle}>
            {presented.period.span === 1 ? 'Todavía no hay registros de esta semana.' : 'Todavía no hay registros de este periodo.'}
          </h2>
          {journeyStartedLabel ? (
            <p className={styles.note}>Tu recorrido comenzó el {journeyStartedLabel}.</p>
          ) : null}
          <Button variant="secondary" onClick={() => changePeriod(thisWeekPeriod(today))}>
            Volver a esta semana
          </Button>
        </section>
      ) : (
        <>
          <div className={styles.heroGrid}>
            {hasPlanDataForPeriod ? (
              <section className={styles.hero} aria-labelledby="evo-commitments">
                <div className={styles.heroHead}>
                  <div>
                    <h2 id="evo-commitments" className={styles.heroTitle}>Compromisos de plan</h2>
                    <p className={styles.heroMeta}>
                      {selected ? `${selected.rangeLabel} · ${kindLabel(selected.kind)}` : 'Sin semana seleccionada'}
                    </p>
                  </div>
                  <button type="button" className={styles.detailLink} onClick={(event) => openSheet('commitments', event.currentTarget)}>
                    Detalle
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                </div>
                {selected && selected.kind === 'closed' && selected.counted > 0 ? (
                  <p className={styles.heroMetric}>
                    <strong>{selected.done}</strong>
                    <span> de {selected.counted}</span>
                  </p>
                ) : selected && selected.kind === 'closed' ? (
                  <p className={styles.heroMetricMuted}>Semana cerrada, sin ocasiones contabilizadas</p>
                ) : (
                  <p className={styles.heroMetricMuted}>{selected ? kindLabel(selected.kind) : 'Sin información'}</p>
                )}
                <p className={styles.heroHint}>
                  {selected?.kind === 'closed'
                    ? 'Ocasiones realizadas de las contabilizadas'
                    : 'El conteo cerrado aparece cuando cierras la semana.'}
                </p>
                <div
                  className={styles.weekChart}
                  role="listbox"
                  aria-label="Semanas del periodo"
                  style={{ gridTemplateColumns: `repeat(${presented.commitments.length}, minmax(0, 1fr))` }}
                >
                  {presented.commitments.map((week) => {
                    const selectedCol = week.weekStart === (selected?.weekStart ?? selectedWeek);
                    const closed = week.kind === 'closed' && week.counted > 0;
                    const closedZero = week.kind === 'closed' && week.counted === 0;
                    const height = closed ? Math.max(18, Math.round((week.counted / maxCounted) * 92)) : 92;
                    const doneH = closed ? Math.round((week.done / week.counted) * height) : 0;
                    const partialH = closed ? Math.round((week.partial / week.counted) * height) : 0;
                    const skippedH = closed ? Math.round((week.skipped / week.counted) * height) : 0;
                    const restH = closed ? Math.max(0, height - doneH - partialH - skippedH) : 0;
                    return (
                      <button
                        key={week.weekStart}
                        type="button"
                        role="option"
                        aria-selected={selectedCol}
                        aria-label={`${week.rangeLabel}, ${kindLabel(week.kind)}${closed ? `, ${week.done} de ${week.counted}` : closedZero ? ', 0 de 0' : ''}`}
                        className={selectedCol ? styles.weekColOn : styles.weekCol}
                        onClick={() => setSelectedWeek(week.weekStart)}
                      >
                        <span className={styles.weekCount}>{closed ? `${week.done}/${week.counted}` : closedZero ? '0' : 'Sin cierre'}</span>
                        <span className={styles.weekTrack} style={{ height }}>
                          {closed ? (
                            <>
                              <span className={styles.segDone} style={{ height: doneH }} />
                              <span className={styles.segPartial} style={{ height: partialH }} />
                              <span className={styles.segSkip} style={{ height: skippedH }} />
                              <span className={styles.segNone} style={{ height: restH }} />
                            </>
                          ) : (
                            <span className={styles.weekGap} />
                          )}
                        </span>
                        <span className={styles.weekDate}>{week.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
                {selected?.kind === 'closed' && selected.counted > 0 ? (
                  <ul className={styles.legend}>
                    <li><i style={{ background: STATUS_COLOR.done }} /> Realizadas <b>{selected.done}</b></li>
                    <li><i style={{ background: STATUS_COLOR.partial }} /> Parciales <b>{selected.partial}</b></li>
                    <li><i style={{ background: STATUS_COLOR.skipped }} /> No realizadas <b>{selected.skipped}</b></li>
                    <li><i style={{ background: STATUS_COLOR.unrecorded }} /> Sin registro <b>{selected.noInformation}</b></li>
                  </ul>
                ) : null}
              </section>
            ) : null}

            {hasReliableTime && displayTime ? (
              <section className={dayOneReference ? styles.hero : styles.openSection} aria-labelledby="evo-time">
                <div className={styles.heroHead}>
                  <div>
                    <h2 id="evo-time" className={styles.heroTitle}>{dayOneReference ? 'Tu rutina actual' : 'Tiempo previsto'}</h2>
                    <p className={styles.heroMeta}>
                      {dayOneReference
                        ? 'Semana de referencia'
                        : `${selectedWeekCaption(displayTime.weekStart)} · Rutina y calendario`}
                    </p>
                  </div>
                  <button type="button" className={styles.detailLink} onClick={(event) => openSheet('time', event.currentTarget)}>
                    Detalle
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                </div>
                <p className={styles.heroMetric}>
                  <strong>{hoursShort(displayTime.describedMinutes)}</strong>
                  <span>{dayOneReference ? ' previstas por semana' : ' de 168 h'}</span>
                </p>
                {!dayOneReference && modeLabel(displayTime.mode) ? <p className={styles.note}>{modeLabel(displayTime.mode)}</p> : null}
                <div className={styles.timeBar} aria-hidden="true">
                  <span style={{ width: `${(displayTime.occupiedMinutes / WEEK_MINUTES) * 100}%`, background: 'var(--color-text)' }} />
                  <span style={{ width: `${(displayTime.flexibleMinutes / WEEK_MINUTES) * 100}%`, background: 'var(--mk-gold)' }} />
                  <span style={{ width: `${(displayTime.unknownMinutes / WEEK_MINUTES) * 100}%`, background: 'color-mix(in srgb, var(--color-text) 18%, transparent)' }} />
                </div>
                <ul className={styles.timeLegend}>
                  <li><b>{hoursShort(displayTime.occupiedMinutes)}</b> Con horario</li>
                  <li><b>{hoursShort(displayTime.flexibleMinutes)}</b> Flexibles</li>
                  <li><b>{hoursShort(displayTime.unknownMinutes)}</b> Sin información</li>
                </ul>
                {hasAnnotatedDuration ? (
                  <button type="button" className={styles.durationRow} onClick={(event) => openSheet('time', event.currentTarget)}>
                    <span>
                      <strong>Duración anotada</strong>
                      <em>{annotated?.withDuration} de {annotated?.eligible} registros con duración</em>
                    </span>
                    <b>{hoursShort(annotated?.minutes ?? 0)}</b>
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                ) : null}
              </section>
            ) : hasActivities && !hasReliableTime ? (
              <section className={styles.openSection} aria-labelledby="evo-routine-fallback">
                <h2 id="evo-routine-fallback" className={styles.heroTitle}>
                  {dayOneReference ? 'Tu rutina actual' : 'Actividades de este periodo'}
                </h2>
                <p className={styles.note}>
                  {periodActivities.length === 1 ? '1 actividad conocida' : `${periodActivities.length} actividades conocidas`}
                </p>
                <ButtonLink variant="secondary" href="/semana?vista=habitual">Ver Mi semana</ButtonLink>
              </section>
            ) : null}
          </div>

          <div className={styles.openPair}>
            {hasActivities ? (
              <section className={styles.openSection} aria-labelledby="evo-activities">
                <div className={styles.heroHead}>
                  <div>
                    <h2 id="evo-activities" className={styles.heroTitle}>Actividades habituales</h2>
                    <p className={styles.heroMeta}>
                      {dayOneReference ? 'Rutina vigente' : `${presented.period.rangeLabel}`}
                    </p>
                  </div>
                  {periodActivities.length > visibleActivities.length ? (
                    <button type="button" className={styles.detailLink} onClick={(event) => openSheet('activity', event.currentTarget)}>
                      Ver todas
                      <ChevronRight size={16} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
                <ActivityRows
                  rows={visibleActivities}
                  onOpen={(id, trigger) => openSheet('activity', trigger, id)}
                />
              </section>
            ) : null}

            {(hasPlanResults || hasRelevantReviews) ? (
              <section className={styles.openSection} aria-labelledby="evo-results">
                <h2 id="evo-results" className={styles.heroTitle}>Resultados y decisiones</h2>
                <ul className={styles.rows}>
                  {presented.results.map((row) => (
                    <li key={row.planId}>
                      <a className={styles.resultRow} href={row.href}>
                        <span>
                          <strong>{row.title}</strong>
                          {row.actionsLabel ? <em>{row.actionsLabel}</em> : null}
                        </span>
                        <b className={row.evaluationKnown ? styles.evalOn : styles.evalOff}>{row.evaluationKnown ? 'Ver resultado' : row.evaluationLabel}</b>
                        <ChevronRight size={16} aria-hidden="true" />
                      </a>
                    </li>
                  ))}
                  {hasRelevantReviews ? (
                    <li>
                      <button type="button" className={styles.resultRow} onClick={(event) => openSheet('reviews', event.currentTarget)}>
                        <span>
                          <strong>{presented.reviews.length === 1 ? '1 revisión de vida' : `${presented.reviews.length} revisiones de vida`}</strong>
                          <em>
                            Última decisión:{' '}
                            {DECISION_LABEL[presented.reviews[0]?.decision ?? ''] ?? 'Revisión guardada'}
                          </em>
                        </span>
                        <ChevronRight size={16} aria-hidden="true" />
                      </button>
                    </li>
                  ) : null}
                </ul>
                <button type="button" className={styles.historyLink} onClick={onOpenHistory}>
                  Ver decisiones y reflexiones en Mi historia
                </button>
              </section>
            ) : null}
          </div>
        </>
      )}

      <BottomSheet
        open={sheet === 'period'}
        onOpenChange={(open) => { if (!open) setSheet(null); }}
        title="Periodo"
        finalFocus={triggerRef}
      >
        <div className={styles.sheetStack}>
          <button
            type="button"
            className={samePeriod(period, thisWeekPeriod(today)) ? styles.sheetChoiceOn : styles.sheetChoice}
            onClick={() => {
              changePeriod(thisWeekPeriod(today));
              setSheet(null);
            }}
          >
            Esta semana
          </button>
          <button
            type="button"
            className={period.span === 1 && !samePeriod(period, thisWeekPeriod(today)) ? styles.sheetChoiceOn : styles.sheetChoice}
            onClick={() => {
              const end = selectedWeek <= currentMonday(today) ? selectedWeek : currentMonday(today);
              changePeriod(buildPeriod(end < (journeyStartMonday ?? end) ? (journeyStartMonday ?? end) : end, 1));
              setSheet(null);
            }}
          >
            Una semana
          </button>
          {canUseFourComplete ? (
            <button
              type="button"
              className={period.span === 4 ? styles.sheetChoiceOn : styles.sheetChoice}
              onClick={() => {
                changePeriod(fourComplete);
                setSheet(null);
              }}
            >
              Últimas cuatro semanas
            </button>
          ) : null}
        </div>
      </BottomSheet>

      <BottomSheet open={sheet === 'commitments'} onOpenChange={(open) => { if (!open) setSheet(null); }} title="Compromisos de plan" finalFocus={triggerRef}>
        <div className={styles.sheetStack}>
          <p className={styles.note}>El conteo cerrado sale de la semana ya revisada. Sin registro no es no realizada.</p>
          {presented.commitments.map((week) => (
            <div key={week.weekStart} className={styles.sheetBlock}>
              <strong>{week.rangeLabel}</strong>
              <p className={styles.note}>{kindLabel(week.kind)}</p>
              {week.kind === 'closed' ? (
                <p>{week.done} realizadas, {week.partial} parciales, {week.skipped} no realizadas, {week.noInformation} sin registro, de {week.counted} contabilizadas.</p>
              ) : (
                <p>Esta semana todavía no tiene cierre. El conteo abierto no se presenta como total histórico.</p>
              )}
            </div>
          ))}
        </div>
      </BottomSheet>

      <BottomSheet open={sheet === 'time'} onOpenChange={(open) => { if (!open) setSheet(null); }} title={dayOneReference ? 'Tu rutina actual' : 'Tiempo previsto'} finalFocus={triggerRef}>
        <div className={styles.sheetStack}>
          {dayOneReference && reference ? (
            <TimeBreakdown time={reference.time} caption="Rutina vigente" />
          ) : displayTime ? (
            <TimeBreakdown
              time={displayTime}
              caption={modeLabel(displayTime.mode) ?? selectedWeekCaption(displayTime.weekStart)}
            />
          ) : null}
          {!dayOneReference && presented.timeWeeks.length > 1 ? (
            <div className={styles.sheetSection}>
              <h3 className={styles.sheetSectionTitle}>Semanas del periodo</h3>
              <ul className={styles.weekDetailList}>
                {presented.timeWeeks.map((week) => (
                  <li key={week.weekStart}>
                    <span>{weekShortLabel(week.weekStart)}</span>
                    {week.reliable ? (
                      <>
                        <span className={styles.timeBar} aria-hidden="true">
                          <span style={{ width: `${(week.occupiedMinutes / WEEK_MINUTES) * 100}%`, background: 'var(--color-text)' }} />
                          <span style={{ width: `${(week.flexibleMinutes / WEEK_MINUTES) * 100}%`, background: 'var(--mk-gold)' }} />
                          <span style={{ width: `${(week.unknownMinutes / WEEK_MINUTES) * 100}%`, background: 'color-mix(in srgb, var(--color-text) 18%, transparent)' }} />
                        </span>
                        <b>{hoursShort(week.describedMinutes)}</b>
                      </>
                    ) : (
                      <em>Sin información</em>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <DurationDetail annotated={annotated} />
        </div>
      </BottomSheet>

      <BottomSheet
        open={sheet === 'activity'}
        onOpenChange={(open) => { if (!open) { setSheet(null); setActivityId(null); } }}
        title={activity?.title ?? 'Actividades habituales'}
        finalFocus={triggerRef}
      >
        {activity ? <ActivityDetail activity={activity} periodLabel={dayOneReference ? 'Rutina vigente' : presented.period.rangeLabel} reference={dayOneReference} /> : (
          <ul className={styles.rows}>
            {periodActivities.map((row) => (
              <li key={row.activityId}>
                <button type="button" className={styles.activityRow} onClick={() => setActivityId(row.activityId)}>
                  <span className={styles.activityCopy}>
                    <strong>{row.title}</strong>
                    {row.subtitle ? <em>{row.subtitle}</em> : null}
                  </span>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </BottomSheet>

      <BottomSheet open={sheet === 'reviews'} onOpenChange={(open) => { if (!open) setSheet(null); }} title="Revisiones de vida" finalFocus={triggerRef}>
        <div className={styles.sheetStack}>
          {presented.reviews.map((row) => (
            <div key={row.id} className={styles.sheetBlock}>
              <strong>{selectedWeekCaption(row.weekStart)}</strong>
              <p>{DECISION_LABEL[row.decision ?? ''] ?? 'Revisión guardada'}</p>
              {row.note?.trim() ? <p className={styles.quote}>«{row.note.trim()}»</p> : null}
            </div>
          ))}
          <button type="button" className={styles.historyLink} onClick={onOpenHistory}>Ver en Mi historia</button>
        </div>
      </BottomSheet>
    </div>
  );
}

function ActivityDetail({
  activity,
  periodLabel,
  reference,
}: {
  activity: HabitualActivityRow;
  periodLabel: string;
  reference: boolean;
}) {
  return (
    <div className={styles.sheetStack}>
      <p className={styles.note}>{periodLabel}</p>
      {activity.showRatio ? (
        <p className={styles.heroMetric}><strong>{activity.done}</strong><span> de {activity.planned} previstas</span></p>
      ) : activity.subtitle ? (
        <p className={styles.heroMetricMuted}>{activity.subtitle}</p>
      ) : null}
      <p className={styles.note}>
        {activity.tracking === 'REQUIRED' ? 'Seguimiento requerido' : activity.tracking === 'OPTIONAL' ? 'Registro opcional' : 'Sin seguimiento'}
        {activity.archived ? ' · Actividad archivada' : ''}
      </p>
      {activity.tracking === 'REQUIRED' ? (
        <ul className={styles.legend}>
          <li>Realizadas <b>{activity.done}</b></li>
          <li>Parciales <b>{activity.partial}</b></li>
          <li>No realizadas <b>{activity.skipped}</b></li>
          <li>Sin registro <b>{activity.unrecorded}</b></li>
        </ul>
      ) : null}
      {!reference && activity.weeks.length > 0 ? (
        <div className={styles.sheetBlock}>
          <strong>Por semana</strong>
          {activity.weeks.map((week) => (
            <p key={week.weekStart}>
              {weekShortLabel(week.weekStart)}
              {activity.tracking === 'REQUIRED' && week.planned > 0
                ? ` · ${week.done}/${week.planned}`
                : ` · ${week.done + week.partial + week.skipped} registros`}
            </p>
          ))}
        </div>
      ) : null}
      <p>Tiempo previsto: {activity.plannedMinutes > 0 ? hoursShort(activity.plannedMinutes) : 'Sin información'}</p>
      {!reference ? (
        <p>
          Duración anotada:{' '}
          {activity.annotatedMinutes != null
            ? `${hoursShort(activity.annotatedMinutes)} · ${activity.annotatedWithDuration} de ${activity.annotatedEligible} registros con duración`
            : 'Sin dato'}
        </p>
      ) : null}
    </div>
  );
}
