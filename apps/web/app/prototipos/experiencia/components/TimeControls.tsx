'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { DurationParts } from '@/app/prototipos/vida/v4/ClockField';
import { DAY_LABEL, DAY_SHORT, WEEKDAYS, type ActivityType } from '@/app/prototipos/vida/v4/model';
import { formatMinutes, parseClock } from '@/app/prototipos/vida/v4/time';
import { TypeMark, typeColor } from '@/app/prototipos/vida/v4/TypeMark';
import { AnimatedNumber, CollapseMotion } from '@/components/motion/MkMotion';
import { MK_SPRING_CHIP, MK_SPRING_TACTILE } from '@/components/motion/tokens';
import { spansNextDay } from '../experience-model';
import styles from './FoundationTokens.module.css';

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

/**
 * Coherent 24-hour time pill control (guarantees 24h format regardless of OS/browser locale,
 * avoiding AM/PM drift from native <input type="time"> while preserving >=44px touch targets,
 * >=16px font, keyboard navigation and full hour/minute precision).
 */
export function CompactClock({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const parsed = parseClock(value);
  const hh = parsed === null ? '' : String(Math.floor(parsed / 60)).padStart(2, '0');
  const mm = parsed === null ? '' : String(parsed % 60).padStart(2, '0');
  const minuteOptions = mm && MIN_STEPS.includes(mm) ? MIN_STEPS : mm ? [...MIN_STEPS, mm].sort() : MIN_STEPS;

  function update(nextH: string, nextM: string) {
    if (!nextH) {
      onChange('');
      return;
    }
    onChange(`${nextH}:${nextM || '00'}`);
  }

  return (
    <div className={styles.clockBox} role="group" aria-label={`${label}, formato 24 horas`}>
      <span className={styles.clockBoxLabel}>{label}</span>
      <div className={styles.clock24Pill}>
        <select
          className={styles.clock24Select}
          aria-label={`${label}, hora`}
          value={hh}
          onChange={(event) => update(event.target.value, mm)}
        >
          <option value="">--</option>
          {HOURS_24.map((hour) => (
            <option key={hour} value={hour}>
              {hour}
            </option>
          ))}
        </select>
        <span className={styles.clock24Colon} aria-hidden="true">:</span>
        <select
          className={styles.clock24Select}
          aria-label={`${label}, minutos`}
          value={mm}
          onChange={(event) => update(hh, event.target.value)}
        >
          <option value="">--</option>
          {minuteOptions.map((min) => (
            <option key={min} value={min}>
              {min}
            </option>
          ))}
        </select>
      </div>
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
