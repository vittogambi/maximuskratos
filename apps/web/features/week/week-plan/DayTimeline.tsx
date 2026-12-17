'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  Calendar,
  CalendarCheck,
  Car,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Coffee,
  GraduationCap,
  Heart,
  Moon,
  Plus,
  Target,
  Users,
} from 'lucide-react';
import { civilDayLabel } from '@/lib/dashboard-next';
import { formatDurationLabel, formatMinutesAsClock } from '@/lib/dates/calendar-clock';
import { continuesCopy, fromPreviousCopy } from '@/lib/dates/temporal-range';
import {
  categoryLabel,
  computeTimeDistribution,
  computeTimelineGaps,
  type DayTimeline as DayTimelineModel,
  type TimelineBlock,
  type TimelineCategory,
} from '@/lib/dates/day-timeline';
import { statusLabel } from '@/features/week/action-calendar/TaskRow';
import type { AgendaDay } from '@/lib/life/week-agenda';
import type { OccasionSummaryPayload } from '@/lib/journey-api';
import { formatFocusArea, type WeekPlanWeekView } from '@/lib/week-plan-api';
import styles from './DayTimeline.module.css';

type Props = {
  dayIso: string;
  isToday: boolean;
  nowMin: number | null;
  timeline: DayTimelineModel;
  agendaDay: AgendaDay | null;
  weekPlanView: WeekPlanWeekView | null;
  summary: OccasionSummaryPayload | null;
  multipleActivePlans?: boolean;
  onInspectBlock: (block: TimelineBlock) => void;
  onQuickToggleAction?: (actionId: string, nextStatus: 'DONE' | 'PENDING') => void;
  onAddInSlot?: (start: string, end: string) => void;
};

function BlockIcon({ category, rawKind }: { category: TimelineCategory; rawKind: string }) {
  const size = 17;
  if (category === 'rest') return <Moon size={size} aria-hidden />;
  if (category === 'space_personal') return <Coffee size={size} aria-hidden />;
  if (category === 'space_relational') return <Users size={size} aria-hidden />;
  if (category === 'action') return <Target size={size} aria-hidden />;
  if (category === 'review') return <CalendarCheck size={size} aria-hidden />;
  const u = rawKind.toUpperCase();
  if (u === 'COMMUTE') return <Car size={size} aria-hidden />;
  if (u === 'STUDY') return <GraduationCap size={size} aria-hidden />;
  if (u === 'CARE') return <Heart size={size} aria-hidden />;
  if (u === 'WORK') return <Briefcase size={size} aria-hidden />;
  return <Calendar size={size} aria-hidden />;
}

function momentCopy(moment?: 'MORNING' | 'AFTERNOON' | 'EVENING', varies?: boolean): string {
  if (moment === 'MORNING') return 'Mañana';
  if (moment === 'AFTERNOON') return 'Tarde';
  if (moment === 'EVENING') return 'Noche';
  if (varies) return 'Variable';
  return 'Flexible';
}

