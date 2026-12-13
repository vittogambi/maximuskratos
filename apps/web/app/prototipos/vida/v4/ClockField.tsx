'use client';

import { DAY_LABEL, DAY_SHORT, WEEKDAYS } from './model';
import { parseClock } from './time';
import styles from './Fundacion.module.css';

const HOURS = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, '0'));
const STEPS = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];

const HOUR_OPTIONS = Array.from({ length: 25 }, (_, index) => index);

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
  const hours = Math.floor(Math.max(0, minutes) / 60);
  const mins = Math.max(0, minutes) % 60;
  const cappedHours = Math.min(hours, maxHours);
  const minuteOptions =
    cappedHours >= maxHours
      ? ['00']
      : STEPS.includes(String(mins).padStart(2, '0'))
        ? STEPS
        : [...STEPS, String(mins).padStart(2, '0')].sort();

  return (
    <div className={styles.clockField}>
      <span className={styles.clockLabel}>{label}</span>
      <div className={styles.clockPair}>
        <select
          aria-label={`${label}, horas`}
          className={styles.clockSelect}
          value={String(cappedHours)}
          onChange={(event) => {
            const nextHours = Number(event.target.value);
            const nextMins = nextHours >= maxHours ? 0 : mins;
            onChange(nextHours * 60 + nextMins);
          }}
        >
          {HOUR_OPTIONS.filter((hour) => hour <= maxHours).map((hour) => (
            <option key={hour} value={hour}>
              {hour} h
            </option>
          ))}
        </select>
        <select
          aria-label={`${label}, minutos`}
          className={styles.clockSelect}
          value={cappedHours >= maxHours ? '0' : String(mins)}
          onChange={(event) => onChange(cappedHours * 60 + Number(event.target.value))}
        >
          {minuteOptions.map((step) => (
            <option key={step} value={Number(step)}>
              {Number(step)} min
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

export function ClockField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const parsed = parseClock(value);
  const hours = parsed === null ? '' : String(Math.floor(parsed / 60)).padStart(2, '0');
  const minutes = parsed === null ? '' : String(parsed % 60).padStart(2, '0');
  const minuteOptions = minutes && STEPS.includes(minutes) ? STEPS : minutes ? [...STEPS, minutes].sort() : STEPS;

  function set(nextHours: string, nextMinutes: string) {
    if (!nextHours) {
      onChange('');
      return;
    }
    onChange(`${nextHours}:${nextMinutes || '00'}`);
  }

  return (
    <div className={styles.clockField}>
      <span className={styles.clockLabel}>{label}</span>
      <div className={styles.clockPair}>
        <select
          aria-label={`${label}, hora`}
          className={styles.clockSelect}
          value={hours}
          onChange={(event) => set(event.target.value, minutes)}
        >
          <option value="">—</option>
          {HOURS.map((hour) => (
            <option key={hour} value={hour}>
              {hour}
            </option>
          ))}
        </select>
        <span aria-hidden="true">:</span>
        <select
          aria-label={`${label}, minutos`}
          className={styles.clockSelect}
          value={minutes}
          onChange={(event) => set(hours, event.target.value)}
        >
          <option value="">—</option>
          {minuteOptions.map((step) => (
            <option key={step} value={step}>
              {step}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

export function DayPresets({ days, onChange }: { days: number[]; onChange: (days: number[]) => void }) {
  const all = days.length === 7;
  const weekdays = days.length === 5 && days.every((day) => day <= 5);
  const weekend = days.length === 2 && days.includes(6) && days.includes(7);
  return (
    <div className={styles.presets} role="group" aria-label="Ayudas de días">
      <button type="button" className={all ? styles.modeOn : styles.mode} onClick={() => onChange([1, 2, 3, 4, 5, 6, 7])}>
        Todos los días
      </button>
      <button type="button" className={weekdays ? styles.modeOn : styles.mode} onClick={() => onChange([1, 2, 3, 4, 5])}>
        Lunes a viernes
      </button>
      <button type="button" className={weekend ? styles.modeOn : styles.mode} onClick={() => onChange([6, 7])}>
        Fin de semana
      </button>
    </div>
  );
}

export function DayPicker({ days, onChange }: { days: number[]; onChange: (days: number[]) => void }) {
  return (
    <div className={styles.weekdays} role="group" aria-label="Días">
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
