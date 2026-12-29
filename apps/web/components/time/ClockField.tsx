'use client';

import { CompactClock } from '@/components/time/TimeControls';
import { DAY_LABEL, DAY_SHORT, WEEKDAYS } from '@/lib/life/model';
import styles from '@/components/time/Fundacion.module.css';

export { DurationParts } from '@/components/time/DurationParts';

/** Shared portal-anchored 24h clock control across Foundation, LineSheet, and SessionEditor. */
export function ClockField({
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
  return <CompactClock label={label} value={value} onChange={onChange} appearance={appearance} />;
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