export function DayTimeline({
  dayIso,
  isToday,
  nowMin,
  timeline,
  agendaDay,
  weekPlanView,
  summary,
  multipleActivePlans = false,
  onInspectBlock,
  onQuickToggleAction,
  onAddInSlot,
}: Props) {
  const org = weekPlanView?.organization ?? null;
  const nowRowRef = useRef<HTMLDivElement | null>(null);
  const [showPastBlocks, setShowPastBlocks] = useState(false);
  const [isNowVisible, setIsNowVisible] = useState(true);
  const focusLabel = org?.payload.focus?.area ? formatFocusArea(org.payload.focus.area) : null;
  const outcomeText = org?.payload.result?.outcome?.trim() || org?.payload.focus?.note?.trim() || focusLabel;
  const hasSummaryCount = Boolean(summary && summary.totalCounted > 0);
  const progressPct = hasSummaryCount && summary ? Math.min(100, Math.round((summary.done / summary.totalCounted) * 100)) : 0;

  useEffect(() => {
    const node = nowRowRef.current;
    if (!isToday || nowMin === null || !node || typeof IntersectionObserver === 'undefined') {
      setIsNowVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setIsNowVisible(entry.isIntersecting);
      },
      { threshold: 0.25 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [isToday, nowMin, showPastBlocks, dayIso]);

  const distribution = computeTimeDistribution(agendaDay);
  const gapsByIndex = computeTimelineGaps(timeline.timed, 60);
  const untimedNonAction = timeline.flexible.filter((b) => !b.planAction);
  const totalVisibleBlocks = timeline.timed.length + untimedNonAction.length;
  const pastCount = isToday && nowMin !== null ? timeline.timed.filter((b) => b.phase === 'past').length : 0;
  const collapsePast = pastCount >= 2 && !showPastBlocks;
  const showJumpToNow = Boolean(
    isToday && nowMin !== null && timeline.nowInsertIndex !== null && !isNowVisible,
  );

  const reviewAt = org?.reviewAt ?? null;
  const reviewTime = org?.payload.reviewTime ?? null;
  const reviewDuration = org?.payload.reviewDurationMin ?? null;

  return (
    <div className={styles.wrap}>
      {outcomeText || hasSummaryCount ? (
        <section className={styles.priorityCard} aria-label="Prioridad semanal">
          {outcomeText ? (
            <>
              <p className={styles.priorityEyebrow}>Tu prioridad semanal</p>
              <p className={styles.priorityText}>{outcomeText}</p>
            </>
          ) : null}
          {hasSummaryCount && summary ? (
            <div className={outcomeText ? `${styles.progressRow} ${styles.progressRowDivided}` : styles.progressRow}>
              <div className={styles.progressMeta}>
                <span>{multipleActivePlans ? 'Total en tus planes activos' : 'Acciones de tu plan esta semana'}</span>
                <span className={summary.done > 0 ? styles.progressCount : styles.progressCountZero}>
                  {summary.done} de {summary.totalCounted}
                </span>
              </div>
              <div className={styles.progressTrack} aria-hidden="true">
                <div className={styles.progressFill} style={{ width: `${progressPct}%` }} />
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {agendaDay && agendaDay.overlaps.length > 0 ? (
        <p className={styles.overlapBanner} role="status">
          Hay bloques que se cruzan este día ({agendaDay.overlaps.map((o) => `${o.a} y ${o.b}`).join(', ')}). Pulsa cualquiera para ajustarlo.
        </p>
      ) : null}

      {totalVisibleBlocks > 0 ? (
        <div className={styles.daySubhead}>
          <span className={styles.sectionEyebrow}>Agenda del día</span>
          <div className={styles.daySubheadRight}>
            {showJumpToNow ? (
              <button
                type="button"
                className={styles.jumpNowBtn}
                onClick={() => {
                  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
                  nowRowRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
                }}
              >
                Ir a Ahora
              </button>
            ) : null}
            <p className={styles.dayCount}>
              {totalVisibleBlocks === 1 ? '1 bloque' : `${totalVisibleBlocks} bloques`}
            </p>
          </div>
        </div>
      ) : null}

      {timeline.timed.length > 0 ? (
        <ol className={styles.timeline} aria-label="Cronograma del día">
          {pastCount >= 2 ? (
            <li className={styles.pastToggleRow}>
              <button
                type="button"
                className={styles.pastToggleBtn}
                aria-expanded={showPastBlocks}
                onClick={() => setShowPastBlocks((prev) => !prev)}
              >
                <span>
                  {showPastBlocks
                    ? `Ocultar ${pastCount} bloques anteriores`
                    : `Ver ${pastCount} bloques anteriores de hoy`}
                </span>
                {showPastBlocks ? <ChevronUp size={15} aria-hidden /> : <ChevronDown size={15} aria-hidden />}
              </button>
            </li>
          ) : null}
          {timeline.timed.map((block, index) => {
            const showNowBefore = isToday && nowMin !== null && timeline.nowInsertIndex === index;
            const showNextLabel =
              isToday &&
              nowMin !== null &&
              timeline.nextBlockId === block.id &&
              (showNowBefore || (index > 0 && timeline.timed[index - 1]?.phase === 'current'));

            const isPast = block.phase === 'past';
            if (isPast && collapsePast) {
              return null;
            }
            const isCurrent = block.phase === 'current';
            const action = block.planAction;
            const isDone = action?.status === 'DONE';
            const gapAfter = gapsByIndex.get(index);

            return (
              <li key={block.id} style={{ display: 'contents' }}>
                {showNowBefore ? (
                  <div ref={nowRowRef} className={styles.nowRow} role="status" aria-label={`Hora actual, ${formatMinutesAsClock(nowMin)}`}>
                    <span className={styles.nowTime}>{formatMinutesAsClock(nowMin)}</span>
                    <div className={styles.nowLineWrap} aria-hidden="true">
                      <span className={styles.nowDot} />
                      <span className={styles.nowLine} />
                      <span className={styles.nowLabel}>Ahora</span>
                    </div>
                  </div>
                ) : null}
                {showNextLabel ? <p className={styles.nextHeading}>A continuación</p> : null}

                <div className={styles.entry}>
                  <div className={`${styles.timeCol} ${isPast ? styles.timePast : ''}`}>
                    <span className={styles.timeStart}>{block.start}</span>
                    {block.end && block.end !== block.start ? (
                      <span className={styles.timeEnd}>{block.end}</span>
                    ) : null}
                  </div>

                  {action ? (
                    <article
                      className={`${styles.actionRowShell} ${isDone ? styles.actionRowShellDone : ''}`}
                      aria-busy={action.busy ? true : undefined}
                    >
                      <button
                        type="button"
                        className={styles.actionRowMain}
                        onClick={() => onInspectBlock(block)}
                      >
                        <span className={`${styles.iconBox} ${styles.icon_action}`} aria-hidden="true">
                          <BlockIcon category="action" rawKind="ACTION" />
                        </span>
                        <span className={styles.blockBody}>
                          <span className={styles.blockTitle}>{block.label}</span>
                          <span className={styles.blockMeta}>
                            <span className={isDone ? styles.statusTagDone : styles.cat_action}>
                              {action.busy ? 'Guardando…' : statusLabel(action.status)}
                            </span>
                            {block.durationMin ? <span>{formatDurationLabel(block.durationMin)}</span> : null}
                          </span>
                        </span>
                      </button>
                      {!action.readOnly && onQuickToggleAction ? (
                        <button
                          type="button"
                          className={styles.actionCheckBtn}
                          disabled={action.busy}
                          aria-label={isDone ? `Deshacer ${block.label}` : 'Marcar como hecha'}
                          aria-pressed={isDone}
                          onClick={(event) => {
                            event.stopPropagation();
                            onQuickToggleAction(action.id, isDone ? 'PENDING' : 'DONE');
                          }}
                        >
                          <span className={`${styles.actionCheckCircle} ${isDone ? styles.actionCheckCircleDone : ''}`}>
                            {isDone ? <Check size={14} strokeWidth={2.75} aria-hidden /> : null}
                          </span>
                        </button>
                      ) : null}
                    </article>
                  ) : (
                    <button
                      type="button"
                      className={[
                        styles.blockCard,
                        isPast ? styles.blockPast : '',
                        isCurrent ? styles.blockCurrent : '',
                      ].filter(Boolean).join(' ')}
                      onClick={() => onInspectBlock(block)}
                    >
                      <span className={`${styles.iconBox} ${styles[`icon_${block.category}`]}`} aria-hidden="true">
                        <BlockIcon category={block.category} rawKind={block.rawKind} />
                      </span>
                      <span className={styles.blockBody}>
                        <span className={styles.blockTitle}>{block.label}</span>
                        <span className={styles.blockMeta}>
                          <span className={styles[`cat_${block.category}`]}>{categoryLabel(block.category)}</span>
                          {isCurrent ? <span className={styles.subNote}>En curso</span> : null}
                          {block.marks?.includes('Ajuste puntual de este día') ? (
                            <span className={styles.subNote}>Ajuste puntual</span>
                          ) : null}
                          {block.fromPreviousDay ? <span className={styles.subNote}>{fromPreviousCopy(dayIso)}</span> : null}
                          {block.continuesNextDay ? <span className={styles.subNote}>{continuesCopy(dayIso)}</span> : null}
                          {block.overlapWith?.map((name) => (
                            <span key={name} className={styles.subNote}>{name}</span>
                          ))}
                        </span>
                      </span>
                      <ChevronRight size={17} className={styles.chevron} aria-hidden />
                    </button>
                  )}
                </div>

                {action?.error ? (
                  <p className={styles.actionError} role="alert">{action.error}</p>
                ) : null}

                {gapAfter && onAddInSlot && (!isPast || showPastBlocks) ? (
                  <div className={styles.gapRow}>
                    <span className={styles.gapTime}>{formatDurationLabel(gapAfter.durationMin)}</span>
                    <button
                      type="button"
                      className={styles.gapBtn}
                      aria-label={`Anotar en espacio sin bloques de ${gapAfter.start} a ${gapAfter.end}`}
                      onClick={() => onAddInSlot(gapAfter.start, gapAfter.end)}
                    >
                      <Plus size={14} aria-hidden />
                      <span>Espacio sin bloques ({gapAfter.start} a {gapAfter.end})</span>
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
          {isToday && nowMin !== null && timeline.nowInsertIndex === timeline.timed.length ? (
            <li className={styles.nowRow} role="status" aria-label={`Hora actual, ${formatMinutesAsClock(nowMin)}`}>
              <span className={styles.nowTime}>{formatMinutesAsClock(nowMin)}</span>
              <div className={styles.nowLineWrap} aria-hidden="true">
                <span className={styles.nowDot} />
                <span className={styles.nowLine} />
                <span className={styles.nowLabel}>Ahora</span>
              </div>
            </li>
          ) : null}
        </ol>
      ) : null}

      {untimedNonAction.length > 0 ? (
        <div className={styles.flexSection}>
          <p className={styles.sectionEyebrow}>Sin horario fijo</p>
          <ul className={styles.timeline}>
            {untimedNonAction.map((block) => (
              <li key={block.id} className={styles.entry}>
                <div className={styles.timeCol}>
                  <span className={styles.timeFlex}>{momentCopy(block.moment, block.varies)}</span>
                </div>
                <button
                  type="button"
                  className={styles.blockCard}
                  onClick={() => onInspectBlock(block)}
                >
                  <span className={`${styles.iconBox} ${styles[`icon_${block.category}`]}`} aria-hidden="true">
                    <BlockIcon category={block.category} rawKind={block.rawKind} />
                  </span>
                  <span className={styles.blockBody}>
                    <span className={styles.blockTitle}>{block.label}</span>
                    <span className={styles.blockMeta}>
                      <span className={styles[`cat_${block.category}`]}>{categoryLabel(block.category)}</span>
                    </span>
                  </span>
                  <ChevronRight size={17} className={styles.chevron} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {totalVisibleBlocks === 0 && timeline.flexible.length === 0 && org ? (
        <div className={styles.emptyDay}>
          <p className={styles.emptyTitle}>Sin bloques anotados este día</p>
          <p className={styles.emptyBody}>
            No hay compromisos, descansos ni espacios registrados para esta fecha. Puedes añadir un bloque con el botón superior.
          </p>
        </div>
      ) : null}

      {distribution && distribution.segments.length > 0 ? (
        <section className={styles.distCard} aria-label="Distribución del tiempo anotado">
          <div className={styles.distHead}>
            <h3 className={styles.distTitle}>Tiempo anotado</h3>
            <span className={styles.distTotal}>
              {distribution.dayLengthMinutes === 1440
                ? `${formatDurationLabel(distribution.occupiedMinutes)} de 24 h`
                : formatDurationLabel(distribution.occupiedMinutes)}
            </span>
          </div>
          <div className={styles.distBar} aria-hidden="true">
            {(() => {
              const sumSeg = distribution.segments.reduce((acc, s) => acc + s.minutes, 0);
              const denom = Math.max(1440, sumSeg);
              return distribution.segments.map((seg) => (
                <span
                  key={seg.category}
                  className={styles[`distSeg_${seg.category}`]}
                  style={{ width: `${Math.max(1.5, (seg.minutes / denom) * 100)}%` }}
                />
              ));
            })()}
          </div>
          <ul className={styles.distLegend}>
            {distribution.segments.map((seg) => (
              <li key={seg.category}>
                <span className={`${styles.distDot} ${styles[`distSeg_${seg.category}`]}`} aria-hidden="true" />
                <span>{seg.label}: {formatDurationLabel(seg.minutes)}</span>
              </li>
            ))}
          </ul>
          {distribution.overlapMinutes > 0 ? (
            <p className={styles.distNote}>
              {`${formatDurationLabel(distribution.overlapMinutes)} se cruzan entre categorías y no se suman a ninguna.`}
            </p>
          ) : distribution.hasOverlaps ? (
            <p className={styles.distNote}>
              Hay bloques que se cruzan. El tiempo programado no cuenta dos veces esos minutos.
            </p>
          ) : null}
          {distribution.incomplete && distribution.incompleteReason ? (
            <p className={styles.distNote}>{distribution.incompleteReason}</p>
          ) : distribution.unassignedMinutes !== null ? (
            <p className={styles.distNote}>
              Sin bloques anotados: {formatDurationLabel(distribution.unassignedMinutes)}. No implica necesariamente tiempo libre.
            </p>
          ) : null}
        </section>
      ) : null}

      {reviewAt && weekPlanView ? (
        <Link
          href={`/semana/organizacion?semana=${weekPlanView.weekStart}`}
          className={styles.reviewRow}
        >
          <span className={styles.reviewLeft}>
            <span className={`${styles.iconBox} ${styles.icon_review}`} aria-hidden="true">
              <CalendarCheck size={17} aria-hidden />
            </span>
            <span className={styles.reviewText}>
              <span className={styles.reviewTitle}>Revisión semanal</span>
              <span className={styles.reviewMeta}>Para mirar qué ocurrió y decidir cómo seguir.</span>
              <span className={styles.reviewMeta}>
                {civilDayLabel(reviewAt) ?? reviewAt}
                {reviewTime ? `, ${reviewTime}` : ''}
                {reviewDuration ? `, ${reviewDuration} min` : ''}
                {dayIso === reviewAt ? ', hoy' : ''}
              </span>
            </span>
          </span>
          <ChevronRight size={17} className={styles.chevron} aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}
