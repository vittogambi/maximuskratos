'use client';

import { useCallback, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { DayActivitySummaryDto } from '@/lib/calendar-summary-api';
import {
  formatMonthYearUpper,
  monthGridBoundsFor,
  shiftMonthIso,
  weekBoundsFor,
} from '@/lib/calendar-summary-api';
import { MK_EASE_OUT } from '@/components/motion/tokens';
import { addIsoDays, longCivilDay } from '@/lib/life/life-week';
import styles from './LivingDateStrip.module.css';

const WEEKDAYS_SHORT = ['L', 'M', 'X', 'J', 'V', 'S', 'D'] as const;

function dotColorClass(category: string): string {
  switch (category) {
    case 'sport':
    case 'salud_fisica':
      return styles.dotGreen;
    case 'sleep':
    case 'mentalidad':
      return styles.dotViolet;
    case 'finanzas':
    case 'plan':
    case 'food':
      return styles.dotGold;
    case 'social':
    case 'relaciones':
      return styles.dotRose;
    default:
      return styles.dotBlue;
  }
}

function buildDayAriaLabel(iso: string, todayIso: string, summary?: DayActivitySummaryDto): string {
  const base = longCivilDay(iso);
  const rel = iso === todayIso ? 'Hoy' : iso > todayIso ? 'Fecha futura' : 'Fecha pasada';
  if (!summary) return `${base}, ${rel}`;
  const parts: string[] = [base, rel];
  if (summary.plannedCount > 0) {
    parts.push(summary.plannedCount === 1 ? '1 actividad prevista' : `${summary.plannedCount} actividades previstas`);
  }
  if (summary.canRecord) {
    if (summary.completedCount > 0) parts.push(`${summary.completedCount} realizadas`);
    if (summary.partialCount > 0) parts.push(`${summary.partialCount} parciales`);
    if (summary.skippedCount > 0) parts.push(`${summary.skippedCount} no realizadas`);
    if (summary.notApplicableCount > 0) parts.push(`${summary.notApplicableCount} no correspondía`);
    if (summary.unrecordedCount > 0) parts.push(`${summary.unrecordedCount} sin registro`);
    if (summary.reflectionCount > 0) parts.push('con reflexión');
  } else {
    parts.push('solo consulta y planificación');
  }
  return parts.join(', ');
}

export type LivingDateStripProps = {
  todayIso: string;
  selectedDate: string;
  onSelectDate: (iso: string) => void;
  summaries: Record<string, DayActivitySummaryDto>;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  /** Unique scope for motion layoutId so independent calendars never cross-animate */
  layoutContext: string;
  showMonthToggle?: boolean;
  viewMode?: 'week' | 'month';
  onViewModeChange?: (mode: 'week' | 'month') => void;
  showLegend?: boolean;
  /** Hides the repeated month label and tightens the day cells. */
  density?: 'regular' | 'compact';
};

export function LivingDateStrip({
  todayIso,
  selectedDate,
  onSelectDate,
  summaries,
  loading = false,
  error = null,
  onRetry,
  layoutContext,
  showMonthToggle = true,
  viewMode: controlledView,
  onViewModeChange,
  showLegend = true,
  density = 'regular',
}: LivingDateStripProps) {
  const [internalView, setInternalView] = useState<'week' | 'month'>('week');
  const [legendExpanded, setLegendExpanded] = useState(false);
  const reduced = useReducedMotion();
  const viewMode = controlledView ?? internalView;
  const setViewMode = useCallback(
    (next: 'week' | 'month') => {
      if (onViewModeChange) onViewModeChange(next);
      else setInternalView(next);
    },
    [onViewModeChange],
  );

  const cellRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  const weekDays = useMemo(() => {
    const { weekStart } = weekBoundsFor(selectedDate);
    return Array.from({ length: 7 }, (_, i) => {
      const iso = addIsoDays(weekStart, i);
      return { iso, dow: WEEKDAYS_SHORT[i], dayNum: Number(iso.slice(8, 10)), inMonth: true };
    });
  }, [selectedDate]);

  const monthGrid = useMemo(() => monthGridBoundsFor(selectedDate), [selectedDate]);

  const visibleCells = viewMode === 'month' ? monthGrid.days : weekDays;

  const shiftPeriod = (dir: -1 | 1) => {
    if (viewMode === 'month') {
      onSelectDate(shiftMonthIso(selectedDate, dir));
    } else {
      onSelectDate(addIsoDays(selectedDate, dir * 7));
    }
  };

  const handleCellKeyDown = (event: KeyboardEvent<HTMLButtonElement>, iso: string) => {
    let nextIso: string | null = null;
    if (event.key === 'ArrowLeft') nextIso = addIsoDays(iso, -1);
    else if (event.key === 'ArrowRight') nextIso = addIsoDays(iso, 1);
    else if (event.key === 'ArrowUp') nextIso = addIsoDays(iso, -7);
    else if (event.key === 'ArrowDown') nextIso = addIsoDays(iso, 7);
    else if (event.key === 'Home') nextIso = todayIso;
    if (!nextIso) return;
    event.preventDefault();
    onSelectDate(nextIso);
    requestAnimationFrame(() => {
      cellRefs.current.get(nextIso!)?.focus();
    });
  };

  return (
    <div className={`${styles.wrap} ${density === 'compact' ? styles.compact : ''}`} aria-label="Calendario de días">
      <div className={styles.bar}>
        {density === 'compact' ? null : (() => {
          const full = formatMonthYearUpper(selectedDate);
          const parts = full.split(' ');
          const abbr = parts.length >= 2 ? `${parts[0]!.slice(0, 3)} ${parts[parts.length - 1]}` : full;
          return (
            <span className={styles.monthEyebrow} aria-label={full}>
              <span className={styles.monthFull}>{full}</span>
              <span className={styles.monthShort} aria-hidden="true">{abbr}</span>
            </span>
          );
        })()}
        <div className={styles.controls}>
          <button
            type="button"
            className={styles.navBtn}
            aria-label={viewMode === 'month' ? 'Mes anterior' : 'Semana anterior'}
            onClick={() => shiftPeriod(-1)}
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`${styles.todayBtn} ${selectedDate === todayIso ? styles.todayBtnActive : ''}`}
            onClick={() => onSelectDate(todayIso)}
          >
            Hoy
          </button>
          <button
            type="button"
            className={styles.navBtn}
            aria-label={viewMode === 'month' ? 'Mes siguiente' : 'Semana siguiente'}
            onClick={() => shiftPeriod(1)}
          >
            <ChevronRight size={16} aria-hidden="true" />
          </button>
          {showMonthToggle ? (
            <button
              type="button"
              className={`${styles.monthBtn} ${viewMode === 'month' ? styles.navBtnActive : ''}`}
              aria-label={viewMode === 'month' ? 'Ver semana' : 'Ver mes'}
              aria-pressed={viewMode === 'month'}
              onClick={() => setViewMode(viewMode === 'month' ? 'week' : 'month')}
            >
              <CalendarDays size={14} aria-hidden="true" />
              <span>{viewMode === 'month' ? 'Semana' : 'Mes'}</span>
            </button>
          ) : null}
        </div>
      </div>

      {viewMode === 'month' ? (
        <div className={styles.weekLabels} aria-hidden="true">
          {WEEKDAYS_SHORT.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
      ) : null}

      <div
        className={`${styles.grid} ${viewMode === 'month' ? styles.gridMonth : ''}`}
        role="group"
        aria-label={viewMode === 'month' ? 'Días del mes' : 'Días de la semana'}
      >
        {visibleCells.map((cell, idx) => {
          const isSelected = cell.iso === selectedDate;
          const isToday = cell.iso === todayIso;
          const isFuture = cell.iso > todayIso;
          const summary = summaries[cell.iso];
          const allCats = summary ? summary.plannedCategories : [];
          const plannedDots = allCats.slice(0, 3);
          const extraCats = Math.max(0, allCats.length - 3);
          const hasExecution =
            Boolean(summary && summary.canRecord) &&
            (summary!.completedCount > 0 ||
              summary!.partialCount > 0 ||
              summary!.skippedCount > 0 ||
              summary!.notApplicableCount > 0 ||
              summary!.unrecordedCount > 0 ||
              summary!.reflectionCount > 0);

          return (
            <button
              key={cell.iso}
              ref={(el) => {
                if (el) cellRefs.current.set(cell.iso, el);
                else cellRefs.current.delete(cell.iso);
              }}
              type="button"
              className={`${styles.day} ${isSelected ? styles.daySelected : ''} ${isToday ? styles.dayToday : ''} ${!cell.inMonth ? styles.dayOut : ''}`}
              aria-pressed={isSelected}
              aria-current={isToday ? 'date' : undefined}
              aria-label={buildDayAriaLabel(cell.iso, todayIso, summary)}
              onClick={() => onSelectDate(cell.iso)}
              onKeyDown={(e) => handleCellKeyDown(e, cell.iso)}
            >
              {isSelected ? (
                <motion.span
                  layoutId={`${layoutContext}-selected-pill`}
                  className={styles.selectedBg}
                  transition={reduced ? { duration: 0.01 } : { duration: 0.2, ease: MK_EASE_OUT }}
                  aria-hidden="true"
                />
              ) : null}

              {viewMode === 'week' ? (
                <span className={styles.dow}>{WEEKDAYS_SHORT[idx]}</span>
              ) : null}

              <strong className={styles.num}>{cell.dayNum}</strong>

              {/* Channel 1: Planning markers (discrete dots, max 3 + overflow +N; never for unquantified without days) */}
              <span className={styles.dots} aria-hidden="true">
                {plannedDots.map((cat, dIdx) => (
                  <i key={`${cat}-${dIdx}`} className={`${styles.dot} ${dotColorClass(cat)}`} />
                ))}
                {extraCats > 0 ? <span className={styles.dotExtra}>{`+${extraCats}`}</span> : null}
              </span>

              {/* Channel 2: Execution state markers (STRICTLY hidden on future dates) */}
              <span className={styles.status} aria-hidden="true">
                {!isFuture && hasExecution && summary ? (
                  <>
                    {summary.completedCount > 0 ? <span className={styles.markDone}>✓</span> : null}
                    {summary.partialCount > 0 ? <span className={styles.markPartial}>◐</span> : null}
                    {summary.skippedCount > 0 ? <span className={styles.markNeutral}>−</span> : null}
                    {summary.notApplicableCount > 0 && summary.completedCount === 0 && summary.partialCount === 0 ? (
                      <span className={styles.markNeutral}>⊘</span>
                    ) : null}
                    {summary.unrecordedCount > 0 ? <span className={styles.markPending}>◌</span> : null}
                    {summary.reflectionCount > 0 &&
                    summary.completedCount === 0 &&
                    summary.partialCount === 0 &&
                    summary.skippedCount === 0 &&
                    summary.unrecordedCount === 0 ? (
                      <span className={styles.markReflect}>✦</span>
                    ) : null}
                  </>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <p className={styles.loadingNote} role="status">
          Actualizando marcadores…
        </p>
      ) : null}

      {error ? (
        <div className={styles.errorBar} role="alert">
          <span>{error}</span>
          {onRetry ? (
            <button type="button" className={styles.retryBtn} onClick={onRetry}>
              Reintentar
            </button>
          ) : null}
        </div>
      ) : null}

      {showLegend ? (
        <div className={styles.legendWrap}>
          <div className={styles.legend}>
            <span aria-hidden="true">
              <b className={styles.legendDot}>●</b> Previstas
            </span>
            <span aria-hidden="true">
              <b className={styles.markDone}>✓</b> Realizada
            </span>
            <span aria-hidden="true">
              <b className={styles.markPartial}>◐</b> Parcial
            </span>
            <span aria-hidden="true">
              <b className={styles.markPending}>◌</b> Sin registro
            </span>
            <button
              type="button"
              className={styles.legendToggle}
              aria-expanded={legendExpanded}
              onClick={() => setLegendExpanded((v) => !v)}
            >
              {legendExpanded ? 'Menos' : 'Más'}
            </button>
          </div>
          <AnimatePresence initial={false}>
            {legendExpanded ? (
              <motion.div
                key="legend-full"
                className={styles.legendExtra}
                initial={reduced ? { opacity: 1 } : { opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                transition={{ duration: reduced ? 0.01 : 0.18, ease: MK_EASE_OUT }}
              >
                <span>
                  <b className={styles.markNeutral}>−</b> No realizada
                </span>
                <span>
                  <b className={styles.markNeutral}>⊘</b> No correspondía
                </span>
                <span>
                  <b className={styles.markReflect}>✦</b> Reflexión
                </span>
                <span>
                  <b className={styles.markDone}>✓</b>
                  <b className={styles.markPartial}>◐</b> Mixto
                </span>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      ) : null}
    </div>
  );
}
