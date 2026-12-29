'use client';

import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';
import styles from './ScopeTabBar.module.css';

type ScopeTabBarProps = {
  label: string;
  children: ReactNode;
  className?: string;
};

/** Centered two-option tab track for section shells (Mi vida, Semana). */
export function ScopeTabBar({ label, children, className, ...rest }: ScopeTabBarProps & ComponentPropsWithoutRef<'div'>) {
  return (
    <div className={cn(styles.root, className)} {...rest}>
      <div className={styles.track} role="tablist" aria-label={label}>
        {children}
      </div>
    </div>
  );
}

export function scopeTabClassName(active: boolean) {
  return cn(styles.tab, active && styles.tabActive);
}