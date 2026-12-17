'use client';

import type { ReactNode } from 'react';
import { Button, TextField } from '@/components/ui';
import styles from './admin.module.css';

type AdminToolbarProps = {
  search: string;
  onSearchChange: (value: string) => void;
  placeholder?: string;
  children?: ReactNode;
};

export function AdminToolbar({
  search,
  onSearchChange,
  placeholder = 'Buscar…',
  children,
}: AdminToolbarProps) {
  return (
    <div className="admin-toolbar">
      <TextField
        className={styles.search}
        label={placeholder}
        hideLabel
        type="search"
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder={placeholder}
      />
      {children ? <div className="admin-toolbar__actions">{children}</div> : null}
    </div>
  );
}

type AdminFilterChipProps = {
  label: string;
  active: boolean;
  onClick: () => void;
};

export function AdminFilterChip({ label, active, onClick }: AdminFilterChipProps) {
  return (
    <Button aria-pressed={active} onClick={onClick}>
      {label}
    </Button>
  );
}
