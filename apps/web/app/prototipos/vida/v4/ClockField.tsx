'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';
import { useSurfaceContainer } from '@/components/ui/surface';
import { DAY_LABEL, DAY_SHORT, WEEKDAYS } from './model';
import { CompactClock } from '@/app/prototipos/experiencia/components/TimeControls';
import styles from './Fundacion.module.css';

const STEPS = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];
const HOUR_OPTIONS = Array.from({ length: 25 }, (_, index) => index);

/**
 * Portal-anchored duration picker (hours + minutes) with trigger-matched width, dynamic viewport
 * max-height + scroll, full keyboard navigation (Arrow/Home/End/Enter/Escape), outside click close,
 * modal surface-container integration, and focus restoration.
 */
export function DurationParts({
  label,
  minutes,
  onChange,
  maxHours = 24,
}: {
  label: string;
  minutes: number;
  onChange: (minutes: number) => void;
  maxHours?: number;
}) {
  const surfaceContainer = useSurfaceContainer();
  const hours = Math.floor(Math.max(0, minutes) / 60);
  const mins = Math.max(0, minutes) % 60;
  const cappedHours = Math.min(hours, maxHours);
  const minuteOptions =
    cappedHours >= maxHours
      ? ['00']
      : STEPS.includes(String(mins).padStart(2, '0'))
        ? STEPS
        : [...STEPS, String(mins).padStart(2, '0')].sort();
  const validHours = HOUR_OPTIONS.filter((h) => h <= maxHours);

  const [openPart, setOpenPart] = useState<'hours' | 'minutes' | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);
  const hBtnRef = useRef<HTMLButtonElement>(null);
  const mBtnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  const closeAndRestore = useCallback((part: 'hours' | 'minutes' | null) => {
    setOpenPart(null);
    setCoords(null);
    if (part === 'hours') window.requestAnimationFrame(() => hBtnRef.current?.focus({ preventScroll: true }));
    else if (part === 'minutes') window.requestAnimationFrame(() => mBtnRef.current?.focus({ preventScroll: true }));
  }, []);

  const reposition = useCallback(() => {
    if (!openPart) return;
    const trig = openPart === 'hours' ? hBtnRef.current : mBtnRef.current;
    if (!trig) return;
    const rect = trig.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const popW = Math.min(vw - 20, Math.max(Math.round(rect.width), 268));
    const idealH = openPart === 'hours' ? 320 : 196;
    const spaceBelow = vh - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openAbove = spaceBelow < Math.min(idealH, 210) && spaceAbove > spaceBelow;
    const availH = Math.max(140, openAbove ? spaceAbove - 6 : spaceBelow - 6);
    const maxHeight = Math.min(idealH, availH, vh - 24);
    const rawTop = openAbove ? rect.top - maxHeight - 6 : rect.bottom + 6;
    const top = Math.max(10, Math.min(vh - maxHeight - 10, rawTop));
    const left = Math.max(10, Math.min(vw - popW - 10, rect.left));
    setCoords({ top, left, width: popW, maxHeight });
  }, [openPart]);

  useLayoutEffect(() => {
    if (!openPart) return;
    reposition();
  }, [openPart, reposition]);

  useEffect(() => {
    if (!openPart || !coords) return;
    window.requestAnimationFrame(() => {
      const selected = popRef.current?.querySelector<HTMLButtonElement>('[role="option"][aria-selected="true"]');
      const first = popRef.current?.querySelector<HTMLButtonElement>('[role="option"]');
      (selected ?? first)?.focus({ preventScroll: true });
    });
  }, [openPart, Boolean(coords)]);

  useEffect(() => {
    if (!openPart) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeAndRestore(openPart);
        return;
      }
      const pop = popRef.current;
      if (!pop || !pop.contains(document.activeElement)) return;
      const options = Array.from(pop.querySelectorAll<HTMLButtonElement>('[role="option"]'));
      if (!options.length) return;
      const idx = options.indexOf(document.activeElement as HTMLButtonElement);
      const cols = 4;
      let nextIdx = -1;
      if (e.key === 'ArrowRight') nextIdx = Math.min(options.length - 1, idx + 1);
      else if (e.key === 'ArrowLeft') nextIdx = Math.max(0, idx - 1);
      else if (e.key === 'ArrowDown') nextIdx = Math.min(options.length - 1, idx + cols);
      else if (e.key === 'ArrowUp') nextIdx = Math.max(0, idx - cols);
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = options.length - 1;
      if (nextIdx >= 0) {
        e.preventDefault();
        e.stopPropagation();
        options[nextIdx]?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (popRef.current?.contains(target) || hBtnRef.current?.contains(target) || mBtnRef.current?.contains(target)) {
        return;
      }
      setOpenPart(null);
      setCoords(null);
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('scroll', reposition, true);
      window.removeEventListener('resize', reposition);
    };
  }, [openPart, closeAndRestore, reposition]);

  const portalTarget = typeof document !== 'undefined' ? (surfaceContainer ?? document.body) : null;

  return (
    <div className={styles.clockField}>
      <span className={styles.clockLabel}>{label}</span>
      <div className={styles.clockPair}>
        <button
          ref={hBtnRef}
          type="button"
          aria-label={`${label}, horas`}
          aria-haspopup="listbox"
          aria-expanded={openPart === 'hours'}
          className={styles.clockSelect}
          style={{
            minHeight: 44,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 12px',
          }}
          onClick={() => setOpenPart((cur) => (cur === 'hours' ? null : 'hours'))}
        >
          <span>{`${cappedHours} h`}</span>
          <ChevronDown size={15} aria-hidden="true" style={{ opacity: 0.65 }} />
        </button>
        <button
          ref={mBtnRef}
          type="button"
          aria-label={`${label}, minutos`}
          aria-haspopup="listbox"
          aria-expanded={openPart === 'minutes'}
          className={styles.clockSelect}
          style={{
            minHeight: 44,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 12px',
          }}
          onClick={() => setOpenPart((cur) => (cur === 'minutes' ? null : 'minutes'))}
        >
          <span>{`${cappedHours >= maxHours ? 0 : mins} min`}</span>
          <ChevronDown size={15} aria-hidden="true" style={{ opacity: 0.65 }} />
        </button>
      </div>

      {openPart && coords && portalTarget
        ? createPortal(
            <div
              ref={popRef}
              role="listbox"
              aria-label={openPart === 'hours' ? `${label}, elegir horas` : `${label}, elegir minutos`}
              data-duration-popover="open"
              style={{
                position: 'fixed',
                top: `${coords.top}px`,
                left: `${coords.left}px`,
                width: `${coords.width}px`,
                maxHeight: `${coords.maxHeight}px`,
                zIndex: 170,
                padding: 10,
                borderRadius: 14,
                border: '1px solid rgba(221, 184, 120, 0.34)',
                background: '#17191f',
                boxShadow: '0 18px 42px rgba(0, 0, 0, 0.68)',
                color: '#f3f1ed',
                overflowY: 'auto',
                overscrollBehavior: 'contain',
              }}
            >
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#ddb878', padding: '2px 4px 8px' }}>
                {openPart === 'hours' ? `${label} · Horas (0–${maxHours} h)` : `${label} · Minutos`}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 5 }}>
                {openPart === 'hours'
                  ? validHours.map((h) => {
                      const active = h === cappedHours;
                      return (
                        <button
                          key={h}
                          type="button"
                          role="option"
                          aria-selected={active}
                          style={{
                            minHeight: 40,
                            borderRadius: 8,
                            border: active ? '1px solid #ddb878' : '1px solid rgba(255,255,255,0.08)',
                            background: active ? 'rgba(221,184,120,0.22)' : '#101216',
                            color: active ? '#f8e5bf' : '#f3f1ed',
                            fontSize: 14,
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                          onClick={() => {
                            const nextMins = h >= maxHours ? 0 : mins;
                            onChange(h * 60 + nextMins);
                            closeAndRestore('hours');
                          }}
                        >
                          {`${h} h`}
                        </button>
                      );
                    })
                  : minuteOptions.map((step) => {
                      const num = Number(step);
                      const active = num === (cappedHours >= maxHours ? 0 : mins);
                      return (
                        <button
                          key={step}
                          type="button"
                          role="option"
                          aria-selected={active}
                          style={{
                            minHeight: 40,
                            borderRadius: 8,
                            border: active ? '1px solid #ddb878' : '1px solid rgba(255,255,255,0.08)',
                            background: active ? 'rgba(221,184,120,0.22)' : '#101216',
                            color: active ? '#f8e5bf' : '#f3f1ed',
                            fontSize: 14,
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                          onClick={() => {
                            onChange(cappedHours * 60 + num);
                            closeAndRestore('minutes');
                          }}
                        >
                          {`${num} min`}
                        </button>
                      );
                    })}
              </div>
            </div>,
            portalTarget,
          )
        : null}
    </div>
  );
}

/** Shared portal-anchored 24h clock control across Foundation, LineSheet, and SessionEditor. */
export function ClockField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return <CompactClock label={label} value={value} onChange={onChange} />;
}

