'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';
import styles from './SegmentedControl.module.css';

export type SegmentOption = {
  value: string;
  label: ReactNode;
  disabled?: boolean;
};

type Props = {
  label: string;
  value: string | null;
  onChange: (value: string) => void;
  options: SegmentOption[];
  name?: string;
  className?: string;
};

/** Two to four short, exclusive options. The track width stays fixed when the selection changes. */
export function SegmentedControl({ label, value, onChange, options, name, className }: Props) {
  return (
    <div className={cn(styles.wrap, className)}>
      <span className={styles.label} id={name ? `${name}-label` : undefined}>{label}</span>
      <div
        className={styles.track}
        role="radiogroup"
        aria-labelledby={name ? `${name}-label` : undefined}
        aria-label={name ? undefined : label}
        style={{ gridTemplateColumns: `repeat(${Math.max(options.length, 1)}, minmax(0, 1fr))` }}
      >
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              name={name}
              aria-checked={selected}
              disabled={option.disabled}
              className={styles.option}
              onClick={() => onChange(option.value)}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
