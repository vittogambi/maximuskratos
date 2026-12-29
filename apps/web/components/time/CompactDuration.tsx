'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { formatMinutes } from '@/lib/life/time';
import styles from './CompactDuration.module.css';

const PRESETS = [15, 30, 45, 60, 90, 120, 180];

export function CompactDuration({
  label,
  minutes,
  onChange,
  maxMinutes = 1440,
}: {
  label: string;
  minutes: number;
  onChange: (minutes: number) => void;
  maxMinutes?: number;
}) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(String(minutes));

  useEffect(() => {
    setCustom(String(minutes));
  }, [minutes]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  function commitCustom() {
    const parsed = Number(custom);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > maxMinutes) {
      setCustom(String(minutes));
      return;
    }
    onChange(parsed);
    setOpen(false);
  }

  return (
    <div className={styles.field} ref={rootRef}>
      <span className={styles.label}>{label}</span>
      <button
        type="button"
        className={styles.trigger}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((current) => !current)}
      >
        {formatMinutes(minutes)}
      </button>
      {open ? (
        <div className={styles.panel} id={listId} role="listbox" aria-label={label}>
          <div className={styles.presets}>
            {PRESETS.filter((item) => item <= maxMinutes).map((item) => (
              <button
                key={item}
                type="button"
                role="option"
                aria-selected={item === minutes}
                className={item === minutes ? styles.presetOn : styles.preset}
                onClick={() => {
                  onChange(item);
                  setOpen(false);
                }}
              >
                {formatMinutes(item)}
              </button>
            ))}
          </div>
          <label className={styles.custom}>
            <span>Minutos</span>
            <input
              value={custom}
              inputMode="numeric"
              aria-label={`${label}, minutos`}
              onChange={(event) => setCustom(event.target.value.replace(/[^\d]/g, ''))}
              onBlur={commitCustom}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  commitCustom();
                }
              }}
            />
          </label>
        </div>
      ) : null}
    </div>
  );
}
