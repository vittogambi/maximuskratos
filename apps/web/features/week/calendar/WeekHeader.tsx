'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { CalendarDatePicker } from '@/features/week/calendar/CalendarDatePicker';
import type { DayActivitySummaryDto } from '@/lib/calendar-summary-api';
import { categoryColor } from '@/components/time/calendar-colors';
import { DAY_SHORT, WEEKDAYS } from '@/lib/life/model';
import { addIsoDays, compactCivilDay, isoFromWeekday, longCivilDay, weekToolbarRangeLabel } from '@/lib/life/life-week';
import type { Period } from '@/features/week/calendar/WeekSurface';
import styles from './WeekHeader.module.css';

function dayPeriodLabel(iso: string, todayIso: string): string {
  const compact = compactCivilDay(iso).replace(' ', ', ');
  return iso.slice(0, 4) === todayIso.slice(0, 4) ? compact : `${compact} ${iso.slice(0, 4)}`;
}

function dayAriaLabel(iso: string, todayIso: string, summary?: DayActivitySummaryDto): string {
  const base = longCivilDay(iso);
  const rel = iso === todayIso ? 'Hoy' : iso > todayIso ? 'Fecha futura' : 'Fecha pasada';
  if (!summary) return `${base}, ${rel}`;
  const parts = [base, rel];
  if (summary.plannedCount > 0) {
    parts.push(summary.plannedCount === 1 ? '1 actividad programada' : `${summary.plannedCount} actividades programadas`);
  }
  if (summary.canRecord) {
    if (summary.completedCount > 0) parts.push(`${summary.completedCount} realizadas`);
    if (summary.partialCount > 0) parts.push(`${summary.partialCount} parciales`);
    if (summary.skippedCount > 0) parts.push(`${summary.skippedCount} no realizadas`);
    if (summary.unrecordedCount > 0) parts.push(`${summary.unrecordedCount} sin registro`);
  }
  return parts.join(', ');
}

function DayMarks({
  iso,
  todayIso,
  summary,
}: {
  iso: string;
  todayIso: string;
  summary?: DayActivitySummaryDto;
}) {
  const dots = summary ? summary.plannedCategories.slice(0, 3) : [];
  const future = iso > todayIso;
  const execution =
    Boolean(summary && summary.canRecord && !future) &&
    ((summary?.completedCount ?? 0) > 0 ||
      (summary?.partialCount ?? 0) > 0 ||
      (summary?.skippedCount ?? 0) > 0 ||
      (summary?.unrecordedCount ?? 0) > 0);
  return (
    <span className={styles.marks} aria-hidden="true">
      {dots.map((cat, idx) => (
        <i key={`${cat}-${idx}`} style={{ background: categoryColor(cat) }} />
      ))}
      {execution && summary?.completedCount ? <b className={styles.markDone}>✓</b> : null}
      {execution && summary?.partialCount ? <b className={styles.markPartial}>◐</b> : null}
      {execution && summary?.skippedCount ? <b className={styles.markSkipped}>−</b> : null}
      {execution && summary?.unrecordedCount ? <b className={styles.markPending}>◌</b> : null}
    </span>
  );
}

