'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import type { DayActivitySummaryDto } from '@/lib/calendar-summary-api';
import { categoryColor } from '@/components/time/calendar-colors';
import {
  formatMonthYearUpper,
  monthGridBoundsFor,
  shiftMonthIso,
  weekBoundsFor,
} from '@/lib/calendar-summary-api';
import { monthStartIso } from './scrollable-month';
import { useScrollableMonthRail } from './useScrollableMonthRail';
import { CalendarMarkersLegend } from '@/features/week/calendar/CalendarMarkersLegend';
import { addIsoDays, longCivilDay } from '@/lib/life/life-week';
import styles from './LivingDateStrip.module.css';

const WEEKDAYS_SHORT = ['L', 'M', 'X', 'J', 'V', 'S', 'D'] as const;

function buildDayAriaLabel(iso: string, todayIso: string, summary?: DayActivitySummaryDto): string {
  const base = longCivilDay(iso);
  const rel = iso === todayIso ? 'Hoy' : iso > todayIso ? 'Fecha futura' : 'Fecha pasada';
  if (!summary) return `${base}, ${rel}`;
  const parts: string[] = [base, rel];
  if (summary.plannedCount > 0) {
    parts.push(summary.plannedCount === 1 ? '1 actividad programada' : `${summary.plannedCount} actividades programadas`);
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
  /** Vertical scroll between months when viewMode is month. */
  scrollableMonth?: boolean;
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
  scrollableMonth = false,
}: LivingDateStripProps) {
  const [internalView, setInternalView] = useState<'week' | 'month'>('week');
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

  const [viewMonthIso, setViewMonthIso] = useState(() => monthStartIso(selectedDate));
  const scrollableMonthActive = scrollableMonth && viewMode === 'month';

  const onVisibleMonth = useCallback((monthIso: string) => {
    setViewMonthIso((current) => (current === monthIso ? current : monthIso));
  }, []);

  const { scrollRef, months, registerPanel, focusMonth } = useScrollableMonthRail(
    scrollableMonthActive,
    selectedDate,
    onVisibleMonth,
  );

  useEffect(() => {
    if (viewMode === 'month') setViewMonthIso(monthStartIso(selectedDate));
  }, [viewMode, selectedDate]);

  const monthGrid = useMemo(() => monthGridBoundsFor(selectedDate), [selectedDate]);
  const labelMonthIso = scrollableMonthActive ? viewMonthIso : selectedDate;

  const visibleCells = viewMode === 'month' && !scrollableMonthActive ? monthGrid.days : weekDays;

  const shiftPeriod = (dir: -1 | 1) => {
    if (viewMode === 'month' && scrollableMonthActive) {
      focusMonth(shiftMonthIso(viewMonthIso, dir));
      return;
    }
    if (viewMode === 'month') {
      onSelectDate(shiftMonthIso(selectedDate, dir));
      return;
    }
    onSelectDate(addIsoDays(selectedDate, dir * 7));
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

  const renderDayCell = (cell: { iso: string; inMonth: boolean; dayNum: number }, idx: number) => {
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
        {isSelected ? <span className={styles.selectedBg} aria-hidden="true" /> : null}

        {viewMode === 'week' ? <span className={styles.dow}>{WEEKDAYS_SHORT[idx]}</span> : null}

        <strong className={styles.num}>{cell.dayNum}</strong>

        <span className={styles.dots} aria-hidden="true">
          {plannedDots.map((cat, dIdx) => (
            <i key={`${cat}-${dIdx}`} className={styles.dot} style={{ background: categoryColor(cat) }} />
          ))}
          {extraCats > 0 ? <span className={styles.dotExtra}>{`+${extraCats}`}</span> : null}
        </span>

        <span className={styles.status} aria-hidden="true">
          {!isFuture && hasExecution && summary ? (
            <>
              {summary.completedCount > 0 ? <span className={styles.markDone}>✓</span> : null}
              {summary.partialCount > 0 ? <span className={styles.markPartial}>◐</span> : null}
              {summary.skippedCount > 0 ? <span className={styles.markSkipped}>−</span> : null}
              {summary.notApplicableCount > 0 && summary.completedCount === 0 && summary.partialCount === 0 ? (
                <span className={styles.markNa}>⊘</span>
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
  };

  return (
    <div className={`${styles.wrap} ${density === 'compact' ? styles.compact : ''}`} aria-label="Calendario de días">
      <div className={styles.bar}>
        {density === 'compact' ? null : (() => {
          const full = formatMonthYearUpper(labelMonthIso);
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

      {viewMode === 'month' && !scrollableMonthActive ? (
        <div className={styles.weekLabels} aria-hidden="true">
          {WEEKDAYS_SHORT.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
      ) : null}

      {scrollableMonthActive ? (
        <div ref={scrollRef} className={styles.monthScroll} role="region" aria-label="Meses del calendario" tabIndex={0}>
          {months.map((monthIso) => {
            const panel = monthGridBoundsFor(monthIso);
            return (
              <section
                key={monthIso}
                ref={(node) => registerPanel(monthIso, node)}
                className={styles.monthPanel}
                data-month-anchor={monthIso}
                aria-label={formatMonthYearUpper(monthIso)}
              >
                <p className={styles.monthPanelLabel}>{formatMonthYearUpper(monthIso)}</p>
                <div className={styles.weekLabels} aria-hidden="true">
                  {WEEKDAYS_SHORT.map((d) => (
                    <span key={`${monthIso}-${d}`}>{d}</span>
                  ))}
                </div>
                <div className={`${styles.grid} ${styles.gridMonth}`} role="group" aria-label={`Días de ${formatMonthYearUpper(monthIso)}`}>
                  {panel.days.map((cell, idx) => renderDayCell(cell, idx))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
      <div
        className={`${styles.grid} ${viewMode === 'month' ? styles.gridMonth : ''}`}
        role="group"
        aria-label={viewMode === 'month' ? 'Días del mes' : 'Días de la semana'}
      >
        {visibleCells.map((cell, idx) => renderDayCell(cell, idx))}
      </div>
      )}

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

      {showLegend ? <CalendarMarkersLegend showTypes={false} /> : null}
    </div>
  );
}
