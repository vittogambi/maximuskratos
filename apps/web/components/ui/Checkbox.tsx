'use client';

import { Checkbox } from '@base-ui/react/checkbox';
import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';
import styles from './Checkbox.module.css';

type Props = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  name?: string;
  className?: string;
};

/** Checkbox whose whole row is the target; its text is the accessible name. */
export function CheckboxField({ checked, onCheckedChange, label, description, disabled, name, className }: Props) {
  return (
    <Checkbox.Root
      className={cn(styles.row, className)}
      checked={checked}
      disabled={disabled}
      name={name}
      onCheckedChange={(next) => onCheckedChange(next)}
      nativeButton
      render={<button type="button" />}
    >
      <span className={styles.box} aria-hidden="true">
        <Checkbox.Indicator keepMounted className={styles.mark}>
          <Check size={16} strokeWidth={3} />
        </Checkbox.Indicator>
      </span>
      <span className={styles.text}>
        <span>{label}</span>
        {description ? <span className={styles.description}>{description}</span> : null}
      </span>
    </Checkbox.Root>
  );
}