export function WeekHeader({
  scopeBar,
  selectedIso,
  todayIso,
  weekStart,
  period,
  summaries,
  summaryBump = 0,
  visibleDays,
  showMinimap,
  onPrevious,
  onNext,
  onToday,
  onSelectDate,
  onPeriodChange,
  onRevealDay,
  onAdd,
  onExport,
  onHelp,
  calendarModeHint = null,
}: {
  scopeBar?: ReactNode;
  selectedIso: string;
  todayIso: string;
  weekStart: string;
  period: Period;
  summaries: Record<string, DayActivitySummaryDto>;
  summaryBump?: number;
  visibleDays: number[];
  showMinimap: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onToday: () => void;
  onSelectDate: (iso: string) => void;
  onPeriodChange: (period: Period) => void;
  onRevealDay: (day: number) => void;
  onAdd: () => void;
  onExport?: () => void;
  onHelp?: () => void;
  calendarModeHint?: 'FORECAST' | 'VIRTUAL' | null;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const weekEnd = weekStart ? isoFromWeekday(weekStart, 7) : selectedIso;
  const periodLabel =
    period === 'day' ? dayPeriodLabel(selectedIso, todayIso) : weekToolbarRangeLabel(weekStart, weekEnd, todayIso);
  const menuItems = [
    ...(onExport ? [{ label: 'Exportar calendario', onSelect: onExport }] : []),
    ...(onHelp ? [{ label: 'Ayuda', onSelect: onHelp }] : []),
  ];
  const visibleRange = useMemo(() => {
    if (visibleDays.length === 0) return { start: 0, span: 0 };
    const start = Math.min(...visibleDays) - 1;
    const end = Math.max(...visibleDays);
    return { start, span: end - start };
  }, [visibleDays]);

  return (
    <div className={styles.header} data-testid="semana-sticky-controls" data-semana-chrome="" data-period={period}>
      {scopeBar}
      <div className={styles.toolbar}>
        <div className={styles.timeNav}>
          <button
            type="button"
            className={styles.iconBtn}
            aria-label={period === 'day' ? 'Día anterior' : 'Semana anterior'}
            onClick={onPrevious}
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <div className={styles.periodWrap}>
            <button
              type="button"
              className={styles.periodBtn}
              data-period-trigger=""
              aria-haspopup="dialog"
              aria-expanded={pickerOpen}
              aria-label={`${periodLabel}${calendarModeHint ? `, ${calendarModeHint === 'FORECAST' ? 'Previsión' : 'Referencia'}` : ''}. Elegir fecha`}
              onClick={() => setPickerOpen((open) => !open)}
            >
              <span className={styles.periodLabelRow}>
                <span>{periodLabel}</span>
                {calendarModeHint ? (
                  <small className={styles.modeHint}>
                    {calendarModeHint === 'FORECAST' ? 'Previsión' : 'Referencia'}
                  </small>
                ) : null}
              </span>
              <ChevronDown size={16} aria-hidden="true" />
            </button>
            <CalendarDatePicker
              open={pickerOpen}
              selectedIso={selectedIso}
              todayIso={todayIso}
              summaries={summaries}
              summaryBump={summaryBump}
              onSelectDate={onSelectDate}
              onOpenChange={setPickerOpen}
            />
          </div>
          <button
            type="button"
            className={styles.iconBtn}
            aria-label={period === 'day' ? 'Día siguiente' : 'Semana siguiente'}
            onClick={onNext}
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>

        <button type="button" className={styles.addBtn} aria-label="Añadir" onClick={onAdd}>
          <Plus size={16} aria-hidden="true" />
          <span className={styles.addLabel}>Añadir</span>
        </button>
        <div className={styles.rowTwo}>
          <button type="button" className={styles.todayBtn} onClick={onToday}>
            Hoy
          </button>
          <div className={styles.viewSwitch} role="tablist" aria-label="Vista del calendario">
            <button type="button" role="tab" aria-selected={period === 'day'} onClick={() => onPeriodChange('day')}>
              Día
            </button>
            <button type="button" role="tab" aria-selected={period !== 'day'} onClick={() => onPeriodChange('week')}>
              Semana
            </button>
          </div>
          <div className={styles.actions}>
            {menuItems.length > 0 ? <ActionMenu label="Más opciones de Semana" items={menuItems} /> : null}
          </div>
        </div>
      </div>

      {period === 'day' ? (
        <div className={styles.strip} role="group" aria-label="Días de la semana">
          {WEEKDAYS.map((day) => {
            const iso = weekStart ? isoFromWeekday(weekStart, day) : '';
            const summary = iso ? summaries[iso] : undefined;
            return (
              <button
                key={iso || day}
                type="button"
                className={`${styles.dayBtn} ${iso === selectedIso ? styles.daySelected : ''} ${iso === todayIso ? styles.dayToday : ''}`}
                aria-pressed={iso === selectedIso}
                aria-current={iso === todayIso ? 'date' : undefined}
                aria-label={iso ? dayAriaLabel(iso, todayIso, summary) : DAY_SHORT[day]}
                onClick={() => iso && onSelectDate(iso)}
              >
                <small>{DAY_SHORT[day]}</small>
                <strong>{iso ? Number(iso.slice(8)) : day}</strong>
                {iso ? <DayMarks iso={iso} todayIso={todayIso} summary={summary} /> : <span className={styles.marks} />}
              </button>
            );
          })}
        </div>
      ) : null}

      {period !== 'day' && showMinimap ? (
        <div className={styles.minimapWrap}>
          <div className={styles.minimap} role="group" aria-label="Columnas de la semana">
            {WEEKDAYS.map((day) => {
              const iso = weekStart ? isoFromWeekday(weekStart, day) : '';
              const visible = visibleDays.includes(day);
              return (
                <button
                  key={iso || day}
                  type="button"
                  className={`${styles.miniBtn} ${iso === selectedIso ? styles.miniSelected : ''} ${iso === todayIso ? styles.miniToday : ''}`}
                  aria-current={iso === todayIso ? 'date' : undefined}
                  aria-label={iso ? `Ver ${dayAriaLabel(iso, todayIso, summaries[iso])}` : DAY_SHORT[day]}
                  data-visible={visible ? '1' : '0'}
                  onClick={() => onRevealDay(day)}
                >
                  <small>{DAY_SHORT[day]}</small>
                  <strong>{iso ? Number(iso.slice(8)) : day}</strong>
                </button>
              );
            })}
          </div>
          <div className={styles.visibleTrack} aria-hidden="true">
            <span
              className={styles.visibleThumb}
              style={{
                left: `${(visibleRange.start / 7) * 100}%`,
                width: `${(visibleRange.span / 7) * 100}%`,
              }}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function shiftSelectedIso(selectedIso: string, period: Period, delta: -1 | 1): string {
  return addIsoDays(selectedIso, period === 'day' ? delta : delta * 7);
}