export function DayPresets({ days, onChange }: { days: number[]; onChange: (days: number[]) => void }) {
  const all = days.length === 7;
  const weekdays = days.length === 5 && days.every((day) => day <= 5);
  const weekend = days.length === 2 && days.includes(6) && days.includes(7);

  return (
    <div className={styles.presets} role="group" aria-label="Atajos de días">
      <button type="button" aria-pressed={all} onClick={() => onChange([...WEEKDAYS])}>
        Todos
      </button>
      <button type="button" aria-pressed={weekdays} onClick={() => onChange([1, 2, 3, 4, 5])}>
        Lun a vie
      </button>
      <button type="button" aria-pressed={weekend} onClick={() => onChange([6, 7])}>
        Fin de semana
      </button>
      <span className={styles.srOnly}>{days.map((day) => DAY_LABEL[day]).join(', ') || DAY_SHORT[1]}</span>
    </div>
  );
}

export function DayPicker({
  days,
  onChange,
  label = 'Días',
}: {
  days: number[];
  onChange: (days: number[]) => void;
  label?: string;
}) {
  return (
    <div className={styles.weekdays} role="group" aria-label={label}>
      {WEEKDAYS.map((day) => {
        const on = days.includes(day);
        return (
          <button
            key={day}
            type="button"
            className={on ? styles.dayOn : styles.day}
            aria-pressed={on}
            aria-label={DAY_LABEL[day]}
            onClick={() => onChange(on ? days.filter((item) => item !== day) : [...days, day].sort())}
          >
            {DAY_SHORT[day]}
          </button>
        );
      })}
    </div>
  );
}
