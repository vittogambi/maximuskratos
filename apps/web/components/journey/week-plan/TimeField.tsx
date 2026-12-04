'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import styles from './TimeField.module.css';

type Props = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  describedBy?: string;
};

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function split(value: string): { hour: number; minute: number } {
  const match = /^(\d{2}):(\d{2})/.exec(value);
  if (!match) return { hour: 9, minute: 0 };
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return {
    hour: hour >= 0 && hour <= 23 ? hour : 9,
    minute: minute >= 0 && minute <= 59 ? minute : 0,
  };
}

export function TimeField({ label, value, onChange, invalid, describedBy }: Props) {
  const [open, setOpen] = useState(false);
  const [hour, setHour] = useState(() => split(value).hour);
  const [minute, setMinute] = useState(() => split(value).minute);
  const fieldRef = useRef<HTMLDivElement>(null);
  const hourRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const display = /^\d{2}:\d{2}/.test(value) ? value.slice(0, 5) : '--:--';

  useEffect(() => {
    if (!open) return;
    const next = split(value);
    setHour(next.hour);
    setMinute(next.minute);
    const frame = requestAnimationFrame(() => {
      const button = hourRef.current;
      const col = button?.parentElement;
      if (button && col) {
        col.scrollTop = button.offsetTop - col.clientHeight / 2 + button.clientHeight / 2;
      }
      const field = fieldRef.current;
      const body = field?.closest('[data-editor-body]');
      if (field && body instanceof HTMLElement) {
        const fieldBottom = field.offsetTop + field.offsetHeight;
        const limit = body.scrollTop + body.clientHeight;
        if (fieldBottom > limit - 8) body.scrollTop += fieldBottom - limit + 12;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [open, value]);

  return (
    <div ref={fieldRef} className={styles.field}>
      <button
        type="button"
        className={styles.trigger}
        aria-expanded={open}
        aria-controls={panelId}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onClick={() => setOpen((current) => !current)}
      >
        <span className={styles.label}>{label}</span>
        <span className={styles.value}>{display}</span>
      </button>
      {open ? (
        <div className={styles.wheel} id={panelId} role="group" aria-label={label}>
          <div className={styles.cols}>
            <div className={styles.col}>
              {Array.from({ length: 24 }, (_, n) => (
                <button
                  key={n}
                  ref={n === hour ? hourRef : undefined}
                  type="button"
                  className={styles.option}
                  aria-pressed={n === hour}
                  aria-label={`Hora ${pad(n)}`}
                  onClick={() => setHour(n)}
                >
                  {pad(n)}
                </button>
              ))}
            </div>
            <div className={styles.col}>
              {Array.from({ length: 60 }, (_, n) => (
                <button
                  key={n}
                  type="button"
                  className={styles.option}
                  aria-pressed={n === minute}
                  aria-label={`Minuto ${pad(n)}`}
                  onClick={() => setMinute(n)}
                >
                  {pad(n)}
                </button>
              ))}
            </div>
          </div>
          <Button
            block
            onClick={() => {
              onChange(`${pad(hour)}:${pad(minute)}`);
              setOpen(false);
            }}
          >
            Usar esta hora
          </Button>
        </div>
      ) : null}
    </div>
  );
}
