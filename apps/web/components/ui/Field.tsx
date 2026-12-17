'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentPropsWithRef, type ReactNode, type Ref } from 'react';
import { cn } from '@/lib/utils/cn';
import styles from './Field.module.css';

type FieldFrame = {
  label: ReactNode;
  /** Help shown under the label and read with the control. */
  hint?: ReactNode;
  /** Shown under the control, announced, and marks the control invalid. */
  error?: ReactNode;
  /** Visually hide the label; it is still the accessible name. */
  hideLabel?: boolean;
  /** Shows «Opcional» beside the label. The field stays unlabeled as required. */
  optional?: boolean;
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
  optional,
  className,
  children,
}: FieldFrame & { controlId: string; hintId?: string; errorId?: string; children: ReactNode }) {
  return (
    <div className={cn(styles.field, className)}>
      <label htmlFor={controlId} className={hideLabel ? 'mk-mx-sr-only' : styles.label}>
        <span>{label}</span>
        {optional ? <span className={styles.optional}>Opcional</span> : null}
      </label>
      {hint ? <p id={hintId} className={styles.hint}>{hint}</p> : null}
      {children}
      {error ? <p id={errorId} className={styles.error} role="alert">{error}</p> : null}
    </div>
  );
}

export type TextFieldProps = FieldFrame & Omit<ComponentPropsWithRef<'input'>, 'className'>;

/** Single-line input. Text at 16 px or more so iOS does not zoom on focus. */
export function TextField({ label, hint, error, hideLabel, optional, className, id, 'aria-describedby': describedBy, ...rest }: TextFieldProps) {
  const ids = useFieldIds(id, hint, error, describedBy);
  return (
    <Frame {...{ label, hint, error, hideLabel, optional, className }} {...ids}>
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

export function TextAreaField({ label, hint, error, hideLabel, optional, className, id, grow = false, ref, value, 'aria-describedby': describedBy, ...rest }: TextAreaFieldProps) {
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
    <Frame {...{ label, hint, error, hideLabel, optional, className }} {...ids}>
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

export function SelectField({ label, hint, error, hideLabel, optional, className, id, 'aria-describedby': describedBy, children, ...rest }: SelectFieldProps) {
  const ids = useFieldIds(id, hint, error, describedBy);
  return (
    <Frame {...{ label, hint, error, hideLabel, optional, className }} {...ids}>
      <select {...rest} id={ids.controlId} className={styles.control} aria-describedby={ids.described} aria-invalid={error ? true : rest['aria-invalid']}>
        {children}
      </select>
    </Frame>
  );
}

export type NumberFieldProps = FieldFrame & {
  id?: string;
  value: number | null;
  /** Called when editing finishes with a finite number, or null if the field was left empty. */
  onCommit: (value: number | null) => void;
  unit?: string;
  min?: number;
  max?: number;
  disabled?: boolean;
  name?: string;
};

/**
 * Numeric value with a unit. The text can be cleared while editing.
 * The parent value is committed on blur, and an empty field commits null instead of 0.
 */
export function NumberField({
  label,
  hint,
  error,
  hideLabel,
  optional,
  className,
  id,
  value,
  onCommit,
  unit,
  min,
  max,
  disabled,
  name,
}: NumberFieldProps) {
  const ids = useFieldIds(id, hint, error, undefined);
  const [text, setText] = useState(value == null ? '' : String(value));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setText(value == null ? '' : String(value));
  }, [value]);

  function commit() {
    focused.current = false;
    const raw = text.trim();
    if (raw === '') {
      setText('');
      onCommit(null);
      return;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      setText(value == null ? '' : String(value));
      return;
    }
    onCommit(parsed);
    setText(String(parsed));
  }

  return (
    <Frame {...{ label, hint, error, hideLabel, optional, className }} {...ids}>
      <span className={styles.unitRow}>
        <input
          id={ids.controlId}
          name={name}
          className={styles.control}
          inputMode="numeric"
          autoComplete="off"
          disabled={disabled}
          aria-describedby={ids.described}
          aria-invalid={error ? true : undefined}
          min={min}
          max={max}
          value={text}
          onFocus={() => {
            focused.current = true;
          }}
          onChange={(event) => setText(event.target.value.replace(/[^\d-]/g, ''))}
          onBlur={commit}
        />
        {unit ? <span className={styles.unit}>{unit}</span> : null}
      </span>
    </Frame>
  );
}

/** Class for a bare control when the label lives elsewhere, for example inside a table cell. */
export const fieldControlClassName = styles.control;
