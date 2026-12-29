'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { DurationParts } from '@/components/time/DurationParts';
import { DAY_LABEL, DAY_SHORT, WEEKDAYS, type ActivityType } from '@/lib/life/model';
import { formatMinutes, parseClock } from '@/lib/life/time';
import { TypeMark, typeColor } from '@/components/time/TypeMark';
import { AnimatedNumber, CollapseMotion } from '@/components/motion/MkMotion';
import { MK_SPRING_CHIP, MK_SPRING_TACTILE } from '@/components/motion/tokens';
import { useSurfaceContainer } from '@/components/ui/surface';
import { spansNextDay } from '@/lib/life/experience-model';
import styles from '@/components/time/FoundationTokens.module.css';

const HOURS_24 = Array.from({ length: 24 }, (_, idx) => String(idx).padStart(2, '0'));
const MIN_STEPS = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];

export function DaySelector({
  days,
  onToggle,
  onPreset,
  presets,
  ariaLabel = 'Días de la semana',
}: {
  days: number[];
  onToggle: (day: number) => void;
  onPreset?: (days: number[]) => void;
  presets?: { label: string; days: number[] }[];
  ariaLabel?: string;
}) {
  const same = (a: number[], b: number[]) =>
    a.length === b.length && [...a].sort().join(',') === [...b].sort().join(',');

  return (
    <div style={{ display: 'grid', gap: '8px' }}>
      {presets && onPreset ? (
        <div className={styles.dayPresets} role="group" aria-label="Atajos de días">
          {presets.map((preset) => {
            const on = same(days, preset.days);
            return (
              <button
                key={preset.label}
                type="button"
                className={on ? styles.presetChipOn : styles.presetChip}
                aria-pressed={on}
                onClick={() => onPreset(preset.days)}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      ) : null}
      <div className={styles.daysRow} role="group" aria-label={ariaLabel}>
        {WEEKDAYS.map((day) => {
          const on = days.includes(day);
          return (
            <button
              key={day}
              type="button"
              className={on ? styles.dayBtnOn : styles.dayBtn}
              aria-pressed={on}
              aria-label={DAY_LABEL[day]}
              onClick={() => onToggle(day)}
            >
              {DAY_SHORT[day]}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Digit entry for a 24h hour or minute. A single 3–9 (hour) or 6–9 (minute) commits immediately. */
export function nextClockDigits(
  part: 'hour' | 'minute',
  draft: string,
  key: string,
): { draft: string; commit: string | null; clear: boolean } {
  if (key === 'Backspace') {
    const next = draft.slice(0, -1);
    return { draft: next, commit: null, clear: next.length === 0 };
  }
  if (!/^\d$/.test(key)) return { draft, commit: null, clear: false };
  const buf = (draft + key).slice(-2);
  const instant = part === 'hour' ? 3 : 6;
  const max = part === 'hour' ? 23 : 59;
  if (buf.length === 1) {
    if (Number(buf) >= instant) return { draft: '', commit: buf.padStart(2, '0'), clear: false };
    return { draft: buf, commit: null, clear: false };
  }
  const value = Number(buf);
  if (value > max) {
    const last = key;
    if (Number(last) >= instant) return { draft: '', commit: last.padStart(2, '0'), clear: false };
    return { draft: last, commit: null, clear: false };
  }
  return { draft: '', commit: buf.padStart(2, '0'), clear: false };
}

/**
 * Coherent 24-hour time pill control with portal-anchored popover.
 * Anchors directly to the clicked hour/minute trigger via getBoundingClientRect(),
 * flips above/below viewport edges, updates on scroll/resize, closes on Escape or outside click,
 * and restores focus cleanly without native <select> OS mispositioning inside transforms/dialogs.
 */
export function CompactClock({
  label,
  value,
  onChange,
  appearance = 'default',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  appearance?: 'default' | 'field';
}) {
  const surfaceContainer = useSurfaceContainer();
  const parsed = parseClock(value);
  const hh = parsed === null ? '' : String(Math.floor(parsed / 60)).padStart(2, '0');
  const mm = parsed === null ? '' : String(parsed % 60).padStart(2, '0');
  const minuteOptions = mm && MIN_STEPS.includes(mm) ? MIN_STEPS : mm ? [...MIN_STEPS, mm].sort() : MIN_STEPS;

  const [openPart, setOpenPart] = useState<'hour' | 'minute' | null>(null);
  const [typed, setTyped] = useState<{ part: 'hour' | 'minute'; text: string } | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number; side: 'bottom' | 'top' } | null>(null);
  const hourBtnRef = useRef<HTMLButtonElement>(null);
  const minBtnRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  function update(nextH: string, nextM: string) {
    if (!nextH) {
      onChange('');
      return;
    }
    onChange(`${nextH}:${nextM || '00'}`);
  }

  function commitPart(part: 'hour' | 'minute', digits: string) {
    if (part === 'hour') update(digits, mm || '00');
    else update(hh || '00', digits);
  }

  function finishTyped(part: 'hour' | 'minute') {
    if (typed?.part !== part) return;
    if (typed.text.length === 1) {
      const max = part === 'hour' ? 23 : 59;
      const value = Number(typed.text);
      if (value <= max) commitPart(part, typed.text.padStart(2, '0'));
    }
    setTyped(null);
  }

  const closeAndRestore = useCallback((partToFocus: 'hour' | 'minute' | null) => {
    setOpenPart(null);
    setCoords(null);
    if (partToFocus === 'hour') {
      window.requestAnimationFrame(() => hourBtnRef.current?.focus({ preventScroll: true }));
    } else if (partToFocus === 'minute') {
      window.requestAnimationFrame(() => minBtnRef.current?.focus({ preventScroll: true }));
    }
  }, []);

  const onClockKey = useCallback(
    (event: { key: string; preventDefault: () => void; stopPropagation: () => void }, part: 'hour' | 'minute') => {
      const shown = part === 'hour' ? hh : mm;
      const base = typed?.part === part ? typed.text : event.key === 'Backspace' ? shown : '';
      const next = nextClockDigits(part, base, event.key);
      if (next.draft === base && next.commit === null && !next.clear) return;
      event.preventDefault();
      event.stopPropagation();
      if (next.clear) {
        setTyped(null);
        if (part === 'hour') onChange('');
        else if (hh) onChange(`${hh}:00`);
        return;
      }
      if (next.commit) {
        if (part === 'hour') onChange(`${next.commit}:${mm || '00'}`);
        else onChange(`${hh || '00'}:${next.commit}`);
        setTyped(null);
        closeAndRestore(part);
        return;
      }
      setTyped({ part, text: next.draft });
    },
    [typed, hh, mm, onChange, closeAndRestore],
  );

  const positionPopover = useCallback(() => {
    if (!openPart) return;
    const trigger = openPart === 'hour' ? hourBtnRef.current : minBtnRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const popWidth = openPart === 'hour' ? 248 : 220;
    const popHeight = openPart === 'hour' ? 296 : 168;
    const spaceBelow = window.innerHeight - rect.bottom;
    const side: 'bottom' | 'top' = spaceBelow < popHeight + 16 && rect.top > popHeight + 16 ? 'top' : 'bottom';
    const rawTop = side === 'bottom' ? rect.bottom + 6 : rect.top - popHeight - 6;
    const top = Math.max(10, Math.min(window.innerHeight - popHeight - 10, rawTop));
    const rawLeft = rect.left + rect.width / 2 - popWidth / 2;
    const left = Math.max(10, Math.min(window.innerWidth - popWidth - 10, rawLeft));
    setCoords({ top, left, side });
  }, [openPart]);

  useLayoutEffect(() => {
    if (!openPart) return;
    positionPopover();
  }, [openPart, positionPopover]);

  useEffect(() => {
    if (!openPart || !coords) return;
    window.requestAnimationFrame(() => {
      const selected = popoverRef.current?.querySelector<HTMLButtonElement>('[role="option"][aria-selected="true"]');
      const first = popoverRef.current?.querySelector<HTMLButtonElement>('[role="option"]');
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
      if (/^\d$/.test(e.key) || e.key === 'Backspace') {
        const target = e.target as Node | null;
        const inClock = Boolean(
          target &&
            (popoverRef.current?.contains(target) ||
              hourBtnRef.current?.contains(target) ||
              minBtnRef.current?.contains(target)),
        );
        if (inClock) {
          onClockKey(e, openPart);
          return;
        }
      }
      const pop = popoverRef.current;
      if (!pop || !pop.contains(document.activeElement)) return;
      const opts = Array.from(pop.querySelectorAll<HTMLButtonElement>('[role="option"]'));
      if (!opts.length) return;
      const idx = opts.indexOf(document.activeElement as HTMLButtonElement);
      const cols = 4;
      let nextIdx = -1;
      if (e.key === 'ArrowRight') nextIdx = Math.min(opts.length - 1, idx + 1);
      else if (e.key === 'ArrowLeft') nextIdx = Math.max(0, idx - 1);
      else if (e.key === 'ArrowDown') nextIdx = Math.min(opts.length - 1, idx + cols);
      else if (e.key === 'ArrowUp') nextIdx = Math.max(0, idx - cols);
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = opts.length - 1;
      if (nextIdx >= 0) {
        e.preventDefault();
        e.stopPropagation();
        opts[nextIdx]?.focus();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      if (hourBtnRef.current?.contains(target) || minBtnRef.current?.contains(target)) return;
      setOpenPart(null);
      setCoords(null);
    };
    const onReposition = () => positionPopover();
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('scroll', onReposition, true);
    window.addEventListener('resize', onReposition);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('scroll', onReposition, true);
      window.removeEventListener('resize', onReposition);
    };
  }, [openPart, closeAndRestore, positionPopover, onClockKey]);

  const options = openPart === 'hour' ? HOURS_24 : minuteOptions;
  const activeVal = openPart === 'hour' ? hh : mm;
  const hourShown = typed?.part === 'hour' ? typed.text || '--' : hh || '--';
  const minuteShown = typed?.part === 'minute' ? typed.text || '--' : mm || '--';

  const field = appearance === 'field';

  return (
    <div className={field ? styles.clockFieldBox : styles.clockBox} role="group" aria-label={`${label}, formato 24 horas`}>
      <span className={field ? styles.clockFieldLabel : styles.clockBoxLabel}>{label}</span>
      <div className={field ? styles.clockFieldPill : styles.clock24Pill}>
        <button
          ref={hourBtnRef}
          type="button"
          className={field ? styles.clockFieldSelect : styles.clock24Select}
          aria-label={`${label}, hora`}
          aria-haspopup="listbox"
          aria-expanded={openPart === 'hour'}
          data-clock-trigger="hour"
          onKeyDown={(event) => onClockKey(event, 'hour')}
          onBlur={() => finishTyped('hour')}
          onClick={() => setOpenPart((cur) => (cur === 'hour' ? null : 'hour'))}
        >
          {hourShown}
        </button>
        <span className={field ? styles.clockFieldColon : styles.clock24Colon} aria-hidden="true">:</span>
        <button
          ref={minBtnRef}
          type="button"
          className={field ? styles.clockFieldSelect : styles.clock24Select}
          aria-label={`${label}, minutos`}
          aria-haspopup="listbox"
          aria-expanded={openPart === 'minute'}
          data-clock-trigger="minute"
          onKeyDown={(event) => onClockKey(event, 'minute')}
          onBlur={() => finishTyped('minute')}
          onClick={() => setOpenPart((cur) => (cur === 'minute' ? null : 'minute'))}
        >
          {minuteShown}
        </button>
      </div>

      {openPart && coords && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={popoverRef}
              role="listbox"
              aria-label={openPart === 'hour' ? `${label}, elegir hora` : `${label}, elegir minutos`}
              data-clock-popover="open"
              data-anchor-side={coords.side}
              className={styles.clockPopover}
              style={{
                top: `${coords.top}px`,
                left: `${coords.left}px`,
                width: openPart === 'hour' ? '248px' : '220px',
              }}
            >
              <div className={styles.clockPopoverHead}>
                <span>{openPart === 'hour' ? `${label} · Hora (24 h)` : `${label} · Minutos`}</span>
              </div>
              <div className={styles.clockPopoverGrid}>
                {options.map((opt) => {
                  const selected = opt === activeVal;
                  return (
                    <button
                      key={opt}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={`${styles.clockPopoverOpt} ${selected ? styles.clockPopoverOptOn : ''}`}
                      onClick={() => {
                        if (openPart === 'hour') {
                          update(opt, mm || '00');
                        } else {
                          update(hh || '00', opt);
                        }
                        closeAndRestore(openPart);
                      }}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>,
            surfaceContainer ?? document.body,
          )
        : null}
    </div>
  );
}

export function NightIntervalBar({
  start,
  end,
  minutes,
}: {
  start: string;
  end: string;
  minutes: number;
}) {
  const startMin = parseClock(start);
  const endMin = parseClock(end);
  const valid = startMin !== null && endMin !== null && minutes > 0;
  const overnight = valid && spansNextDay(start, end);

  return (
    <div className={styles.nightVisual}>
      <div
        className={styles.nightTrack}
        role="img"
        aria-label={
          valid
            ? overnight
              ? `Intervalo de ${start} a ${end} del día siguiente, ${formatMinutes(minutes)}`
              : `Intervalo de ${start} a ${end}, ${formatMinutes(minutes)}`
            : 'Intervalo sin configurar'
        }
      >
        {valid && overnight ? (
          <>
            <i
              className={styles.nightFill}
              style={{ left: `${(startMin / 1440) * 100}%`, width: `${((1440 - startMin) / 1440) * 100}%` }}
            />
            {endMin > 0 ? (
              <i
                className={styles.nightFill}
                style={{ left: '0%', width: `${(endMin / 1440) * 100}%` }}
              />
            ) : null}
          </>
        ) : valid ? (
          <i
            className={styles.nightFill}
            style={{ left: `${(startMin / 1440) * 100}%`, width: `${(minutes / 1440) * 100}%` }}
          />
        ) : null}
      </div>
      <div className={styles.nightAxis} aria-hidden="true">
        <span>00:00</span>
        <span>06:00</span>
        <span>12:00</span>
        <span>18:00</span>
        <span>24:00</span>
      </div>
    </div>
  );
}

export function FrequencyCounter({
  times,
  singular,
  plural,
  type,
  catalogKey,
  onChange,
  min = 1,
  max = 21,
}: {
  times: number;
  singular: string;
  plural: string;
  type: ActivityType;
  catalogKey?: string | null;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
}) {
  const color = typeColor(type);
  const pipCount = Math.min(times, 7);
  const reduced = useReducedMotion();

  return (
    <div
      className={styles.stepperCard}
      style={{
        background: `radial-gradient(110% 100% at 50% 0%, color-mix(in srgb, ${color} 16%, transparent) 0%, transparent 72%), var(--v3-surface)`,
        borderColor: `color-mix(in srgb, ${color} 26%, rgba(255, 255, 255, 0.08))`,
      }}
    >
      <div className={styles.stepperControls}>
        <motion.button
          type="button"
          className={styles.stepBtn}
          aria-label="Menos veces"
          disabled={times <= min}
          whileTap={reduced || times <= min ? undefined : { scale: 0.92 }}
          transition={MK_SPRING_TACTILE}
          onClick={() => onChange(Math.max(min, times - 1))}
        >
          −
        </motion.button>
        <strong className={styles.stepValue}>
          <AnimatedNumber value={times} durationMs={260} />
        </strong>
        <motion.button
          type="button"
          className={styles.stepBtn}
          aria-label="Más veces"
          disabled={times >= max}
          whileTap={reduced || times >= max ? undefined : { scale: 0.92 }}
          transition={MK_SPRING_TACTILE}
          onClick={() => onChange(Math.min(max, times + 1))}
        >
          +
        </motion.button>
      </div>
      <span className={styles.stepCaption}>{times === 1 ? singular : plural}</span>
      <div className={styles.pipRow} aria-hidden="true">
        <AnimatePresence initial={false}>
          {Array.from({ length: pipCount }, (_, index) => (
            <motion.span
              key={index}
              className={styles.pip}
              initial={reduced ? { opacity: 1 } : { opacity: 0, scale: 0.55 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.55 }}
              transition={reduced ? { duration: 0.01 } : MK_SPRING_CHIP}
              style={{
                background: `color-mix(in srgb, ${color} 20%, transparent)`,
                border: `1px solid color-mix(in srgb, ${color} 32%, transparent)`,
                color,
              }}
            >
              <TypeMark type={type} catalogKey={catalogKey} size={13} />
            </motion.span>
          ))}
        </AnimatePresence>
        {times > 7 ? (
          <span className={styles.stepCaption} style={{ alignSelf: 'center', marginLeft: '4px' }}>
            +{times - 7}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function DurationPillsEditor({
  label,
  minutes,
  presets,
  maxHours = 24,
  onChange,
}: {
  label: string;
  minutes: number;
  presets: number[];
  maxHours?: number;
  onChange: (minutes: number) => void;
}) {
  const isPreset = presets.includes(minutes);
  const [customOpen, setCustomOpen] = useState(minutes > 0 && !isPreset);

  return (
    <div style={{ display: 'grid', gap: '8px' }}>
      <div className={styles.rowHead}>
        <p className={styles.sectionTitle}>{label}</p>
        <button
          type="button"
          className={styles.inlineToggleBtn}
          aria-expanded={customOpen}
          onClick={() => setCustomOpen((value) => !value)}
        >
          {customOpen ? 'Ocultar exacta' : 'Otra duración'}
          {customOpen ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
        </button>
      </div>
      <div className={styles.pillGrid} role="group" aria-label={label}>
        {presets.map((value) => {
          const on = minutes === value;
          return (
            <button
              key={value}
              type="button"
              className={on ? styles.pillBtnOn : styles.pillBtn}
              aria-pressed={on}
              onClick={() => onChange(value)}
            >
              {formatMinutes(value)}
            </button>
          );
        })}
      </div>
      <CollapseMotion open={customOpen}>
        <div className={`${styles.panel} ${styles.panelCompact}`}>
          <DurationParts label={label} minutes={minutes} onChange={onChange} maxHours={maxHours} />
        </div>
      </CollapseMotion>
    </div>
  );
}
