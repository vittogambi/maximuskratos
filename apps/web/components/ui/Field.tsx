'use client';

import { useId, useLayoutEffect, useRef, type ComponentPropsWithRef, type ReactNode, type Ref } from 'react';
import { cn } from '@/lib/cn';
import styles from './Field.module.css';

type FieldFrame = {
  label: ReactNode;
  /** Help shown under the label and read with the control. */
  hint?: ReactNode;
  /** Shown under the control, announced, and marks the control invalid. */
  error?: ReactNode;
  /** Visually hide the label; it is still the accessible name. */
  hideLabel?: boolean;
  className?: string;
};

function useFieldIds(id: string | undefined, hint: ReactNode, error: ReactNode, describedBy: string | undefined) {
  const auto = useId();
  const controlId = id ?? auto;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const described = [describedBy, hintId, errorId].filter(Boolean).join(' ') || undefined;
  return { controlId, hintId, errorId, described };
}

function Frame({
  controlId,
  label,
  hint,
  hintId,
  error,
  errorId,
  hideLabel,
  className,
  children,
}: FieldFrame & { controlId: string; hintId?: string; errorId?: string; children: ReactNode }) {
  return (
    <div className={cn(styles.field, className)}>
      <label htmlFor={controlId} className={hideLabel ? 'mk-mx-sr-only' : styles.label}>
        {label}
      </label>
      {hint ? <p id={hintId} className={styles.hint}>{hint}</p> : null}
      {children}
      {error ? <p id={errorId} className={styles.error} role="alert">{error}</p> : null}
    </div>
  );
}

export type TextFieldProps = FieldFrame & Omit<ComponentPropsWithRef<'input'>, 'className'>;

/** Single-line input. Text at 16 px or more so iOS does not zoom on focus. */
export function TextField({ label, hint, error, hideLabel, className, id, 'aria-describedby': describedBy, ...rest }: TextFieldProps) {
  const ids = useFieldIds(id, hint, error, describedBy);
  return (
    <Frame {...{ label, hint, error, hideLabel, className }} {...ids}>
      <input {...rest} id={ids.controlId} className={styles.control} aria-describedby={ids.described} aria-invalid={error ? true : rest['aria-invalid']} />
    </Frame>
  );
}

export type TextAreaFieldProps = FieldFrame & Omit<ComponentPropsWithRef<'textarea'>, 'className'> & {
  /** Grows with the text, up to a cap, and hides the native resize handle. */
  grow?: boolean;
};

const TEXT_CAP_PX = 256;

function setRef<T>(ref: Ref<T> | undefined, node: T | null) {
  if (typeof ref === 'function') ref(node);
  else if (ref) ref.current = node;
}

export function TextAreaField({ label, hint, error, hideLabel, className, id, grow = false, ref, value, 'aria-describedby': describedBy, ...rest }: TextAreaFieldProps) {
  const ids = useFieldIds(id, hint, error, describedBy);
  const inner = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = inner.current;
    if (!grow || !el) return;
    el.style.height = 'auto';
    const next = Math.min(el.scrollHeight, TEXT_CAP_PX);
    el.style.height = `${next}px`;
    el.style.overflowY = el.scrollHeight > TEXT_CAP_PX ? 'auto' : 'hidden';
  }, [grow, value]);
  return (
    <Frame {...{ label, hint, error, hideLabel, className }} {...ids}>
      <textarea
        {...rest}
        value={value}
        ref={(node) => {
          inner.current = node;
          setRef(ref, node);
        }}
        id={ids.controlId}
        className={cn(styles.control, grow && styles.grow)}
        aria-describedby={ids.described}
        aria-invalid={error ? true : rest['aria-invalid']}
      />
    </Frame>
  );
}

export type SelectFieldProps = FieldFrame & Omit<ComponentPropsWithRef<'select'>, 'className'>;

export function SelectField({ label, hint, error, hideLabel, className, id, 'aria-describedby': describedBy, children, ...rest }: SelectFieldProps) {
  const ids = useFieldIds(id, hint, error, describedBy);
  return (
    <Frame {...{ label, hint, error, hideLabel, className }} {...ids}>
      <select {...rest} id={ids.controlId} className={styles.control} aria-describedby={ids.described} aria-invalid={error ? true : rest['aria-invalid']}>
        {children}
      </select>
    </Frame>
  );
}

/** Class for a bare control when the label lives elsewhere, for example inside a table cell. */
export const fieldControlClassName = styles.control;
