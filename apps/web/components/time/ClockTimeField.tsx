'use client';

import { useEffect, useState } from 'react';
import { parseClock } from '@/lib/life/time';
import styles from './ClockTimeField.module.css';

function normalizeClock(raw: string): string | null {
  const trimmed = raw.trim();
  if (parseClock(trimmed) !== null) return trimmed;
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 3 || digits.length === 4) {
    const padded = digits.padStart(4, '0');
    const next = `${padded.slice(0, 2)}:${padded.slice(2)}`;
    return parseClock(next) !== null ? next : null;
  }
  if (digits.length === 1 || digits.length === 2) {
    const hour = Number(digits);
    if (hour >= 0 && hour <= 23) return `${String(hour).padStart(2, '0')}:00`;
  }
  return null;
}

export function ClockTimeField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [text, setText] = useState(value);

  useEffect(() => {
    setText(value);
  }, [value]);

  function commit() {
    const next = normalizeClock(text);
    if (!next) {
      setText(value);
      return;
    }
    setText(next);
    if (next !== value) onChange(next);
  }

  return (
    <label className={styles.field}>
      <span className={styles.label}>{label}</span>
      <input
        className={styles.input}
        value={text}
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        aria-label={label}
        placeholder="19:00"
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            commit();
          }
        }}
      />
    </label>
  );
}
