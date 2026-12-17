'use client';

import styles from './TimeField.module.css';

type Props = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  describedBy?: string;
};

function normalize(raw: string): string {
  const match = /^(\d{2}):(\d{2})/.exec(raw);
  return match ? `${match[1]}:${match[2]}` : '';
}

/** Native time field. The draft updates as soon as the clock is complete. */
export function TimeField({ label, value, onChange, invalid, describedBy }: Props) {
  const display = /^\d{2}:\d{2}/.test(value) ? value.slice(0, 5) : '';
  return (
    <label className={styles.field}>
      <span className={styles.label}>{label}</span>
      <input
        type="time"
        className={styles.input}
        value={display}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(event) => onChange(normalize(event.target.value))}
      />
    </label>
  );
}
