'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatMonthYearUpper, monthGridBoundsFor, shiftMonthIso } from '@/lib/calendar-summary-api';
import { longCivilDay } from '@/lib/life/life-week';
import { useSurfaceContainer } from '@/components/ui/surface';
import styles from './DateField.module.css';

const WEEKDAYS_SHORT = ['L', 'M', 'X', 'J', 'V', 'S', 'D'] as const;
const PANEL_WIDTH = 296;
const PANEL_HEIGHT = 320;

function formatDisplayIso(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function inIsoRange(iso: string, min?: string, max?: string): boolean {
  if (min && iso < min) return false;
  if (max && iso > max) return false;
  return true;
}

function panelCoords(trigger: DOMRect): { top: number; left: number } {
  const spaceBelow = window.innerHeight - trigger.bottom;
  const openAbove = spaceBelow < PANEL_HEIGHT + 12 && trigger.top > PANEL_HEIGHT + 12;
  const top = openAbove ? trigger.top - PANEL_HEIGHT - 6 : trigger.bottom + 6;
  const width = Math.min(PANEL_WIDTH, window.innerWidth - 16);
  let left = trigger.left;
  left = Math.min(left, window.innerWidth - width - 8);
  left = Math.max(8, left);
  return { top, left };
}

export function DateField({
  value,
  onChange,
  min,
  max,
  todayIso,
  id,
  placeholder = 'Seleccionar fecha',
  'aria-labelledby': ariaLabelledBy,
}: {
  value: string;
  onChange: (iso: string) => void;
  min?: string;
  max?: string;
  todayIso?: string;
  id?: string;
  placeholder?: string;
  'aria-labelledby'?: string;
}) {
  const surfaceContainer = useSurfaceContainer();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [viewIso, setViewIso] = useState(value || max || min || todayIso || '');
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);

  const updateCoords = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    setCoords(panelCoords(trigger.getBoundingClientRect()));
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updateCoords();
    window.addEventListener('resize', updateCoords);
    window.addEventListener('scroll', updateCoords, true);
    return () => {
      window.removeEventListener('resize', updateCoords);
      window.removeEventListener('scroll', updateCoords, true);
    };
  }, [open, updateCoords]);

  useEffect(() => {
    if (!open) return;
    setViewIso(value || max || min || todayIso || '');
  }, [open, value, max, min, todayIso]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const monthGrid = useMemo(() => (viewIso ? monthGridBoundsFor(viewIso) : null), [viewIso]);

  const pick = (iso: string) => {
    if (!inIsoRange(iso, min, max)) return;
    onChange(iso);
    setOpen(false);
  };

  const host = surfaceContainer ?? (typeof document !== 'undefined' ? document.body : null);

  const panel =
    open && host && coords && monthGrid
      ? createPortal(
          <>
            <button
              type="button"
              className={styles.backdrop}
              aria-label="Cerrar calendario"
              onClick={() => setOpen(false)}
            />
            <div
              className={styles.panel}
              role="dialog"
              aria-modal="true"
              aria-label="Elegir fecha"
              style={{ top: coords.top, left: coords.left }}
            >
              <div className={styles.bar}>
                <span className={styles.monthLabel}>{formatMonthYearUpper(viewIso)}</span>
                <div className={styles.controls}>
                  <button
                    type="button"
                    className={styles.iconBtn}
                    aria-label="Mes anterior"
                    onClick={() => setViewIso((cur) => shiftMonthIso(cur, -1))}
                  >
                    <ChevronLeft size={18} aria-hidden="true" />
                  </button>
                  {todayIso ? (
                    <button
                      type="button"
                      className={styles.todayBtn}
                      onClick={() => {
                        if (inIsoRange(todayIso, min, max)) pick(todayIso);
                        else setViewIso(todayIso);
                      }}
                    >
                      Hoy
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className={styles.iconBtn}
                    aria-label="Mes siguiente"
                    onClick={() => setViewIso((cur) => shiftMonthIso(cur, 1))}
                  >
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </div>
              </div>
              <div className={styles.weekLabels} aria-hidden="true">
                {WEEKDAYS_SHORT.map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </div>
              <div className={styles.grid} role="group" aria-label="Días del mes">
                {monthGrid.days.map((cell) => {
                  const disabled = !inIsoRange(cell.iso, min, max);
                  const selected = cell.iso === value;
                  const isToday = todayIso != null && cell.iso === todayIso;
                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      className={`${styles.day} ${!cell.inMonth ? styles.dayMuted : ''} ${selected ? styles.daySelected : ''} ${isToday ? styles.dayToday : ''}`}
                      aria-pressed={selected}
                      aria-current={isToday ? 'date' : undefined}
                      aria-label={longCivilDay(cell.iso)}
                      disabled={disabled}
                      onClick={() => pick(cell.iso)}
                    >
                      {cell.dayNum}
                    </button>
                  );
                })}
              </div>
            </div>
          </>,
          host,
        )
      : null;

  return (
    <div className={styles.wrap}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className={styles.trigger}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-labelledby={ariaLabelledBy}
        onClick={() => setOpen((cur) => !cur)}
      >
        <span className={value ? undefined : styles.triggerPlaceholder}>
          {value ? formatDisplayIso(value) : placeholder}
        </span>
        <ChevronDown size={18} aria-hidden="true" className={open ? styles.chevronOpen : styles.chevron} />
      </button>
      {panel}
    </div>
  );
}