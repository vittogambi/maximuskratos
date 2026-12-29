'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { SelectField } from '@/components/ui/Field';
import {
  fetchCalendarSummary,
  monthGridBoundsFor,
  shiftMonthIso,
  type DayActivitySummaryDto,
} from '@/lib/calendar-summary-api';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { categoryColor } from '@/components/time/calendar-colors';
import { longCivilDay } from '@/lib/life/life-week';
import { monthStartIso } from './scrollable-month';
import { useScrollableMonthRail } from './useScrollableMonthRail';
import styles from './WeekHeader.module.css';

const WEEKDAYS_SHORT = ['L', 'M', 'X', 'J', 'V', 'S', 'D'] as const;
const MONTHS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

function monthYearLabel(iso: string): string {
  const [year, month] = iso.split('-').map(Number);
  return `${MONTHS[(month || 1) - 1]} ${year}`;
}

function monthAnchor(year: number, month: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`;
}

function renderMonthGrid(
  monthIso: string,
  selectedIso: string,
  todayIso: string,
  monthSummaries: Record<string, DayActivitySummaryDto>,
  onSelectDate: (iso: string) => void,
  onClose: () => void,
) {
  const grid = monthGridBoundsFor(monthIso);
  return grid.days.map((cell) => {
    const summary = monthSummaries[cell.iso];
    const dots = summary ? summary.plannedCategories.slice(0, 3) : [];
    const selected = cell.iso === selectedIso;
    const today = cell.iso === todayIso;
    return (
      <button
        key={`${monthIso}-${cell.iso}`}
        type="button"
        className={`${styles.monthDay} ${selected ? styles.monthSelected : ''} ${today ? styles.monthToday : ''} ${cell.inMonth ? '' : styles.monthDayOut}`}
        aria-pressed={selected}
        aria-current={today ? 'date' : undefined}
        aria-label={longCivilDay(cell.iso)}
        onClick={() => {
          onSelectDate(cell.iso);
          onClose();
        }}
      >
        <strong>{cell.dayNum}</strong>
        <span className={styles.marks} aria-hidden="true">
          {dots.map((cat, idx) => (
            <i key={`${cat}-${idx}`} style={{ background: categoryColor(cat) }} />
          ))}
        </span>
      </button>
    );
  });
}

export function CalendarDatePicker({
  open,
  selectedIso,
  todayIso,
  summaries,
  summaryBump = 0,
  onSelectDate,
  onOpenChange,
}: {
  open: boolean;
  selectedIso: string;
  todayIso: string;
  summaries: Record<string, DayActivitySummaryDto>;
  summaryBump?: number;
  onSelectDate: (iso: string) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const [browsingMonthIso, setBrowsingMonthIso] = useState(selectedIso);
  const [monthSummaries, setMonthSummaries] = useState<Record<string, DayActivitySummaryDto>>(summaries);
  const [sheet, setSheet] = useState(false);
  const [jumpOpen, setJumpOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  const onVisibleMonth = useCallback((monthIso: string) => {
    setBrowsingMonthIso((current) => (monthStartIso(current) === monthIso ? current : monthIso));
  }, []);

  const { scrollRef, months, registerPanel, focusMonth } = useScrollableMonthRail(
    open,
    selectedIso,
    onVisibleMonth,
  );

  useEffect(() => {
    if (!open) return;
    setBrowsingMonthIso(selectedIso);
    setMonthSummaries(summaries);
    setJumpOpen(false);
  }, [open, selectedIso, summaries]);

  useEffect(() => {
    const update = () => setSheet(window.matchMedia('(max-width: 767px)').matches);
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  useEffect(() => {
    if (!open) return;
    const token = getAccessToken();
    if (!token || months.length === 0) return;
    const boundsFrom = monthGridBoundsFor(months[0]!).from;
    const boundsTo = monthGridBoundsFor(months[months.length - 1]!).to;
    let cancelled = false;
    void fetchCalendarSummary(token, { from: boundsFrom, to: boundsTo }).then((res) => {
      if (cancelled || !res) return;
      setMonthSummaries((prev) => {
        const next = { ...prev };
        for (const row of res.days) next[row.date] = row;
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [open, months, summaryBump]);

  useEffect(() => {
    if (!open || sheet) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onOpenChange(false);
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-calendar-picker], [data-period-trigger]')) return;
      onOpenChange(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointer);
    };
  }, [open, sheet, onOpenChange]);

  useLayoutEffect(() => {
    if (!open || sheet) return;
    const popover = popoverRef.current;
    if (!popover) return;
    popover.style.left = '0px';
    const rect = popover.getBoundingClientRect();
    const overflow = rect.right - (window.innerWidth - 12);
    if (overflow > 0) popover.style.left = `${-overflow}px`;
    if (rect.left < 12) popover.style.left = `${12 - rect.left}px`;
  }, [open, sheet, browsingMonthIso, jumpOpen]);

  const browseYear = Number(browsingMonthIso.slice(0, 4));
  const browseMonth = Number(browsingMonthIso.slice(5, 7));
  const years = useMemo(() => {
    const center = Number(todayIso.slice(0, 4));
    return Array.from({ length: 21 }, (_, i) => center - 10 + i);
  }, [todayIso]);

  const close = () => onOpenChange(false);

  const body = (
    <div
      className={`${styles.picker} ${sheet ? styles.pickerSheet : ''}`}
      data-calendar-picker=""
      data-testid="semana-date-picker"
    >
      <div className={styles.pickerBar}>
        <button
          type="button"
          className={styles.iconBtn}
          aria-label="Mes anterior"
          onClick={() => focusMonth(shiftMonthIso(browsingMonthIso, -1))}
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={styles.pickerTitleBtn}
          aria-expanded={jumpOpen}
          aria-label={`${monthYearLabel(browsingMonthIso)}. Elegir mes y año`}
          onClick={() => setJumpOpen((openJump) => !openJump)}
        >
          <span>{monthYearLabel(browsingMonthIso)}</span>
          <ChevronDown size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={styles.iconBtn}
          aria-label="Mes siguiente"
          onClick={() => focusMonth(shiftMonthIso(browsingMonthIso, 1))}
        >
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
      {jumpOpen ? (
        <div className={styles.jumpRow}>
          <SelectField
            label="Mes"
            hideLabel
            value={String(browseMonth)}
            onChange={(event) => {
              const iso = monthAnchor(browseYear, Number(event.target.value));
              focusMonth(iso, 'auto');
            }}
          >
            {MONTHS.map((name, idx) => (
              <option key={name} value={idx + 1}>
                {name}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Año"
            hideLabel
            value={String(browseYear)}
            onChange={(event) => {
              const iso = monthAnchor(Number(event.target.value), browseMonth);
              focusMonth(iso, 'auto');
            }}
          >
            {years.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </SelectField>
        </div>
      ) : null}
      <div
        ref={scrollRef}
        className={styles.monthScroll}
        role="region"
        aria-label="Meses del calendario"
        tabIndex={0}
      >
        {months.map((monthIso) => (
          <section
            key={monthIso}
            ref={(node) => registerPanel(monthIso, node)}
            className={styles.monthPanel}
            data-month-anchor={monthIso}
            aria-label={monthYearLabel(monthIso)}
          >
            <p className={styles.monthPanelLabel}>{monthYearLabel(monthIso)}</p>
            <div className={styles.monthDow} aria-hidden="true">
              {WEEKDAYS_SHORT.map((day) => (
                <span key={`${monthIso}-${day}`}>{day}</span>
              ))}
            </div>
            <div className={styles.monthGrid} role="group" aria-label={`Días de ${monthYearLabel(monthIso)}`}>
              {renderMonthGrid(monthIso, selectedIso, todayIso, monthSummaries, onSelectDate, close)}
            </div>
          </section>
        ))}
      </div>
    </div>
  );

  if (!open) return null;
  if (sheet) {
    return (
      <BottomSheet open={open} onOpenChange={onOpenChange} title="Elegir fecha" contentInset="panel">
        {body}
      </BottomSheet>
    );
  }
  return (
    <div ref={popoverRef} className={styles.popover}>
      {body}
    </div>
  );
}