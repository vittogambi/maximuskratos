'use client';

import { Radio } from '@base-ui/react/radio';
import { RadioGroup } from '@base-ui/react/radio-group';
import { Check } from 'lucide-react';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';
import styles from './ChoiceControl.module.css';

type ChoiceContent = {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  children?: ReactNode;
};

function Content({ title, description, icon, children }: ChoiceContent) {
  return (
    <>
      {icon ? <span className={styles.icon} aria-hidden="true">{icon}</span> : null}
      <span className={styles.text}>
        <span className={styles.title}>{title}</span>
        {description ? <span className={styles.description}>{description}</span> : null}
        {children}
      </span>
      <span className={styles.indicator} aria-hidden="true">
        <Check size={14} strokeWidth={3} />
      </span>
    </>
  );
}

type GroupProps = {
  value: string | null;
  onValueChange: (value: string) => void;
  name?: string;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
};

/** Single choice. Arrow keys move between options; the whole card is the radio. */
export function ChoiceGroup({ value, onValueChange, className, children, ...rest }: GroupProps) {
  return (
    <RadioGroup
      {...rest}
      value={value ?? ''}
      onValueChange={(next) => onValueChange(String(next))}
      className={cn(styles.group, className)}
    >
      {children}
    </RadioGroup>
  );
}

export function ChoiceOption({
  value,
  disabled,
  className,
  variant = 'row',
  ...content
}: ChoiceContent & { value: string; disabled?: boolean; className?: string; variant?: 'row' | 'tile' }) {
  return (
    <Radio.Root
      value={value}
      disabled={disabled}
      className={cn(styles.option, variant === 'tile' && styles.tile, className)}
      nativeButton
      render={<button type="button" />}
    >
      <Content {...content} />
    </Radio.Root>
  );
}

/** Choice that keeps `role="button"` and `aria-pressed`, for lists where one item is picked by pressing it. */
export function ChoiceToggle({
  selected,
  onSelect,
  disabled,
  className,
  ...content
}: ChoiceContent & { selected: boolean; onSelect: () => void; disabled?: boolean; className?: string }) {
  return (
    <button
      type="button"
      className={cn(styles.option, className)}
      aria-pressed={selected}
      disabled={disabled}
      onClick={onSelect}
    >
      <Content {...content} />
    </button>
  );
}

/** The chosen option shown as a summary, without interaction. */
export function ChoiceSummary({ className, ...content }: ChoiceContent & Pick<ComponentPropsWithRef<'div'>, 'className'>) {
  return (
    <div className={cn(styles.option, styles.static, className)}>
      <Content {...content} />
    </div>
  );
}