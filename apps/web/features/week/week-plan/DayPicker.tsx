'use client';

import { daysSummary } from '@/lib/life/week-agenda';
import { Button } from '@/components/ui/Button';
import styles from './WeekPlan.module.css';

const DAY_NAMES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

const PRESETS: { label: string; days: number[] }[] = [
  { label: 'Lunes a viernes', days: [1, 2, 3, 4, 5] },
  { label: 'Todos los días', days: [1, 2, 3, 4, 5, 6, 7] },
];

type Props = {
  id: string;
  legend: string;
  days: number[];
  onChange: (days: number[]) => void;
  error?: string | null;
  presets?: boolean;
  emptySelectionHint?: string;
};

export function DayPicker({ id, legend, days, onChange, error, presets = false, emptySelectionHint = 'Ningún día elegido.' }: Props) {
  const toggle = (day: number) => {
    onChange(days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b));
  };
  const errorId = `${id}-error`;
  const nowId = `${id}-now`;

  return (
    <fieldset className={styles.fieldset} aria-describedby={error ? `${errorId} ${nowId}` : nowId}>
      <legend className={styles.legend}>{legend}</legend>
      <div className={styles.days}>
        {DAY_NAMES.map((name, index) => {
          const day = index + 1;
          return (
            <Button
              key={day}
              className={styles.day}
              aria-pressed={days.includes(day)}
              aria-label={name}
              onClick={() => toggle(day)}
            >
              {name.slice(0, 3)}
            </Button>
          );
        })}
      </div>
      {presets ? (
        <div className={styles.presets}>
          {PRESETS.map((preset) => (
            <Button key={preset.label} onClick={() => onChange(preset.days)}>
              {preset.label}
            </Button>
          ))}
        </div>
      ) : null}
      <p id={nowId} className="mk-wp-daypick__now" aria-live="polite">
        {days.length ? `Días elegidos: ${daysSummary(days)}` : emptySelectionHint}
      </p>
      {error ? <p id={errorId} className="mk-wp-error" role="alert">{error}</p> : null}
    </fieldset>
  );
}
