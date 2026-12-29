'use client';

import { ChevronRight } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';
import styles from './SelectionRow.module.css';

type Props = {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  accessory?: ReactNode;
  selected?: boolean;
  disabled?: boolean;
  /** Shows a trailing chevron when the row opens another step. */
  navigate?: boolean;
  onSelect?: () => void;
  className?: string;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'title' | 'onSelect' | 'children'>;

/** Continuous list of selection rows. Hairlines separate items; rows have no individual chrome. */
export function SelectionList({
  label,
  children,
  className,
}: {
  label?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <ul className={cn(styles.list, className)} aria-label={label}>
      {children}
    </ul>
  );
}

/**
 * One selectable row: icon, title, optional secondary text, optional accessory.
 * Clicking selects or navigates. It does not persist data.
 */
export function SelectionRow({
  title,
  description,
  icon,
  accessory,
  selected = false,
  disabled = false,
  navigate = false,
  onSelect,
  className,
  type = 'button',
  ...rest
}: Props) {
  const trailing = accessory ?? (navigate ? <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" /> : null);
  return (
    <li className={styles.item}>
      <button
        {...rest}
        type={type}
        className={cn(styles.row, className)}
        disabled={disabled}
        aria-pressed={selected || undefined}
        onClick={onSelect}
      >
        {icon ? <span className={styles.icon}>{icon}</span> : null}
        <span className={styles.copy}>
          <span className={styles.title}>{title}</span>
          {description ? <span className={styles.description}>{description}</span> : null}
        </span>
        {trailing ? <span className={styles.accessory}>{trailing}</span> : null}
      </button>
    </li>
  );
}
